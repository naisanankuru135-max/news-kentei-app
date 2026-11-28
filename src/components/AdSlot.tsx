import React, { useEffect, useRef } from 'react';

export type AdPlacement = 'explanation' | 'summary' | 'overview' | 'reference';

const SLOT_ENV_MAP: Record<AdPlacement, string | undefined> = {
  explanation: import.meta.env.VITE_ADSENSE_SLOT_EXPLANATION,
  summary: import.meta.env.VITE_ADSENSE_SLOT_SUMMARY,
  overview: import.meta.env.VITE_ADSENSE_SLOT_OVERVIEW,
  reference: import.meta.env.VITE_ADSENSE_SLOT_REFERENCE,
};

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export const AdSlot: React.FC<{ placement: AdPlacement; className?: string }> = ({
  placement,
  className = '',
}) => {
  const client = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;
  const slotId = SLOT_ENV_MAP[placement];
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!client || !slotId || pushedRef.current) return;
    const scriptId = 'adsense-sdk-script';
    if (!document.getElementById(scriptId)) {
      const s = document.createElement('script');
      s.id = scriptId;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      document.head.appendChild(s);
    }
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // AdSense script not yet ready
    }
  }, [client, slotId]);

  // 環境変数未設定時はプレースホルダや余白を出さず非表示にする
  if (!client || !slotId) return null;

  const minHeightClass = placement === 'summary' ? 'min-h-[250px]' : 'min-h-[100px]';

  return (
    <aside
      aria-label="広告"
      className={`no-print border border-[var(--border)] bg-[var(--surface-alt)]/50 rounded-[4px] p-3 ${minHeightClass} flex flex-col justify-center ${className}`}
    >
      <div className="text-[10px] tracking-wider text-[var(--dim)] mb-1">スポンサーリンク</div>
      <ins
        className="adsbygoogle block w-full"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
};
