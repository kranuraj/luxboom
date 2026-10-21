/**
 * Login backdrop: layered green hills, rising candles and an upward line that climbs from a
 * green dot to a purple diamond, the screener's two signals. Pure SVG, so it's instant and crisp.
 */
export function GrowthArt() {
  const candles = [
    [760, 70],
    [812, 96],
    [864, 84],
    [916, 124],
    [968, 112],
    [1020, 150],
    [1072, 142],
    [1124, 186],
    [1176, 176],
    [1228, 214],
    [1280, 206],
    [1332, 246],
    [1384, 262],
  ];
  return (
    <svg className="login-art-svg" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ga-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#227728" stopOpacity="0.16" />
          <stop offset="1" stopColor="#227728" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ga-candle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#81c784" stopOpacity="0.55" />
          <stop offset="1" stopColor="#81c784" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id="ga-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a5d6a7" />
          <stop offset="1" stopColor="#8fcb92" />
        </linearGradient>
      </defs>

      {/* Far hills */}
      <path d="M0 300C240 250 420 282 640 262C860 242 1080 200 1440 210V420H0Z" fill="#ebf6ec" />

      {/* Rising candles, half hidden behind the hills */}
      {candles.map(([x, h]) => (
        <rect key={x} x={x} y={372 - h} width="22" height={h} rx="5" fill="url(#ga-candle)" />
      ))}

      {/* Middle hills */}
      <path d="M0 345C200 310 380 332 560 322C760 310 940 292 1120 302C1260 310 1360 292 1440 286V420H0Z" fill="#d6edd7" />

      {/* Growth line and its soft shadow */}
      <path d="M0 336C300 326 430 268 620 256S980 176 1180 124S1380 82 1440 72V420H0Z" fill="url(#ga-area)" />
      <path d="M0 336C300 326 430 268 620 256S980 176 1180 124S1380 82 1440 72" fill="none" stroke="#227728" strokeWidth="3" strokeLinecap="round" />

      {/* Green dot, then the purple diamond breakout */}
      <circle cx="620" cy="256" r="11" fill="#fff" />
      <circle cx="620" cy="256" r="7" fill="#227728" />
      <path d="M1180 106 1198 124 1180 142 1162 124Z" fill="#fff" />
      <path d="M1180 111 1193 124 1180 137 1167 124Z" fill="#9c27b0" />

      {/* Front hills */}
      <path d="M0 386C220 360 420 372 640 366C880 360 1060 340 1260 350C1360 355 1410 348 1440 344V420H0Z" fill="url(#ga-front)" />
      <path d="M0 410C300 396 700 404 1000 398C1200 394 1360 392 1440 390V420H0Z" fill="#81c784" />
    </svg>
  );
}
