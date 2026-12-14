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

/**
 * Transparent texture of dark cracks for a damage stage. Stage 0 has a few thin cracks, later stages add more
 * and longer ones, so stacking the stages on a block reads as it getting more and more broken. Deterministic.
 * @param stage 0, 1 or 2.
 */
export function createCrackTexture(stage: number): CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  let s = 5150 + stage * 977;
  /** Deterministic LCG returning a float in [0, 1). */
  const rnd = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cracks = 3 + stage * 3;
  for (let c = 0; c < cracks; c++) {
    // Start on a random edge and wander inward in jagged steps, sometimes forking.
    let x = rnd() * size;
    let y = rnd() < 0.5 ? 0 : size;
    let angle = Math.atan2(size / 2 - y, size / 2 - x) + (rnd() - 0.5) * 1.2;
    const len = 5 + Math.floor(rnd() * 5) + stage * 2;
    ctx.strokeStyle = 'rgba(20,16,12,0.9)';
    ctx.lineWidth = 2 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i < len; i++) {
      angle += (rnd() - 0.5) * 1.1;
      const step = 10 + rnd() * 16;
      x += Math.cos(angle) * step;
      y += Math.sin(angle) * step;
      ctx.lineTo(x, y);
      if (rnd() < 0.18) {
        const fx = x + Math.cos(angle + 0.9) * 18;
        const fy = y + Math.sin(angle + 0.9) * 18;
        ctx.moveTo(x, y);
        ctx.lineTo(fx, fy);
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }
  // Broken-off chips: dark flecks around the cracks on the worst stage.
  for (let i = 0; i < stage * 14; i++) {
    ctx.fillStyle = `rgba(20,16,12,${0.5 + rnd() * 0.4})`;
    ctx.fillRect(rnd() * size, rnd() * size, 3 + rnd() * 6, 3 + rnd() * 6);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Soft round puff, white fading to transparent at the edge; tinted per instance for smoke, dust and flames. */
export function createSmokeTexture(): CanvasTexture {
  const size = 64;
  const { canvas, ctx } = makeCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/**
 * Soft-edged dark rounded rectangle that fades to nothing at its borders, used as a ground shadow under buildings
 * (instead of a hard-edged shadow-map silhouette). Built from stacked, shrinking rounded rectangles so the edge
 * falls off smoothly without needing canvas filters.
 */
export function createSoftShadowTexture(): CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const layers = 26;
  for (let i = 0; i < layers; i++) {
    const inset = (i / layers) * (size * 0.46);
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    const w = size - inset * 2;
    const radius = Math.max(2, w * 0.28);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(inset, inset, w, w, radius);
    else ctx.rect(inset, inset, w, w);
    ctx.fill();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
