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
  const size = 512;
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
  /**
   * Draws a shape at a point and at its wrapped copies, so the tile edges match when it repeats.
   * @param x Centre x.
   * @param y Centre y.
   * @param draw Draws one copy at the given offset position.
   */
  const wrapped = (x: number, y: number, draw: (px: number, py: number) => void): void => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) draw(x + ox, y + oy);
    }
  };
  // Soft mottling first: big faint blotches of lighter and darker green, so the tile is not one flat colour up close.
  for (let i = 0; i < 46; i++) {
    const r = 30 + rnd() * 60;
    const light = rnd() > 0.5;
    wrapped(rnd() * size, rnd() * size, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, light ? 'rgba(150,215,80,0.20)' : 'rgba(20,80,30,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  // Blades in three tones, slightly tilted, so the ground reads as grass and not a flat colour.
  const tones = ['rgba(140,215,75,0.34)', 'rgba(30,105,35,0.32)', 'rgba(205,225,90,0.22)'];
  for (let i = 0; i < 3600; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
    const h = 4 + rnd() * 6;
    wrapped(x, y, (px, py) => ctx.fillRect(px, py, 2, h));
  }
  // A few clover and daisy flecks.
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rnd() > 0.6 ? 'rgba(255,250,225,0.55)' : 'rgba(255,225,90,0.45)';
    wrapped(rnd() * size, rnd() * size, (px, py) => ctx.fillRect(px, py, 3, 3));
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

/**
 * White ragged-edged blob covered in pebbles, used for dirt and gravel ground patches (tinted per instance). The edge is
 * a ring of overlapping lobes and the middle is packed with light and dark stones, so it reads as cobbled ground.
 */
export function createPatchTexture(): CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  let s = 4242;
  /** Deterministic LCG returning a float in [0, 1). */
  const rnd = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const c = size / 2;
  // Body: a soft disc, then lobes around its rim so the outline is irregular instead of a perfect ellipse.
  const grad = ctx.createRadialGradient(c, c, size * 0.1, c, c, size * 0.42);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.8, 'rgba(255,255,255,0.95)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2;
    const d = size * (0.26 + rnd() * 0.12);
    const r = size * (0.05 + rnd() * 0.07);
    const lobe = ctx.createRadialGradient(c + Math.cos(a) * d, c + Math.sin(a) * d, 0, c + Math.cos(a) * d, c + Math.sin(a) * d, r);
    lobe.addColorStop(0, 'rgba(255,255,255,0.95)');
    lobe.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lobe;
    ctx.fillRect(c + Math.cos(a) * d - r, c + Math.sin(a) * d - r, r * 2, r * 2);
  }
  // Pebbles: small rounded stones, each with a dark rim and a lighter face, packed toward the middle.
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * size * 0.36;
    const px = c + Math.cos(a) * d;
    const py = c + Math.sin(a) * d;
    const rx = 3 + rnd() * 6;
    const ry = rx * (0.6 + rnd() * 0.4);
    const rot = rnd() * Math.PI;
    ctx.fillStyle = `rgba(0,0,0,${0.22 + rnd() * 0.18})`;
    ctx.beginPath();
    ctx.ellipse(px, py, rx + 1, ry + 1, rot, 0, Math.PI * 2);
    ctx.fill();
    const shade = 150 + Math.floor(rnd() * 105);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.55 + rnd() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(px - 0.6, py - 0.6, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/**
 * Tileable soft cloud-shadow texture: black with an alpha that follows smooth noise, so scrolling it slowly over the
 * ground makes big dark patches drift across the arena. The noise lattice wraps, so the tiles join without a seam.
 */
export function createCloudTexture(): CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const image = ctx.createImageData(size, size);
  const cells = 8;
  /**
   * Lattice value for a wrapped integer cell, so the tile repeats.
   * @param ix Cell x.
   * @param iy Cell y.
   * @param period Lattice size.
   */
  const lattice = (ix: number, iy: number, period: number): number => {
    const x = ((ix % period) + period) % period;
    const y = ((iy % period) + period) % period;
    const h = Math.sin(x * 127.1 + y * 311.7 + period * 7.3) * 43758.5453;
    return h - Math.floor(h);
  };
  /**
   * Smooth tileable value noise at a point.
   * @param x Position in cells.
   * @param y Position in cells.
   * @param period Lattice size.
   */
  const noise = (x: number, y: number, period: number): number => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = lattice(ix, iy, period);
    const b = lattice(ix + 1, iy, period);
    const cc = lattice(ix, iy + 1, period);
    const d = lattice(ix + 1, iy + 1, period);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = noise((x / size) * cells, (y / size) * cells, cells) * 0.65 + noise((x / size) * cells * 2, (y / size) * cells * 2, cells * 2) * 0.35;
      // Only the upper part of the noise becomes shadow, so the ground is mostly clear with distinct clouds.
      const t = Math.max(0, Math.min(1, (n - 0.5) / 0.3));
      const i = (y * size + x) * 4;
      image.data[i] = 0;
      image.data[i + 1] = 0;
      image.data[i + 2] = 0;
      image.data[i + 3] = Math.round(t * t * (3 - 2 * t) * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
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
