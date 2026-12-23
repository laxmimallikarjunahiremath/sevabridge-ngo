import {
  createSupabaseAdmin,
  getServerConfig,
  razorpayAuthHeader,
  readJsonBody,
  sendJson,
} from './_utils.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const config = getServerConfig();
    if (!config.hasRazorpayKeys) {
      return sendJson(res, 503, {
        error:
          'Razorpay Test Mode keys (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server.',
      });
    }
    if (!config.hasSupabaseAdmin) {
      return sendJson(res, 503, {
        error: 'SUPABASE_SERVICE_ROLE_KEY is missing in server environment variables.',
      });
    }

    const body = await readJsonBody(req);
    const amount = Number(body.amount);
    const donorName = (body.donorName || '').trim();
    const donorEmail = (body.donorEmail || '').trim().toLowerCase();
    const donorPhone = (body.donorPhone || '').trim();
    const purpose = (body.purpose || 'Community Relief Fund').trim();
    const userId = body.userId || null;

    if (Number.isNaN(amount) || amount < 1) {
      return sendJson(res, 400, { error: 'Please enter a valid donation amount of at least ₹1.' });
    }
    if (donorName.length < 2) {
      return sendJson(res, 400, { error: 'Donor name must be at least 2 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail)) {
      return sendJson(res, 400, { error: 'Please enter a valid donor email address.' });
    }

    const amountPaise = Math.round(amount * 100);
    const receipt = `seva_${Date.now()}`;

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: razorpayAuthHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          donor_name: donorName,
          donor_email: donorEmail,
          purpose,
        },
      }),
    });

    const rzpData = await rzpRes.json();
    if (!rzpRes.ok || !rzpData?.id) {
      return sendJson(res, rzpRes.status || 502, {
        error: rzpData?.error?.description || 'Failed to create Razorpay payment order.',
      });
    }

    const supabaseAdmin = createSupabaseAdmin();
    const { data: donation, error: dbError } = await supabaseAdmin
      .from('donations')
      .insert({
        donor_id: null,
        donor_name: donorName,
        donor_email: donorEmail,
        donor_phone: donorPhone,
        amount,
        donation_type: 'Razorpay UPI',
        purpose,
        payment_reference: rzpData.id,
        razorpay_order_id: rzpData.id,
        transaction_id: '',
        payment_status: 'pending',
        payment_method: 'upi',
        donation_date: new Date().toISOString().slice(0, 10),
        created_by: userId,
      })
      .select('id')
      .single();

    if (dbError) {
      return sendJson(res, 500, { error: dbError.message || 'Failed to save pending order.' });
    }

    return sendJson(res, 200, {
      order_id: rzpData.id,
      amount_paise: amountPaise,
      amount,
      currency: 'INR',
      key_id: config.razorpayKeyId,
      donation_id: donation.id,
    });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Unexpected error creating order.' });
  }
}
