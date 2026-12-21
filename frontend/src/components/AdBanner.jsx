export default function AdBanner({ slot = 'ad-slot', className = '' }) {
  return (
    <div className={`w-full bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4 text-center ${className}`} aria-label="Advertisement">
      <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-2">Advertisement</p>
      <div className="min-h-[90px] flex items-center justify-center text-slate-400 text-sm">
        {/* Google AdSense slot placeholder. Replace data-ad-client/data-ad-slot with your real AdSense values. */}
        <ins className="adsbygoogle block w-full" style={{ display: 'block', minHeight: 90 }}
          data-ad-client="ca-pub-XXXXXXXXXXXXXXXX" data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
        <span className="pointer-events-none">Google Ad Space</span>
      </div>
    </div>
  );
}
