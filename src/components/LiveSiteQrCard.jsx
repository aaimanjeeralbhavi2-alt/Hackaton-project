import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';

export default function LiveSiteQrCard() {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const siteUrl = typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    if (!siteUrl) return;
    let cancelled = false;
    QRCode.toDataURL(siteUrl, {
      width: 148,
      margin: 1,
      color: { dark: '#070B19', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [siteUrl]);

  if (!siteUrl) return null;

  return (
    <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-700/70 flex items-center gap-4">
      {qrDataUrl ? (
        <img
          src={qrDataUrl}
          alt={`QR code for ${siteUrl}`}
          className="w-24 h-24 rounded-xl bg-white p-1 shrink-0"
        />
      ) : (
        <div className="w-24 h-24 rounded-xl bg-slate-800 flex items-center justify-center shrink-0">
          <QrCode className="w-8 h-8 text-slate-400" />
        </div>
      )}
      <div className="min-w-0 space-y-1">
        <div className="text-xs font-semibold text-blue-300 flex items-center gap-1.5">
          <QrCode className="w-3.5 h-3.5 shrink-0" />
          Open on Your Phone
        </div>
        <p className="text-[11px] text-slate-400 leading-snug">
          Scan to open this live SAFEguard site on mobile or another browser.
        </p>
        <a
          href={siteUrl}
          className="block text-[11px] font-mono text-slate-300 underline truncate min-h-0"
        >
          {siteUrl}
        </a>
      </div>
    </div>
  );
}
