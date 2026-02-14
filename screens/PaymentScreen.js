import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
  ScrollView,
  TextInput,
  Image,
  Platform,
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function PaymentScreen({ route, navigation }) {
  const { billId, receiverId, amount, receiverName, receiverUPI, splitId } = route.params;
  const [transaction, setTransaction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [upiUri, setUpiUri] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('upi'); // 'upi' or 'manual'
  const [currentUser, setCurrentUser] = useState(null);
  const [utrNumber, setUtrNumber] = useState('');
  const [split, setSplit] = useState(null);

  useEffect(() => {
    getCurrentUser();
    generateUPIURI();
    fetchSplitDetails();
  }, []);

  const getCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUser(user);
  };

  const fetchSplitDetails = async () => {
    const { data, error } = await supabase
      .from('bill_splits')
      .select('*')
      .eq('id', splitId)
      .single();

    if (data) {
      setSplit(data);
    }
  };

  const generateUPIURI = async () => {
    const { data: { user } } = await supabase.auth.getUser();

    try {
      // Generate UPI deep link
      const upiLink = `upi://pay?pa=${receiverUPI}&pn=${encodeURIComponent(
        receiverName
      )}&am=${amount}&cu=INR&tn=Bill-${billId.slice(0, 8)}`;
      setUpiUri(upiLink);

      // Generate QR code URL using QR Server API
      const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(
        upiLink
      )}`;

      // Create or update transaction record
      const { data: existingTransaction } = await supabase
        .from('transactions')
        .select('*')
        .eq('bill_id', billId)
        .eq('sender_id', user.id)
        .eq('receiver_id', receiverId)
        .single();

      if (existingTransaction) {
        setTransaction(existingTransaction);
      } else {
        const { data: transactionData, error } = await supabase
          .from('transactions')
          .insert({
            bill_id: billId,
            sender_id: user.id,
            receiver_id: receiverId,
            amount: parseFloat(amount),
            status: 'pending',
            upi_uri: upiLink,
            qr_code_url: qrCodeUrl,
          })
          .select()
          .single();

        if (error) {
          console.error('Transaction creation error:', error);
        } else {
          setTransaction(transactionData);
        }
      }
    } catch (error) {
      console.error('generateUPIURI error:', error);
    }
  };

  const handlePayNow = async () => {
    setLoading(true);
    try {
      const supported = await Linking.canOpenURL(upiUri);

      if (!supported) {
        Alert.alert(
          'No UPI App',
          'No UPI payment app found on your device. Please install GPay, PhonePe, Paytm, or similar UPI app.',
          [
            {
              text: 'Use Manual Entry',
              onPress: () => {
                setLoading(false);
                setPaymentMethod('manual');
              },
            },
            { text: 'OK', onPress: () => setLoading(false) },
          ]
        );
      } else {
        await Linking.openURL(upiUri);
        setLoading(false);
        
        Alert.alert(
          'Payment Initiated',
          'Complete the payment in your UPI app. Once done, you can mark it as paid manually.',
          [
            {
              text: 'Mark as Paid',
              onPress: () => setPaymentMethod('manual'),
            },
            {
              text: 'OK',
            },
          ]
        );
      }
    } catch (error) {
      setLoading(false);
      Alert.alert('Error', error.message);
    }
  };

  const handleManualPaymentUpdate = async () => {
    if (paymentMethod === 'manual' && !utrNumber.trim()) {
      Alert.alert('Error', 'Please enter UTR/Transaction ID');
      return;
    }

    setLoading(true);
    try {
      // Update bill split status
      const { error: splitError } = await supabase
        .from('bill_splits')
        .update({
          status: 'paid',
          paid_at: new Date().toISOString(),
        })
        .eq('id', splitId);

      if (splitError) throw splitError;

      // Update transaction if exists
      if (transaction?.id) {
        const { error: txError } = await supabase
          .from('transactions')
          .update({
            status: 'completed',
            utr_number: utrNumber.trim() || null,
            completed_at: new Date().toISOString(),
          })
          .eq('id', transaction.id);

        if (txError) console.error('Transaction update error:', txError);
      }

      Alert.alert(
        'Success!',
        'Payment marked as completed. The bill creator will be notified.',
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]
      );
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text) => {
    // For React Native, use Clipboard API
    if (Platform.OS === 'web') {
      navigator.clipboard.writeText(text);
    } else {
      // You might need to install @react-native-clipboard/clipboard
      // For now, we'll just show an alert
      Alert.alert('Copy Link', text);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pay {receiverName}</Text>
      </View>

      <ScrollView style={styles.content}>
        {/* Amount Display */}
        <View style={styles.amountCard}>
          <Text style={styles.amountLabel}>Amount to Pay</Text>
          <Text style={styles.amount}>₹{parseFloat(amount).toFixed(2)}</Text>
          <Text style={styles.amountNote}>Pay to {receiverName}</Text>
        </View>

        {/* Tab Selection */}
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, paymentMethod === 'upi' && styles.tabActive]}
            onPress={() => setPaymentMethod('upi')}
          >
            <Text
              style={[
                styles.tabText,
                paymentMethod === 'upi' && styles.tabTextActive,
              ]}
            >
              UPI Payment
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.tab,
              styles.tabLast,
              paymentMethod === 'manual' && styles.tabActive,
            ]}
            onPress={() => setPaymentMethod('manual')}
          >
            <Text
              style={[
                styles.tabText,
                paymentMethod === 'manual' && styles.tabTextActive,
              ]}
            >
              Manual Entry
            </Text>
          </TouchableOpacity>
        </View>

        {paymentMethod === 'upi' ? (
          <>
            {/* QR Code Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Scan QR Code</Text>
              {transaction?.qr_code_url ? (
                <View style={styles.qrContainer}>
                  <Image
                    source={{ uri: transaction.qr_code_url }}
                    style={styles.qrImage}
                    resizeMode="contain"
                  />
                  <Text style={styles.qrNote}>
                    Scan with any UPI app (GPay, PhonePe, Paytm, etc.)
                  </Text>
                </View>
              ) : (
                <Text style={styles.loadingText}>Generating QR code...</Text>
              )}
            </View>

            {/* UPI Link Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Or Use Payment Link</Text>
              <Text style={styles.upiId}>UPI ID: {receiverUPI}</Text>
              {upiUri && (
                <>
                  <TouchableOpacity
                    style={styles.button}
                    onPress={handlePayNow}
                    disabled={loading}
                  >
                    <Text style={styles.buttonText}>
                      {loading ? 'Opening...' : 'Pay via UPI App 💳'}
                    </Text>
                  </TouchableOpacity>

                  <Text style={styles.orText}>Or share this link:</Text>
                  <View style={styles.linkContainer}>
                    <Text style={styles.upiLinkText} numberOfLines={2}>
                      {upiUri}
                    </Text>
                  </View>
                </>
              )}
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>ℹ️</Text>
              <Text style={styles.infoText}>
                After completing payment, use the "Manual Entry" tab to mark this payment as complete with your transaction ID.
              </Text>
            </View>
          </>
        ) : (
          <>
            {/* Manual Confirmation */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Confirm Payment</Text>
              <Text style={styles.manualNote}>
                If you've already made the payment via UPI, enter your transaction
                reference number below to mark this payment as complete.
              </Text>

              <Text style={styles.inputLabel}>
                UTR / Transaction ID (Optional)
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., 123456789012"
                value={utrNumber}
                onChangeText={setUtrNumber}
                keyboardType="number-pad"
                maxLength={20}
              />

              <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleManualPaymentUpdate}
                disabled={loading}
              >
                <Text style={styles.buttonText}>
                  {loading ? 'Updating...' : 'Mark as Paid ✓'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>⚠️</Text>
              <Text style={styles.infoText}>
                Make sure you've completed the payment before marking it as paid. The bill creator will be notified.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  header: {
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 20,
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    color: 'white',
    fontSize: 16,
    marginRight: 20,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: 'white',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  amountCard: {
    backgroundColor: '#4CAF50',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
    elevation: 4,
  },
  amountLabel: {
    color: '#fff',
    fontSize: 14,
    opacity: 0.9,
    marginBottom: 8,
  },
  amount: {
    color: '#fff',
    fontSize: 42,
    fontWeight: '700',
    marginBottom: 8,
  },
  amountNote: {
    color: '#fff',
    fontSize: 14,
    opacity: 0.8,
  },
  tabs: {
    flexDirection: 'row',
    marginBottom: 20,
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 2,
  },
  tab: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRightWidth: 1,
    borderRightColor: '#E0E0E0',
  },
  tabLast: {
    borderRightWidth: 0,
  },
  tabActive: {
    backgroundColor: '#4CAF50',
  },
  tabText: {
    color: '#666',
    fontSize: 15,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#fff',
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 16,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
    color: '#333',
  },
  qrContainer: {
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#F9F9F9',
    borderRadius: 12,
  },
  qrImage: {
    width: 250,
    height: 250,
    marginBottom: 16,
  },
  qrNote: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
  },
  loadingText: {
    textAlign: 'center',
    color: '#999',
    fontSize: 14,
    padding: 20,
  },
  upiId: {
    fontSize: 16,
    color: '#1976D2',
    fontWeight: '600',
    marginBottom: 16,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  orText: {
    textAlign: 'center',
    color: '#999',
    fontSize: 13,
    marginVertical: 16,
  },
  linkContainer: {
    backgroundColor: '#F5F5F5',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  upiLinkText: {
    fontSize: 11,
    color: '#1976D2',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  manualNote: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
    lineHeight: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 20,
    fontSize: 16,
    backgroundColor: '#FAFAFA',
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: '#E3F2FD',
    padding: 16,
    borderRadius: 12,
    marginTop: 4,
  },
  infoIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#1976D2',
    lineHeight: 20,
  },
});
