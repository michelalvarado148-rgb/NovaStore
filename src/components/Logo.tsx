import { BRAND } from '@/lib/brand';

/**
 * Marca NEXUS MARKET: emblema de la corona + wordmark.
 *
 * «NEXUS» en plateado metálico y «MARKET» en morado neón, siguiendo la paleta
 * del logo oficial (negro, morado neón y plateado).
 */
export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="ns-brand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND.mark}
        alt={BRAND.name}
        width={40}
        height={40}
        className="ns-brand-mark"
      />
      {!compact && (
        <span className="ns-brand-text">
          <span className="ns-brand-name">
            <span className="ns-brand-silver">NEXUS</span>
            <span className="ns-brand-accent">MARKET</span>
          </span>
          <span className="ns-brand-sub">Tienda digital</span>
        </span>
      )}
    </span>
  );
}
