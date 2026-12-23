import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export function getServerConfig() {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const razorpayKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const razorpayKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const razorpayWebhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

  return {
    supabaseUrl,
    serviceRoleKey,
    razorpayKeyId,
    razorpayKeySecret,
    razorpayWebhookSecret,
    hasSupabaseAdmin: Boolean(supabaseUrl && serviceRoleKey),
    hasRazorpayKeys: Boolean(
      razorpayKeyId &&
        razorpayKeySecret &&
        !razorpayKeyId.includes('your_') &&
        !razorpayKeySecret.includes('your_')
    ),
  };
}

export function createSupabaseAdmin() {
  const { supabaseUrl, serviceRoleKey } = getServerConfig();
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Server configuration missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function razorpayAuthHeader() {
  const { razorpayKeyId, razorpayKeySecret } = getServerConfig();
  if (!razorpayKeyId || !razorpayKeySecret) {
    throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured on the server.');
  }
  const encoded = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64');
  return `Basic ${encoded}`;
}

export async function readRawBody(req) {
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);

  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const raw = await readRawBody(req);
  if (!raw) return {};
  return JSON.parse(raw);
}

export function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export function verifyHmacSha256(payloadString, signature, secret) {
  if (!payloadString || !signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(payloadString).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function upsertDonorForPayment(supabaseAdmin, { name, email, phone, userId }) {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  const { data: existing } = await supabaseAdmin
    .from('donors')
    .select('id')
    .eq('email', cleanEmail)
    .maybeSingle();

  if (existing?.id) return existing.id;

  const digits = (phone || '').replace(/\D/g, '');
  const safePhone = digits.length >= 7 ? phone.trim() : '0000000000';

  const { data: created, error } = await supabaseAdmin
    .from('donors')
    .insert({
      user_id: userId || null,
      full_name: (name || 'Community Donor').trim(),
      email: cleanEmail,
      phone: safePhone,
      address: '',
    })
    .select('id')
    .single();

  if (error) {
    // Handle race condition if two requests create the same email simultaneously
    const { data: retry } = await supabaseAdmin
      .from('donors')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();
    return retry?.id || null;
  }

  return created?.id || null;
}

export async function markDonationSuccess(
  supabaseAdmin,
  { donationId, orderId, qrId, paymentId, method = 'upi' }
) {
  // Check for duplicate payment ID first
  if (paymentId) {
    const { data: existingByPay } = await supabaseAdmin
      .from('donations')
      .select('id, payment_status')
      .eq('razorpay_payment_id', paymentId)
      .maybeSingle();

    if (existingByPay && existingByPay.payment_status === 'success') {
      return { alreadyProcessed: true, donationId: existingByPay.id };
    }
  }

  let query = supabaseAdmin.from('donations').select('*');
  if (donationId) {
    query = query.eq('id', donationId);
  } else if (orderId) {
    query = query.eq('razorpay_order_id', orderId);
  } else if (qrId) {
    query = query.eq('razorpay_qr_id', qrId);
  } else {
    throw new Error('No donation identifier provided.');
  }

  const { data: donation, error: fetchErr } = await query.maybeSingle();
  if (fetchErr) throw fetchErr;
  if (!donation) return { notFound: true };

  if (donation.payment_status === 'success' && donation.razorpay_payment_id === paymentId) {
    return { alreadyProcessed: true, donationId: donation.id };
  }

  let donorId = donation.donor_id;
  if (!donorId && donation.donor_email) {
    donorId = await upsertDonorForPayment(supabaseAdmin, {
      name: donation.donor_name,
      email: donation.donor_email,
      phone: donation.donor_phone,
      userId: donation.created_by,
    });
  }

  const { data: updated, error: updateErr } = await supabaseAdmin
    .from('donations')
    .update({
      donor_id: donorId,
      razorpay_payment_id: paymentId || donation.razorpay_payment_id,
      transaction_id: paymentId || donation.transaction_id || orderId || qrId || '',
      payment_status: 'success',
      payment_method: method || donation.payment_method || 'upi',
      failure_reason: '',
      paid_at: donation.paid_at || new Date().toISOString(),
    })
    .eq('id', donation.id)
    .select('id, payment_status, razorpay_payment_id, transaction_id')
    .single();

  if (updateErr) throw updateErr;
  return { alreadyProcessed: false, donation: updated, donationId: updated.id };
}

export async function markDonationFailed(
  supabaseAdmin,
  { donationId, orderId, paymentId, reason }
) {
  let query = supabaseAdmin.from('donations').select('*');
  if (donationId) {
    query = query.eq('id', donationId);
  } else if (orderId) {
    query = query.eq('razorpay_order_id', orderId);
  } else {
    return { notFound: true };
  }

  const { data: donation } = await query.maybeSingle();
  if (!donation) return { notFound: true };
  if (donation.payment_status === 'success') {
    return { alreadySucceeded: true, donationId: donation.id };
  }

  const { error } = await supabaseAdmin
    .from('donations')
    .update({
      payment_status: 'failed',
      razorpay_payment_id: paymentId || donation.razorpay_payment_id,
      transaction_id: paymentId || donation.transaction_id || '',
      failure_reason: (reason || 'Payment failed or cancelled by donor.').slice(0, 300),
    })
    .eq('id', donation.id);

  if (error) throw error;
  return { updated: true, donationId: donation.id };
}
