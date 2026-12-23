import { supabase } from '../lib/supabaseClient';
import { notifyDatabaseUpdated } from './volunteerService';

function assertClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local file.');
  }
}

export const ITEM_DONATION_TYPES = ['Item Donation', 'in_kind'];

export function isItemDonationType(type) {
  return ITEM_DONATION_TYPES.includes(type);
}

export async function listDonations() {
  assertClient();
  const { data, error } = await supabase
    .from('donations')
    .select(
      'id, donor_id, donor_name, donor_email, donor_phone, amount, donation_type, purpose, payment_reference, razorpay_order_id, razorpay_payment_id, razorpay_qr_id, transaction_id, payment_status, payment_method, failure_reason, paid_at, donation_date, created_at, donors(id, full_name, email, phone)'
    )
    .order('donation_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function listOwnDonations(userId) {
  assertClient();
  const { data, error } = await supabase
    .from('donations')
    .select(
      'id, donor_id, donor_name, amount, donation_type, purpose, payment_reference, razorpay_order_id, razorpay_payment_id, transaction_id, payment_status, paid_at, donation_date, created_at'
    )
    .eq('created_by', userId)
    .order('donation_date', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createDonation(payload) {
  assertClient();
  const numericAmount = isItemDonationType(payload.donation_type)
    ? 0
    : Number(payload.amount) || 0;

  const { data, error } = await supabase
    .from('donations')
    .insert({
      donor_id: payload.donor_id,
      donor_name: payload.donor_name || '',
      donor_email: payload.donor_email || '',
      donor_phone: payload.donor_phone || '',
      amount: numericAmount,
      donation_type: payload.donation_type,
      purpose: payload.purpose.trim(),
      payment_reference: (payload.payment_reference || '').trim(),
      transaction_id: (payload.transaction_id || payload.payment_reference || '').trim(),
      payment_status: payload.payment_status || 'success',
      paid_at: payload.paid_at || new Date().toISOString(),
      donation_date: payload.donation_date,
      ...(payload.created_by ? { created_by: payload.created_by } : {}),
    })
    .select(
      'id, donor_id, donor_name, donor_email, donor_phone, amount, donation_type, purpose, payment_reference, razorpay_order_id, razorpay_payment_id, transaction_id, payment_status, paid_at, donation_date, created_at, donors(id, full_name, email, phone)'
    )
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function updateDonation(id, payload) {
  assertClient();
  const numericAmount = isItemDonationType(payload.donation_type)
    ? 0
    : Number(payload.amount) || 0;

  const { data, error } = await supabase
    .from('donations')
    .update({
      donor_id: payload.donor_id,
      amount: numericAmount,
      donation_type: payload.donation_type,
      purpose: payload.purpose.trim(),
      payment_reference: (payload.payment_reference || '').trim(),
      transaction_id: (payload.transaction_id || payload.payment_reference || '').trim(),
      ...(payload.payment_status ? { payment_status: payload.payment_status } : {}),
      donation_date: payload.donation_date,
    })
    .eq('id', id)
    .select(
      'id, donor_id, donor_name, donor_email, donor_phone, amount, donation_type, purpose, payment_reference, razorpay_order_id, razorpay_payment_id, transaction_id, payment_status, paid_at, donation_date, created_at, donors(id, full_name, email, phone)'
    )
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function deleteDonation(id) {
  assertClient();
  const { error } = await supabase.from('donations').delete().eq('id', id);
  if (error) throw error;
  notifyDatabaseUpdated();
}

/**
 * Fetches live donation opportunities from `donation_opportunities` (if any)
 * and urgent low-stock inventory needs from `inventory` (quantity <= 10).
 */
export async function listDonationOpportunities() {
  assertClient();

  const [oppsRes, lowStockRes] = await Promise.all([
    supabase
      .from('donation_opportunities')
      .select('id, title, category, description, target_amount, created_at')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('inventory')
      .select('id, item_name, category, quantity, unit')
      .lte('quantity', 10)
      .order('quantity', { ascending: true }),
  ]);

  return {
    campaigns: oppsRes.error ? [] : oppsRes.data || [],
    urgentInventoryNeeds: lowStockRes.error ? [] : lowStockRes.data || [],
  };
}
