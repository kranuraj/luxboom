/**
 * Login backdrop: soft green waves flowing into lavender, with fine contour lines and a few
 * floating circles. Pure SVG, so it's instant and crisp at any size.
 */
export function GrowthArt() {
  return (
    <svg className="login-art-svg" viewBox="0 340 2000 410" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ga-back" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c8efd9" />
          <stop offset="0.45" stopColor="#e3f6ec" />
          <stop offset="0.75" stopColor="#f3f1fd" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ebe6fc" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ga-mid" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7fdcab" />
          <stop offset="0.35" stopColor="#a8e6c8" />
          <stop offset="0.6" stopColor="#c9dcf3" />
          <stop offset="1" stopColor="#d9d0fa" />
        </linearGradient>
        <linearGradient id="ga-front" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2f9e68" />
          <stop offset="0.22" stopColor="#5fcf96" />
          <stop offset="0.42" stopColor="#a5e3cc" />
          <stop offset="0.62" stopColor="#b9c9f2" />
          <stop offset="1" stopColor="#b8a6f6" />
        </linearGradient>
        <linearGradient id="ga-right" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#efeafd" stopOpacity="0" />
          <stop offset="0.45" stopColor="#e4dcfc" />
          <stop offset="1" stopColor="#cbbdf8" />
        </linearGradient>
        <linearGradient id="ga-band" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d6e6f6" stopOpacity="0" />
          <stop offset="0.3" stopColor="#cfd6f7" />
          <stop offset="1" stopColor="#bfaef7" />
        </linearGradient>
        <radialGradient id="ga-orb" cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#cdbffc" />
          <stop offset="1" stopColor="#b3a0f7" />
        </radialGradient>
      </defs>

      {/* Back: the pale green wave that rises on the left and fades into lavender */}
      <path
        d="M0 402C150 396 230 448 300 515C350 562 410 566 500 534C620 492 740 512 880 572C960 606 1040 622 1120 628L2000 628V750H0Z"
        fill="url(#ga-back)"
      />

      {/* Right: the lavender swell */}
      <path d="M980 640C1260 690 1560 650 1730 545C1830 482 1910 432 2000 425V750H980Z" fill="url(#ga-right)" />

      {/* Middle green wave */}
      <path
        d="M0 506C130 496 240 538 360 606C450 656 520 650 620 610C760 556 900 574 1040 640C1180 704 1380 708 1560 676C1700 652 1860 640 2000 660V750H0Z"
        fill="url(#ga-mid)"
        opacity="0.92"
      />
      <path
        d="M0 506C130 496 240 538 360 606C450 656 520 650 620 610C760 556 900 574 1040 640C1180 704 1380 708 1560 676"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.7"
        strokeWidth="1.6"
      />

      {/* Bottom band crossing into purple */}
      <path d="M560 750C760 640 980 612 1220 664C1460 716 1720 700 2000 690V750Z" fill="url(#ga-band)" opacity="0.85" />

      {/* Front: deep green on the left, flowing into purple */}
      <path
        d="M0 581C80 584 150 626 230 676C300 718 380 722 480 694C640 650 800 640 960 672C1140 708 1340 740 1560 730C1720 722 1880 716 2000 722V750H0Z"
        fill="url(#ga-front)"
      />
      <path d="M0 581C80 584 150 626 230 676C300 718 380 722 480 694C640 650 800 640 960 672" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.4" />

      {/* Fine contour lines */}
      <path d="M560 744C760 640 980 604 1220 650C1430 690 1600 648 1720 600" fill="none" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1.4" />
      <path d="M980 660C1180 690 1380 610 1600 556C1760 524 1880 610 2000 672" fill="none" stroke="#a99cf0" strokeOpacity="0.75" strokeWidth="1.6" />
      <path d="M760 740C980 690 1240 650 1440 600C1580 566 1700 560 1800 572C1880 582 1950 604 2000 626" fill="none" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.2" />

      {/* Floating circles */}
      <circle cx="315" cy="514" r="20" fill="#b6e8cf" />
      <circle cx="1610" cy="520" r="20" fill="#d6ccf8" />
      <circle cx="1730" cy="648" r="86" fill="url(#ga-orb)" opacity="0.85" />
      <circle cx="1730" cy="648" r="86" fill="none" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.6" />
    </svg>
  );
}
