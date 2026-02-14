// lib/ocr.js
const OCR_API_KEY = 'K86859297288957'; // <--- Paste your key here

/**
 * Extracts items and prices from receipt text using OCR.Space
 */
export const extractBillDataWithOCR = async (base64Image) => {
  try {
    console.log('🔍 Starting OCR.Space extraction...');
    
    const formData = new FormData();
    formData.append('apikey', OCR_API_KEY);
    formData.append('base64Image', `data:image/jpeg;base64,${base64Image}`);
    formData.append('language', 'eng');
    formData.append('isTable', 'true'); // Helps with column-based receipts
    formData.append('scale', 'true');   // Improves accuracy for small text

    const response = await fetch('https://api.ocr.space/parse/image', {
      method: 'POST',
      body: formData,
    });

    const result = await response.json();
    
    if (result.IsErroredOnProcessing) {
      throw new Error(result.ErrorMessage[0]);
    }

    const rawText = result.ParsedResults[0].ParsedText;
    console.log('✅ Raw text received');
    
    return parseReceiptText(rawText);
  } catch (error) {
    console.error('❌ OCR Error:', error.message);
    throw error;
  }
};

/**
 * Custom logic to find items, quantities, prices, and taxes in the raw text
 */
const parseReceiptText = (text) => {
  const lines = text.split('\r\n').map(line => line.trim()).filter(line => line.length > 0);
  const items = [];
  let total = 0;
  let cgst = 0;
  let sgst = 0;
  let serviceTax = 0;
  let discount = 0;
  let packingCharge = 0;
  let deliveryFee = 0;

  lines.forEach((line, index) => {
    const lowerLine = line.toLowerCase();

    // Skip header/footer lines
    if (lowerLine.includes('receipt') || lowerLine.includes('bill') || lowerLine.includes('invoice') ||
        lowerLine.includes('date') || lowerLine.includes('time') || lowerLine.includes('thank you') ||
        lowerLine.includes('store') || lowerLine.includes('address') || lowerLine.includes('phone')) {
      return;
    }

    // Extract taxes
    if (lowerLine.includes('cgst')) {
      const taxMatch = line.match(/(\d+[\.,]\d{2})/);
      if (taxMatch) cgst = parseFloat(taxMatch[1].replace(',', '.'));
      return;
    }
    if (lowerLine.includes('sgst')) {
      const taxMatch = line.match(/(\d+[\.,]\d{2})/);
      if (taxMatch) sgst = parseFloat(taxMatch[1].replace(',', '.'));
      return;
    }
    if (lowerLine.includes('service') && lowerLine.includes('tax')) {
      const taxMatch = line.match(/(\d+[\.,]\d{2})/);
      if (taxMatch) serviceTax = parseFloat(taxMatch[1].replace(',', '.'));
      return;
    }

    // Extract discount (multiple terms)
    if (lowerLine.includes('discount') || lowerLine.includes('offer') || lowerLine.includes('coupon') || lowerLine.includes('promo')) {
      const discountMatch = line.match(/(\d+[\.,]\d{2})/);
      if (discountMatch) discount = parseFloat(discountMatch[1].replace(',', '.'));
      return;
    }

    // Extract packing charge (multiple terms)
    if ((lowerLine.includes('packing') && (lowerLine.includes('charge') || lowerLine.includes('fee'))) ||
        lowerLine.includes('container charge') || lowerLine.includes('parcel charge')) {
      const packingMatch = line.match(/(\d+[\.,]\d{2})/);
      if (packingMatch) packingCharge = parseFloat(packingMatch[1].replace(',', '.'));
      return;
    }

    // Extract delivery fee
    if ((lowerLine.includes('delivery') && (lowerLine.includes('fee') || lowerLine.includes('charge'))) ||
        lowerLine.includes('shipping fee') || lowerLine.includes('transport charge')) {
      const deliveryMatch = line.match(/(\d+[\.,]\d{2})/);
      if (deliveryMatch) deliveryFee = parseFloat(deliveryMatch[1].replace(',', '.'));
      return;
    }

    // Extract total
    if (lowerLine.includes('total') || lowerLine.includes('grand total')) {
      const totalMatch = line.match(/(\d+[\.,]\d{2})/);
      if (totalMatch) total = parseFloat(totalMatch[1].replace(',', '.'));
      return;
    }

    // Skip other non-item lines
    if (lowerLine.includes('subtotal') || lowerLine.includes('discount') || lowerLine.includes('vat') ||
        lowerLine.includes('change') || lowerLine.includes('cash') || lowerLine.includes('card') ||
        /^\d{1,2}[:\-]\d{2}/.test(lowerLine)) { // time format
      return;
    }

    // Try to parse as item line
    const itemData = parseItemLine(line);
    if (itemData) {
      items.push(itemData);
    }
  });

  // If no total found, calculate from items
  if (total === 0) {
    const itemsTotal = items.reduce((sum, item) => sum + item.price, 0);
    total = itemsTotal + cgst + sgst + serviceTax + packingCharge + deliveryFee - discount;
  }

  return {
    items,
    total,
    cgst,
    sgst,
    service_tax: serviceTax,
    discount,
    packing_charge: packingCharge,
    delivery_fee: deliveryFee,
    tax: cgst + sgst + serviceTax
  };
};

/**
 * Parse a single line as an item
 */
const parseItemLine = (line) => {
  // Remove common prefixes/suffixes
  let cleanLine = line.replace(/^[•\-*]\s*/, '').replace(/\s*$/, '');

  // Patterns to match:
  // 1. "Item Name 2 100.00"
  // 2. "Item Name x2 100.00"
  // 3. "Item Name 2x 100.00"
  // 4. "Item Name Qty:2 100.00"

  const patterns = [
    // Pattern: name quantity price
    /^(.+?)\s+(\d+)\s+(\d+[\.,]\d{2})$/,
    // Pattern: name x quantity price
    /^(.+?)\s+x(\d+)\s+(\d+[\.,]\d{2})$/,
    // Pattern: name quantity x price
    /^(.+?)\s+(\d+)x\s+(\d+[\.,]\d{2})$/,
    // Pattern: name qty: quantity price
    /^(.+?)\s+qty:?\s*(\d+)\s+(\d+[\.,]\d{2})$/,
  ];

  for (const pattern of patterns) {
    const match = cleanLine.match(pattern);
    if (match) {
      const name = match[1].trim();
      const quantity = parseInt(match[2]);
      const price = parseFloat(match[3].replace(',', '.'));

      // Validate
      if (name.length > 0 && quantity > 0 && price > 0 && price < 100000) {
        return {
          id: `item_${Date.now()}_${Math.random()}`,
          name,
          price,
          quantity
        };
      }
    }
  }

  // Fallback: if line has a price at the end, assume quantity 1
  const fallbackMatch = cleanLine.match(/^(.+?)\s+(\d+[\.,]\d{2})$/);
  if (fallbackMatch) {
    const name = fallbackMatch[1].trim();
    const price = parseFloat(fallbackMatch[2].replace(',', '.'));

    // Skip if it looks like metadata
    const lowerName = name.toLowerCase();
    if (!lowerName.includes('total') && !lowerName.includes('subtotal') && !lowerName.includes('tax') &&
        !lowerName.includes('gst') && !lowerName.includes('vat') && !lowerName.includes('discount') &&
        name.length > 0 && price > 0 && price < 100000) {
      return {
        id: `item_${Date.now()}_${Math.random()}`,
        name,
        price,
        quantity: 1
      };
    }
  }

  return null;
};
