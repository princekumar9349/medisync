'use client';

import React, { useEffect, useState } from 'react';
import { FileText, ImageOff } from 'lucide-react';
import { API_BASE, getToken } from '@/lib/api';

/**
 * A saved prescription photo. The photo is private, so it is fetched with the
 * user's sign-in token and shown from a temporary local address.
 */
export function ScanImage({
  id,
  alt = 'Prescription photo',
  className = '',
}: {
  id: string;
  alt?: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [isPdf, setIsPdf] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    const token = getToken();
    fetch(`${API_BASE}/scan/images/${encodeURIComponent(id)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setIsPdf(blob.type === 'application/pdf');
        setSrc(url);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  if (failed) {
    return (
      <div className={`flex min-h-32 flex-col items-center justify-center gap-1 rounded-2xl bg-slate-100 text-xs text-slate-500 ${className}`}>
        <ImageOff className="h-5 w-5" />
        Photo not available
      </div>
    );
  }
  if (!src) {
    return <div className={`min-h-32 animate-pulse rounded-2xl bg-slate-100 ${className}`} aria-label="Loading photo" />;
  }
  if (isPdf) {
    return (
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        className={`flex min-h-32 flex-col items-center justify-center gap-1 rounded-2xl bg-slate-100 text-xs font-semibold text-teal-700 ${className}`}
      >
        <FileText className="h-6 w-6" />
        Open PDF
      </a>
    );
  }
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" title="Open full size">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className={`w-full rounded-2xl border border-slate-200 bg-slate-950/5 object-contain ${className}`} />
    </a>
  );
}
