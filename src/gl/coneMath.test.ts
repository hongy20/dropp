import { describe, expect, it } from "vitest";
import {
  AY_END,
  AY_START,
  CREASE_SWEEP_END,
  CURL_SMOOTHING_EPS,
  CURL_SMOOTHING_MAX_DT_MS,
  CURL_SMOOTHING_TAU_MS,
  CYL_KAPPA_EPS,
  CYL_KAPPA_MAX,
  HALF_PI,
  THETA_MIN,
  VERTICAL_RESISTANCE_SCALE,
  coneParams,
  coneParamsFromBase,
  cylKappa,
  cylKappaFromBase,
  deformVertexCone,
  deformVertexCurl,
  deformVertexCylinder,
  deformVertexLandscapeBackwardCurl,
  deformVertexTopCone,
  deformVertexTopHingeCone,
  deformVertexTopHingeCylinder,
  deformVertexTopHingeLeftCone,
  deformVertexVerticalCurl,
  maxConeCreaseX,
  maxCylCreaseX,
  pointerXToConicContribution,
  pointerYToConicContribution,
  resolveLandscapeTurnDirection,
  smoothCurlControl,
  solveBaseConeParams,
  solveSpreadBaseConeParams,
  solveVerticalCurlControl,
  solveVerticalCurlControlFromBase,
  spreadCylKappaFromBase,
  targetCreaseNorm,
  turnOpacity,
} from "./coneMath";
import { PAGE_ASPECT } from "./planeGeometry";

function sampleGrid(steps = 12): Array<readonly [number, number]> {
  const points: Array<readonly [number, number]> = [];
  for (let iy = 0; iy <= steps; iy += 1) {
    const py = iy / steps;
    for (let ix = 0; ix <= steps; ix += 1) {
      const px = (ix / steps) * PAGE_ASPECT;
      points.push([px, py]);
    }
  }
  return points;
}

describe("deformVertexCone", () => {
  const grid = sampleGrid(12);

  it("preserves exact isometric distance |V - A| = R across (theta, Ay, rho) sweeps", () => {
    const thetas = [0.3, 0.7, 1.1, HALF_PI];
    const ays = [AY_START, -1.5, AY_END, -100, -1000];
    const rhos = [0, 0.5, HALF_PI, 2.4, Math.PI];

    for (const theta of thetas) {
      for (const Ay of ays) {
        for (const rho of rhos) {
          for (const [px, py] of grid) {
            const [vx, vy, vz] = deformVertexCone(px, py, theta, Ay, rho);
            expect(Number.isFinite(vx)).toBe(true);
            expect(Number.isFinite(vy)).toBe(true);
            expect(Number.isFinite(vz)).toBe(true);

            const expectedR = Math.hypot(px, py - Ay);
            const actualR = Math.hypot(vx, vy - Ay, vz);
            expect(actualR).toBeCloseTo(expectedR, 11);
          }
        }
      }
    }
  });

  it("matches flat identity at (theta = pi/2, rho = 0) and left-side flat at (theta = pi/2, rho = pi)", () => {
    for (const Ay of [AY_START, -2.0, AY_END]) {
      for (const [px, py] of grid) {
        const [rx, ry, rz] = deformVertexCone(px, py, HALF_PI, Ay, 0);
        expect(rx).toBeCloseTo(px, 12);
        expect(ry).toBeCloseTo(py, 12);
        expect(rz).toBeCloseTo(0, 12);

        const [lx, ly, lz] = deformVertexCone(px, py, HALF_PI, Ay, Math.PI);
        expect(lx).toBeCloseTo(-px, 12);
        expect(ly).toBeCloseTo(py, 12);
        expect(lz).toBeCloseTo(0, 12);
      }
    }
  });
});

describe("coneParams", () => {
  const grid = sampleGrid(10);

  it("returns flat resting identity at p = 0", () => {
    const params = coneParams(0);
    expect(params.theta).toBe(HALF_PI);
    expect(params.rho).toBe(0);
    expect(params.Ay).toBe(AY_START);
    expect(params.Ay).toBeLessThan(0);
  });

  it("enforces domain invariants, finite vertices, and beta < pi across [-1, 1] and edge inputs", () => {
    const samples: number[] = [];
    for (let i = -50; i <= 50; i += 1) {
      samples.push(i / 50);
    }
    samples.push(-2, 2, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY);

    for (const p of samples) {
      const { theta, Ay, rho } = coneParams(p);
      expect(Ay).toBeLessThan(0);
      expect(theta).toBeGreaterThan(THETA_MIN);
      expect(theta).toBeLessThanOrEqual(HALF_PI);
      expect(rho).toBeGreaterThanOrEqual(0);
      expect(rho).toBeLessThanOrEqual(Math.PI);

      const sinTheta = Math.sin(theta);
      for (const [px, py] of grid) {
        const R = Math.hypot(px, py - Ay);
        const alpha = Math.asin(Math.min(1, Math.max(-1, px / R)));
        const beta = alpha / sinTheta;
        expect(beta).toBeLessThan(Math.PI);

        const [vx, vy, vz] = deformVertexCone(px, py, theta, Ay, rho);
        expect(Number.isFinite(vx)).toBe(true);
        expect(Number.isFinite(vy)).toBe(true);
        expect(Number.isFinite(vz)).toBe(true);
      }
    }
  });

  it("follows the three-stage lift, curl, and uncurl trajectory symmetrically", () => {
    let prevAy = Number.POSITIVE_INFINITY;
    let prevRho = -1;
    let minTheta = HALF_PI;

    for (let i = 0; i <= 100; i += 1) {
      const p = i / 100;
      const pos = coneParams(p);
      const neg = coneParams(-p);

      expect(neg.theta).toBeCloseTo(pos.theta, 12);
      expect(neg.Ay).toBeCloseTo(pos.Ay, 12);
      expect(neg.rho).toBeCloseTo(pos.rho, 12);

      expect(pos.Ay).toBeLessThanOrEqual(prevAy);
      expect(pos.rho).toBeGreaterThanOrEqual(prevRho);
      prevAy = pos.Ay;
      prevRho = pos.rho;
      if (pos.theta < minTheta) {
        minTheta = pos.theta;
      }
    }

    expect(minTheta).toBeLessThan(HALF_PI - 0.5);
    const mid = coneParams(0.4);
    expect(mid.theta).toBeLessThan(HALF_PI);
    expect(mid.Ay).toBeLessThan(AY_START);

    const end = coneParams(1);
    expect(end.theta).toBeCloseTo(HALF_PI, 12);
    expect(end.rho).toBeCloseTo(Math.PI, 12);
    expect(end.Ay).toBeCloseTo(AY_END, 12);
  });
});

describe("turnOpacity", () => {
  it("stays 1 until 0.85 and fades monotonically to 0 at 1", () => {
    expect(turnOpacity(0)).toBe(1);
    expect(turnOpacity(0.5)).toBe(1);
    expect(turnOpacity(0.85)).toBe(1);
    expect(turnOpacity(0.925)).toBeGreaterThan(0);
    expect(turnOpacity(0.925)).toBeLessThan(1);
    expect(turnOpacity(1)).toBe(0);
    expect(turnOpacity(-1)).toBe(0);
  });
});

describe("cylKappa", () => {
  it("returns 0 at rest, completion, and non-finite inputs, and peaks smoothly mid-sweep", () => {
    expect(cylKappa(0)).toBe(0);
    expect(cylKappa(CREASE_SWEEP_END)).toBe(0);
    expect(cylKappa(1)).toBe(0);
    expect(cylKappa(-1)).toBe(0);
    expect(cylKappa(2)).toBe(0);
    expect(cylKappa(-2)).toBe(0);
    expect(cylKappa(Number.NaN)).toBe(0);
    expect(cylKappa(Number.POSITIVE_INFINITY)).toBe(0);
    expect(cylKappa(Number.NEGATIVE_INFINITY)).toBe(0);

    let maxKappa = 0;
    for (let i = 1; i < 96; i += 1) {
      const p = i / 100;
      const kPos = cylKappa(p);
      const kNeg = cylKappa(-p);
      expect(kNeg).toBeCloseTo(kPos, 12);
      expect(kPos).toBeGreaterThan(0);
      expect(kPos).toBeLessThanOrEqual(CYL_KAPPA_MAX);
      if (kPos > maxKappa) {
        maxKappa = kPos;
      }
    }

    expect(maxKappa).toBeGreaterThan(1.5);
    expect(maxKappa * PAGE_ASPECT).toBeLessThan(Math.PI);
  });
});

describe("linear crease calibration", () => {
  it("sweeps cone and cylinder creases proportionally across [PAGE_ASPECT, 0] over [0, CREASE_SWEEP_END]", () => {
    for (let i = 0; i <= 18; i += 1) {
      const p = (i / 18) * CREASE_SWEEP_END;
      const expectedNorm = targetCreaseNorm(p);
      const { theta, Ay, rho } = coneParams(p);
      const kappa = cylKappa(p);

      const coneNorm = maxConeCreaseX(theta, Ay, rho) / PAGE_ASPECT;
      const cylNorm = maxCylCreaseX(kappa, rho) / PAGE_ASPECT;

      expect(Math.abs(coneNorm - expectedNorm)).toBeLessThan(0.025);
      expect(Math.abs(cylNorm - coneNorm)).toBeLessThan(0.01);
    }

    const half = coneParams(0.5);
    expect(half.rho).toBeLessThan(0.4);
    const botHalf = deformVertexCone(PAGE_ASPECT, 0, half.theta, half.Ay, half.rho);
    const midHalf = deformVertexCone(PAGE_ASPECT, 0.5, half.theta, half.Ay, half.rho);
    expect(botHalf[0] / PAGE_ASPECT).toBeGreaterThan(0.15);
    expect(midHalf[0] / PAGE_ASPECT).toBeGreaterThan(0.5);
  });
});

describe("deformVertexTopCone", () => {
  const grid = sampleGrid(12);

  it("preserves exact isometric distance |V - A_top| = |P - A_top| across (theta, Ay, rho) sweeps", () => {
    const thetas = [0.3, 0.7, 1.1, HALF_PI];
    const ays = [AY_START, -1.5, AY_END, -100];
    const rhos = [0, 0.5, HALF_PI, 2.4, Math.PI];

    for (const theta of thetas) {
      for (const Ay of ays) {
        const apexY = 1 - Ay;
        for (const rho of rhos) {
          for (const [px, py] of grid) {
            const [vx, vy, vz] = deformVertexTopCone(px, py, theta, Ay, rho);
            expect(Number.isFinite(vx)).toBe(true);
            expect(Number.isFinite(vy)).toBe(true);
            expect(Number.isFinite(vz)).toBe(true);

            const expectedR = Math.hypot(px, py - apexY);
            const actualR = Math.hypot(vx, vy - apexY, vz);
            expect(actualR).toBeCloseTo(expectedR, 11);
          }
        }
      }
    }
  });

  it("matches flat identity at (theta = pi/2, rho = 0) and lifts the top-right corner mid-turn", () => {
    for (const [px, py] of grid) {
      const [rx, ry, rz] = deformVertexTopCone(px, py, HALF_PI, AY_START, 0);
      expect(rx).toBeCloseTo(px, 12);
      expect(ry).toBeCloseTo(py, 12);
      expect(rz).toBeCloseTo(0, 12);

      const [lx, ly, lz] = deformVertexTopCone(px, py, HALF_PI, AY_START, Math.PI);
      expect(lx).toBeCloseTo(-px, 12);
      expect(ly).toBeCloseTo(py, 12);
      expect(lz).toBeCloseTo(0, 12);
    }

    const { theta, Ay, rho } = coneParams(0.35);
    const topCorner = deformVertexTopCone(PAGE_ASPECT, 1, theta, Ay, rho);
    const bottomCorner = deformVertexTopCone(PAGE_ASPECT, 0, theta, Ay, rho);
    expect(topCorner[2]).toBeGreaterThan(bottomCorner[2]);
  });
});

describe("deformVertexCylinder", () => {
  const grid = sampleGrid(12);

  it("produces finite vertices, flat identity, and smooth continuity across CYL_KAPPA_EPS", () => {
    const kappas = [0, 1e-6, CYL_KAPPA_EPS, CYL_KAPPA_EPS + 1e-6, 0.5, 1.5, CYL_KAPPA_MAX];
    const rhos = [0, 0.5, HALF_PI, 2.4, Math.PI];

    for (const kappa of kappas) {
      for (const rho of rhos) {
        for (const [px, py] of grid) {
          const [vx, vy, vz] = deformVertexCylinder(px, py, kappa, rho);
          expect(Number.isFinite(vx)).toBe(true);
          expect(Number.isFinite(vy)).toBe(true);
          expect(Number.isFinite(vz)).toBe(true);
          expect(vy).toBeCloseTo(py, 12);
        }
      }
    }

    for (const [px, py] of grid) {
      const [rx, ry, rz] = deformVertexCylinder(px, py, 0, 0);
      expect(rx).toBeCloseTo(px, 12);
      expect(ry).toBeCloseTo(py, 12);
      expect(rz).toBeCloseTo(0, 12);

      const [lx, ly, lz] = deformVertexCylinder(px, py, 0, Math.PI);
      expect(lx).toBeCloseTo(-px, 12);
      expect(ly).toBeCloseTo(py, 12);
      expect(lz).toBeCloseTo(0, 12);

      const below = deformVertexCylinder(px, py, CYL_KAPPA_EPS - 1e-8, 0.7);
      const above = deformVertexCylinder(px, py, CYL_KAPPA_EPS + 1e-8, 0.7);
      expect(above[0]).toBeCloseTo(below[0], 7);
      expect(above[1]).toBeCloseTo(below[1], 12);
      expect(above[2]).toBeCloseTo(below[2], 7);
    }
  });

  it("preserves exact cylinder radius and horizontal arc length (isometry)", () => {
    const kappas = [0.2, 0.9, 1.5, CYL_KAPPA_MAX];
    const rhos = [0, 0.4, HALF_PI, 2.5, Math.PI];

    for (const k of kappas) {
      const radius = 1 / k;
      for (const rho of rhos) {
        const cosRho = Math.cos(rho);
        const sinRho = Math.sin(rho);
        const cx = -sinRho * radius;
        const cz = cosRho * radius;

        for (const [px, py] of grid) {
          const [vx, vy, vz] = deformVertexCylinder(px, py, k, rho);
          const distToAxis = Math.hypot(vx - cx, vy - py, vz - cz);
          expect(distToAxis).toBeCloseTo(radius, 11);
        }
      }
    }

    const segments = 400;
    const py = 0.5;
    for (const k of [0, 0.5, CYL_KAPPA_MAX]) {
      for (const rho of [0, 1.1, Math.PI]) {
        let arcLength = 0;
        let prev = deformVertexCylinder(0, py, k, rho);
        for (let i = 1; i <= segments; i += 1) {
          const px = (i / segments) * PAGE_ASPECT;
          const next = deformVertexCylinder(px, py, k, rho);
          arcLength += Math.hypot(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
          prev = next;
        }
        expect(arcLength).toBeCloseTo(PAGE_ASPECT, 4);
      }
    }
  });
});

describe("deformVertexCurl", () => {
  const grid = sampleGrid(10);

  it("returns flat identity at p = 0 across all conicContribution values", () => {
    const { theta, Ay, rho } = coneParams(0);
    const kappa = cylKappa(0);

    for (const c of [-1, -0.5, 0, 0.5, 1]) {
      for (const [px, py] of grid) {
        const [vx, vy, vz] = deformVertexCurl(px, py, theta, Ay, rho, kappa, c);
        expect(vx).toBeCloseTo(px, 12);
        expect(vy).toBeCloseTo(py, 12);
        expect(vz).toBeCloseTo(0, 12);
      }
    }
  });

  it("matches top-cone at -1, cylinder at 0, bottom-cone at +1, and blends smoothly", () => {
    const pSamples = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1, -2, 2, Number.NaN];
    const conicSamples = [-1, -0.6, -1e-6, 0, 1e-6, 0.6, 1];

    for (const p of pSamples) {
      const { theta, Ay, rho } = coneParams(p);
      const kappa = cylKappa(p);

      for (const [px, py] of grid) {
        const top = deformVertexTopCone(px, py, theta, Ay, rho);
        const cyl = deformVertexCylinder(px, py, kappa, rho);
        const bot = deformVertexCone(px, py, theta, Ay, rho);

        const atNeg1 = deformVertexCurl(px, py, theta, Ay, rho, kappa, -1);
        const atZero = deformVertexCurl(px, py, theta, Ay, rho, kappa, 0);
        const atPos1 = deformVertexCurl(px, py, theta, Ay, rho, kappa, 1);

        expect(atNeg1[0]).toBeCloseTo(top[0], 12);
        expect(atNeg1[1]).toBeCloseTo(top[1], 12);
        expect(atNeg1[2]).toBeCloseTo(top[2], 12);

        expect(atZero[0]).toBeCloseTo(cyl[0], 12);
        expect(atZero[1]).toBeCloseTo(cyl[1], 12);
        expect(atZero[2]).toBeCloseTo(cyl[2], 12);

        expect(atPos1[0]).toBeCloseTo(bot[0], 12);
        expect(atPos1[1]).toBeCloseTo(bot[1], 12);
        expect(atPos1[2]).toBeCloseTo(bot[2], 12);

        for (const c of conicSamples) {
          const [vx, vy, vz] = deformVertexCurl(px, py, theta, Ay, rho, kappa, c);
          expect(Number.isFinite(vx)).toBe(true);
          expect(Number.isFinite(vy)).toBe(true);
          expect(Number.isFinite(vz)).toBe(true);
        }

        const nearNeg = deformVertexCurl(px, py, theta, Ay, rho, kappa, -1e-6);
        const nearPos = deformVertexCurl(px, py, theta, Ay, rho, kappa, 1e-6);
        expect(nearNeg[0]).toBeCloseTo(atZero[0], 5);
        expect(nearNeg[1]).toBeCloseTo(atZero[1], 5);
        expect(nearNeg[2]).toBeCloseTo(atZero[2], 5);
        expect(nearPos[0]).toBeCloseTo(atZero[0], 5);
        expect(nearPos[1]).toBeCloseTo(atZero[1], 5);
        expect(nearPos[2]).toBeCloseTo(atZero[2], 5);
      }
    }
  });
});

describe("pointerYToConicContribution", () => {
  it("maps vertical pointer coordinates continuously to [-1, 1] with safe fallback", () => {
    expect(pointerYToConicContribution(100, 100, 400)).toBe(-1);
    expect(pointerYToConicContribution(200, 100, 400)).toBe(-0.5);
    expect(pointerYToConicContribution(300, 100, 400)).toBe(0);
    expect(pointerYToConicContribution(400, 100, 400)).toBe(0.5);
    expect(pointerYToConicContribution(500, 100, 400)).toBe(1);

    expect(pointerYToConicContribution(50, 100, 400)).toBe(-1);
    expect(pointerYToConicContribution(600, 100, 400)).toBe(1);

    expect(pointerYToConicContribution(200, 100, 0)).toBe(1);
    expect(pointerYToConicContribution(200, 100, -10)).toBe(1);
    expect(pointerYToConicContribution(Number.NaN, 100, 400)).toBe(1);
  });
});

describe("cornerBend and solveVerticalCurlControl", () => {
  const grid = sampleGrid(10);

  it("preserves domain invariants, finite vertices, and flat endpoints across cornerBend in [0, 1]", () => {
    for (const bend of [0, 0.5, 1]) {
      const atZero = coneParams(0, PAGE_ASPECT, bend);
      expect(atZero.theta).toBe(HALF_PI);
      expect(atZero.rho).toBe(0);
      expect(atZero.Ay).toBe(AY_START);

      const atOne = coneParams(1, PAGE_ASPECT, bend);
      expect(atOne.theta).toBeCloseTo(HALF_PI, 12);
      expect(atOne.rho).toBeCloseTo(Math.PI, 12);
      expect(atOne.Ay).toBeCloseTo(AY_END, 12);

      for (let i = -20; i <= 20; i += 1) {
        const p = i / 20;
        const { theta, Ay, rho } = coneParams(p, PAGE_ASPECT, bend);
        expect(Ay).toBeLessThan(0);
        expect(theta).toBeGreaterThan(THETA_MIN);
        expect(theta).toBeLessThanOrEqual(HALF_PI);
        expect(rho).toBeGreaterThanOrEqual(0);
        expect(rho).toBeLessThanOrEqual(Math.PI);

        const sinTheta = Math.sin(theta);
        for (const [px, py] of grid) {
          const R = Math.hypot(px, py - Ay);
          const alpha = Math.asin(Math.min(1, Math.max(-1, px / R)));
          expect(alpha / sinTheta).toBeLessThan(Math.PI);
          const [vx, vy, vz] = deformVertexCone(px, py, theta, Ay, rho);
          expect(Number.isFinite(vx)).toBe(true);
          expect(Number.isFinite(vy)).toBe(true);
          expect(Number.isFinite(vz)).toBe(true);
        }
      }
    }

    const base = coneParams(0.35, PAGE_ASPECT, 0);
    const mid = coneParams(0.35, PAGE_ASPECT, 0.5);
    const max = coneParams(0.35, PAGE_ASPECT, 1);
    const baseCorner = deformVertexCone(PAGE_ASPECT, 0, base.theta, base.Ay, base.rho);
    const midCorner = deformVertexCone(PAGE_ASPECT, 0, mid.theta, mid.Ay, mid.rho);
    const maxCorner = deformVertexCone(PAGE_ASPECT, 0, max.theta, max.Ay, max.rho);
    expect(midCorner[1]).toBeGreaterThan(baseCorner[1]);
    expect(maxCorner[1]).toBeGreaterThan(midCorner[1]);
    expect(maxCorner[0]).toBeLessThan(baseCorner[0]);
  });

  it("anchors bottom-right corner curl and bends deeper upward with smooth resistance", () => {
    expect(VERTICAL_RESISTANCE_SCALE).toBeGreaterThan(0);

    const start = solveVerticalCurlControl(0.35, 0.9 * PAGE_ASPECT, 0.1, 0);
    expect(start.conicContribution).toBeCloseTo(0.8, 2);
    expect(start.cornerBend).toBe(0);

    const dragUp = solveVerticalCurlControl(0.35, 0.9 * PAGE_ASPECT, 0.1, 0.15);
    expect(dragUp.conicContribution).toBe(1);
    expect(dragUp.cornerBend).toBeGreaterThan(0);
    expect(dragUp.cornerBend).toBeLessThan(0.5);

    const dragHigher = solveVerticalCurlControl(0.35, 0.9 * PAGE_ASPECT, 0.1, 0.5);
    expect(dragHigher.conicContribution).toBe(1);
    expect(dragHigher.cornerBend).toBeGreaterThan(dragUp.cornerBend);
    expect(dragHigher.cornerBend).toBeLessThan(1);

    const baseParams = coneParams(0.35, PAGE_ASPECT, start.cornerBend);
    const upParams = coneParams(0.35, PAGE_ASPECT, dragUp.cornerBend);
    const higherParams = coneParams(0.35, PAGE_ASPECT, dragHigher.cornerBend);
    const yBase = deformVertexCurl(
      0.9 * PAGE_ASPECT,
      0.1,
      baseParams.theta,
      baseParams.Ay,
      baseParams.rho,
      cylKappa(0.35),
      start.conicContribution,
    )[1];
    const yUp = deformVertexCurl(
      0.9 * PAGE_ASPECT,
      0.1,
      upParams.theta,
      upParams.Ay,
      upParams.rho,
      cylKappa(0.35),
      dragUp.conicContribution,
    )[1];
    const yHigher = deformVertexCurl(
      0.9 * PAGE_ASPECT,
      0.1,
      higherParams.theta,
      higherParams.Ay,
      higherParams.rho,
      cylKappa(0.35),
      dragHigher.conicContribution,
    )[1];
    expect(yUp - yBase).toBeGreaterThan(0);
    expect(yUp - yBase).toBeLessThan(0.15);
    expect(yHigher - yUp).toBeGreaterThan(0);
  });

  it("tracks a grabbed mid-right feature upward and downward with damped resistance", () => {
    const px = 0.85 * PAGE_ASPECT;
    const py = 0.5;
    const p = 0.35;
    const kappa = cylKappa(p);

    const rest = solveVerticalCurlControl(p, px, py, 0);
    expect(rest.conicContribution).toBeCloseTo(0, 6);
    expect(rest.cornerBend).toBe(0);

    const gentle = solveVerticalCurlControl(p, px, py, 0.05);
    expect(gentle.conicContribution).toBeGreaterThan(0);
    expect(gentle.conicContribution).toBeLessThan(1);
    expect(gentle.cornerBend).toBe(0);

    const up = solveVerticalCurlControl(p, px, py, 0.15);
    expect(up.conicContribution).toBeGreaterThanOrEqual(gentle.conicContribution);
    const upParams = coneParams(p, PAGE_ASPECT, up.cornerBend);
    const upY = deformVertexCurl(
      px,
      py,
      upParams.theta,
      upParams.Ay,
      upParams.rho,
      kappa,
      up.conicContribution,
    )[1];
    expect(upY - py).toBeGreaterThan(0);
    expect(upY - py).toBeLessThan(0.15);

    const farUp = solveVerticalCurlControl(p, px, py, 0.45);
    const farParams = coneParams(p, PAGE_ASPECT, farUp.cornerBend);
    const farY = deformVertexCurl(
      px,
      py,
      farParams.theta,
      farParams.Ay,
      farParams.rho,
      kappa,
      farUp.conicContribution,
    )[1];
    expect(farY - upY).toBeGreaterThan(0);
    expect((farY - upY) / 0.3).toBeLessThan((upY - py) / 0.15);

    const down = solveVerticalCurlControl(p, px, py, -0.15);
    expect(down.conicContribution).toBeCloseTo(-up.conicContribution, 4);
    const downParams = coneParams(p, PAGE_ASPECT, down.cornerBend);
    const downY = deformVertexCurl(
      px,
      py,
      downParams.theta,
      downParams.Ay,
      downParams.rho,
      kappa,
      down.conicContribution,
    )[1];
    expect(downY - py).toBeCloseTo(-(upY - py), 4);

    const topGrabDown = solveVerticalCurlControl(p, px, 0.9, -1.5);
    expect(topGrabDown.conicContribution).toBe(-1);
    expect(topGrabDown.cornerBend).toBeGreaterThan(0.5);
    expect(topGrabDown.cornerBend).toBeLessThanOrEqual(1);

    const flat = solveVerticalCurlControl(0, Number.NaN, Number.NaN, Number.NaN);
    expect(Number.isFinite(flat.conicContribution)).toBe(true);
    expect(Number.isFinite(flat.cornerBend)).toBe(true);
  });
});

describe("top-hinge vertical layout curl", () => {
  const grid = sampleGrid(10);

  it("maps horizontal pointer coordinates continuously to [-1, 1] with safe fallback", () => {
    expect(pointerXToConicContribution(100, 100, 400)).toBe(-1);
    expect(pointerXToConicContribution(200, 100, 400)).toBe(-0.5);
    expect(pointerXToConicContribution(300, 100, 400)).toBe(0);
    expect(pointerXToConicContribution(400, 100, 400)).toBe(0.5);
    expect(pointerXToConicContribution(500, 100, 400)).toBe(1);

    expect(pointerXToConicContribution(50, 100, 400)).toBe(-1);
    expect(pointerXToConicContribution(600, 100, 400)).toBe(1);

    expect(pointerXToConicContribution(200, 100, 0)).toBe(1);
    expect(pointerXToConicContribution(200, 100, -10)).toBe(1);
    expect(pointerXToConicContribution(Number.NaN, 100, 400)).toBe(1);
  });

  it("preserves exact isometric distance and flat/flipped endpoints for top-hinge right cone", () => {
    const thetas = [0.3, 0.7, 1.1, HALF_PI];
    const ays = [AY_START, -1.5, AY_END, -100];
    const rhos = [0, 0.5, HALF_PI, 2.4, Math.PI];

    for (const theta of thetas) {
      for (const Ay of ays) {
        const apexX = PAGE_ASPECT - Ay;
        for (const rho of rhos) {
          for (const [px, py] of grid) {
            const [vx, vy, vz] = deformVertexTopHingeCone(px, py, theta, Ay, rho);
            expect(Number.isFinite(vx)).toBe(true);
            expect(Number.isFinite(vy)).toBe(true);
            expect(Number.isFinite(vz)).toBe(true);

            const expectedR = Math.hypot(px - apexX, py - 1);
            const actualR = Math.hypot(vx - apexX, vy - 1, vz);
            expect(actualR).toBeCloseTo(expectedR, 11);
          }
        }
      }
    }

    for (const [px, py] of grid) {
      const [rx, ry, rz] = deformVertexTopHingeCone(px, py, HALF_PI, AY_START, 0);
      expect(rx).toBeCloseTo(px, 12);
      expect(ry).toBeCloseTo(py, 12);
      expect(rz).toBeCloseTo(0, 12);

      const [fx, fy, fz] = deformVertexTopHingeCone(px, py, HALF_PI, AY_START, Math.PI);
      expect(fx).toBeCloseTo(px, 12);
      expect(fy).toBeCloseTo(2 - py, 12);
      expect(fz).toBeCloseTo(0, 12);
    }

    const { theta, Ay, rho } = coneParams(0.35, 1, 0, PAGE_ASPECT);
    const bottomRight = deformVertexTopHingeCone(PAGE_ASPECT, 0, theta, Ay, rho);
    const bottomLeft = deformVertexTopHingeCone(0, 0, theta, Ay, rho);
    expect(bottomRight[2]).toBeGreaterThan(bottomLeft[2]);
  });

  it("preserves exact isometric distance and flat/flipped endpoints for top-hinge left cone", () => {
    const thetas = [0.3, 0.7, 1.1, HALF_PI];
    const ays = [AY_START, -1.5, AY_END, -100];
    const rhos = [0, 0.5, HALF_PI, 2.4, Math.PI];

    for (const theta of thetas) {
      for (const Ay of ays) {
        for (const rho of rhos) {
          for (const [px, py] of grid) {
            const [vx, vy, vz] = deformVertexTopHingeLeftCone(px, py, theta, Ay, rho);
            expect(Number.isFinite(vx)).toBe(true);
            expect(Number.isFinite(vy)).toBe(true);
            expect(Number.isFinite(vz)).toBe(true);

            const expectedR = Math.hypot(px - Ay, py - 1);
            const actualR = Math.hypot(vx - Ay, vy - 1, vz);
            expect(actualR).toBeCloseTo(expectedR, 11);
          }
        }
      }
    }

    for (const [px, py] of grid) {
      const [rx, ry, rz] = deformVertexTopHingeLeftCone(px, py, HALF_PI, AY_START, 0);
      expect(rx).toBeCloseTo(px, 12);
      expect(ry).toBeCloseTo(py, 12);
      expect(rz).toBeCloseTo(0, 12);

      const [fx, fy, fz] = deformVertexTopHingeLeftCone(px, py, HALF_PI, AY_START, Math.PI);
      expect(fx).toBeCloseTo(px, 12);
      expect(fy).toBeCloseTo(2 - py, 12);
      expect(fz).toBeCloseTo(0, 12);
    }

    const { theta, Ay, rho } = coneParams(0.35, 1, 0, PAGE_ASPECT);
    const bottomLeft = deformVertexTopHingeLeftCone(0, 0, theta, Ay, rho);
    const bottomRight = deformVertexTopHingeLeftCone(PAGE_ASPECT, 0, theta, Ay, rho);
    expect(bottomLeft[2]).toBeGreaterThan(bottomRight[2]);
  });

  it("preserves exact cylinder radius and vertical arc-length isometry for top-hinge cylinder", () => {
    const kappas = [0.2, 0.9, 1.5, CYL_KAPPA_MAX];
    const rhos = [0, 0.4, HALF_PI, 2.5, Math.PI];

    for (const k of kappas) {
      const radius = 1 / k;
      for (const rho of rhos) {
        const cosRho = Math.cos(rho);
        const sinRho = Math.sin(rho);
        const cy = 1 + sinRho * radius;
        const cz = cosRho * radius;

        for (const [px, py] of grid) {
          const [vx, vy, vz] = deformVertexTopHingeCylinder(px, py, k, rho);
          expect(Number.isFinite(vx)).toBe(true);
          expect(Number.isFinite(vy)).toBe(true);
          expect(Number.isFinite(vz)).toBe(true);
          expect(vx).toBeCloseTo(px, 12);

          const distToAxis = Math.hypot(vx - px, vy - cy, vz - cz);
          expect(distToAxis).toBeCloseTo(radius, 11);
        }
      }
    }

    for (const [px, py] of grid) {
      const [rx, ry, rz] = deformVertexTopHingeCylinder(px, py, 0, 0);
      expect(rx).toBeCloseTo(px, 12);
      expect(ry).toBeCloseTo(py, 12);
      expect(rz).toBeCloseTo(0, 12);

      const [fx, fy, fz] = deformVertexTopHingeCylinder(px, py, 0, Math.PI);
      expect(fx).toBeCloseTo(px, 12);
      expect(fy).toBeCloseTo(2 - py, 12);
      expect(fz).toBeCloseTo(0, 12);
    }

    const segments = 400;
    const px = 0.5 * PAGE_ASPECT;
    for (const k of [0, 0.5, CYL_KAPPA_MAX]) {
      for (const rho of [0, 1.1, Math.PI]) {
        let arcLength = 0;
        let prev = deformVertexTopHingeCylinder(px, 0, k, rho);
        for (let i = 1; i <= segments; i += 1) {
          const py = i / segments;
          const next = deformVertexTopHingeCylinder(px, py, k, rho);
          arcLength += Math.hypot(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
          prev = next;
        }
        expect(arcLength).toBeCloseTo(1, 4);
      }
    }
  });

  it("blends top-hinge left cone (-1), cylinder (0), and right cone (+1) smoothly", () => {
    const pSamples = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1, -2, 2, Number.NaN];
    const conicSamples = [-1, -0.6, -1e-6, 0, 1e-6, 0.6, 1];

    const rest = coneParams(0, 1, 0, PAGE_ASPECT);
    const restKappa = cylKappa(0, 1, PAGE_ASPECT);
    for (const c of [-1, -0.5, 0, 0.5, 1]) {
      for (const [px, py] of grid) {
        const [vx, vy, vz] = deformVertexVerticalCurl(
          px,
          py,
          rest.theta,
          rest.Ay,
          rest.rho,
          restKappa,
          c,
        );
        expect(vx).toBeCloseTo(px, 12);
        expect(vy).toBeCloseTo(py, 12);
        expect(vz).toBeCloseTo(0, 12);
      }
    }

    for (const p of pSamples) {
      const { theta, Ay, rho } = coneParams(p, 1, 0, PAGE_ASPECT);
      const kappa = cylKappa(p, 1, PAGE_ASPECT);

      expect(Ay).toBeLessThan(0);
      expect(theta).toBeGreaterThan(THETA_MIN);
      expect(theta).toBeLessThanOrEqual(HALF_PI);
      expect(rho).toBeGreaterThanOrEqual(0);
      expect(rho).toBeLessThanOrEqual(Math.PI);

      for (const [px, py] of grid) {
        const left = deformVertexTopHingeLeftCone(px, py, theta, Ay, rho);
        const cyl = deformVertexTopHingeCylinder(px, py, kappa, rho);
        const right = deformVertexTopHingeCone(px, py, theta, Ay, rho);

        const atNeg1 = deformVertexVerticalCurl(px, py, theta, Ay, rho, kappa, -1);
        const atZero = deformVertexVerticalCurl(px, py, theta, Ay, rho, kappa, 0);
        const atPos1 = deformVertexVerticalCurl(px, py, theta, Ay, rho, kappa, 1);

        expect(atNeg1[0]).toBeCloseTo(left[0], 12);
        expect(atNeg1[1]).toBeCloseTo(left[1], 12);
        expect(atNeg1[2]).toBeCloseTo(left[2], 12);

        expect(atZero[0]).toBeCloseTo(cyl[0], 12);
        expect(atZero[1]).toBeCloseTo(cyl[1], 12);
        expect(atZero[2]).toBeCloseTo(cyl[2], 12);

        expect(atPos1[0]).toBeCloseTo(right[0], 12);
        expect(atPos1[1]).toBeCloseTo(right[1], 12);
        expect(atPos1[2]).toBeCloseTo(right[2], 12);

        for (const c of conicSamples) {
          const [vx, vy, vz] = deformVertexVerticalCurl(px, py, theta, Ay, rho, kappa, c);
          expect(Number.isFinite(vx)).toBe(true);
          expect(Number.isFinite(vy)).toBe(true);
          expect(Number.isFinite(vz)).toBe(true);
        }

        const nearNeg = deformVertexVerticalCurl(px, py, theta, Ay, rho, kappa, -1e-6);
        const nearPos = deformVertexVerticalCurl(px, py, theta, Ay, rho, kappa, 1e-6);
        expect(nearNeg[0]).toBeCloseTo(atZero[0], 5);
        expect(nearNeg[1]).toBeCloseTo(atZero[1], 5);
        expect(nearNeg[2]).toBeCloseTo(atZero[2], 5);
        expect(nearPos[0]).toBeCloseTo(atZero[0], 5);
        expect(nearPos[1]).toBeCloseTo(atZero[1], 5);
        expect(nearPos[2]).toBeCloseTo(atZero[2], 5);
      }
    }
  });

  it("calibrates vertical-layout cone parameters and solves horizontal curl controls", () => {
    for (const bend of [0, 0.5, 1]) {
      for (let i = 0; i <= 20; i += 1) {
        const p = i / 20;
        const { theta, Ay, rho } = coneParams(p, 1, bend, PAGE_ASPECT);
        expect(Ay).toBeLessThan(0);
        expect(theta).toBeGreaterThan(THETA_MIN);
        expect(theta).toBeLessThanOrEqual(HALF_PI);
        expect(rho).toBeGreaterThanOrEqual(0);
        expect(rho).toBeLessThanOrEqual(Math.PI);

        const sinTheta = Math.sin(theta);
        for (const [px, py] of grid) {
          const localX = 1 - py;
          const localY = PAGE_ASPECT - px;
          const R = Math.hypot(localX, localY - Ay);
          const alpha = Math.asin(Math.min(1, Math.max(-1, localX / R)));
          expect(alpha / sinTheta).toBeLessThan(Math.PI);
        }
      }
    }

    // Grab near bottom-right corner (local grabU = 0.9, grabV = 0.05 * PAGE_ASPECT) and drag left (+deltaV)
    const rightStart = solveVerticalCurlControl(0.35, 0.9, 0.05 * PAGE_ASPECT, 0, 1, PAGE_ASPECT);
    expect(rightStart.conicContribution).toBeCloseTo(0.9, 2);
    expect(rightStart.cornerBend).toBe(0);

    const rightDragIn = solveVerticalCurlControl(
      0.35,
      0.9,
      0.05 * PAGE_ASPECT,
      0.15,
      1,
      PAGE_ASPECT,
    );
    expect(rightDragIn.conicContribution).toBe(1);
    expect(rightDragIn.cornerBend).toBeGreaterThan(0);

    // Grab near bottom-left corner (grabV = 0.95 * PAGE_ASPECT) and drag right (-deltaV)
    const leftDragIn = solveVerticalCurlControl(
      0.35,
      0.9,
      0.95 * PAGE_ASPECT,
      -0.15,
      1,
      PAGE_ASPECT,
    );
    expect(leftDragIn.conicContribution).toBe(-1);
    expect(leftDragIn.cornerBend).toBeGreaterThan(0);

    // Grab bottom-center and move horizontally
    const centerRest = solveVerticalCurlControl(0.35, 0.85, 0.5 * PAGE_ASPECT, 0, 1, PAGE_ASPECT);
    expect(centerRest.conicContribution).toBeCloseTo(0, 6);
    expect(centerRest.cornerBend).toBe(0);

    const centerLeft = solveVerticalCurlControl(
      0.35,
      0.85,
      0.5 * PAGE_ASPECT,
      0.08,
      1,
      PAGE_ASPECT,
    );
    expect(centerLeft.conicContribution).toBeGreaterThan(0);

    const centerRight = solveVerticalCurlControl(
      0.35,
      0.85,
      0.5 * PAGE_ASPECT,
      -0.08,
      1,
      PAGE_ASPECT,
    );
    expect(centerRight.conicContribution).toBeCloseTo(-centerLeft.conicContribution, 4);
  });
});

describe("smoothCurlControl", () => {
  it("returns exact current for zero, negative, or NaN dtMs", () => {
    expect(smoothCurlControl(0.25, 0.9, 0)).toBe(0.25);
    expect(smoothCurlControl(-0.4, 0.8, -16)).toBe(-0.4);
    expect(smoothCurlControl(0.3, -0.7, Number.NaN)).toBe(0.3);
  });

  it("clamps dtMs at CURL_SMOOTHING_MAX_DT_MS and handles non-finite inputs safely", () => {
    const atMax = smoothCurlControl(-0.5, 1, CURL_SMOOTHING_MAX_DT_MS);
    const overMax = smoothCurlControl(-0.5, 1, 500);
    expect(overMax).toBe(atMax);
    expect(atMax).toBeGreaterThan(-0.5);
    expect(atMax).toBeLessThan(1);

    expect(smoothCurlControl(0.4, Number.NaN, 16)).toBe(0.4);
    expect(smoothCurlControl(Number.NaN, Number.NaN, 16)).toBe(0);
    expect(smoothCurlControl(Number.NaN, 0.75, 16)).toBe(0.75);
    expect(smoothCurlControl(0.2, 0.9, 16, 0)).toBe(0.9);
  });

  it("eases monotonically across 60 Hz and 120 Hz steps with frame-rate independence", () => {
    expect(CURL_SMOOTHING_TAU_MS).toBeGreaterThan(0);

    let pos = -0.8;
    for (let i = 0; i < 12; i += 1) {
      const next = smoothCurlControl(pos, 0.8, 16.67);
      expect(next).toBeGreaterThan(pos);
      expect(next).toBeLessThanOrEqual(0.8);
      pos = next;
    }

    let neg = 0.8;
    for (let i = 0; i < 12; i += 1) {
      const next = smoothCurlControl(neg, -0.8, 16.67);
      expect(next).toBeLessThan(neg);
      expect(next).toBeGreaterThanOrEqual(-0.8);
      neg = next;
    }

    const one60Hz = smoothCurlControl(0, 1, 1000 / 60);
    const half120Hz = smoothCurlControl(0, 1, 1000 / 120);
    const two120Hz = smoothCurlControl(half120Hz, 1, 1000 / 120);
    expect(two120Hz).toBeCloseTo(one60Hz, 12);
  });

  it("converges to exact target in finite steps via epsilon snap", () => {
    let val = -1;
    let steps = 0;
    while (val !== 1 && steps < 200) {
      val = smoothCurlControl(val, 1, 16.67);
      steps += 1;
    }
    expect(val).toBe(1);
    expect(steps).toBeLessThan(120);

    expect(smoothCurlControl(1 - CURL_SMOOTHING_EPS * 0.5, 1, 16.67)).toBe(1);
  });
});

describe("single-pass base cone helpers", () => {
  it("match standalone coneParams, cylKappa, and solveVerticalCurlControl exactly", () => {
    const progressSamples = [-1.5, -1, -0.5, 0, 0.15, 0.35, 0.72, CREASE_SWEEP_END, 1, 1.5];
    const layouts: Array<readonly [number, number]> = [
      [PAGE_ASPECT, 1],
      [1, PAGE_ASPECT],
    ];

    for (const [w, h] of layouts) {
      for (const p of progressSamples) {
        const base = solveBaseConeParams(p, w, h);

        for (const bend of [0, 0.4, 1]) {
          const fromBase = coneParamsFromBase(base, p, w, bend);
          const standalone = coneParams(p, w, bend, h);
          expect(fromBase.theta).toBe(standalone.theta);
          expect(fromBase.Ay).toBe(standalone.Ay);
          expect(fromBase.rho).toBe(standalone.rho);
        }

        expect(cylKappaFromBase(base, p, w, h)).toBe(cylKappa(p, w, h));

        for (const [gx, gy, dy] of [
          [0.9 * w, 0.1 * h, 0.15],
          [0.85 * w, 0.5 * h, -0.15],
          [0.8 * w, 0.9 * h, -0.4],
          [0.5 * w, 0.5 * h, 0],
        ] as const) {
          const ctrlFromBase = solveVerticalCurlControlFromBase(base, p, gx, gy, dy, w, h);
          const ctrlStandalone = solveVerticalCurlControl(p, gx, gy, dy, w, h);
          expect(ctrlFromBase.conicContribution).toBe(ctrlStandalone.conicContribution);
          expect(ctrlFromBase.cornerBend).toBe(ctrlStandalone.cornerBend);
        }
      }
    }
  });
});

describe("landscape spread curl calibration", () => {
  const grid = sampleGrid(10);

  function spanSumNorm(deformFn: (px: number) => readonly [number, number, number]): number {
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    for (let i = 0; i <= 24; i += 1) {
      const [vx] = deformFn((i / 24) * PAGE_ASPECT);
      if (vx < minX) {
        minX = vx;
      }
      if (vx > maxX) {
        maxX = vx;
      }
    }
    return (minX + maxX) / PAGE_ASPECT;
  }

  it("sweeps cone and cylinder edges linearly across [+1, -1] with valid invariants and monotonic rho", () => {
    const start = solveSpreadBaseConeParams(0);
    expect(start.theta).toBe(HALF_PI);
    expect(start.rho).toBe(0);
    expect(start.Ay).toBe(AY_START);
    expect(spreadCylKappaFromBase(start, 0)).toBe(0);

    const end = solveSpreadBaseConeParams(1);
    expect(end.theta).toBe(HALF_PI);
    expect(end.rho).toBe(Math.PI);
    expect(end.Ay).toBeCloseTo(AY_END, 12);
    expect(spreadCylKappaFromBase(end, 1)).toBe(0);

    let prevRho = -1;
    for (let i = 0; i <= 20; i += 1) {
      const p = i / 20;
      const base = solveSpreadBaseConeParams(p);
      const kappa = spreadCylKappaFromBase(base, p);

      expect(base.Ay).toBeLessThan(0);
      expect(base.theta).toBeGreaterThan(THETA_MIN);
      expect(base.theta).toBeLessThanOrEqual(HALF_PI);
      expect(base.rho).toBeGreaterThanOrEqual(prevRho);
      expect(base.rho).toBeLessThanOrEqual(Math.PI);
      prevRho = base.rho;

      const expectedNorm = 1 - 2 * p;
      const coneNorm = spanSumNorm((px) =>
        deformVertexCone(px, 0.5, base.theta, base.Ay, base.rho),
      );
      const cylNorm = spanSumNorm((px) => deformVertexCylinder(px, 0.5, kappa, base.rho));
      expect(Math.abs(coneNorm - expectedNorm)).toBeLessThan(0.02);
      expect(Math.abs(cylNorm - expectedNorm)).toBeLessThan(0.06);

      for (const bend of [0, 0.5, 1]) {
        const bent = coneParamsFromBase(base, p, PAGE_ASPECT, bend);
        const sinTheta = Math.sin(bent.theta);
        for (const [px, py] of grid) {
          const R = Math.hypot(px, py - bent.Ay);
          const alpha = Math.asin(Math.min(1, Math.max(-1, px / R)));
          expect(alpha / sinTheta).toBeLessThan(Math.PI);
          const [vx, vy, vz] = deformVertexCone(px, py, bent.theta, bent.Ay, bent.rho);
          expect(Number.isFinite(vx)).toBe(true);
          expect(Number.isFinite(vy)).toBe(true);
          expect(Number.isFinite(vz)).toBe(true);
        }
      }
    }
  });
});

describe("deformVertexLandscapeBackwardCurl and resolveLandscapeTurnDirection", () => {
  const grid = sampleGrid(10);

  it("mirrors flat endpoints across the spine, lifts +Z mid-turn, and preserves isometry", () => {
    const start = solveSpreadBaseConeParams(0);
    const startKappa = spreadCylKappaFromBase(start, 0);
    for (const [px, py] of grid) {
      const [vx, vy, vz] = deformVertexLandscapeBackwardCurl(
        px,
        py,
        start.theta,
        start.Ay,
        start.rho,
        startKappa,
        1,
      );
      expect(vx).toBeCloseTo(-px, 12);
      expect(vy).toBeCloseTo(py, 12);
      expect(vz).toBeCloseTo(0, 12);
    }

    const end = solveSpreadBaseConeParams(1);
    const endKappa = spreadCylKappaFromBase(end, 1);
    for (const [px, py] of grid) {
      const [vx, vy, vz] = deformVertexLandscapeBackwardCurl(
        px,
        py,
        end.theta,
        end.Ay,
        end.rho,
        endKappa,
        1,
      );
      expect(vx).toBeCloseTo(px, 10);
      expect(vy).toBeCloseTo(py, 10);
      expect(vz).toBeCloseTo(0, 10);
    }

    const mid = solveSpreadBaseConeParams(0.5);
    const midKappa = spreadCylKappaFromBase(mid, 0.5);
    for (const conic of [-1, 0, 1]) {
      const [outerX, , outerZ] = deformVertexLandscapeBackwardCurl(
        PAGE_ASPECT,
        0.5,
        mid.theta,
        mid.Ay,
        mid.rho,
        midKappa,
        conic,
      );
      expect(Number.isFinite(outerX)).toBe(true);
      expect(outerZ).toBeGreaterThan(0);

      for (const [px, py] of grid) {
        const [vx, vy, vz] = deformVertexLandscapeBackwardCurl(
          px,
          py,
          mid.theta,
          mid.Ay,
          mid.rho,
          midKappa,
          conic,
        );
        expect(Number.isFinite(vx)).toBe(true);
        expect(Number.isFinite(vy)).toBe(true);
        expect(Number.isFinite(vz)).toBe(true);
        if (conic === 1) {
          expect(Math.hypot(vx, vy - mid.Ay, vz)).toBeCloseTo(Math.hypot(px, py - mid.Ay), 9);
        } else if (conic === -1) {
          const topAy = 1 - mid.Ay;
          expect(Math.hypot(vx, vy - topAy, vz)).toBeCloseTo(Math.hypot(px, py - topAy), 9);
        }
      }
    }
  });

  it("locks turn direction per active turn and handles forward, backward, and multi-spread crossings", () => {
    expect(
      resolveLandscapeTurnDirection({
        turningIdx: 1,
        underIdx: 2,
        progress: 0.08,
        prevTurnPage: -1,
        lastSettledIdx: 1,
        currentDir: 1,
      }),
    ).toBe(1);

    expect(
      resolveLandscapeTurnDirection({
        turningIdx: 1,
        underIdx: 2,
        progress: 0.92,
        prevTurnPage: -1,
        lastSettledIdx: 2,
        currentDir: 1,
      }),
    ).toBe(-1);

    // Partial backward pull releasing back toward p=1 must stay locked at -1.
    expect(
      resolveLandscapeTurnDirection({
        turningIdx: 1,
        underIdx: 2,
        progress: 0.4,
        prevTurnPage: 1,
        lastSettledIdx: 2,
        currentDir: -1,
      }),
    ).toBe(-1);

    // Multi-spread momentum crossing forward vs backward.
    expect(
      resolveLandscapeTurnDirection({
        turningIdx: 1,
        underIdx: 2,
        progress: 0.1,
        prevTurnPage: 0,
        lastSettledIdx: 0,
        currentDir: 1,
      }),
    ).toBe(1);
    expect(
      resolveLandscapeTurnDirection({
        turningIdx: 1,
        underIdx: 2,
        progress: 0.9,
        prevTurnPage: 2,
        lastSettledIdx: 2,
        currentDir: -1,
      }),
    ).toBe(-1);
  });
});
