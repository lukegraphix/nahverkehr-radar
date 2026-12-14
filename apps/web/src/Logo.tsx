import { useId } from "react";

/** App-Logo „Radar-Netz“ (D1): Netzplan-Grund, Linienring, Radarstrahl, S-Bahn und Bus als Treffer (docs/design/logos/runde3). */
export function Logo({ groesse = 32, titel = "Nahverkehr-Radar" }: { groesse?: number; titel?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={groesse} height={groesse} viewBox="0 0 64 64" role="img" aria-label={titel} className="logo">
<defs><linearGradient id={`${id}G`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#111827"/><stop offset="1" stopColor="#1f2937"/></linearGradient><radialGradient id={`${id}ST`} cx="32" cy="32" r="26" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#60a5fa" stopOpacity=".55"/><stop offset="1" stopColor="#60a5fa" stopOpacity="0"/></radialGradient></defs><rect width="64" height="64" rx="15" fill={`url(#${id}G)`}/><circle cx="32" cy="32" r="12" fill="none" stroke="#60a5fa" strokeOpacity=".45" strokeWidth="1.8"/><path d="M32 32L32.00 6.00A26 26 0 0 1 51.92 15.29Z" fill={`url(#${id}ST)`}/><path d="M55.64 27.83A24 24 0 1 1 47.43 13.61" fill="none" stroke="#fb923c" strokeWidth="4.4" strokeLinecap="round"/><path d="M32 32L51.92 15.29" stroke="#fff" strokeWidth="2.6" strokeLinecap="round"/><circle cx="21.61" cy="26.0" r="6.4" fill="#fff"/><g transform="translate(15.61 20.00) scale(0.500)"><circle cx="12" cy="12" r="10" fill="#16a34a"/><path d="M15.4 8.1c-.8-1-2.1-1.6-3.6-1.6-2.1 0-3.6 1.2-3.6 2.9 0 3.6 6.4 2.3 6.4 4.8 0 .9-.9 1.5-2.3 1.5-1.3 0-2.4-.5-3.1-1.4l-1.4 1.3c1 1.2 2.6 1.9 4.5 1.9 2.5 0 4.2-1.3 4.2-3.3 0-3.9-6.4-2.6-6.4-4.9 0-.7.7-1.2 1.8-1.2 1 0 1.8.4 2.4 1.1z" fill="#fff"/></g><circle cx="36.17" cy="55.64" r="6.4" fill="#9333ea" stroke="#111827" strokeWidth="2"/><g transform="translate(31.21 50.68) scale(0.413)"><rect x="4" y="2.5" width="16" height="15.5" rx="3" fill="#fff"/><rect x="6" y="5" width="12" height="6.4" rx="1.1" fill="#9333ea"/>
<circle cx="8.2" cy="14.6" r="1.3" fill="#9333ea"/><circle cx="15.8" cy="14.6" r="1.3" fill="#9333ea"/><rect x="6" y="17.5" width="3.2" height="3.8" rx="1.1" fill="#fff"/><rect x="14.8" y="17.5" width="3.2" height="3.8" rx="1.1" fill="#fff"/></g><circle cx="32" cy="32" r="3.6" fill="#fff"/>
    </svg>
  );
}
