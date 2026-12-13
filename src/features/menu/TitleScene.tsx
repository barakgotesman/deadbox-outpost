import { useMemo } from 'react';

/** One silhouette zombie in scene coordinates. */
interface Figure {
  x: number;
  y: number;
  scale: number;
  /** Arm raise: 0 = arms straight forward, 1 = raised. */
  lift: number;
}

/**
 * Deterministic pseudo-random sequence so the scene is the same on every load (no Math.random in render).
 * @param seed Start value.
 * @returns A function returning numbers in [0, 1).
 */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Builds a horde of figures between two depth lines; nearer figures are bigger and lower.
 * @param count How many.
 * @param seed Random seed.
 * @param y0 Far baseline y.
 * @param y1 Near baseline y.
 * @param s0 Scale at the far line.
 * @param s1 Scale at the near line.
 */
function horde(count: number, seed: number, y0: number, y1: number, s0: number, s1: number): Figure[] {
  const r = rng(seed);
  const list: Figure[] = [];
  for (let i = 0; i < count; i++) {
    const t = r();
    list.push({ x: -40 + r() * 1700, y: y0 + (y1 - y0) * t, scale: s0 + (s1 - s0) * t, lift: r() });
  }
  return list.sort((a, b) => a.y - b.y);
}

/**
 * Draws one boxy zombie as plain rectangles: box head, block torso, arms out in front, stiff legs.
 * @param props Figure and fill colour.
 */
function Zombie({ f, fill }: { f: Figure; fill: string }) {
  const armY = -62 - f.lift * 10;
  return (
    <g transform={`translate(${f.x} ${f.y}) scale(${f.scale})`} fill={fill}>
      <rect x={-9} y={-96} width={18} height={18} />
      <rect x={-12} y={-78} width={24} height={34} />
      <rect x={-12} y={-44} width={9} height={30} />
      <rect x={3} y={-44} width={9} height={30} />
      <rect x={-34} y={armY} width={24} height={7} />
      <rect x={10} y={armY + 2} width={24} height={7} />
    </g>
  );
}

/**
 * The title backdrop: a black outpost on a rocky rise and a boxy horde marching on it, against a
 * blood-orange sky. All shapes are drawn here (original art, no raster).
 */
export function TitleScene() {
  const far = useMemo(() => horde(46, 7, 640, 700, 0.55, 0.75), []);
  const mid = useMemo(() => horde(26, 21, 720, 800, 0.85, 1.1), []);
  const near = useMemo(() => horde(11, 5, 840, 940, 1.35, 1.9), []);
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#12060a" />
          <stop offset="0.45" stopColor="#7a1414" />
          <stop offset="0.8" stopColor="#e5481c" />
          <stop offset="1" stopColor="#ff9a2e" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)" />
      <rect x="0" y="0" width="1600" height="900" fill="#000" opacity="0.12" />
      {/* Low sun behind the outpost, blocky like everything else. */}
      <rect x="110" y="470" width="260" height="260" fill="#ffd23a" />
      <rect x="140" y="500" width="200" height="200" fill="#fff0a0" />

      {/* Distant stepped cliffs. */}
      <path d="M0 640 L0 560 L120 560 L120 520 L260 520 L260 580 L360 580 L360 640 Z" fill="#2a0b0b" />
      <path d="M1180 640 L1180 560 L1260 560 L1260 500 L1420 500 L1420 540 L1600 540 L1600 640 Z" fill="#2a0b0b" />

      <g fill="#3a1010" className="march">
        {far.map((f, i) => (
          <Zombie key={i} f={f} fill="#3a1010" />
        ))}
      </g>

      {/* The outpost sits to the right so the menu in the middle never covers it: wall, tower on stilts, a cabin with one lit window and a roof lamp. */}
      <g transform="translate(760 0)">
      <g fill="#050605">
        <rect x="300" y="560" width="520" height="90" />
        <rect x="300" y="540" width="40" height="20" />
        <rect x="380" y="540" width="40" height="20" />
        <rect x="460" y="540" width="40" height="20" />
        <rect x="540" y="540" width="40" height="20" />
        <rect x="620" y="540" width="40" height="20" />
        <rect x="700" y="540" width="40" height="20" />
        <rect x="780" y="540" width="40" height="20" />
        <rect x="560" y="330" width="16" height="230" />
        <rect x="660" y="330" width="16" height="230" />
        <rect x="560" y="420" width="116" height="10" />
        <rect x="536" y="270" width="164" height="70" />
        <rect x="524" y="256" width="188" height="20" />
        <rect x="608" y="226" width="20" height="32" />
      </g>
      <rect x="566" y="288" width="44" height="32" fill="#ffc61a" />
      <rect x="614" y="214" width="12" height="12" fill="#ffc61a" />
      </g>

      <g className="march">
        {mid.map((f, i) => (
          <Zombie key={i} f={f} fill="#0b0707" />
        ))}
      </g>
      <rect x="0" y="790" width="1600" height="110" fill="#050605" />
      <g className="march" style={{ animationDuration: '8s' }}>
        {near.map((f, i) => (
          <Zombie key={i} f={f} fill="#000" />
        ))}
      </g>
    </svg>
  );
}
