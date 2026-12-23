import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  ExternalLink,
  FlaskConical,
  Info,
  QrCode,
  Smartphone,
} from 'lucide-react';

export default function UpiQrScannerCard({
  paymentSettings,
  amount = '',
  purpose = '',
  compact = false,
  allowDemoPreview = true,
}) {
  const [copied, setCopied] = useState(false);

  const upiId = (
    paymentSettings?.upi_id ||
    import.meta.env.VITE_NGO_UPI_ID ||
    ''
  ).trim();
  const payeeName = (paymentSettings?.payee_name || 'SevaBridge NGO').trim();

  const numericAmount = Number(amount);
  const hasValidAmount = !Number.isNaN(numericAmount) && numericAmount > 0;

  const buildLiveUpiUri = () => {
    if (!upiId) return '';
    const params = new URLSearchParams({
      pa: upiId,
      pn: payeeName,
      cu: 'INR',
    });
    if (hasValidAmount) {
      params.set('am', numericAmount.toFixed(2));
    }
    if (purpose?.trim()) {
      params.set('tn', purpose.trim().slice(0, 60));
    }
    return `upi://pay?${params.toString()}`;
  };

  // Demo preview payload contains NO fake UPI ID or payment URI
  const demoPreviewPayload = JSON.stringify({
    mode: 'TEST_MODE_DEMO_PREVIEW',
    organization: payeeName,
    amount_inr: hasValidAmount ? numericAmount : 'ANY',
    note: 'Demo QR Preview only. Real UPI payments require a valid registered UPI ID.',
  });

  const isLiveUpi = Boolean(upiId);
  const upiUri = buildLiveUpiUri();

  const handleCopyUpi = async () => {
    if (!upiId) return;
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be blocked in non-HTTPS contexts
    }
  };

  if (!isLiveUpi && !allowDemoPreview) {
    return (
      <div className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
        <div className="flex items-center gap-2 font-bold">
          <QrCode className="h-4 w-4 text-amber-600" />
          Direct UPI ID Not Configured (Test Mode Active)
        </div>
        <p className="mt-1.5 leading-relaxed">
          Real UPI QR payments require a valid registered UPI ID configured in{' '}
          <strong>Admin Dashboard &rarr; Settings</strong>. For Test Mode payments, use{' '}
          <strong>Razorpay Test Checkout</strong> instead.
        </p>
      </div>
    );
  }

  // Demo QR Preview (when no real UPI ID is configured yet — zero fake UPI IDs)
  if (!isLiveUpi) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-slate-50 p-4 sm:p-5">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="flex shrink-0 flex-col items-center rounded-2xl border border-amber-200 bg-white p-3 shadow-sm">
            <QRCodeSVG
              value={demoPreviewPayload}
              size={compact ? 140 : 164}
              level="M"
              includeMargin
            />
            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700">
              <FlaskConical className="h-3 w-3" />
              Demo QR Preview
            </span>
          </div>

          <div className="min-w-0 flex-1 text-center sm:text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-100/80 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              <FlaskConical className="h-3 w-3" />
              Test Mode &bull; Demo Preview Only
            </span>

            <h3 className="mt-2 text-sm font-bold text-slate-900">
              {payeeName} — Direct UPI QR Preview
              {hasValidAmount && (
                <span className="ml-2 text-ngo-700 tabular-nums">
                  (₹{numericAmount.toLocaleString('en-IN')})
                </span>
              )}
            </h3>

            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              No registered UPI ID is saved yet, so no fake UPI ID is generated. This sample QR
              demonstrates the scanner layout for your project presentation.
            </p>

            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-white p-2.5 text-left text-[11px] leading-relaxed text-amber-900">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                <strong>Real UPI payments require a valid registered UPI ID.</strong> Use{' '}
                <strong>Razorpay Test Checkout</strong> for simulated Test Mode transactions, or
                save an official UPI ID in Admin Settings to activate live scanning.
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Live Direct UPI QR (only rendered when a real UPI ID is saved)
  return (
    <div className="rounded-2xl border border-ngo-200 bg-gradient-to-br from-ngo-50/70 via-white to-ngo-50/40 p-4 sm:p-5">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {/* Scannable QR Code */}
        <div className="flex shrink-0 flex-col items-center rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <QRCodeSVG
            value={upiUri}
            size={compact ? 148 : 172}
            level="M"
            includeMargin
          />
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-ngo-700">
            Direct UPI QR
          </span>
        </div>

        {/* Details & Instructions */}
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-ngo-100 px-2.5 py-0.5 text-[11px] font-semibold text-ngo-800">
            <Smartphone className="h-3 w-3" />
            Direct UPI &bull; GPay &bull; PhonePe &bull; Paytm
          </div>

          <h3 className="mt-2 text-sm font-bold text-slate-900">
            Pay to {payeeName}
            {hasValidAmount && (
              <span className="ml-2 text-ngo-700 tabular-nums">
                (₹{numericAmount.toLocaleString('en-IN')})
              </span>
            )}
          </h3>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <code className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800">
              {upiId}
            </code>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-ngo-300 hover:text-ngo-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-ngo-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy UPI
                </>
              )}
            </button>
          </div>

          <ol className="mt-3 space-y-1 text-left text-[11px] leading-relaxed text-slate-600">
            <li>1. Scan the QR code above with any UPI app.</li>
            <li>2. Complete the payment in your UPI app.</li>
            <li>3. Enter the 12-digit UTR / Transaction Reference &amp; submit.</li>
          </ol>

          <a
            href={upiUri}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-ngo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-ngo-700"
          >
            Open in UPI App
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
