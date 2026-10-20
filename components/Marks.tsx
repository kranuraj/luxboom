export function DiamondMark({ size = 12, color = "var(--purple)" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M6 0.6 11.4 6 6 11.4 0.6 6Z" fill={color} />
    </svg>
  );
}

/** The LuxBoom logo: a green dot holding a purple diamond. */
export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="30" fill="#227728" />
      <path d="M32 13 51 32 32 51 13 32Z" fill="#fff" />
      <path d="M32 17 47 32 32 47 17 32Z" fill="#9C27B0" />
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
