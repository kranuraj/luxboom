export function DiamondMark({ size = 12, color = "var(--purple)" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M6 0.6 11.4 6 6 11.4 0.6 6Z" fill={color} />
    </svg>
  );
}

/** RS tab mark: a solid star. */
export function StarMark({ size = 12, color = "#2563eb" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M6 0.5 7.6 4 11.4 4.4 8.6 7 9.4 10.8 6 8.9 2.6 10.8 3.4 7 0.6 4.4 4.4 4Z" fill={color} />
    </svg>
  );
}

/** RT (retest) tab mark: a solid upward triangle (a bounce). */
export function RetestMark({ size = 12, color = "#0d9488" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M6 1.2 11.2 10.4H0.8Z" fill={color} />
    </svg>
  );
}

/** Themes tab mark: a solid hexagon. */
export function HexMark({ size = 12, color = "#d9730d" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M6 0.6 10.7 3.3V8.7L6 11.4 1.3 8.7V3.3Z" fill={color} />
    </svg>
  );
}

/** The LuxBoom logo: a dot holding a diamond, in ink (black in light, white in dark). */
export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="30" fill="var(--ink)" />
      <path d="M32 15 49 32 32 49 15 32Z" fill="var(--bg)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <>
      <LogoMark size={24} />
      <span>LuxBoom</span>
    </>
  );
}
