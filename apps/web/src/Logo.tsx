import { useId } from "react";

/** App-Logo „Ringlinien“: Radarringe als Nahverkehrslinien mit Haltestellen, Strahl, Standort in der Mitte (docs/design). */
export function Logo({ groesse = 32, titel = "Nahverkehr-Radar" }: { groesse?: number; titel?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={groesse} height={groesse} viewBox="0 0 64 64" role="img" aria-label={titel} className="logo">

<defs><linearGradient id={`${id}hg`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1e3a8a"/><stop offset="1" stopColor="#0b1437"/></linearGradient>
<radialGradient id={`${id}st`} cx="32" cy="33" r="27" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#93c5fd" stopOpacity=".55"/><stop offset="1" stopColor="#93c5fd" stopOpacity="0"/></radialGradient></defs>
<rect width="64" height="64" rx="15" fill={`url(#${id}hg)`}/>
<path d="M32 33L38.99 6.92A27 27 0 0 1 55.84 20.32Z" fill={`url(#${id}st)`}/>
<g fill="none" strokeLinecap="round" strokeWidth="3.6">
<path d="M29.26 40.52A8 8 0 1 1 39.52 35.74" stroke="#22c55e"/>
<path d="M46.94 34.31A15 15 0 1 1 26.87 18.90" stroke="#fb923c"/>
<path d="M39.52 53.67A22 22 0 1 1 46.14 16.15" stroke="#c084fc"/>
<path d="M51.05 22.00A22 22 0 0 1 48.85 47.14" stroke="#fb7185"/>
</g>
<circle cx="39.52" cy="35.74" r="2.2" fill="#fff"/><circle cx="46.94" cy="34.31" r="2.2" fill="#fff"/><circle cx="20.51" cy="42.64" r="2.2" fill="#fff"/><circle cx="46.14" cy="16.15" r="2.2" fill="#fff"/><circle cx="10.00" cy="33.00" r="2.2" fill="#fff"/><circle cx="53.92" cy="34.92" r="2.2" fill="#fff"/>
<path d="M32 33L54.96 20.79" stroke="#fff" strokeWidth="2.6" strokeLinecap="round"/>
<circle cx="32" cy="33" r="4.2" fill="#fff"/><circle cx="32" cy="33" r="2" fill="#2563eb"/>
    </svg>
  );
}
