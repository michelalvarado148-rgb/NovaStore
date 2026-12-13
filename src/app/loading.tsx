export default function Loading() {
  return (
    <div className="ns-loader" role="status" aria-live="polite" aria-label="Cargando NEXUS MARKET">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/nexus-mark-192.png"
        alt="NEXUS MARKET"
        width={84}
        height={84}
        className="ns-loader-logo"
      />
      <p className="ns-loader-text">Cargando NEXUS MARKET</p>
      <div className="ns-loader-bar" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}
