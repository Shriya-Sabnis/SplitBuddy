import { supabase } from './supabase';

export async function checkMutualDebts({ currentUserId, otherUserId }) {
  const { data: aOwesB, error: err1 } = await supabase
    .from('bill_splits')
    .select('id, amount, settled_amount')
    .eq('paid', false)
    .eq('user_id', currentUserId)
    .eq('creditor_id', otherUserId);

  const { data: bOwesA, error: err2 } = await supabase
    .from('bill_splits')
    .select('id, amount, settled_amount')
    .eq('paid', false)
    .eq('user_id', otherUserId)
    .eq('creditor_id', currentUserId);

  if (err1 || err2) return null;

  const totalAOwesB = (aOwesB || []).reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const totalBOwesA = (bOwesA || []).reduce((sum, r) => sum + Number(r.amount || 0), 0);

  // Only flag if BOTH sides have debt (offset is possible)
  if (totalAOwesB === 0 || totalBOwesA === 0) return null;

  return {
    youOweOther: Math.round(totalAOwesB * 100) / 100,
    otherOwesYou: Math.round(totalBOwesA * 100) / 100,
    net: Math.round((totalBOwesA - totalAOwesB) * 100) / 100,
  };
}

export async function settleBetweenUsers({ currentUserId, otherUserId }) {
  const { data: aOwesB, error: err1 } = await supabase
    .from('bill_splits')
    .select('id, amount, settled_amount')
    .eq('paid', false)
    .eq('user_id', currentUserId)
    .eq('creditor_id', otherUserId)
    .order('created_at', { ascending: true });

  if (err1) { console.error('Error fetching A->B debts:', err1); return; }

  const { data: bOwesA, error: err2 } = await supabase
    .from('bill_splits')
    .select('id, amount, settled_amount')
    .eq('paid', false)
    .eq('user_id', otherUserId)
    .eq('creditor_id', currentUserId)
    .order('created_at', { ascending: true });

  if (err2) { console.error('Error fetching B->A debts:', err2); return; }

  const totalAOwesB = (aOwesB || []).reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const totalBOwesA = (bOwesA || []).reduce((sum, r) => sum + Number(r.amount || 0), 0);

  if (totalAOwesB === 0 || totalBOwesA === 0) return;

  const net = Math.round((totalBOwesA - totalAOwesB) * 100) / 100;
  const updates = [];

  // amountToOffset = how much of this list gets cancelled out
const settleList = (rows, amountToOffset) => {
  let remaining = Math.round(Math.abs(amountToOffset) * 100) / 100;

  for (const row of rows) {
    if (remaining <= 0) break;
    const rowAmt = Number(row.amount || 0);
    const existingSettled = Number(row.settled_amount || 0); // ✅ keep previous settled amount

    if (rowAmt <= remaining) {
      remaining = Math.round((remaining - rowAmt) * 100) / 100;
      updates.push({
        id: row.id,
        amount: rowAmt,
        settled_amount: existingSettled + rowAmt, // ✅ accumulate, not overwrite
        paid: true,
        payment_method: 'settled',
        paid_at: new Date().toISOString(),
      });
    } else {
      const settledPortion = Math.round(remaining * 100) / 100;
      const newAmt = Math.round((rowAmt - remaining) * 100) / 100;
      updates.push({
        id: row.id,
        amount: newAmt,
        settled_amount: existingSettled + settledPortion, // ✅ accumulate, not overwrite
        paid: false,
        payment_method: null,
      });
      remaining = 0;
    }
  }
};


  if (net === 0) {
    // Perfect cancel — both sides fully offset
    settleList(aOwesB, totalAOwesB);
    settleList(bOwesA, totalBOwesA);
  } else if (net > 0) {
    // B owes A more overall — cancel out all of A's debt, reduce B's by same
    settleList(aOwesB, totalAOwesB);
    settleList(bOwesA, totalAOwesB);
  } else {
    // A owes B more overall — cancel out all of B's debt, reduce A's by same
    settleList(bOwesA, totalBOwesA);
    settleList(aOwesB, totalBOwesA);
  }

  if (updates.length > 0) {
    const { error: updateError } = await supabase
      .from('bill_splits')
      .upsert(updates);
    if (updateError) console.error('Error applying settlement:', updateError);
  }
}
