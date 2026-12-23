import {
  createSupabaseAdmin,
  getServerConfig,
  markDonationFailed,
  markDonationSuccess,
  readRawBody,
  sendJson,
  verifyHmacSha256,
} from './_utils.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const serverConfig = getServerConfig();
    if (!serverConfig.razorpayWebhookSecret) {
      return sendJson(res, 503, { error: 'RAZORPAY_WEBHOOK_SECRET is not configured.' });
    }
    if (!serverConfig.hasSupabaseAdmin) {
      return sendJson(res, 503, { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.' });
    }

    const rawBody = await readRawBody(req);
    const signature = req.headers['x-razorpay-signature'];

    if (!verifyHmacSha256(rawBody, signature, serverConfig.razorpayWebhookSecret)) {
      return sendJson(res, 400, { error: 'Invalid webhook signature.' });
    }

    const event = JSON.parse(rawBody);
    const eventName = event?.event;
    const paymentEntity = event?.payload?.payment?.entity;
    const orderEntity = event?.payload?.order?.entity;
    const qrEntity = event?.payload?.qr_code?.entity;

    const supabaseAdmin = createSupabaseAdmin();

    if (eventName === 'payment.captured' || eventName === 'order.paid') {
      const paymentId = paymentEntity?.id;
      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const qrId = qrEntity?.id || paymentEntity?.notes?.qr_code_id;

      const outcome = await markDonationSuccess(supabaseAdmin, {
        orderId,
        qrId,
        paymentId,
        method: paymentEntity?.method || 'upi',
      });

      return sendJson(res, 200, {
        received: true,
        event: eventName,
        duplicate: Boolean(outcome.alreadyProcessed),
      });
    }

    if (eventName === 'qr_code.credited') {
      const paymentId = paymentEntity?.id;
      const qrId = qrEntity?.id;
      const outcome = await markDonationSuccess(supabaseAdmin, {
        qrId,
        paymentId,
        method: paymentEntity?.method || 'upi_qr',
      });

      return sendJson(res, 200, {
        received: true,
        event: eventName,
        duplicate: Boolean(outcome.alreadyProcessed),
      });
    }

    if (eventName === 'payment.failed') {
      await markDonationFailed(supabaseAdmin, {
        orderId: paymentEntity?.order_id,
        paymentId: paymentEntity?.id,
        reason: paymentEntity?.error_description || 'Payment failed at Razorpay.',
      });

      return sendJson(res, 200, { received: true, event: eventName });
    }

    return sendJson(res, 200, { received: true, ignored: eventName });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Webhook processing error.' });
  }
}
