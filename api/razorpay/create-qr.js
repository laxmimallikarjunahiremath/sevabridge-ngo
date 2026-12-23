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
      return sendJson(res, 200, {
        qr_available: false,
        message:
          'Razorpay Test Mode keys (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server yet.',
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
    const closeBy = Math.floor(Date.now() / 1000) + 1800; // 30 minutes validity

    const qrRes = await fetch('https://api.razorpay.com/v1/payments/qr_codes', {
      method: 'POST',
      headers: {
        Authorization: razorpayAuthHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'upi_qr',
        name: 'SevaBridge NGO',
        usage: 'single_use',
        fixed_amount: true,
        payment_amount: amountPaise,
        description: purpose.slice(0, 200),
        close_by: closeBy,
        notes: {
          donor_name: donorName,
          donor_email: donorEmail,
          purpose,
        },
      }),
    });

    const qrData = await qrRes.json();

    // If Razorpay QR Codes feature is not enabled on this Razorpay account, return genuine unavailable status
    if (!qrRes.ok || !qrData?.id || !qrData?.image_url) {
      return sendJson(res, 200, {
        qr_available: false,
        message:
          qrData?.error?.description ||
          'Official Razorpay UPI QR Code API is not enabled for this Razorpay account. Use the "Proceed to Donate" button above to pay via Razorpay UPI Checkout.',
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
        donation_type: 'UPI QR',
        purpose,
        payment_reference: qrData.id,
        razorpay_qr_id: qrData.id,
        transaction_id: '',
        payment_status: 'pending',
        payment_method: 'upi_qr',
        donation_date: new Date().toISOString().slice(0, 10),
        created_by: userId,
      })
      .select('id')
      .single();

    if (dbError) {
      return sendJson(res, 500, { error: dbError.message || 'Failed to store pending QR record.' });
    }

    return sendJson(res, 200, {
      qr_available: true,
      qr_id: qrData.id,
      image_url: qrData.image_url,
      upi_id: qrData.vpa || qrData.qr_data?.vpa || null,
      close_by: qrData.close_by || closeBy,
      donation_id: donation.id,
      amount,
    });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Unexpected error creating Razorpay QR.' });
  }
}
