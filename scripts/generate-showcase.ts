import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { apngToDataUri, createSepiaPalette, encodeIndexedApng } from "./apng.ts";
import { decodePng } from "./png.ts";

export interface GeneratedBookPage {
  readonly fileName: string;
  readonly svg: string;
  readonly frameMs: number;
}

export const SHOWCASE_BOOK_ID = "daily-prophet";
export const VIEWBOX_WIDTH = 1000;
export const VIEWBOX_HEIGHT = 1414;
export const PAGE_1_FRAME_MS = 140;
export const PAGE_2_FRAME_MS = 180;
export const PAGE_3_FRAME_MS = 160;
export const PAGE_4_FRAME_MS = 150;

const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const SEPIA_PALETTE = createSepiaPalette();

interface EmbeddedFontSet {
  readonly mastheadRegular: string;
  readonly displayBold: string;
  readonly bodyRegular: string;
  readonly bodyItalic: string;
}

let cachedFonts: EmbeddedFontSet | null = null;

function resolveAssetsDir(): string {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  return path.join(scriptDir, "assets", SHOWCASE_BOOK_ID);
}

function loadWoff2Base64(fileName: string): string {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const fontPath = path.join(scriptDir, "assets", "fonts", fileName);
  return readFileSync(fontPath).toString("base64");
}

function getEmbeddedFonts(): EmbeddedFontSet {
  if (!cachedFonts) {
    cachedFonts = {
      mastheadRegular: loadWoff2Base64("unifraktur-maguntia-400.woff2"),
      displayBold: loadWoff2Base64("cinzel-decorative-700.woff2"),
      bodyRegular: loadWoff2Base64("im-fell-english-400.woff2"),
      bodyItalic: loadWoff2Base64("im-fell-english-400-italic.woff2"),
    };
  }
  return cachedFonts;
}

function fontMasthead(prefix: string): string {
  return `'${prefix}-masthead', Georgia, serif`;
}

function fontDisplay(prefix: string): string {
  return `'${prefix}-display', Georgia, 'Times New Roman', serif`;
}

function fontBody(prefix: string): string {
  return `'${prefix}-body', Georgia, 'Times New Roman', serif`;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clampByte(value: number): number {
  const r = Math.round(value);
  return r < 0 ? 0 : r > 255 ? 255 : r;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function loadAssetLuminance(fileName: string): {
  readonly width: number;
  readonly height: number;
  readonly lum: Float32Array;
} {
  const filePath = path.join(resolveAssetsDir(), fileName);
  const decoded = decodePng(new Uint8Array(readFileSync(filePath)));
  const total = decoded.width * decoded.height;
  const lum = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    lum[i] = decoded.rgba[i * 4] / 255;
  }
  return { width: decoded.width, height: decoded.height, lum };
}

function sampleBilinear(
  lum: Float32Array,
  width: number,
  height: number,
  fx: number,
  fy: number,
): number {
  const cx = fx < 0 ? 0 : fx > width - 1 ? width - 1 : fx;
  const cy = fy < 0 ? 0 : fy > height - 1 ? height - 1 : fy;
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = cx - x0;
  const ty = cy - y0;

  const v00 = lum[y0 * width + x0];
  const v10 = lum[y0 * width + x1];
  const v01 = lum[y1 * width + x0];
  const v11 = lum[y1 * width + x1];
  const top = v00 + (v10 - v00) * tx;
  const bottom = v01 + (v11 - v01) * tx;
  return top + (bottom - top) * ty;
}

function addGlow(
  lum: Float32Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  intensity: number,
): void {
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));
  const invR2 = 1 / Math.max(1e-4, radius * radius);

  for (let y = minY; y <= maxY; y += 1) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      const d2 = (dx * dx + dy * dy) * invR2;
      if (d2 < 1) {
        const falloff = (1 - d2) * (1 - d2);
        const idx = y * width + x;
        lum[idx] = clamp01(lum[idx] + intensity * falloff);
      }
    }
  }
}

function drawBubbleRing(
  lum: Float32Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  alpha: number,
): void {
  const minX = Math.max(0, Math.floor(cx - radius - 2));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius + 2));
  const minY = Math.max(0, Math.floor(cy - radius - 2));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius + 2));

  for (let y = minY; y <= maxY; y += 1) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      const d = Math.hypot(dx, dy);
      const ring = clamp01(1.1 - Math.abs(d - radius)) * alpha;
      if (ring > 0) {
        const idx = y * width + x;
        lum[idx] = clamp01(lum[idx] + (0.95 - lum[idx]) * ring);
      }
    }
  }
}

function quantizeLuminanceFrame(lum: Float32Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const bayerRow = (y & 3) * 4;
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x;
      const bayer = (BAYER_4X4[bayerRow + (x & 3)] / 16 - 0.5) / 64;
      out[idx] = clampByte(clamp01(lum[idx] + bayer) * 255);
    }
  }
  return out;
}

interface MugshotPose {
  readonly delayMs: number;
  readonly headAngle: number;
  readonly headDx: number;
  readonly headDy: number;
  readonly boardAngle: number;
  readonly boardDx: number;
  readonly boardDy: number;
  readonly glint: number;
  readonly torchFlicker: number;
}

const MUGSHOT_SCRIPT: ReadonlyArray<MugshotPose> = [
  // Calm glare hold -> slow suspicious tilt left -> hold
  {
    delayMs: 420,
    headAngle: 0,
    headDx: 0,
    headDy: 0,
    boardAngle: 0,
    boardDx: 0,
    boardDy: 0,
    glint: 0.2,
    torchFlicker: 0,
  },
  {
    delayMs: 220,
    headAngle: -0.048,
    headDx: -2.2,
    headDy: 0.5,
    boardAngle: 0.025,
    boardDx: 1.0,
    boardDy: 0.6,
    glint: 0.26,
    torchFlicker: 0.012,
  },
  {
    delayMs: 460,
    headAngle: -0.072,
    headDx: -3.2,
    headDy: 0.9,
    boardAngle: 0.04,
    boardDx: 1.5,
    boardDy: 0.8,
    glint: 0.35,
    torchFlicker: 0.018,
  },
  // Whip up placard -> rapid 4-beat rattle
  {
    delayMs: 180,
    headAngle: -0.025,
    headDx: -1.0,
    headDy: -1.2,
    boardAngle: -0.06,
    boardDx: -1.8,
    boardDy: -2.8,
    glint: 0.3,
    torchFlicker: 0.006,
  },
  {
    delayMs: 140,
    headAngle: 0.035,
    headDx: 1.6,
    headDy: -1.0,
    boardAngle: -0.085,
    boardDx: -3.4,
    boardDy: -2.0,
    glint: 0.36,
    torchFlicker: -0.014,
  },
  {
    delayMs: 140,
    headAngle: -0.03,
    headDx: -1.4,
    headDy: 0.6,
    boardAngle: 0.082,
    boardDx: 3.2,
    boardDy: -1.2,
    glint: 0.4,
    torchFlicker: 0.016,
  },
  {
    delayMs: 140,
    headAngle: 0.04,
    headDx: 1.8,
    headDy: -0.8,
    boardAngle: -0.078,
    boardDx: -3.0,
    boardDy: -2.4,
    glint: 0.38,
    torchFlicker: -0.012,
  },
  {
    delayMs: 160,
    headAngle: -0.015,
    headDx: -0.6,
    headDy: 0.4,
    boardAngle: 0.062,
    boardDx: 2.4,
    boardDy: -0.6,
    glint: 0.34,
    torchFlicker: 0.01,
  },
  // Menacing forward lean hold -> sly tilt right -> stare hold
  {
    delayMs: 380,
    headAngle: 0.015,
    headDx: 0.5,
    headDy: 2.6,
    boardAngle: -0.02,
    boardDx: 0,
    boardDy: 1.8,
    glint: 0.42,
    torchFlicker: -0.018,
  },
  {
    delayMs: 240,
    headAngle: 0.058,
    headDx: 2.6,
    headDy: 0.8,
    boardAngle: -0.042,
    boardDx: -1.4,
    boardDy: 0.8,
    glint: 0.32,
    torchFlicker: 0.008,
  },
  {
    delayMs: 440,
    headAngle: 0.074,
    headDx: 3.3,
    headDy: 0.4,
    boardAngle: -0.05,
    boardDx: -1.8,
    boardDy: 0.5,
    glint: 0.36,
    torchFlicker: 0.018,
  },
  // Maniacal 3-beat cackle shudder -> exhale settle -> calm return
  {
    delayMs: 180,
    headAngle: 0.045,
    headDx: 2.0,
    headDy: -2.2,
    boardAngle: 0.04,
    boardDx: 1.8,
    boardDy: -1.8,
    glint: 0.4,
    torchFlicker: -0.015,
  },
  {
    delayMs: 160,
    headAngle: 0.068,
    headDx: 2.8,
    headDy: 1.4,
    boardAngle: -0.055,
    boardDx: -2.0,
    boardDy: 1.2,
    glint: 0.38,
    torchFlicker: 0.014,
  },
  {
    delayMs: 160,
    headAngle: 0.032,
    headDx: 1.4,
    headDy: -1.6,
    boardAngle: 0.03,
    boardDx: 1.2,
    boardDy: -1.2,
    glint: 0.34,
    torchFlicker: -0.01,
  },
  {
    delayMs: 360,
    headAngle: 0.014,
    headDx: 0.6,
    headDy: 0.6,
    boardAngle: -0.012,
    boardDx: -0.4,
    boardDy: 0.4,
    glint: 0.24,
    torchFlicker: 0.006,
  },
  {
    delayMs: 420,
    headAngle: 0,
    headDx: 0,
    headDy: 0.1,
    boardAngle: 0,
    boardDx: 0,
    boardDy: 0,
    glint: 0.2,
    torchFlicker: -0.004,
  },
];

function buildWantedMugshotApngDataUri(): string {
  const base = loadAssetLuminance("p1_base.png");
  const { width, height, lum: src } = base;
  const frames: Uint8Array[] = [];
  const frameDelays: number[] = [];

  for (let f = 0; f < MUGSHOT_SCRIPT.length; f += 1) {
    const pose = MUGSHOT_SCRIPT[f];
    const phase = (f / MUGSHOT_SCRIPT.length) * Math.PI * 2;
    const frameLum = new Float32Array(width * height);

    const cosH = Math.cos(-pose.headAngle);
    const sinH = Math.sin(-pose.headAngle);
    const headPivotX = width * 0.5;
    const headPivotY = height * 0.5;

    const cosB = Math.cos(-pose.boardAngle);
    const sinB = Math.sin(-pose.boardAngle);
    const boardPivotX = width * 0.5;
    const boardPivotY = height * 0.73;

    for (let y = 0; y < height; y += 1) {
      const ny = y / height;
      for (let x = 0; x < width; x += 1) {
        const nx = x / width;

        // Smooth elliptical region mask for head and wild hair (keeps prison wall stationary).
        const hd = Math.hypot((nx - 0.5) / 0.34, (ny - 0.3) / 0.25);
        const wHead = 1 - smoothstep(0.55, 1.0, hd);

        // Smooth rounded-box mask for wooden prison placard and hands.
        const bxDist = Math.max(0, Math.abs(nx - 0.5) - 0.22) / 0.14;
        const byDist = Math.max(0, Math.abs(ny - 0.72) - 0.09) / 0.08;
        const wBoard = (1 - smoothstep(0.0, 1.0, Math.hypot(bxDist, byDist))) * (1 - wHead);

        let sx = x;
        let sy = y;

        if (wHead > 0.001) {
          const rx = x - pose.headDx - headPivotX;
          const ry = y - pose.headDy - headPivotY;
          const wx = headPivotX + rx * cosH - ry * sinH;
          const wy = headPivotY + rx * sinH + ry * cosH;
          sx += (wx - x) * wHead;
          sy += (wy - y) * wHead;
        }

        if (wBoard > 0.001) {
          const rx = x - pose.boardDx - boardPivotX;
          const ry = y - pose.boardDy - boardPivotY;
          const wx = boardPivotX + rx * cosB - ry * sinB;
          const wy = boardPivotY + rx * sinB + ry * cosB;
          sx += (wx - x) * wBoard;
          sy += (wy - y) * wBoard;
        }

        const sampled = sampleBilinear(src, width, height, sx, sy);
        // Dungeon torchlight breathing across upper stone wall.
        const torchWave = (1 - smoothstep(0.0, 0.72, ny)) * (0.03 * Math.sin(phase + nx * 2.5));
        frameLum[y * width + x] = clamp01(sampled + pose.torchFlicker + torchWave);
      }
    }

    addGlow(
      frameLum,
      width,
      height,
      width * 0.445 + pose.headDx,
      height * 0.32 + pose.headDy,
      3.5,
      pose.glint,
    );
    addGlow(
      frameLum,
      width,
      height,
      width * 0.555 + pose.headDx,
      height * 0.32 + pose.headDy,
      3.5,
      pose.glint,
    );

    frames.push(quantizeLuminanceFrame(frameLum, width, height));
    frameDelays.push(pose.delayMs);
  }

  return apngToDataUri(
    encodeIndexedApng({
      width,
      height,
      frames,
      delayNum: PAGE_1_FRAME_MS,
      delayDen: 1000,
      frameDelays,
      palette: SEPIA_PALETTE,
    }),
  );
}

function buildOwlPostApngDataUri(): string {
  const loaded = ["p2_f1.png", "p2_f2.png", "p2_f3.png", "p2_f4.png"].map((name) =>
    loadAssetLuminance(name),
  );
  const { width, height } = loaded[0];
  const sequence = [0, 1, 2, 1, 2, 3, 2, 3, 2, 1, 2, 1];
  const frameDelays = [520, 280, 240, 220, 200, 500, 260, 460, 280, 380, 320, 360];
  const frames: Uint8Array[] = [];

  for (let i = 0; i < sequence.length; i += 1) {
    const baseLum = loaded[sequence[i]].lum;
    const phase = (i / sequence.length) * Math.PI * 2;
    const flicker = Math.sin(phase) * 0.015;
    const flutterDy = Math.sin(phase * 2) * 1.1;
    const flutterDx = Math.cos(phase * 3) * 0.8;
    const frameLum = new Float32Array(width * height);

    for (let y = 0; y < height; y += 1) {
      const ny = y / height;
      // Subtle wing-flutter bob focused in the upper owl flight canopy.
      const wingMask = (1 - smoothstep(0.28, 0.72, ny)) * smoothstep(0.05, 0.2, ny);
      for (let x = 0; x < width; x += 1) {
        const nx = x / width;
        const edgeMask = smoothstep(0.04, 0.14, nx) * (1 - smoothstep(0.86, 0.96, nx));
        const mask = wingMask * edgeMask;
        const idx = y * width + x;
        const lumVal =
          mask > 0.01
            ? sampleBilinear(baseLum, width, height, x - flutterDx * mask, y - flutterDy * mask)
            : baseLum[idx];
        frameLum[idx] = clamp01(lumVal + flicker);
      }
    }

    // Subtle gas-lamp pulse in upper mailroom rafters.
    const lampPulse = 0.08 + 0.05 * Math.sin(phase * 3);
    addGlow(frameLum, width, height, width * 0.5, height * 0.18, 22, lampPulse);
    frames.push(quantizeLuminanceFrame(frameLum, width, height));
  }

  return apngToDataUri(
    encodeIndexedApng({
      width,
      height,
      frames,
      delayNum: PAGE_2_FRAME_MS,
      delayDen: 1000,
      frameDelays,
      palette: SEPIA_PALETTE,
    }),
  );
}

function buildAerialSportsApngDataUri(): string {
  const loaded = ["p3_f1.png", "p3_f2.png", "p3_f3.png"].map((name) => loadAssetLuminance(name));
  const { width, height } = loaded[0];
  const sequence = [0, 1, 2, 1, 2, 1, 0, 1, 2, 1, 2, 1];
  const frameDelays = [520, 280, 480, 200, 180, 260, 540, 240, 480, 200, 280, 420];
  const frames: Uint8Array[] = [];

  for (let i = 0; i < sequence.length; i += 1) {
    const t = i / sequence.length;
    const phase = t * Math.PI * 2;
    const baseLum = loaded[sequence[i]].lum;
    const windDy = Math.sin(phase * 2) * 1.2;
    const flicker = Math.sin(phase) * 0.012;
    const frameLum = new Float32Array(width * height);

    for (let y = 0; y < height; y += 1) {
      const ny = y / height;
      const midMask = smoothstep(0.12, 0.28, ny) * (1 - smoothstep(0.74, 0.9, ny));
      for (let x = 0; x < width; x += 1) {
        const nx = x / width;
        const edgeMask = smoothstep(0.06, 0.18, nx) * (1 - smoothstep(0.82, 0.94, nx));
        const mask = midMask * edgeMask;
        const idx = y * width + x;
        const lumVal =
          mask > 0.01 ? sampleBilinear(baseLum, width, height, x, y - windDy * mask) : baseLum[idx];
        frameLum[idx] = clamp01(lumVal + flicker);
      }
    }

    // Trailing golden orb glints arcing across the pitch.
    for (let g = 0; g < 3; g += 1) {
      const u = (t + g * 0.29) % 1;
      const gx = width * (0.34 + 0.34 * (0.5 + 0.5 * Math.sin(u * Math.PI * 2 + g)));
      const gy = height * (0.28 + 0.18 * Math.cos(u * Math.PI * 2 + g * 1.4));
      const glint = 0.14 + 0.12 * Math.sin(u * Math.PI);
      addGlow(frameLum, width, height, gx, gy, 5.5, glint);
    }

    frames.push(quantizeLuminanceFrame(frameLum, width, height));
  }

  return apngToDataUri(
    encodeIndexedApng({
      width,
      height,
      frames,
      delayNum: PAGE_3_FRAME_MS,
      delayDen: 1000,
      frameDelays,
      palette: SEPIA_PALETTE,
    }),
  );
}

interface ApothecaryBeat {
  readonly delayMs: number;
  readonly energy: number;
  readonly frogHop: number;
}

const APOTHECARY_SCRIPT: ReadonlyArray<ApothecaryBeat> = [
  // Calm simmer intro
  { delayMs: 420, energy: 0.35, frogHop: 0.0 },
  { delayMs: 340, energy: 0.45, frogHop: 0.15 },
  { delayMs: 280, energy: 0.65, frogHop: 0.35 },
  { delayMs: 220, energy: 0.85, frogHop: 0.65 },
  // Effervescent boil surge with startled frog double-hop
  { delayMs: 180, energy: 1.1, frogHop: 1.0 },
  { delayMs: 150, energy: 1.25, frogHop: 0.45 },
  { delayMs: 150, energy: 1.3, frogHop: 1.15 },
  { delayMs: 180, energy: 1.15, frogHop: 0.8 },
  { delayMs: 240, energy: 0.95, frogHop: 0.3 },
  // Gentle settle back to calm simmer
  { delayMs: 320, energy: 0.75, frogHop: 0.1 },
  { delayMs: 380, energy: 0.55, frogHop: 0.0 },
  { delayMs: 400, energy: 0.45, frogHop: 0.05 },
  { delayMs: 440, energy: 0.38, frogHop: 0.0 },
  { delayMs: 460, energy: 0.35, frogHop: 0.0 },
];

function buildApothecaryApngDataUri(): string {
  const base = loadAssetLuminance("p4_base.png");
  const { width, height, lum: src } = base;
  const frames: Uint8Array[] = [];
  const frameDelays: number[] = [];

  for (let f = 0; f < APOTHECARY_SCRIPT.length; f += 1) {
    const beat = APOTHECARY_SCRIPT[f];
    const t = f / APOTHECARY_SCRIPT.length;
    const phase = t * Math.PI * 2;
    const frameLum = new Float32Array(width * height);
    const flicker = Math.sin(phase * 3) * 0.012 * beat.energy;

    const witchDy = Math.sin(phase * 2) * (1.2 * beat.energy);
    const frogDy = beat.frogHop * 3.1;

    for (let y = 0; y < height; y += 1) {
      const ny = y / height;
      for (let x = 0; x < width; x += 1) {
        const nx = x / width;

        // Rising smoke swirl region on the right above cauldron.
        const smokeMask =
          smoothstep(0.44, 0.56, nx) *
          (1 - smoothstep(0.74, 0.86, nx)) *
          (1 - smoothstep(0.48, 0.62, ny));

        // Cheerful witch bobbing gently behind cauldron.
        const wd = Math.hypot((nx - 0.48) / 0.2, (ny - 0.36) / 0.26);
        const wWitch = 1 - smoothstep(0.55, 1.0, wd);

        // Startled frog hopping on the counter.
        const fd = Math.hypot((nx - 0.73) / 0.09, (ny - 0.78) / 0.11);
        const wFrog = 1 - smoothstep(0.45, 1.0, fd);

        let sx = x;
        let sy = y;
        if (smokeMask > 0.001) {
          sx += Math.sin(phase * 2 - ny * 11) * (2.6 * beat.energy) * smokeMask;
          sy += 1.9 * ((t * 2) % 1) * smokeMask;
        }
        if (wWitch > 0.001) {
          sy -= witchDy * wWitch;
        }
        if (wFrog > 0.001) {
          sy += frogDy * wFrog;
        }

        frameLum[y * width + x] = clamp01(sampleBilinear(src, width, height, sx, sy) + flicker);
      }
    }

    // Flickering warm halos around the 4 floating candles (flaring during boil surge).
    const candles: ReadonlyArray<readonly [number, number, number]> = [
      [width * 0.315, height * 0.25, 0],
      [width * 0.202, height * 0.43, 1.7],
      [width * 0.734, height * 0.22, 3.1],
      [width * 0.8, height * 0.37, 4.5],
    ];
    for (const [cx, cy, off] of candles) {
      const pulse = (0.12 + 0.08 * Math.sin(phase * 3 + off)) * (0.85 + 0.3 * beat.energy);
      addGlow(frameLum, width, height, cx, cy, 13, pulse);
    }

    // Rising glowing cauldron bubbles popping above the rim.
    const bubbleCount = 6;
    for (let b = 0; b < bubbleCount; b += 1) {
      const u = (t * 2 + b / bubbleCount) % 1;
      const bx = width * (0.47 + ((b * 0.037) % 0.14)) + Math.sin(u * Math.PI * 2 + b) * 4.5;
      const by = height * (0.62 - u * 0.25);
      const radius = (2.1 + Math.sin(u * Math.PI) * 2.6) * (0.85 + 0.2 * beat.energy);
      const alpha = smoothstep(0, 0.14, u) * (1 - smoothstep(0.75, 1, u));
      addGlow(frameLum, width, height, bx, by, radius * 2.5, alpha * 0.22 * beat.energy);
      drawBubbleRing(frameLum, width, height, bx, by, radius, alpha * 0.88);
    }

    frames.push(quantizeLuminanceFrame(frameLum, width, height));
    frameDelays.push(beat.delayMs);
  }

  return apngToDataUri(
    encodeIndexedApng({
      width,
      height,
      frames,
      delayNum: PAGE_4_FRAME_MS,
      delayDen: 1000,
      frameDelays,
      palette: SEPIA_PALETTE,
    }),
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderFontStyle(prefix: string): string {
  const fonts = getEmbeddedFonts();
  return `<style>
    @font-face {
      font-family: "${prefix}-masthead";
      font-weight: 400;
      font-style: normal;
      src: url(data:font/woff2;base64,${fonts.mastheadRegular}) format("woff2");
    }
    @font-face {
      font-family: "${prefix}-display";
      font-weight: 700;
      font-style: normal;
      src: url(data:font/woff2;base64,${fonts.displayBold}) format("woff2");
    }
    @font-face {
      font-family: "${prefix}-body";
      font-weight: 400;
      font-style: normal;
      src: url(data:font/woff2;base64,${fonts.bodyRegular}) format("woff2");
    }
    @font-face {
      font-family: "${prefix}-body";
      font-weight: 400;
      font-style: italic;
      src: url(data:font/woff2;base64,${fonts.bodyItalic}) format("woff2");
    }
  </style>`;
}

function renderSharedDefs(prefix: string): string {
  return `<defs>
    <linearGradient id="${prefix}-paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ebe0c7" />
      <stop offset="55%" stop-color="#e2d4b4" />
      <stop offset="100%" stop-color="#d5c39c" />
    </linearGradient>
    <radialGradient id="${prefix}-age-vignette" cx="50%" cy="48%" r="72%">
      <stop offset="64%" stop-color="#d5c39c" stop-opacity="0" />
      <stop offset="100%" stop-color="#7c6342" stop-opacity="0.3" />
    </radialGradient>
    <filter id="${prefix}-photo-shadow" x="-8%" y="-8%" width="116%" height="116%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#19140e" flood-opacity="0.28" />
    </filter>
    <pattern id="${prefix}-grain" width="120" height="120" patternUnits="userSpaceOnUse">
      <circle cx="18" cy="24" r="1.1" fill="#6b563c" opacity="0.11" />
      <circle cx="67" cy="14" r="0.9" fill="#5b4932" opacity="0.09" />
      <circle cx="96" cy="58" r="1.2" fill="#755f42" opacity="0.1" />
      <circle cx="34" cy="88" r="1.0" fill="#5e4b34" opacity="0.09" />
      <circle cx="84" cy="102" r="0.9" fill="#6f5b41" opacity="0.1" />
    </pattern>
  </defs>`;
}

function renderPaperShell(prefix: string): string {
  return `
  <rect width="${VIEWBOX_WIDTH}" height="${VIEWBOX_HEIGHT}" fill="url(#${prefix}-paper)" />
  <rect width="${VIEWBOX_WIDTH}" height="${VIEWBOX_HEIGHT}" fill="url(#${prefix}-grain)" />
  <rect width="${VIEWBOX_WIDTH}" height="${VIEWBOX_HEIGHT}" fill="url(#${prefix}-age-vignette)" />
  <rect x="28" y="28" width="944" height="1358" fill="none" stroke="#1d1812" stroke-width="2.6" />
  <rect x="36" y="36" width="928" height="1342" fill="none" stroke="#1d1812" stroke-width="0.9" />`;
}

function renderFolioHeader(prefix: string, sectionLabel: string, pageNum: number): string {
  return `
  <g fill="#1d1812">
    <text x="52" y="70" font-family="${fontDisplay(prefix)}" font-size="13" font-weight="700" letter-spacing="1.5">${escapeXml(sectionLabel)}</text>
    <text x="500" y="71" font-family="${fontMasthead(prefix)}" font-size="22" text-anchor="middle">The Daily Prophet</text>
    <text x="948" y="70" font-family="${fontDisplay(prefix)}" font-size="13" font-weight="700" letter-spacing="1.5" text-anchor="end">PAGE ${pageNum} OF 4</text>
    <line x1="52" y1="82" x2="948" y2="82" stroke="#1d1812" stroke-width="2.4" />
    <line x1="52" y1="87" x2="948" y2="87" stroke="#1d1812" stroke-width="0.8" />
  </g>`;
}

function renderColumnParagraphs(
  prefix: string,
  x: number,
  startY: number,
  lineHeight: number,
  lines: ReadonlyArray<string>,
  options?: { readonly dropCap?: string; readonly fontSize?: number },
): string {
  const fontSize = options?.fontSize ?? 17;
  const parts: string[] = [];
  let y = startY;

  if (options?.dropCap) {
    parts.push(
      `<rect x="${x}" y="${y - 4}" width="42" height="44" fill="#1d1812" />`,
      `<text x="${x + 21}" y="${y + 31}" text-anchor="middle" font-family="${fontMasthead(prefix)}" font-size="36" fill="#ebe0c7">${escapeXml(options.dropCap)}</text>`,
    );
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.length === 0) {
      y += lineHeight * 0.55;
      continue;
    }
    const indent = options?.dropCap && i < 2 ? 50 : 0;
    parts.push(
      `<text x="${x + indent}" y="${y + 13}" font-family="${fontBody(prefix)}" font-size="${fontSize}" fill="#211b14">${escapeXml(line)}</text>`,
    );
    y += lineHeight;
  }
  return parts.join("\n    ");
}

function renderApngPlate(
  prefix: string,
  dataUri: string,
  x: number,
  y: number,
  w: number,
  h: number,
  caption: string,
): string {
  return `
  <g filter="url(#${prefix}-photo-shadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h + 36}" fill="#f1e8d1" stroke="#1d1812" stroke-width="2.2" />
    <rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 16}" fill="#1a140e" stroke="#1d1812" stroke-width="1.2" />
    <image href="${dataUri}" x="${x + 10}" y="${y + 10}" width="${w - 20}" height="${h - 20}" preserveAspectRatio="xMidYMid slice" />
    <text x="${x + w * 0.5}" y="${y + h + 22}" text-anchor="middle" font-family="${fontBody(prefix)}" font-style="italic" font-size="13.5" fill="#261e15">${escapeXml(caption)}</text>
  </g>`;
}

function buildPage1(mugshotApngUri: string): string {
  const prefix = "p1";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}" width="${VIEWBOX_WIDTH}" height="${VIEWBOX_HEIGHT}" data-animated="true" data-frame-ms="${PAGE_1_FRAME_MS}">
  ${renderFontStyle(prefix)}
  ${renderSharedDefs(prefix)}
  ${renderPaperShell(prefix)}

  <!-- Ornate Daily Prophet Masthead -->
  <g fill="#181410">
    <line x1="52" y1="54" x2="948" y2="54" stroke="#181410" stroke-width="3" />
    <text x="500" y="118" text-anchor="middle" font-family="${fontMasthead(prefix)}" font-size="78" letter-spacing="1">The Daily Prophet</text>
    <text x="500" y="142" text-anchor="middle" font-family="${fontBody(prefix)}" font-size="13.5" font-style="italic" letter-spacing="1.6">“The Wizard World’s Beguiling Broadsheet of Choice”</text>

    <line x1="52" y1="154" x2="948" y2="154" stroke="#181410" stroke-width="1.4" />
    <text x="56" y="174" font-family="${fontDisplay(prefix)}" font-size="11.5" font-weight="700" letter-spacing="1.2">VOL. CXII • NO. 390</text>
    <text x="500" y="174" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="11.5" font-weight="700" letter-spacing="1.4">LONDON • EVENING OWL POST</text>
    <text x="944" y="174" text-anchor="end" font-family="${fontDisplay(prefix)}" font-size="11.5" font-weight="700" letter-spacing="1.2">PRICE: 5 KNUTS</text>
    <line x1="52" y1="184" x2="948" y2="184" stroke="#181410" stroke-width="2.4" />
  </g>

  <!-- Reverse-out Exclusive Ribbon -->
  <rect x="270" y="198" width="460" height="30" fill="#181410" />
  <text x="500" y="218" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="13.5" font-weight="700" letter-spacing="2.2" fill="#ebe0c7">EXCLUSIVE • SPECIAL EDITION</text>

  <!-- Main Wanted Headline -->
  <g font-family="${fontDisplay(prefix)}" text-anchor="middle">
    <text x="500" y="284" font-size="50" font-weight="700" letter-spacing="1.5" fill="#181410">HAVE YOU SEEN</text>
    <text x="500" y="346" font-size="56" font-weight="700" letter-spacing="1.8" fill="#721f17">THIS WIZARD?</text>
    <line x1="90" y1="364" x2="910" y2="364" stroke="#181410" stroke-width="1.6" />
  </g>

  <!-- Centerpiece Animated Cartoon Azkaban Mugshot -->
  ${renderApngPlate(
    prefix,
    mugshotApngUri,
    270,
    382,
    460,
    610,
    "Moving Plate I: Prisoner XY 390 photographed shortly before breakout.",
  )}

  <!-- Left Side Strip -->
  <g>
    <rect x="52" y="382" width="196" height="646" fill="#dfd0ae" stroke="#181410" stroke-width="1.4" />
    <text x="150" y="414" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="13.5" font-weight="700" letter-spacing="0.8" fill="#721f17">SIGHTED NEAR</text>
    <text x="150" y="434" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="13.5" font-weight="700" letter-spacing="0.8" fill="#721f17">HOGSMEADE</text>
    <line x1="68" y1="448" x2="232" y2="448" stroke="#181410" stroke-width="1" />
    ${renderColumnParagraphs(
      prefix,
      66,
      468,
      24,
      [
        "assers-by spotted",
        "a wild-haired man",
        "clutching a battered",
        "wooden prison sign",
        "along the foggy lane",
        "above the village.",
        "",
        "Witnesses heard loud",
        "cackling before mist",
        "swallowed the road.",
        "",
        "Dementor patrols",
        "were dispatched to",
        "guard every tavern",
        "and sweetshop door",
        "before nightfall.",
        "",
        "Shopkeepers advised",
        "to bolt chimney flues.",
      ],
      { dropCap: "P", fontSize: 16 },
    )}
  </g>

  <!-- Right Side Strip -->
  <g>
    <rect x="752" y="382" width="196" height="430" fill="#dfd0ae" stroke="#181410" stroke-width="1.4" />
    <text x="850" y="414" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="13.5" font-weight="700" letter-spacing="0.8" fill="#181410">MINISTRY</text>
    <text x="850" y="434" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="13.5" font-weight="700" letter-spacing="0.8" fill="#181410">STATEMENT</text>
    <line x1="768" y1="448" x2="932" y2="448" stroke="#181410" stroke-width="1" />
    ${renderColumnParagraphs(
      prefix,
      766,
      468,
      24,
      [
        "Officials insisted the",
        "sea fortress remains",
        "wholly impenetrable,",
        "calling rumors of a",
        "loose inmate “grossly",
        "exaggerated.”",
        "",
        "Yet three hundred",
        "Aurors boarded the",
        "midnight ferry with",
        "lanterns blazing.",
        "",
        "Owl Post desks now",
        "run round the clock.",
      ],
      { fontSize: 16 },
    )}

    <rect x="752" y="832" width="196" height="196" fill="#181410" />
    <text x="850" y="870" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="13" font-weight="700" letter-spacing="1.1" fill="#ebe0c7">BOUNTY REWARD</text>
    <line x1="772" y1="884" x2="928" y2="884" stroke="#ebe0c7" stroke-width="0.9" />
    <text x="850" y="932" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="33" font-weight="700" fill="#f3d89b">10,000</text>
    <text x="850" y="962" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="15.5" font-weight="700" letter-spacing="1.6" fill="#ebe0c7">GALLEONS</text>
    <text x="850" y="998" text-anchor="middle" font-family="${fontBody(prefix)}" font-size="13.5" font-style="italic" fill="#dfd0ae">Send urgent owls to</text>
    <text x="850" y="1016" text-anchor="middle" font-family="${fontBody(prefix)}" font-size="13.5" font-style="italic" fill="#dfd0ae">Whitehall Desk Four</text>
  </g>

  <!-- Bottom Warning Banner and Lead Copy -->
  <g>
    <rect x="52" y="1050" width="896" height="72" fill="#181410" />
    <text x="500" y="1082" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="17" font-weight="700" letter-spacing="1.6" fill="#ebe0c7">APPROACH WITH EXTREME CAUTION</text>
    <text x="500" y="1108" text-anchor="middle" font-family="${fontBody(prefix)}" font-size="14.5" font-style="italic" letter-spacing="0.9" fill="#f3d89b">Do not attempt to use magic against this man — alert the Ministry immediately</text>

    <line x1="500" y1="1142" x2="500" y2="1352" stroke="#181410" stroke-width="0.9" opacity="0.65" />
    ${renderColumnParagraphs(
      prefix,
      52,
      1146,
      25,
      [
        "BYLINE: RITA SKEETER • SPECIAL CORRESPONDENT",
        "",
        "Not since the dark winters of 1981 has a single wanted poster",
        "rattled so many teacups across Diagon Alley. Even seasoned",
        "Aurors admit prisoner XY 390 refuses to sit still in newsprint,",
        "rattling his weathered Azkaban placard at startled readers.",
        "",
        "Full report on chaotic Owl Post dispatches inside on Page 2.",
      ],
      { fontSize: 16.5 },
    )}

    ${renderColumnParagraphs(
      prefix,
      524,
      1146,
      25,
      [
        "IN TODAY’S FOUR-PAGE EDITION",
        "",
        "• Page 2: Ministry Owl Post buried under frantic sightings.",
        "• Page 3: Chudley Cannons near historic Cup Final upset.",
        "• Page 4: Bubbling cauldron brew delights Diagon Alley.",
        "",
        "Curl any page corner or zoom in to inspect the moving ink.",
      ],
      { fontSize: 16.5 },
    )}
  </g>
</svg>`;
}

function buildPage2(owlPostApngUri: string): string {
  const prefix = "p2";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}" width="${VIEWBOX_WIDTH}" height="${VIEWBOX_HEIGHT}" data-animated="true" data-frame-ms="${PAGE_2_FRAME_MS}">
  ${renderFontStyle(prefix)}
  ${renderSharedDefs(prefix)}
  ${renderPaperShell(prefix)}
  ${renderFolioHeader(prefix, "MINISTRY DISPATCH", 2)}

  <!-- Headline -->
  <g text-anchor="middle">
    <text x="500" y="146" font-family="${fontDisplay(prefix)}" font-size="38" font-weight="700" letter-spacing="1" fill="#181410">OWL POST BURIED IN</text>
    <text x="500" y="192" font-family="${fontDisplay(prefix)}" font-size="34" font-weight="700" letter-spacing="1.2" fill="#721f17">FRANTIC SIGHTINGS</text>
    <text x="500" y="224" font-family="${fontBody(prefix)}" font-size="18.5" font-style="italic" fill="#32281d">Thousands of tip-off scrolls flood Whitehall mailroom after front-page alert</text>
    <line x1="52" y1="240" x2="948" y2="240" stroke="#181410" stroke-width="1.6" />
  </g>

  <!-- Large Keyframe-Animated Owl Post APNG Plate -->
  ${renderApngPlate(
    prefix,
    owlPostApngUri,
    170,
    258,
    660,
    495,
    "Moving Plate II: Head clerk Barnaby Finch besieged by incoming sighting owls.",
  )}

  <!-- Two Columns + Enchanted Weather Box -->
  <g>
    <line x1="596" y1="816" x2="596" y2="1336" stroke="#181410" stroke-width="0.9" opacity="0.65" />

    <text x="52" y="832" font-family="${fontDisplay(prefix)}" font-size="12" font-weight="700" letter-spacing="0.8" fill="#181410">BYLINE: BARNABY FINCH • WHITEHALL DESK</text>
    ${renderColumnParagraphs(
      prefix,
      52,
      852,
      26,
      [
        "arn-owls swooped through every high",
        "lancet window before breakfast as alarmed",
        "citizens posted sightings from Cornwall",
        "to Inverness.",
        "",
        "“Four hundred wax-sealed scrolls landed on",
        "my desk in three minutes,” panted senior",
        "sorter Arthur Pendelton, clutching his hat.",
        "“Half claimed the suspect was seen buying",
        "cauldron cakes; the rest swore he turned into",
        "a shaggy black hound near King’s Cross.”",
        "",
        "Ministry clerks have requisitioned twenty",
        "extra brass sorting scales and reinforced",
        "parchment trays until order is restored.",
        "",
        "All verified tips qualify for the full reward.",
      ],
      { dropCap: "B", fontSize: 17 },
    )}

    <rect x="620" y="818" width="328" height="276" fill="#dfd0ae" stroke="#181410" stroke-width="1.6" />
    <text x="784" y="852" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="15" font-weight="700" letter-spacing="1.2" fill="#181410">ENCHANTED WEATHER</text>
    <line x1="642" y1="866" x2="926" y2="866" stroke="#181410" stroke-width="1" />
    <text x="642" y="900" font-family="${fontBody(prefix)}" font-size="16" font-weight="700" fill="#181410">North Sea:</text>
    <text x="926" y="900" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16" fill="#211b14">Icy squalls, zero sun</text>
    <text x="642" y="940" font-family="${fontBody(prefix)}" font-size="16" font-weight="700" fill="#181410">Hogsmeade:</text>
    <text x="926" y="940" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16" fill="#211b14">Chilly fog after dusk</text>
    <text x="642" y="980" font-family="${fontBody(prefix)}" font-size="16" font-weight="700" fill="#181410">London:</text>
    <text x="926" y="980" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16" fill="#211b14">Brisk tailwinds East</text>
    <text x="642" y="1020" font-family="${fontBody(prefix)}" font-size="16" font-weight="700" fill="#181410">Devon:</text>
    <text x="926" y="1020" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16" fill="#211b14">Mild rain, double arcs</text>
    <line x1="642" y1="1044" x2="926" y2="1044" stroke="#181410" stroke-width="0.9" />
    <text x="784" y="1072" text-anchor="middle" font-family="${fontBody(prefix)}" font-size="14.5" font-style="italic" fill="#32281d">Guild of Cloud Watchers</text>

    <rect x="620" y="1116" width="328" height="218" fill="none" stroke="#181410" stroke-width="1.5" />
    <text x="784" y="1150" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="14.5" font-weight="700" fill="#721f17">OWL POST NOTICE</text>
    <line x1="642" y1="1164" x2="926" y2="1164" stroke="#181410" stroke-width="0.9" />
    ${renderColumnParagraphs(
      prefix,
      642,
      1184,
      25,
      [
        "Households are reminded to",
        "keep biscuit tins stocked for",
        "overworked post owls resting",
        "between midnight deliveries.",
        "Tawny owls prefer bacon rind.",
      ],
      { fontSize: 16 },
    )}
  </g>
</svg>`;
}

function buildPage3(sportsApngUri: string): string {
  const prefix = "p3";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}" width="${VIEWBOX_WIDTH}" height="${VIEWBOX_HEIGHT}" data-animated="true" data-frame-ms="${PAGE_3_FRAME_MS}">
  ${renderFontStyle(prefix)}
  ${renderSharedDefs(prefix)}
  ${renderPaperShell(prefix)}
  ${renderFolioHeader(prefix, "AERIAL SPORTS", 3)}

  <!-- Sports Headline -->
  <g text-anchor="middle">
    <text x="500" y="146" font-family="${fontDisplay(prefix)}" font-size="36" font-weight="700" letter-spacing="0.9" fill="#181410">CANNONS NEAR HISTORIC</text>
    <text x="500" y="192" font-family="${fontDisplay(prefix)}" font-size="32" font-weight="700" letter-spacing="1.1" fill="#721f17">GALE-FORCE CUP UPSET</text>
    <text x="500" y="224" font-family="${fontBody(prefix)}" font-size="18.5" font-style="italic" fill="#32281d">Seeker plunges through cloudburst in thrilling duel for the winged Golden Orb</text>
    <line x1="52" y1="240" x2="948" y2="240" stroke="#181410" stroke-width="1.6" />
  </g>

  <!-- Large Keyframe-Animated Aerial Sports APNG Plate -->
  ${renderApngPlate(
    prefix,
    sportsApngUri,
    160,
    258,
    680,
    510,
    "Moving Plate III: Seeker banks steeply past the center hoop chasing the golden orb.",
  )}

  <!-- Match Scorecard -->
  <g>
    <rect x="80" y="824" width="840" height="66" fill="#dfd0ae" stroke="#181410" stroke-width="1.8" />
    <text x="275" y="866" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="22" font-weight="700" fill="#181410">CANNONS  190</text>
    <text x="500" y="864" text-anchor="middle" font-family="${fontBody(prefix)}" font-size="18" font-style="italic" fill="#721f17">Final Score</text>
    <text x="725" y="866" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="22" font-weight="700" fill="#181410">HARPIES  180</text>
  </g>

  <!-- Report and Standings -->
  <g>
    <line x1="606" y1="916" x2="606" y2="1334" stroke="#181410" stroke-width="0.9" opacity="0.65" />

    <text x="52" y="936" font-family="${fontDisplay(prefix)}" font-size="12" font-weight="700" letter-spacing="0.8" fill="#181410">BYLINE: GARETH QUINT • STADIUM BOX</text>
    ${renderColumnParagraphs(
      prefix,
      52,
      956,
      26,
      [
        "or the first time in ninety-seven seasons,",
        "Chudley supporters threw bright orange hats",
        "into the storm clouds as their young Seeker",
        "out-dived the league favorites.",
        "",
        "Diving vertically between the outer brass",
        "hoops while wind tore at his wool cloak, the",
        "rookie closed within inches of the darting",
        "orb before snatching victory on the third",
        "pass over the pitch.",
        "",
        "“Even the team mascot wept,” cheered coach",
        "Ragmar Dorkins after touchdown.",
      ],
      { dropCap: "F", fontSize: 17 },
    )}

    <rect x="628" y="918" width="320" height="410" fill="#dfd0ae" stroke="#181410" stroke-width="1.6" />
    <text x="788" y="954" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="15" font-weight="700" letter-spacing="1.2" fill="#181410">LEAGUE STANDINGS</text>
    <line x1="648" y1="968" x2="928" y2="968" stroke="#181410" stroke-width="1.1" />
    <text x="648" y="1004" font-family="${fontBody(prefix)}" font-size="16.5" fill="#181410">1. Holyhead Harpies</text>
    <text x="928" y="1004" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16.5" fill="#211b14">640 pts</text>
    <text x="648" y="1046" font-family="${fontBody(prefix)}" font-size="16.5" fill="#181410">2. Montrose Magpies</text>
    <text x="928" y="1046" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16.5" fill="#211b14">610 pts</text>
    <text x="648" y="1088" font-family="${fontBody(prefix)}" font-size="16.5" fill="#181410">3. Falmouth Falcons</text>
    <text x="928" y="1088" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16.5" fill="#211b14">550 pts</text>
    <text x="648" y="1130" font-family="${fontBody(prefix)}" font-size="16.5" fill="#181410">4. Appleby Arrows</text>
    <text x="928" y="1130" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16.5" fill="#211b14">490 pts</text>
    <text x="648" y="1172" font-family="${fontBody(prefix)}" font-size="16.5" fill="#721f17">5. Chudley Cannons</text>
    <text x="928" y="1172" text-anchor="end" font-family="${fontBody(prefix)}" font-size="16.5" fill="#721f17">410 pts</text>
    <line x1="648" y1="1202" x2="928" y2="1202" stroke="#181410" stroke-width="0.9" />
    <text x="788" y="1238" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="13" font-weight="700" fill="#721f17">NEXT FIXTURE</text>
    <text x="788" y="1268" text-anchor="middle" font-family="${fontBody(prefix)}" font-size="15.5" fill="#211b14">Cannons vs. Arrows • Sat 3 PM</text>
    <text x="788" y="1296" text-anchor="middle" font-family="${fontBody(prefix)}" font-size="14.5" font-style="italic" fill="#32281d">Charmed waterproof cloaks advised</text>
  </g>
</svg>`;
}

function buildPage4(apothecaryApngUri: string): string {
  const prefix = "p4";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}" width="${VIEWBOX_WIDTH}" height="${VIEWBOX_HEIGHT}" data-animated="true" data-frame-ms="${PAGE_4_FRAME_MS}">
  ${renderFontStyle(prefix)}
  ${renderSharedDefs(prefix)}
  ${renderPaperShell(prefix)}
  ${renderFolioHeader(prefix, "ALMANAC & CLASSIFIEDS", 4)}

  <!-- Top Section: Cartoon Apothecary Plate + Article -->
  <g>
    <text x="52" y="142" font-family="${fontDisplay(prefix)}" font-size="30" font-weight="700" letter-spacing="0.8" fill="#181410">BUBBLING BREW DELIGHTS</text>
    <text x="52" y="178" font-family="${fontDisplay(prefix)}" font-size="22" font-weight="700" fill="#721f17">DIAGON ALLEY POTIONEERS</text>
    <line x1="52" y1="194" x2="948" y2="194" stroke="#181410" stroke-width="1.5" />

    ${renderApngPlate(
      prefix,
      apothecaryApngUri,
      52,
      214,
      520,
      390,
      "Moving Plate IV: Madam Primrose testing effervescent moonlight foam.",
    )}

    ${renderColumnParagraphs(
      prefix,
      596,
      224,
      26,
      [
        "pothecaries crowded outside",
        "Primrose’s shop this morning",
        "as radiant silver bubbles",
        "floated out of her pewter",
        "cauldron and popped into",
        "scented lavender smoke rings.",
        "",
        "Paired with four levitating",
        "beeswax tapers and a rather",
        "startled counter-top toad, the",
        "self-simmering elixir cures",
        "winter frostbite in one sip.",
        "",
        "“Never stir widdershins,”",
        "Primrose laughed as foam",
        "overflowed the wooden bench.",
      ],
      { dropCap: "A", fontSize: 17 },
    )}
  </g>

  <!-- Classifieds Grid -->
  <g>
    <line x1="52" y1="676" x2="948" y2="676" stroke="#181410" stroke-width="2.4" />
    <text x="500" y="714" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="21" font-weight="700" letter-spacing="2.2" fill="#181410">CLASSIFIEDS &amp; CURIOSITIES</text>
    <line x1="52" y1="730" x2="948" y2="730" stroke="#181410" stroke-width="1.2" />

    <rect x="52" y="754" width="282" height="252" fill="#dfd0ae" stroke="#181410" stroke-width="1.5" />
    <text x="193" y="786" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="14" font-weight="700" fill="#721f17">SPELL-CHECK QUILLS</text>
    <line x1="72" y1="798" x2="314" y2="798" stroke="#181410" stroke-width="0.9" />
    ${renderColumnParagraphs(
      prefix,
      70,
      820,
      24,
      [
        "Self-correcting swan quills",
        "guaranteed never to blot",
        "or misspell “belladonna.”",
        "Freshly charmed in Scarlet",
        "and Dragon-Hide Black.",
        "",
        "Scribbulus Writing Implements",
      ],
      { fontSize: 16 },
    )}

    <rect x="359" y="754" width="282" height="252" fill="#dfd0ae" stroke="#181410" stroke-width="1.5" />
    <text x="500" y="786" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="14" font-weight="700" fill="#721f17">BRASS LUNASCOPES</text>
    <line x1="379" y1="798" x2="621" y2="798" stroke="#181410" stroke-width="0.9" />
    ${renderColumnParagraphs(
      prefix,
      377,
      820,
      24,
      [
        "Folding pocket telescopes",
        "aligned to Jupiter’s moons",
        "and midnight owl corridors.",
        "Velvet storage case free",
        "with every autumn order.",
        "",
        "Wiseacre’s Wizarding Shop",
      ],
      { fontSize: 16 },
    )}

    <rect x="666" y="754" width="282" height="252" fill="#dfd0ae" stroke="#181410" stroke-width="1.5" />
    <text x="807" y="786" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="14" font-weight="700" fill="#721f17">SECOND-HAND BROOMS</text>
    <line x1="686" y1="798" x2="928" y2="798" stroke="#181410" stroke-width="0.9" />
    ${renderColumnParagraphs(
      prefix,
      684,
      820,
      24,
      [
        "Comets, Silver Arrows, and",
        "sturdy family Shooting Stars",
        "trimmed, polished, and",
        "flight-tested daily.",
        "Trade-ins welcome!",
        "",
        "Quality Quidditch Supplies",
      ],
      { fontSize: 16 },
    )}

    <rect x="52" y="1028" width="432" height="202" fill="none" stroke="#181410" stroke-width="1.4" />
    <text x="268" y="1062" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="14.5" font-weight="700" fill="#181410">LEAKING CAULDRON REPAIRS</text>
    <line x1="76" y1="1074" x2="460" y2="1074" stroke="#181410" stroke-width="0.8" />
    ${renderColumnParagraphs(
      prefix,
      76,
      1096,
      25,
      [
        "Copper, pewter, and collapsible brass vessels",
        "patched same-day with heat-proof charms.",
        "Ask about our self-stirring handle upgrade",
        "before winter term resumes.",
      ],
      { fontSize: 16.5 },
    )}

    <rect x="516" y="1028" width="432" height="202" fill="none" stroke="#181410" stroke-width="1.4" />
    <text x="732" y="1062" text-anchor="middle" font-family="${fontDisplay(prefix)}" font-size="14.5" font-weight="700" fill="#181410">LIVING PORTRAIT STUDIO</text>
    <line x1="540" y1="1074" x2="924" y2="1074" stroke="#181410" stroke-width="0.8" />
    ${renderColumnParagraphs(
      prefix,
      540,
      1096,
      25,
      [
        "Moving family portraits captured in authentic",
        "sepia APNG emulsion. Subjects guaranteed to",
        "wave, nod, or shake their prison placards",
        "convincingly for generations.",
      ],
      { fontSize: 16.5 },
    )}
  </g>

  <!-- Colophon Footer -->
  <g fill="#2a2219" text-anchor="middle">
    <line x1="52" y1="1264" x2="948" y2="1264" stroke="#181410" stroke-width="2.2" />
    <line x1="52" y1="1270" x2="948" y2="1270" stroke="#181410" stroke-width="0.8" />
    <text x="500" y="1302" font-family="${fontDisplay(prefix)}" font-size="12.5" font-weight="700" letter-spacing="1.4">THE DAILY PROPHET PRESS • LIVING CARTOON PLATES IN EMBEDDED APNG</text>
    <text x="500" y="1328" font-family="${fontBody(prefix)}" font-size="14.5" font-style="italic">End of Special Edition — Turn back the corner to revisit front-page dispatches.</text>
  </g>
</svg>`;
}

/**
 * Deterministically builds the 4-page *The Daily Prophet* SVG files with embedded cartoon APNG plates.
 */
export function buildNewspaperPages(): ReadonlyArray<GeneratedBookPage> {
  const page1Apng = buildWantedMugshotApngDataUri();
  const page2Apng = buildOwlPostApngDataUri();
  const page3Apng = buildAerialSportsApngDataUri();
  const page4Apng = buildApothecaryApngDataUri();

  return [
    { fileName: "page_1.svg", svg: buildPage1(page1Apng), frameMs: PAGE_1_FRAME_MS },
    { fileName: "page_2.svg", svg: buildPage2(page2Apng), frameMs: PAGE_2_FRAME_MS },
    { fileName: "page_3.svg", svg: buildPage3(page3Apng), frameMs: PAGE_3_FRAME_MS },
    { fileName: "page_4.svg", svg: buildPage4(page4Apng), frameMs: PAGE_4_FRAME_MS },
  ];
}

/**
 * Generates the static *The Daily Prophet* showcase book under `public/books/daily-prophet/`.
 */
export function generateShowcaseBook(outDir?: string): ReadonlyArray<string> {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const targetDir = outDir ?? path.resolve(scriptDir, "..", "public", "books", SHOWCASE_BOOK_ID);
  mkdirSync(targetDir, { recursive: true });

  const pages = buildNewspaperPages();
  const writtenPaths: string[] = [];
  for (const page of pages) {
    const filePath = path.join(targetDir, page.fileName);
    writeFileSync(filePath, `${page.svg}\n`, "utf8");
    writtenPaths.push(filePath);
  }
  return writtenPaths;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const written = generateShowcaseBook();
  for (const filePath of written) {
    console.log(`Generated ${path.relative(process.cwd(), filePath)}`);
  }
}
