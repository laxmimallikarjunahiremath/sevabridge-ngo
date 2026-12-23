import {
  createSupabaseAdmin,
  getServerConfig,
  markDonationFailed,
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
    if (!config.hasSupabaseAdmin) {
      return sendJson(res, 503, { error: 'Supabase server configuration missing.' });
    }

    const body = await readJsonBody(req);
    const { donation_id, razorpay_order_id, razorpay_payment_id, error_description } = body;

    let verifiedReason = error_description || 'Payment failed or cancelled.';
    let confirmedFailed = true;

    // If payment_id and Razorpay keys exist, cross-check status on Razorpay server
    if (razorpay_payment_id && config.hasRazorpayKeys) {
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`,
        { headers: { Authorization: razorpayAuthHeader() } }
      );
      if (rzpRes.ok) {
        const pay = await rzpRes.json();
        if (pay.status === 'captured') {
          confirmedFailed = false;
        } else if (pay.error_description) {
          verifiedReason = pay.error_description;
        }
      }
    }

    if (!confirmedFailed) {
      return sendJson(res, 200, { status: 'success', donation_id });
    }

    const supabaseAdmin = createSupabaseAdmin();
    const result = await markDonationFailed(supabaseAdmin, {
      donationId: donation_id,
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      reason: verifiedReason,
    });

    return sendJson(res, 200, {
      status: result.alreadySucceeded ? 'success' : 'failed',
      donation_id: result.donationId || donation_id,
    });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Unable to record failed payment.' });
  }
}
