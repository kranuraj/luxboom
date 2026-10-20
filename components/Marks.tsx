export function DiamondMark({ size = 12, color = "var(--purple)" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M6 0.6 11.4 6 6 11.4 0.6 6Z" fill={color} />
    </svg>
  );
}

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <>
      <DiamondMark size={14} color={light ? "var(--amber)" : "var(--ink)"} />
      <span>LuxBoom</span>
    </>
  );
}
