'use client';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

/**
 * QR target: the student web app's join page on this site (/student/join?code=123456), so a phone
 * camera opens it in the browser. The native app's own scanner reads the code from any such link.
 */
export function joinLink(code: string) {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return `${origin}/student/join?code=${code}`;
}

export function QrCode({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111216', light: '#FDFCF9' },
    })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(null));
    return () => {
      alive = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={label}
      className={`aspect-square bg-surface [&>svg]:h-full [&>svg]:w-full ${className ?? ''}`}
      // SVG markup generated locally by the qrcode library from a 6-digit code.
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
