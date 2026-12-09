import { findService } from '../lib/streamLinks';

/**
 * Logo for a streaming link, always a full tile: the official brand mark (Simple Icons, bundled with
 * the app) in the brand colour when known, otherwise the first letter of the name.
 */
export function ServiceLogo({ url, label, className = 'size-5' }: { url: string; label: string; className?: string }) {
  const service = findService(url, label);
  const base = `inline-grid shrink-0 place-items-center overflow-hidden ${className}`;

  if (service?.icon) {
    return (
      <span className={base} style={{ backgroundColor: `#${service.icon.hex}` }} aria-hidden>
        <svg viewBox="0 0 24 24" fill="#fff" className="size-[62%]">
          <path d={service.icon.path} />
        </svg>
      </span>
    );
  }
  return (
    <span className={`${base} bg-base-300 text-[0.6rem] font-bold text-base-content/70`} aria-hidden>
      {(service?.name ?? label).trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
