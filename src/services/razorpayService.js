import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

let scriptPromise = null;

export function loadRazorpayCheckoutScript() {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(true);
  }
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Failed to load Razorpay Checkout script. Check your internet connection.'));
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export function createRazorpayOrder(payload) {
  return postJson('/api/razorpay/create-order', payload);
}

export function createRazorpayQrCode(payload) {
  return postJson('/api/razorpay/create-qr', payload);
}

export function verifyRazorpayPayment(payload) {
  return postJson('/api/razorpay/verify-payment', payload);
}

export function recordFailedRazorpayPayment(payload) {
  return postJson('/api/razorpay/record-failed', payload);
}

export async function pollDonationPaymentStatus(donationId) {
  const res = await fetch(
    `/api/razorpay/verify-payment?donation_id=${encodeURIComponent(donationId)}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to check payment status.');
  }
  return data;
}

export async function fetchDonationReceipt(donationId) {
  if (!isSupabaseConfigured || !supabase || !donationId) return null;
  const { data, error } = await supabase.rpc('get_donation_receipt', {
    p_donation_id: donationId,
  });
  if (error) throw error;
  return data;
}

export async function recordDemoTestDonation({
  amount,
  donorName,
  donorEmail,
  donorPhone = '',
  purpose = 'Community Relief Fund',
  outcome = 'success',
}) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Check .env.local.');
  }
  const { data, error } = await supabase.rpc('record_demo_test_donation', {
    p_amount: Number(amount),
    p_donor_name: donorName.trim(),
    p_donor_email: donorEmail.trim().toLowerCase(),
    p_donor_phone: donorPhone.trim(),
    p_purpose: (purpose || 'Community Relief Fund').trim(),
    p_outcome: outcome,
    p_payment_method: 'upi_test_simulator',
  });
  if (error) throw error;
  window.dispatchEvent(new CustomEvent('ngo:db-updated'));
  return data;
}

export async function completeDemoTestDonation(donationId, newStatus) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase.rpc('complete_demo_test_donation', {
    p_donation_id: donationId,
    p_new_status: newStatus,
  });
  if (error) throw error;
  window.dispatchEvent(new CustomEvent('ngo:db-updated'));
  return data;
}
