import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';

/**
 * Creates a 2D canvas.
 * @param size Power-of-two edge length in pixels.
 * @throws If a 2D context is unavailable.
 */
function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return { canvas, ctx };
}

/**
 * Procedural tileable grass texture: flat base with subtle lighter/darker blades.
 * Everything is generated here, so no third-party art is involved.
 */
export function createGrassTexture(): CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#4da634';
  ctx.fillRect(0, 0, size, size);
  // Deterministic LCG so the texture looks identical every launch.
  let s = 12345;
  /** Deterministic LCG returning a float in [0, 1). */
  const rnd = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(120,200,70,0.30)' : 'rgba(30,100,30,0.28)';
    // Draw wrapped copies so the tile edges match.
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) ctx.fillRect(x + ox, y + oy, 2, 5);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = LinearMipmapLinearFilter;
  return tex;
}

/** White irregular splat with alpha; tinted per instance to give red variation. */
export function createSplatTexture(): CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  let s = 987;
  /** Deterministic LCG returning a float in [0, 1). */
  const rnd = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.26, 0, Math.PI * 2);
  ctx.fill();
  // Lobes and droplets radiating outward give the splat its ragged edge.
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2;
    const d = size * (0.18 + rnd() * 0.22);
    const r = size * (0.04 + rnd() * 0.1);
    ctx.beginPath();
    ctx.arc(size / 2 + Math.cos(a) * d, size / 2 + Math.sin(a) * d, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** White ragged-edged blob with speckle used for dirt and gravel ground patches (tinted per instance). */
export function createPatchTexture(): CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  let s = 4242;
  /** Deterministic LCG returning a float in [0, 1). */
  const rnd = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  // Darker flecks break up the flat colour.
  for (let i = 0; i < 160; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * size * 0.42;
    ctx.fillStyle = `rgba(0,0,0,${0.08 + rnd() * 0.12})`;
    ctx.fillRect(size / 2 + Math.cos(a) * d, size / 2 + Math.sin(a) * d, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
