import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { apngToDataUri, encodeIndexedApng } from "./apng.ts";

export interface GeneratedCelestiaPage {
  readonly fileName: string;
  readonly svg: string;
  readonly frameMs: number;
}

export const CELESTIA_BOOK_ID = "celestia";
export const CELESTIA_VIEWBOX_WIDTH = 1000;
export const CELESTIA_VIEWBOX_HEIGHT = 1414;
export const CELESTIA_FRAME_MS = 80;

const FRAME_COUNT = 12;
const DELAY_NUM = 8;
const DELAY_DEN = 100;
const TAU = Math.PI * 2;
const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clampByte(value: number): number {
  const rounded = Math.round(value);
  return rounded < 0 ? 0 : rounded > 255 ? 255 : rounded;
}

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCelestialPalette(): Uint8Array {
  const palette = new Uint8Array(256 * 3);
  const rampStops: ReadonlyArray<
    readonly [number, number, readonly [number, number, number], readonly [number, number, number]]
  > = [
    [0, 31, [4, 7, 20], [34, 52, 102]], // Midnight navy -> indigo
    [32, 63, [34, 52, 102], [186, 204, 236]], // Indigo -> starlight blue-silver
    [64, 95, [86, 56, 16], [248, 214, 122]], // Dark bronze -> antique gold
    [96, 119, [248, 214, 122], [255, 250, 224]], // Gold -> ivory highlight
    [120, 147, [142, 52, 14], [255, 216, 118]], // Solar amber -> bright corona
    [148, 179, [14, 64, 96], [122, 214, 240]], // Deep azure -> planetary cyan
    [180, 219, [8, 70, 62], [116, 250, 214]], // Aurora emerald -> bright mint
    [220, 255, [48, 20, 82], [218, 132, 246]], // Deep nebula -> violet-magenta
  ];

  for (const [startIdx, endIdx, c0, c1] of rampStops) {
    const span = Math.max(1, endIdx - startIdx);
    for (let idx = startIdx; idx <= endIdx; idx += 1) {
      const t = (idx - startIdx) / span;
      const offset = idx * 3;
      palette[offset] = clampByte(c0[0] + (c1[0] - c0[0]) * t);
      palette[offset + 1] = clampByte(c0[1] + (c1[1] - c0[1]) * t);
      palette[offset + 2] = clampByte(c0[2] + (c1[2] - c0[2]) * t);
    }
  }
  return palette;
}

const CELESTIA_PALETTE = buildCelestialPalette();

function buildRgb555Lut(palette: Uint8Array): Uint8Array {
  const lut = new Uint8Array(32 * 32 * 32);
  for (let r5 = 0; r5 < 32; r5 += 1) {
    const r = (r5 << 3) | (r5 >> 2);
    for (let g5 = 0; g5 < 32; g5 += 1) {
      const g = (g5 << 3) | (g5 >> 2);
      for (let b5 = 0; b5 < 32; b5 += 1) {
        const b = (b5 << 3) | (b5 >> 2);
        let bestIdx = 0;
        let bestDist = Number.POSITIVE_INFINITY;
        for (let idx = 0; idx < 256; idx += 1) {
          const p = idx * 3;
          const dr = r - palette[p];
          const dg = g - palette[p + 1];
          const db = b - palette[p + 2];
          const dist = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        }
        lut[(r5 << 10) | (g5 << 5) | b5] = bestIdx;
      }
    }
  }
  return lut;
}

const RGB555_LUT = buildRgb555Lut(CELESTIA_PALETTE);

function quantizeRgbaToIndexed(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const indexed = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const bayerRow = (y & 3) * 4;
    for (let x = 0; x < width; x += 1) {
      const px = y * width + x;
      const src = px * 4;
      const dither = (BAYER_4X4[bayerRow + (x & 3)] / 16 - 0.5) * 10;
      const r5 = clampByte(rgba[src] + dither) >> 3;
      const g5 = clampByte(rgba[src + 1] + dither) >> 3;
      const b5 = clampByte(rgba[src + 2] + dither) >> 3;
      indexed[px] = RGB555_LUT[(r5 << 10) | (g5 << 5) | b5];
    }
  }
  return indexed;
}

function addGlowPixel(
  rgba: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
): void {
  if (x < 0 || x >= width || y < 0 || y >= height || alpha <= 0) {
    return;
  }
  const idx = (y * width + x) * 4;
  rgba[idx] = clampByte(rgba[idx] + r * alpha);
  rgba[idx + 1] = clampByte(rgba[idx + 1] + g * alpha);
  rgba[idx + 2] = clampByte(rgba[idx + 2] + b * alpha);
}

function blendPixel(
  rgba: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
): void {
  if (x < 0 || x >= width || y < 0 || y >= height || alpha <= 0) {
    return;
  }
  const a = clamp01(alpha);
  const idx = (y * width + x) * 4;
  rgba[idx] = clampByte(rgba[idx] * (1 - a) + r * a);
  rgba[idx + 1] = clampByte(rgba[idx + 1] * (1 - a) + g * a);
  rgba[idx + 2] = clampByte(rgba[idx + 2] * (1 - a) + b * a);
}

function fillNightSky(rgba: Uint8Array, width: number, height: number, seed: number): void {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxDist = Math.hypot(cx, cy);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const dist = Math.hypot(x - cx, y - cy) / maxDist;
      const radial = clamp01(1 - dist);
      rgba[idx] = clampByte(7 + radial * 14);
      rgba[idx + 1] = clampByte(11 + radial * 20);
      rgba[idx + 2] = clampByte(28 + radial * 40);
      rgba[idx + 3] = 255;
    }
  }

  const rand = createPrng(seed);
  const starCount = Math.round((width * height) / 480);
  for (let i = 0; i < starCount; i += 1) {
    const sx = Math.floor(rand() * width);
    const sy = Math.floor(rand() * height);
    const brightness = 0.25 + rand() * 0.65;
    addGlowPixel(rgba, width, height, sx, sy, 235, 228, 195, brightness);
  }
}

function drawDisc(
  rgba: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  r: number,
  g: number,
  b: number,
  glowRadius = 0,
): void {
  const bound = Math.ceil(radius + glowRadius + 1);
  const minX = Math.max(0, Math.floor(cx - bound));
  const maxX = Math.min(width - 1, Math.ceil(cx + bound));
  const minY = Math.max(0, Math.floor(cy - bound));
  const maxY = Math.min(height - 1, Math.ceil(cy + bound));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= radius + 0.75) {
        const edge = clamp01(radius + 0.75 - d);
        const shade = 0.72 + 0.28 * clamp01(1 - d / Math.max(1, radius));
        blendPixel(rgba, width, height, x, y, r * shade, g * shade, b * shade, edge);
      } else if (glowRadius > 0 && d <= radius + glowRadius) {
        const gAlpha = Math.pow(clamp01(1 - (d - radius) / glowRadius), 2) * 0.55;
        addGlowPixel(rgba, width, height, x, y, r, g, b, gAlpha);
      }
    }
  }
}

function drawOrbitRing(
  rgba: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
): void {
  const minX = Math.max(0, Math.floor(cx - radius - 2));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius + 2));
  const minY = Math.max(0, Math.floor(cy - radius - 2));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius + 2));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const diff = Math.abs(Math.hypot(x - cx, y - cy) - radius);
      if (diff < 1.2) {
        blendPixel(rgba, width, height, x, y, r, g, b, alpha * (1 - diff / 1.2));
      }
    }
  }
}

function encodeLoopingPlate(
  width: number,
  height: number,
  renderFrame: (rgba: Uint8Array, phase: number, frameIndex: number) => void,
): string {
  const frames: Uint8Array[] = [];
  const rgba = new Uint8Array(width * height * 4);
  for (let frameIndex = 0; frameIndex < FRAME_COUNT; frameIndex += 1) {
    const phase = (TAU * frameIndex) / FRAME_COUNT;
    renderFrame(rgba, phase, frameIndex);
    frames.push(quantizeRgbaToIndexed(rgba, width, height));
  }
  const bytes = encodeIndexedApng({
    width,
    height,
    frames,
    delayNum: DELAY_NUM,
    delayDen: DELAY_DEN,
    palette: CELESTIA_PALETTE,
    numPlays: 0,
  });
  return apngToDataUri(bytes);
}

function buildOrreryPlateUri(): string {
  const w = 156;
  const h = 156;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const planets: ReadonlyArray<{
    readonly radius: number;
    readonly size: number;
    readonly speed: number;
    readonly offset: number;
    readonly rgb: readonly [number, number, number];
  }> = [
    { radius: 21, size: 3.1, speed: 3, offset: 0.4, rgb: [232, 188, 102] },
    { radius: 35, size: 4.3, speed: 2, offset: 2.1, rgb: [92, 184, 224] },
    { radius: 50, size: 3.8, speed: 1, offset: 4.0, rgb: [224, 124, 82] },
    { radius: 65, size: 5.2, speed: 1, offset: 1.1, rgb: [244, 214, 146] },
  ];

  return encodeLoopingPlate(w, h, (rgba, phase) => {
    fillNightSky(rgba, w, h, 101);
    for (const planet of planets) {
      drawOrbitRing(rgba, w, h, cx, cy, planet.radius, 212, 174, 98, 0.35);
    }
    const pulse = 1 + 0.14 * Math.sin(phase);
    drawDisc(rgba, w, h, cx, cy, 11, 255, 216, 118, 18 * pulse);
    for (const planet of planets) {
      const a = planet.offset + phase * planet.speed;
      const px = cx + Math.cos(a) * planet.radius;
      const py = cy + Math.sin(a) * planet.radius;
      drawDisc(rgba, w, h, px, py, planet.size, planet.rgb[0], planet.rgb[1], planet.rgb[2], 6);
    }
  });
}

function buildLunarPlateUri(): string {
  const w = 152;
  const h = 152;
  const cx = w * 0.5;
  const cy = h * 0.5;

  return encodeLoopingPlate(w, h, (rgba, phase) => {
    fillNightSky(rgba, w, h, 202);
    drawOrbitRing(rgba, w, h, cx, cy, 54, 198, 168, 104, 0.4);
    const lx = Math.cos(phase);
    const lz = Math.sin(phase);
    const moonR = 23;
    for (let y = Math.floor(cy - moonR - 8); y <= Math.ceil(cy + moonR + 8); y += 1) {
      for (let x = Math.floor(cx - moonR - 8); x <= Math.ceil(cx + moonR + 8); x += 1) {
        const dx = x - cx;
        const dy = y - cy;
        const r2 = dx * dx + dy * dy;
        const d = Math.sqrt(r2);
        if (d <= moonR) {
          const nx = dx / moonR;
          const ny = dy / moonR;
          const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
          const lit = clamp01(nx * lx + nz * lz);
          const crater = 0.92 + 0.08 * Math.sin(dx * 0.35) * Math.cos(dy * 0.35);
          const brightness = (0.14 + 0.86 * Math.pow(lit, 0.72)) * crater;
          blendPixel(
            rgba,
            w,
            h,
            x,
            y,
            238 * brightness,
            234 * brightness,
            218 * brightness,
            clamp01(moonR + 0.6 - d),
          );
        } else if (d <= moonR + 7) {
          addGlowPixel(rgba, w, h, x, y, 212, 206, 182, (1 - (d - moonR) / 7) * 0.25);
        }
      }
    }
    const sx = cx + Math.cos(phase * 2) * 54;
    const sy = cy + Math.sin(phase * 2) * 54;
    drawDisc(rgba, w, h, sx, sy, 4.2, 246, 208, 124, 6);
  });
}

function buildEpicyclePlateUri(): string {
  const w = 152;
  const h = 152;
  const cx = w * 0.5;
  const cy = h * 0.5;

  return encodeLoopingPlate(w, h, (rgba, phase) => {
    fillNightSky(rgba, w, h, 303);
    drawOrbitRing(rgba, w, h, cx, cy, 42, 224, 184, 102, 0.45);
    drawOrbitRing(rgba, w, h, cx, cy, 60, 122, 168, 218, 0.26);

    const ex = cx + Math.cos(phase) * 42;
    const ey = cy + Math.sin(phase) * 42;
    drawOrbitRing(rgba, w, h, ex, ey, 17, 242, 202, 118, 0.55);

    const px = ex + Math.cos(phase * 3) * 17;
    const py = ey + Math.sin(phase * 3) * 17;

    drawDisc(rgba, w, h, cx, cy, 8, 248, 212, 122, 10);
    drawDisc(rgba, w, h, ex, ey, 3.2, 152, 208, 238, 4);
    drawDisc(rgba, w, h, px, py, 5.2, 255, 198, 110, 7);
  });
}

function buildAuroraPlateUri(): string {
  const w = 172;
  const h = 112;

  return encodeLoopingPlate(w, h, (rgba, phase) => {
    fillNightSky(rgba, w, h, 404);
    for (let x = 0; x < w; x += 1) {
      const u = x / w;
      const ridge1 = h * 0.78 + Math.sin(u * 9.5) * 8 + Math.cos(u * 21) * 3;
      const curtainCenter = h * 0.44 + Math.sin(u * TAU * 1.5 + phase) * 14;
      const curtainHeight = 26 + 10 * Math.cos(u * TAU * 2 - phase);

      for (let y = 0; y < h; y += 1) {
        if (y > ridge1) {
          blendPixel(rgba, w, h, x, y, 8, 12, 24, 0.92);
          continue;
        }
        const dy = y - curtainCenter;
        if (dy > -curtainHeight && dy < curtainHeight * 0.7) {
          const band = Math.exp(-(dy * dy) / (2 * 13 * 13));
          const shimmer = 0.65 + 0.35 * Math.sin(u * TAU * 4 + phase * 2 + y * 0.05);
          const intensity = band * shimmer * 0.75;
          const violetMix = clamp01(-dy / curtainHeight);
          addGlowPixel(
            rgba,
            w,
            h,
            x,
            y,
            56 + 130 * violetMix,
            232 - 80 * violetMix,
            190 + 50 * violetMix,
            intensity,
          );
        }
      }
    }
  });
}

function buildPulsarPlateUri(): string {
  const w = 172;
  const h = 112;
  const cx = w * 0.5;
  const cy = h * 0.52;

  return encodeLoopingPlate(w, h, (rgba, phase) => {
    fillNightSky(rgba, w, h, 505);
    const beamCos = Math.cos(phase);
    const beamSin = Math.sin(phase);

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const dx = x - cx;
        const dy = y - cy;
        const along = dx * beamCos + dy * beamSin;
        const perp = Math.abs(-dx * beamSin + dy * beamCos);
        const coneWidth = 2.5 + Math.abs(along) * 0.22;
        if (perp < coneWidth) {
          const radial = Math.exp(-Math.abs(along) / 56);
          const edge = 1 - perp / coneWidth;
          addGlowPixel(rgba, w, h, x, y, 130, 212, 248, radial * edge * 0.72);
        }
      }
    }

    const pulse = 1 + 0.25 * Math.sin(phase * 2);
    drawDisc(rgba, w, h, cx, cy, 6.5, 255, 244, 198, 16 * pulse);

    const cometX = 24 + (((phase / TAU) * (w - 48)) % (w - 48));
    const cometY = 26 + Math.sin(phase) * 8;
    for (let t = 0; t < 24; t += 1) {
      const tx = Math.round(cometX - t * 1.4);
      const ty = Math.round(cometY + t * 0.35);
      addGlowPixel(rgba, w, h, tx, ty, 178, 224, 255, (1 - t / 24) * 0.45);
    }
    drawDisc(rgba, w, h, cometX, cometY, 3.2, 248, 246, 224, 5);
  });
}

function buildColophonStarfieldUri(): string {
  const w = 140;
  const h = 140;
  const rand = createPrng(606);
  const stars = Array.from({ length: 24 }, () => ({
    x: 14 + rand() * (w - 28),
    y: 14 + rand() * (h - 28),
    phaseOffset: rand() * TAU,
    size: 1.3 + rand() * 1.5,
  }));

  return encodeLoopingPlate(w, h, (rgba, phase) => {
    fillNightSky(rgba, w, h, 607);
    drawOrbitRing(rgba, w, h, w * 0.5, h * 0.5, 50, 220, 182, 102, 0.32);
    for (const star of stars) {
      const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(phase * 2 + star.phaseOffset));
      drawDisc(
        rgba,
        w,
        h,
        star.x,
        star.y,
        star.size * (0.7 + 0.4 * twinkle),
        250 * twinkle,
        228 * twinkle,
        166 * twinkle,
        4 * twinkle,
      );
    }
    const corePulse = 0.8 + 0.2 * Math.sin(phase);
    drawDisc(rgba, w, h, w * 0.5, h * 0.5, 6 * corePulse, 248, 214, 128, 12 * corePulse);
  });
}

function buildPageShell(
  pageNumber: number,
  defsExtra: string,
  content: string,
  gutterSide: "none" | "right" | "left" = "none",
): string {
  const p = `celestia-p${pageNumber}-`;
  const gutterRect =
    gutterSide === "right"
      ? `<rect x="955" y="0" width="45" height="1414" fill="url(#${p}gutter-r)" pointer-events="none"/>`
      : gutterSide === "left"
        ? `<rect x="0" y="0" width="45" height="1414" fill="url(#${p}gutter-l)" pointer-events="none"/>`
        : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CELESTIA_VIEWBOX_WIDTH} ${CELESTIA_VIEWBOX_HEIGHT}" width="${CELESTIA_VIEWBOX_WIDTH}" height="${CELESTIA_VIEWBOX_HEIGHT}" data-animated="true" data-frame-ms="${CELESTIA_FRAME_MS}">
  <defs>
    <radialGradient id="${p}bg" cx="50%" cy="45%" r="72%">
      <stop offset="0%" stop-color="#17244d"/>
      <stop offset="58%" stop-color="#0d1533"/>
      <stop offset="100%" stop-color="#070b1c"/>
    </radialGradient>
    <linearGradient id="${p}gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f7dc8e"/>
      <stop offset="50%" stop-color="#cfa046"/>
      <stop offset="100%" stop-color="#8b621c"/>
    </linearGradient>
    <linearGradient id="${p}gutter-r" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#040611" stop-opacity="0"/>
      <stop offset="100%" stop-color="#040611" stop-opacity="0.52"/>
    </linearGradient>
    <linearGradient id="${p}gutter-l" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#040611" stop-opacity="0.52"/>
      <stop offset="100%" stop-color="#040611" stop-opacity="0"/>
    </linearGradient>
    <pattern id="${p}grid" width="80" height="80" patternUnits="userSpaceOnUse">
      <path d="M 80 0 L 0 0 0 80" fill="none" stroke="#8aa4d6" stroke-opacity="0.09" stroke-width="1"/>
    </pattern>
    ${defsExtra}
  </defs>
  <rect width="1000" height="1414" fill="url(#${p}bg)"/>
  <rect width="1000" height="1414" fill="url(#${p}grid)"/>
  ${content}
  ${gutterRect}
</svg>`;
}

function buildCornerRosette(cx: number, cy: number): string {
  return `<g transform="translate(${cx},${cy})" stroke="#cfa046" fill="none" stroke-opacity="0.72">
    <circle r="14" stroke-width="1.2"/>
    <circle r="4" fill="#f7dc8e" stroke="none"/>
    <path d="M -20 0 L 20 0 M 0 -20 L 0 20" stroke-width="1"/>
  </g>`;
}

function buildPage1(orreryUri: string): string {
  const p = "celestia-p1-";
  const content = `
  <rect x="44" y="44" width="912" height="1326" fill="none" stroke="url(#${p}gold)" stroke-width="3"/>
  <rect x="60" y="60" width="880" height="1294" fill="none" stroke="#cfa046" stroke-opacity="0.45" stroke-width="1.2"/>
  ${buildCornerRosette(72, 72)}
  ${buildCornerRosette(928, 72)}
  ${buildCornerRosette(72, 1342)}
  ${buildCornerRosette(928, 1342)}

  <text x="500" y="154" text-anchor="middle" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="18" letter-spacing="8">OBSERVATORIUM REGALE · FOLIO I</text>
  <text x="500" y="256" text-anchor="middle" fill="#fff6db" font-family="Georgia, 'Times New Roman', serif" font-size="88" font-weight="700" letter-spacing="14">CELESTIA</text>
  <line x1="250" y1="286" x2="750" y2="286" stroke="#cfa046" stroke-width="1.5"/>
  <text x="500" y="330" text-anchor="middle" fill="#dfbe74" font-family="Georgia, 'Times New Roman', serif" font-size="24" letter-spacing="5">A KINETIC STAR ATLAS</text>

  <g transform="translate(500,720)">
    <circle r="312" fill="none" stroke="#cfa046" stroke-opacity="0.32" stroke-width="1.5" stroke-dasharray="4 8"/>
    <circle r="286" fill="none" stroke="url(#${p}gold)" stroke-width="3"/>
    <circle r="264" fill="none" stroke="#8aa4d6" stroke-opacity="0.45" stroke-width="1.2"/>
    <path d="M -336 0 L -286 0 M 286 0 L 336 0 M 0 -336 L 0 -286 M 0 286 L 0 336" stroke="#f7dc8e" stroke-width="2"/>
    <clipPath id="${p}medallion-clip">
      <circle cx="0" cy="0" r="248"/>
    </clipPath>
    <image href="${orreryUri}" x="-248" y="-248" width="496" height="496" clip-path="url(#${p}medallion-clip)"/>
    <circle r="248" fill="none" stroke="#f7dc8e" stroke-width="2.5"/>
  </g>

  <text x="500" y="1140" text-anchor="middle" fill="#d9e3f7" font-family="Georgia, 'Times New Roman', serif" font-size="22" font-style="italic">Charting the Harmonic Orbits, Lunar Phases &amp; Deep-Sky Phenomena</text>
  <text x="500" y="1216" text-anchor="middle" fill="#b7c6e4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" letter-spacing="3">EPOCH J2000.0 · COPPERPLATE &amp; KINETIC PLATES</text>
  <a href="https://science.nasa.gov/solar-system/" target="_blank" rel="noopener">
    <text x="500" y="1282" text-anchor="middle" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="17" text-decoration="underline">Explore Solar System Ephemeris &amp; NASA Science</text>
  </a>`;
  return buildPageShell(1, "", content, "none");
}

function buildSpread23(
  lunarUri: string,
  epicycleUri: string,
): {
  readonly page2: string;
  readonly page3: string;
} {
  // Continuous 2000 x 1414 virtual spread coordinates split at X = 1000.
  const sharedEclipticPath = "M 60 880 C 420 500, 740 430, 1000 540 C 1260 650, 1580 580, 1940 240";
  const sharedConstellation =
    "M 180 420 L 340 350 L 520 430 L 740 310 L 960 390 L 1140 340 L 1360 440 L 1600 300 L 1820 370";

  const leftStars = [
    [180, 420],
    [340, 350],
    [520, 430],
    [740, 310],
    [960, 390],
  ]
    .map(
      ([sx, sy]) =>
        `<circle cx="${sx}" cy="${sy}" r="5" fill="#fff6db"/><circle cx="${sx}" cy="${sy}" r="11" fill="none" stroke="#cfa046" stroke-opacity="0.5"/>`,
    )
    .join("");

  const rightStars = [
    [1140 - 1000, 340],
    [1360 - 1000, 440],
    [1600 - 1000, 300],
    [1820 - 1000, 370],
  ]
    .map(
      ([sx, sy]) =>
        `<circle cx="${sx}" cy="${sy}" r="5" fill="#fff6db"/><circle cx="${sx}" cy="${sy}" r="11" fill="none" stroke="#cfa046" stroke-opacity="0.5"/>`,
    )
    .join("");

  const leftContent = `
  <path d="M 1000 44 L 44 44 L 44 1370 L 1000 1370" fill="none" stroke="url(#celestia-p2-gold)" stroke-width="2.6"/>
  <path d="M 1000 60 L 60 60 L 60 1354 L 1000 1354" fill="none" stroke="#cfa046" stroke-opacity="0.45" stroke-width="1.2"/>
  ${buildCornerRosette(72, 72)}
  ${buildCornerRosette(72, 1342)}

  <path d="${sharedEclipticPath}" fill="none" stroke="#f7dc8e" stroke-opacity="0.42" stroke-width="2" stroke-dasharray="10 6"/>
  <path d="M 60 910 C 420 530, 740 460, 1000 570" fill="none" stroke="#8aa4d6" stroke-opacity="0.3" stroke-width="1.2"/>
  <path d="${sharedConstellation}" fill="none" stroke="#9eb8ea" stroke-opacity="0.48" stroke-width="1.5"/>
  ${leftStars}

  <text x="100" y="130" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="16" letter-spacing="5">PLATE I · SPREAD WEST</text>
  <text x="100" y="190" fill="#fff6db" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-weight="700">The Clockwork Ecliptic</text>
  <text x="100" y="232" fill="#c9d6f0" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-style="italic">Lunar Librations &amp; Synodic Conjunctions</text>

  <g transform="translate(500,720)">
    <circle r="244" fill="#091026" fill-opacity="0.72" stroke="url(#celestia-p2-gold)" stroke-width="2.4"/>
    <circle r="226" fill="none" stroke="#8aa4d6" stroke-opacity="0.35" stroke-width="1"/>
    <clipPath id="celestia-p2-clip">
      <circle cx="0" cy="0" r="208"/>
    </clipPath>
    <image href="${lunarUri}" x="-208" y="-208" width="416" height="416" clip-path="url(#celestia-p2-clip)"/>
    <circle r="208" fill="none" stroke="#f7dc8e" stroke-width="2"/>
  </g>

  <rect x="110" y="1028" width="760" height="224" rx="8" fill="#091026" fill-opacity="0.78" stroke="#cfa046" stroke-opacity="0.5"/>
  <text x="142" y="1072" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-weight="700">SYNODIC OBSERVATION NOTES</text>
  <text x="142" y="1112" fill="#e1e9f9" font-family="Georgia, 'Times New Roman', serif" font-size="18">The lunar disk advances through its 29.53-day cycle along the</text>
  <text x="142" y="1142" fill="#e1e9f9" font-family="Georgia, 'Times New Roman', serif" font-size="18">inclined ecliptic arc crossing the central binding into Folio III.</text>
  <a href="https://science.nasa.gov/moon/" target="_blank" rel="noopener">
    <text x="142" y="1210" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="17" text-decoration="underline">Read Lunar Ephemeris Notes · NASA Moon Portal</text>
  </a>
  <text x="100" y="1322" fill="#b7c6e4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15">PAGE 2 · RA 06h 00m</text>`;

  const rightContent = `
  <g transform="translate(-1000,0)">
    <path d="${sharedEclipticPath}" fill="none" stroke="#f7dc8e" stroke-opacity="0.42" stroke-width="2" stroke-dasharray="10 6"/>
    <path d="M 1000 570 C 1260 680, 1580 610, 1940 270" fill="none" stroke="#8aa4d6" stroke-opacity="0.3" stroke-width="1.2"/>
    <path d="${sharedConstellation}" fill="none" stroke="#9eb8ea" stroke-opacity="0.48" stroke-width="1.5"/>
  </g>
  <path d="M 0 44 L 956 44 L 956 1370 L 0 1370" fill="none" stroke="url(#celestia-p3-gold)" stroke-width="2.6"/>
  <path d="M 0 60 L 940 60 L 940 1354 L 0 1354" fill="none" stroke="#cfa046" stroke-opacity="0.45" stroke-width="1.2"/>
  ${buildCornerRosette(928, 72)}
  ${buildCornerRosette(928, 1342)}
  ${rightStars}

  <text x="900" y="130" text-anchor="end" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="16" letter-spacing="5">PLATE II · SPREAD EAST</text>
  <text x="900" y="190" text-anchor="end" fill="#fff6db" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-weight="700">Epicycles &amp; Armillary</text>
  <text x="900" y="232" text-anchor="end" fill="#c9d6f0" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-style="italic">Ptolemaic Retrograde Loops &amp; True Anomaly</text>

  <g transform="translate(500,720)">
    <circle r="244" fill="#091026" fill-opacity="0.72" stroke="url(#celestia-p3-gold)" stroke-width="2.4"/>
    <circle r="226" fill="none" stroke="#8aa4d6" stroke-opacity="0.35" stroke-width="1"/>
    <clipPath id="celestia-p3-clip">
      <circle cx="0" cy="0" r="208"/>
    </clipPath>
    <image href="${epicycleUri}" x="-208" y="-208" width="416" height="416" clip-path="url(#celestia-p3-clip)"/>
    <circle r="208" fill="none" stroke="#f7dc8e" stroke-width="2"/>
  </g>

  <rect x="130" y="1028" width="760" height="224" rx="8" fill="#091026" fill-opacity="0.78" stroke="#cfa046" stroke-opacity="0.5"/>
  <text x="162" y="1072" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-weight="700">HARMONIC EPICYCLE RATIO</text>
  <text x="162" y="1112" fill="#e1e9f9" font-family="Georgia, 'Times New Roman', serif" font-size="18">Deferent ω₁ = 1 cycle/rev · Epicycle ω₂ = 3 cycles/rev.</text>
  <text x="162" y="1142" fill="#e1e9f9" font-family="Georgia, 'Times New Roman', serif" font-size="18">Continuous ecliptic meridian links directly to Page 2 across the gutter.</text>
  <a href="https://science.nasa.gov/solar-system/planets/" target="_blank" rel="noopener">
    <text x="162" y="1210" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="17" text-decoration="underline">Explore Planetary Orbits · NASA Solar System</text>
  </a>
  <text x="900" y="1322" text-anchor="end" fill="#b7c6e4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15">RA 12h 00m · PAGE 3</text>`;

  return {
    page2: buildPageShell(2, "", leftContent, "right"),
    page3: buildPageShell(3, "", rightContent, "left"),
  };
}

function buildSpread45(
  auroraUri: string,
  pulsarUri: string,
): {
  readonly page4: string;
  readonly page5: string;
} {
  const sharedMagneticArc1 = "M 90 1020 Q 520 760, 1000 840 Q 1480 920, 1910 680";
  const sharedMagneticArc2 = "M 90 1070 Q 560 830, 1000 900 Q 1460 970, 1910 740";

  const leftContent = `
  <path d="M 1000 44 L 44 44 L 44 1370 L 1000 1370" fill="none" stroke="url(#celestia-p4-gold)" stroke-width="2.6"/>
  <path d="M 1000 60 L 60 60 L 60 1354 L 1000 1354" fill="none" stroke="#cfa046" stroke-opacity="0.45" stroke-width="1.2"/>
  ${buildCornerRosette(72, 72)}
  ${buildCornerRosette(72, 1342)}

  <path d="${sharedMagneticArc1}" fill="none" stroke="#47efc0" stroke-opacity="0.34" stroke-width="2"/>
  <path d="${sharedMagneticArc2}" fill="none" stroke="#c36be0" stroke-opacity="0.28" stroke-width="1.5" stroke-dasharray="6 6"/>

  <text x="100" y="130" fill="#47efc0" font-family="Georgia, 'Times New Roman', serif" font-size="16" letter-spacing="5">PLATE III · SPREAD WEST</text>
  <text x="100" y="190" fill="#fff6db" font-family="Georgia, 'Times New Roman', serif" font-size="42" font-weight="700">Phenomena of the Deep Sky</text>
  <text x="100" y="232" fill="#c9d6f0" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-style="italic">Aurora Borealis &amp; Solar Magnetosphere</text>

  <rect x="110" y="294" width="780" height="516" rx="10" fill="#091026" stroke="url(#celestia-p4-gold)" stroke-width="2.5"/>
  <image href="${auroraUri}" x="128" y="312" width="744" height="480"/>

  <g transform="translate(110,872)">
    <rect width="780" height="360" rx="8" fill="#091026" fill-opacity="0.82" stroke="#cfa046" stroke-opacity="0.48"/>
    <text x="32" y="46" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-weight="700">EMISSION SPECTRUM LINES</text>
    <line x1="32" y1="68" x2="748" y2="68" stroke="#cfa046" stroke-opacity="0.3"/>
    <text x="32" y="108" fill="#74f8d2" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">557.7 nm [O I]  · Emerald Curtain (100–250 km)</text>
    <text x="32" y="144" fill="#e29eff" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">427.8 nm [N₂⁺]  · Violet-Crimson Lower Fringe</text>
    <text x="32" y="180" fill="#9bc7f0" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">630.0 nm [O I]  · High-Altitude Scarlet Glow</text>
    <text x="32" y="236" fill="#dbe5f8" font-family="Georgia, 'Times New Roman', serif" font-size="17">Solar wind flux lines curve continuously across the spine into Plate IV.</text>
    <a href="https://science.nasa.gov/sun/auroras/" target="_blank" rel="noopener">
      <text x="32" y="314" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="17" text-decoration="underline">Explore Aurora Physics · NASA Sun &amp; Space Weather</text>
    </a>
  </g>
  <text x="100" y="1322" fill="#b7c6e4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15">PAGE 4 · LAT 68° N</text>`;

  const rightContent = `
  <g transform="translate(-1000,0)">
    <path d="${sharedMagneticArc1}" fill="none" stroke="#47efc0" stroke-opacity="0.34" stroke-width="2"/>
    <path d="${sharedMagneticArc2}" fill="none" stroke="#c36be0" stroke-opacity="0.28" stroke-width="1.5" stroke-dasharray="6 6"/>
  </g>
  <path d="M 0 44 L 956 44 L 956 1370 L 0 1370" fill="none" stroke="url(#celestia-p5-gold)" stroke-width="2.6"/>
  <path d="M 0 60 L 940 60 L 940 1354 L 0 1354" fill="none" stroke="#cfa046" stroke-opacity="0.45" stroke-width="1.2"/>
  ${buildCornerRosette(928, 72)}
  ${buildCornerRosette(928, 1342)}

  <text x="900" y="130" text-anchor="end" fill="#82d4f8" font-family="Georgia, 'Times New Roman', serif" font-size="16" letter-spacing="5">PLATE IV · SPREAD EAST</text>
  <text x="900" y="190" text-anchor="end" fill="#fff6db" font-family="Georgia, 'Times New Roman', serif" font-size="42" font-weight="700">Pulsars &amp; Cometary Drift</text>
  <text x="900" y="232" text-anchor="end" fill="#c9d6f0" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-style="italic">Relativistic Beaming &amp; Perihelion Tails</text>

  <rect x="110" y="294" width="780" height="516" rx="10" fill="#091026" stroke="url(#celestia-p5-gold)" stroke-width="2.5"/>
  <image href="${pulsarUri}" x="128" y="312" width="744" height="480"/>

  <g transform="translate(110,872)">
    <rect width="780" height="360" rx="8" fill="#091026" fill-opacity="0.82" stroke="#cfa046" stroke-opacity="0.48"/>
    <text x="32" y="46" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-weight="700">CATALOG OF NOTABLE TRANSIENTS</text>
    <line x1="32" y1="68" x2="748" y2="68" stroke="#cfa046" stroke-opacity="0.3"/>
    <text x="32" y="108" fill="#e1e9f9" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">PSR B0531+21  · Crab Pulsar      · P = 33.4 ms</text>
    <text x="32" y="144" fill="#e1e9f9" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">PSR J0437-47  · Millisecond      · P = 5.76 ms</text>
    <text x="32" y="180" fill="#e1e9f9" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">1P/Halley     · Periodic Comet   · e = 0.967</text>
    <text x="32" y="236" fill="#dbe5f8" font-family="Georgia, 'Times New Roman', serif" font-size="17">Twin lighthouse beams sweep past the observer twice per spin cycle.</text>
    <a href="https://science.nasa.gov/universe/exoplanets/" target="_blank" rel="noopener">
      <text x="32" y="314" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="17" text-decoration="underline">Discover Exoplanets &amp; Neutron Stars · NASA Universe</text>
    </a>
  </g>
  <text x="900" y="1322" text-anchor="end" fill="#b7c6e4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15">DEC +22° 00' · PAGE 5</text>`;

  return {
    page4: buildPageShell(4, "", leftContent, "right"),
    page5: buildPageShell(5, "", rightContent, "left"),
  };
}

function buildPage6(starfieldUri: string): string {
  const p = "celestia-p6-";
  const content = `
  <rect x="44" y="44" width="912" height="1326" fill="none" stroke="url(#${p}gold)" stroke-width="3"/>
  <rect x="60" y="60" width="880" height="1294" fill="none" stroke="#cfa046" stroke-opacity="0.45" stroke-width="1.2"/>
  ${buildCornerRosette(72, 72)}
  ${buildCornerRosette(928, 72)}
  ${buildCornerRosette(72, 1342)}
  ${buildCornerRosette(928, 1342)}

  <text x="500" y="180" text-anchor="middle" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="20" letter-spacing="8">COLOPHON · FINIS</text>
  <text x="500" y="246" text-anchor="middle" fill="#fff6db" font-family="Georgia, 'Times New Roman', serif" font-size="46" font-weight="700">Celestial Legend</text>
  <line x1="280" y1="274" x2="720" y2="274" stroke="#cfa046" stroke-width="1.5"/>

  <g transform="translate(500,560)">
    <circle r="206" fill="none" stroke="url(#${p}gold)" stroke-width="2.5"/>
    <circle r="186" fill="none" stroke="#8aa4d6" stroke-opacity="0.38" stroke-width="1.2" stroke-dasharray="5 6"/>
    <clipPath id="${p}clip">
      <circle cx="0" cy="0" r="168"/>
    </clipPath>
    <image href="${starfieldUri}" x="-168" y="-168" width="336" height="336" clip-path="url(#${p}clip)"/>
    <circle r="168" fill="none" stroke="#f7dc8e" stroke-width="2"/>
  </g>

  <g transform="translate(150,840)">
    <rect width="700" height="330" rx="10" fill="#091026" fill-opacity="0.78" stroke="#cfa046" stroke-opacity="0.45"/>
    <text x="350" y="54" text-anchor="middle" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="22" font-weight="700">ATLAS CRAFT &amp; PROJECTION</text>
    <text x="350" y="106" text-anchor="middle" fill="#e1e9f9" font-family="Georgia, 'Times New Roman', serif" font-size="18">Synthesized procedurally in pure TypeScript with lossless</text>
    <text x="350" y="138" text-anchor="middle" fill="#e1e9f9" font-family="Georgia, 'Times New Roman', serif" font-size="18">8-bit indexed APNG plates and continuous landscape spreads.</text>
    <text x="350" y="196" text-anchor="middle" fill="#b7c6e4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15">FOLIO I–VI · 1000 × 1414 · 80 ms LOOPING PLATES</text>
    <a href="https://science.nasa.gov/universe/" target="_blank" rel="noopener">
      <text x="350" y="274" text-anchor="middle" fill="#f7dc8e" font-family="Georgia, 'Times New Roman', serif" font-size="18" text-decoration="underline">Continue Into Deep Space · NASA Universe</text>
    </a>
  </g>
  <text x="500" y="1290" text-anchor="middle" fill="#dfbe74" font-family="Georgia, 'Times New Roman', serif" font-size="18" letter-spacing="4">PER ASPERA AD ASTRA</text>`;
  return buildPageShell(6, "", content, "none");
}

/**
 * Deterministically builds the 6-page Celestia kinetic star atlas SVG files.
 */
export function buildCelestiaPages(): ReadonlyArray<GeneratedCelestiaPage> {
  const orreryUri = buildOrreryPlateUri();
  const lunarUri = buildLunarPlateUri();
  const epicycleUri = buildEpicyclePlateUri();
  const auroraUri = buildAuroraPlateUri();
  const pulsarUri = buildPulsarPlateUri();
  const starfieldUri = buildColophonStarfieldUri();

  const spread23 = buildSpread23(lunarUri, epicycleUri);
  const spread45 = buildSpread45(auroraUri, pulsarUri);

  return [
    { fileName: "page_1.svg", svg: buildPage1(orreryUri), frameMs: CELESTIA_FRAME_MS },
    { fileName: "page_2.svg", svg: spread23.page2, frameMs: CELESTIA_FRAME_MS },
    { fileName: "page_3.svg", svg: spread23.page3, frameMs: CELESTIA_FRAME_MS },
    { fileName: "page_4.svg", svg: spread45.page4, frameMs: CELESTIA_FRAME_MS },
    { fileName: "page_5.svg", svg: spread45.page5, frameMs: CELESTIA_FRAME_MS },
    { fileName: "page_6.svg", svg: buildPage6(starfieldUri), frameMs: CELESTIA_FRAME_MS },
  ];
}

/**
 * Generates the static Celestia showcase book under `public/books/celestia/`.
 */
export function generateCelestiaBook(outDir?: string): ReadonlyArray<string> {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const targetDir = outDir ?? path.resolve(scriptDir, "..", "public", "books", CELESTIA_BOOK_ID);
  mkdirSync(targetDir, { recursive: true });

  const pages = buildCelestiaPages();
  const writtenPaths: string[] = [];
  for (const page of pages) {
    const filePath = path.join(targetDir, page.fileName);
    writeFileSync(filePath, `${page.svg}\n`, "utf8");
    writtenPaths.push(filePath);
  }
  return writtenPaths;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const written = generateCelestiaBook();
  for (const filePath of written) {
    console.log(`Generated ${path.relative(process.cwd(), filePath)}`);
  }
}
