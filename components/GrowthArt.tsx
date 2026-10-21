/**
 * Login backdrop: an abstract aurora of soft colour glows and flowing ribbons with fine
 * contour lines. Pure SVG, so it's instant and crisp at any size.
 */
export function GrowthArt() {
  // Fine contour lines riding over the ribbons, each a little higher and fainter.
  const contours = Array.from({ length: 7 }, (_, i) => {
    const y = 300 - i * 14;
    return `M-20 ${y + 40}C220 ${y - 10} 420 ${y + 50} 700 ${y + 6}S1180 ${y - 70} 1460 ${y - 30}`;
  });

  return (
    <svg className="login-art-svg" viewBox="0 0 1440 440" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <filter id="ga-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="46" />
        </filter>
        <linearGradient id="ga-ribbon-1" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d9f0dd" />
          <stop offset="0.5" stopColor="#b7e1c1" />
          <stop offset="1" stopColor="#e6d6f0" />
        </linearGradient>
        <linearGradient id="ga-ribbon-2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#a9dbb5" />
          <stop offset="0.55" stopColor="#7cc59a" />
          <stop offset="1" stopColor="#b9a3d6" />
        </linearGradient>
        <linearGradient id="ga-ribbon-3" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5fae7c" />
          <stop offset="0.5" stopColor="#2f8a52" />
          <stop offset="1" stopColor="#5b8f74" />
        </linearGradient>
        <linearGradient id="ga-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ga-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.3" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="0.75" stopColor="#ffffff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Aurora glows */}
      <g filter="url(#ga-blur)" opacity="0.85">
        <ellipse cx="260" cy="300" rx="300" ry="120" fill="#c8ead2" />
        <ellipse cx="780" cy="250" rx="340" ry="120" fill="#bfe3c9" />
        <ellipse cx="1220" cy="230" rx="300" ry="130" fill="#e3cdef" />
        <ellipse cx="1000" cy="340" rx="260" ry="90" fill="#9fd4ae" />
      </g>

      {/* Ribbons, back to front */}
      <path d="M0 250C240 196 430 262 700 222S1160 120 1440 150V440H0Z" fill="url(#ga-ribbon-1)" opacity="0.9" />
      <path d="M0 250C240 196 430 262 700 222S1160 120 1440 150V440H0Z" fill="url(#ga-fade)" />
      <path d="M0 320C260 268 470 340 760 300S1210 214 1440 240V440H0Z" fill="url(#ga-ribbon-2)" opacity="0.85" />

      {/* Fine contours */}
      <g fill="none" stroke="url(#ga-line)" strokeWidth="1.2">
        {contours.map((d, i) => (
          <path key={i} d={d} opacity={1 - i * 0.12} />
        ))}
      </g>

      <path d="M0 380C300 340 520 396 820 366S1250 314 1440 330V440H0Z" fill="url(#ga-ribbon-3)" opacity="0.9" />
      <path d="M0 380C300 340 520 396 820 366S1250 314 1440 330" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.5" />
      <path d="M0 418C340 398 700 424 1040 406S1340 396 1440 398V440H0Z" fill="#256b42" opacity="0.92" />

      {/* A few points of light */}
      <g fill="#ffffff">
        <circle cx="318" cy="214" r="2.4" opacity="0.9" />
        <circle cx="642" cy="168" r="1.8" opacity="0.7" />
        <circle cx="1086" cy="132" r="2.6" opacity="0.85" />
        <circle cx="1302" cy="196" r="1.6" opacity="0.6" />
        <circle cx="884" cy="210" r="1.4" opacity="0.6" />
      </g>
    </svg>
  );
}
