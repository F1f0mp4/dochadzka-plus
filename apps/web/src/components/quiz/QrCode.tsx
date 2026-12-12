'use client';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

/** QR with the deep link the student app opens: dochadzka://join?code=123456. */
export function joinLink(code: string) {
  return `dochadzka://join?code=${code}`;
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
      color: { dark: '#12131A', light: '#FFFFFF' },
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
      className={`aspect-square bg-white [&>svg]:h-full [&>svg]:w-full ${className ?? ''}`}
      // SVG markup generated locally by the qrcode library from a 6-digit code.
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
