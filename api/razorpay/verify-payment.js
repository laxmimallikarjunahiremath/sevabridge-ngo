import {
  createSupabaseAdmin,
  getServerConfig,
  markDonationFailed,
  markDonationSuccess,
  razorpayAuthHeader,
  readJsonBody,
  sendJson,
  verifyHmacSha256,
} from './_utils.js';

async function checkRazorpayQrOrOrderStatus(supabaseAdmin, donationId) {
  const { data: donation, error } = await supabaseAdmin
    .from('donations')
    .select('id, payment_status, razorpay_order_id, razorpay_qr_id, razorpay_payment_id, transaction_id')
    .eq('id', donationId)
    .maybeSingle();

  if (error || !donation) {
    return { found: false };
  }

  if (donation.payment_status !== 'pending') {
    return { found: true, status: donation.payment_status, donation };
  }

  const config = getServerConfig();
  if (!config.hasRazorpayKeys) {
    return { found: true, status: 'pending', donation };
  }

  // Poll Razorpay QR payments or Order payments directly on server
  if (donation.razorpay_qr_id) {
    const rzpRes = await fetch(
      `https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(
        donation.razorpay_qr_id
      )}/payments`,
      { headers: { Authorization: razorpayAuthHeader() } }
    );
    const listData = await rzpRes.json();
    const items = Array.isArray(listData?.items) ? listData.items : [];
    const captured = items.find((p) => p.status === 'captured');
    const failed = items.find((p) => p.status === 'failed');

    if (captured) {
      await markDonationSuccess(supabaseAdmin, {
        donationId: donation.id,
        qrId: donation.razorpay_qr_id,
        paymentId: captured.id,
        method: captured.method || 'upi',
      });
      return { found: true, status: 'success', payment_id: captured.id };
    }
    if (failed) {
      await markDonationFailed(supabaseAdmin, {
        donationId: donation.id,
        paymentId: failed.id,
        reason: failed.error_description || 'QR payment failed.',
      });
      return { found: true, status: 'failed' };
    }
  } else if (donation.razorpay_order_id) {
    const rzpRes = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(
        donation.razorpay_order_id
      )}/payments`,
      { headers: { Authorization: razorpayAuthHeader() } }
    );
    const listData = await rzpRes.json();
    const items = Array.isArray(listData?.items) ? listData.items : [];
    const captured = items.find((p) => p.status === 'captured');
    if (captured) {
      await markDonationSuccess(supabaseAdmin, {
        donationId: donation.id,
        orderId: donation.razorpay_order_id,
        paymentId: captured.id,
        method: captured.method || 'upi',
      });
      return { found: true, status: 'success', payment_id: captured.id };
    }
  }

  return { found: true, status: 'pending', donation };
}

export default async function handler(req, res) {
  try {
    const config = getServerConfig();

    // Safe non-secret status check (works even before service_role/Razorpay keys are set)
    if (req.method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      if (url.searchParams.get('mode') === 'status') {
        const isLiveKey = config.razorpayKeyId.startsWith('rzp_live_');
        return sendJson(res, 200, {
          razorpay_configured: config.hasRazorpayKeys,
          supabase_admin_configured: config.hasSupabaseAdmin,
          webhook_configured: Boolean(config.razorpayWebhookSecret),
          mode: isLiveKey ? 'live' : 'test',
        });
      }
    }

    if (!config.hasSupabaseAdmin) {
      return sendJson(res, 503, {
        error: 'SUPABASE_SERVICE_ROLE_KEY is missing in server environment variables.',
      });
    }

    const supabaseAdmin = createSupabaseAdmin();

    // GET: Server-side payment status poll (for QR or pending page)
    if (req.method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      const donationId = url.searchParams.get('donation_id');
      if (!donationId) {
        return sendJson(res, 400, { error: 'donation_id is required' });
      }
      const statusResult = await checkRazorpayQrOrOrderStatus(supabaseAdmin, donationId);
      if (!statusResult.found) {
        return sendJson(res, 404, { error: 'Donation record not found' });
      }
      return sendJson(res, 200, statusResult);
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    if (!config.hasRazorpayKeys) {
      return sendJson(res, 503, { error: 'Razorpay server keys are not configured.' });
    }

    const body = await readJsonBody(req);
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      donation_id,
    } = body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return sendJson(res, 400, { error: 'Missing Razorpay verification parameters.' });
    }

    // 1. Verify HMAC-SHA256 signature using secret key on server
    const isValidSig = verifyHmacSha256(
      `${razorpay_order_id}|${razorpay_payment_id}`,
      razorpay_signature,
      config.razorpayKeySecret
    );

    if (!isValidSig) {
      return sendJson(res, 400, {
        verified: false,
        status: 'failed',
        error: 'Invalid Razorpay payment signature.',
      });
    }

    // 2. Fetch payment directly from Razorpay API to never trust client payload alone
    const rzpPayRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`,
      { headers: { Authorization: razorpayAuthHeader() } }
    );
    const rzpPayment = await rzpPayRes.json();

    if (!rzpPayRes.ok || !rzpPayment?.id) {
      return sendJson(res, 502, {
        verified: false,
        error: 'Unable to confirm payment status with Razorpay server.',
      });
    }

    if (rzpPayment.order_id && rzpPayment.order_id !== razorpay_order_id) {
      return sendJson(res, 400, {
        verified: false,
        error: 'Payment order ID mismatch.',
      });
    }

    if (rzpPayment.status === 'captured') {
      const result = await markDonationSuccess(supabaseAdmin, {
        donationId: donation_id,
        orderId: razorpay_order_id,
        paymentId: rzpPayment.id,
        method: rzpPayment.method || 'upi',
      });

      return sendJson(res, 200, {
        verified: true,
        status: 'success',
        donation_id: result.donationId || donation_id,
        transaction_id: rzpPayment.id,
        alreadyProcessed: Boolean(result.alreadyProcessed),
      });
    }

    if (rzpPayment.status === 'failed') {
      await markDonationFailed(supabaseAdmin, {
        donationId: donation_id,
        orderId: razorpay_order_id,
        paymentId: rzpPayment.id,
        reason: rzpPayment.error_description || 'Payment failed at gateway.',
      });
      return sendJson(res, 200, {
        verified: false,
        status: 'failed',
        donation_id,
      });
    }

    // Authorized / created but not yet captured -> keep pending (webhook will finalize)
    return sendJson(res, 200, {
      verified: true,
      status: 'pending',
      donation_id,
    });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Payment verification error.' });
  }
}
