import { useId, type ReactNode } from "react";

// Each member gets one of ten happy abstract faces, picked steadily from their account id (members
// can't change it for now). Every face: a coloured shape on a black disc, drawn in a 100 × 100 box.

const INK = "#111";
const stroke = { fill: "none", stroke: INK, strokeWidth: 3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const dot = (cx: number, cy: number) => <circle cx={cx} cy={cy} r={2.6} fill={INK} />;
const smile = (cx: number, cy: number, w = 7) => <path d={`M${cx - w} ${cy} Q${cx} ${cy + w} ${cx + w} ${cy}`} {...stroke} />;
const happyEye = (cx: number, cy: number) => <path d={`M${cx - 4} ${cy + 1.5} Q${cx} ${cy - 3.5} ${cx + 4} ${cy + 1.5}`} {...stroke} />;

const FACES: ReactNode[] = [
  // Pink block, happy eyes.
  <g key="0">
    <path d="M30 18 H70 L92 100 H8 Z" fill="#FFA8B0" />
    {happyEye(41, 52)}
    {happyEye(59, 52)}
    {smile(50, 63, 6)}
  </g>,
  // Green rounded blob.
  <g key="1">
    <path d="M24 100 V44 C24 22 40 12 62 12 C84 12 100 20 100 30 V100 Z" fill="#4CBB6C" />
    {dot(52, 48)}
    {dot(72, 48)}
    {smile(62, 60, 7)}
  </g>,
  // Orange tilted square.
  <g key="2">
    <path d="M-6 30 L68 6 L92 82 L18 106 Z" fill="#FFA24C" />
    {happyEye(38, 50)}
    {happyEye(58, 44)}
    <path d="M40 64 Q52 72 62 58" {...stroke} />
  </g>,
  // Blue worm.
  <g key="3">
    <path d="M30 44 C14 40 12 18 30 16 C46 14 50 30 50 40 C50 56 76 50 82 62 C88 76 70 80 56 76 L100 76 V100 H0 V92 C10 76 36 64 30 44 Z" fill="#7FD8FF" />
    {dot(26, 28)}
    {dot(38, 28)}
    {smile(32, 36, 5)}
  </g>,
  // Blue spiky.
  <g key="4">
    <path d="M14 44 L30 40 L32 24 L46 32 L56 16 L64 30 L80 20 L80 36 L100 34 V100 H0 V70 L16 62 Z" fill="#3A8DFF" />
    {happyEye(46, 56)}
    {happyEye(64, 56)}
    {smile(55, 68, 7)}
  </g>,
  // Red flower.
  <g key="5">
    <path d="M34 22 C34 6 60 6 60 22 C76 16 90 34 74 44 C90 56 76 74 62 66 L66 100 H40 L44 68 C28 76 12 58 26 46 C10 36 20 16 34 22 Z" fill="#F4593E" />
    {dot(42, 42)}
    {dot(58, 42)}
    {smile(50, 52, 6)}
  </g>,
  // Pink scallop.
  <g key="6">
    <path d="M0 56 C0 44 14 42 18 50 C16 36 30 30 36 42 C38 28 52 26 54 40 C58 26 72 30 70 42 C78 32 92 38 86 52 C96 46 104 56 100 64 V100 H0 Z" fill="#FFA8B0" />
    {dot(40, 66)}
    {dot(60, 66)}
    <path d="M42 74 Q46 80 50 74 Q54 80 58 74" {...stroke} />
  </g>,
  // Yellow bottle.
  <g key="7">
    <path d="M40 10 H60 V30 C80 40 96 60 96 100 H4 C4 60 20 40 40 30 Z" fill="#FFD04F" />
    {happyEye(40, 62)}
    {happyEye(60, 62)}
    {smile(50, 72, 6)}
  </g>,
  // Purple ghost.
  <g key="8">
    <path d="M18 100 V46 C18 24 32 14 50 14 C68 14 82 24 82 46 V100 Z" fill="#B48CFF" />
    {dot(40, 46)}
    {dot(60, 46)}
    <ellipse cx={31} cy={56} rx={5} ry={3} fill="#FF8FB1" />
    <ellipse cx={69} cy={56} rx={5} ry={3} fill="#FF8FB1" />
    {smile(50, 56, 8)}
  </g>,
  // Mint cloud.
  <g key="9">
    <path d="M10 62 C0 50 12 32 26 38 C28 22 48 16 58 28 C70 18 92 28 86 46 C100 50 100 70 88 74 V100 H12 Z" fill="#5FE0B7" />
    {happyEye(40, 54)}
    {happyEye(62, 54)}
    {smile(51, 64, 8)}
  </g>,
];

export const AVATAR_COUNT = FACES.length;

function faceFor(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h % FACES.length;
}

/** `face` picks one directly (previews); otherwise it follows the account id. */
export function Avatar({ id, size = 36, face }: { name?: string | null; id: string; size?: number; face?: number }) {
  const clip = useId();
  return (
    <svg className="avatar" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ background: "none" }}>
      <defs>
        <clipPath id={clip}>
          <circle cx={50} cy={50} r={50} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width={100} height={100} fill={INK} />
        {/* No face until we know who it is (no "guest" face that then changes). */}
        {face !== undefined ? FACES[face] : id ? FACES[faceFor(id)] : null}
      </g>
    </svg>
  );
}
