// Pure 3D Circular Restricted Three-Body Problem (CR3BP) Physics Engine
// Normalized units: M1 + M2 = 1, a = 1, Omega = 1, G = 1
// M1 = (1 - mu) at (-mu, 0, 0); M2 = mu at (1 - mu, 0, 0)
// State vector: [x, y, z, vx, vy, vz]

export const MU_C = 0.5 * (1 - Math.sqrt(23 / 27)); // Routh critical mass ratio ~0.0385208965
export const TAU = Math.PI * 2;

export function U3D(mu, x, y, z = 0) {
  const d1x = x + mu;
  const d2x = x - (1 - mu);
  const r1 = Math.max(1e-6, Math.hypot(d1x, y, z));
  const r2 = Math.max(1e-6, Math.hypot(d2x, y, z));
  return (1 - mu) / r1 + mu / r2 + 0.5 * (x * x + y * y);
}

export function U2D(mu, x, y) {
  return U3D(mu, x, y, 0);
}

export function CJ3D(mu, x, y, z, vx, vy, vz) {
  return 2 * U3D(mu, x, y, z) - (vx * vx + vy * vy + vz * vz);
}

export function CJ2D(mu, x, y, vx, vy) {
  return CJ3D(mu, x, y, 0, vx, vy, 0);
}

export function accel3D(mu, x, y, z = 0) {
  const d1x = x + mu;
  const d2x = x - (1 - mu);
  const r1 = Math.max(1e-5, Math.hypot(d1x, y, z));
  const r2 = Math.max(1e-5, Math.hypot(d2x, y, z));
  const r1c = r1 * r1 * r1;
  const r2c = r2 * r2 * r2;
  const c1 = (1 - mu) / r1c;
  const c2 = mu / r2c;
  return [
    x - c1 * d1x - c2 * d2x,
    y - c1 * y - c2 * y,
    -c1 * z - c2 * z,
  ];
}

export function forcesAt3D(mu, x, y, z = 0, vx = 0, vy = 0, vz = 0) {
  const d1x = x + mu;
  const d2x = x - (1 - mu);
  const r1 = Math.max(1e-4, Math.hypot(d1x, y, z));
  const r2 = Math.max(1e-4, Math.hypot(d2x, y, z));
  const r1c = r1 * r1 * r1;
  const r2c = r2 * r2 * r2;
  const f1 = [-(1 - mu) * d1x / r1c, -(1 - mu) * y / r1c, -(1 - mu) * z / r1c];
  const f2 = [-mu * d2x / r2c, -mu * y / r2c, -mu * z / r2c];
  const cf = [x, y, 0];
  const eff = [f1[0] + f2[0] + cf[0], f1[1] + f2[1] + cf[1], f1[2] + f2[2]];
  const cor = [2 * vy, -2 * vx, 0];
  const total = [eff[0] + cor[0], eff[1] + cor[1], eff[2]];
  return { f1, f2, cf, eff, cor, total };
}

export function deriv3D(mu, s) {
  const a = accel3D(mu, s[0], s[1], s[2]);
  return [s[3], s[4], s[5], a[0] + 2 * s[4], a[1] - 2 * s[3], a[2]];
}

export function rk4Step3D(mu, s, h) {
  const k1 = deriv3D(mu, s);
  const s2 = [
    s[0] + 0.5 * h * k1[0],
    s[1] + 0.5 * h * k1[1],
    s[2] + 0.5 * h * k1[2],
    s[3] + 0.5 * h * k1[3],
    s[4] + 0.5 * h * k1[4],
    s[5] + 0.5 * h * k1[5],
  ];
  const k2 = deriv3D(mu, s2);
  const s3 = [
    s[0] + 0.5 * h * k2[0],
    s[1] + 0.5 * h * k2[1],
    s[2] + 0.5 * h * k2[2],
    s[3] + 0.5 * h * k2[3],
    s[4] + 0.5 * h * k2[4],
    s[5] + 0.5 * h * k2[5],
  ];
  const k3 = deriv3D(mu, s3);
  const s4 = [
    s[0] + h * k3[0],
    s[1] + h * k3[1],
    s[2] + h * k3[2],
    s[3] + h * k3[3],
    s[4] + h * k3[4],
    s[5] + h * k3[5],
  ];
  const k4 = deriv3D(mu, s4);
  const h6 = h / 6;
  return [
    s[0] + h6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    s[1] + h6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    s[2] + h6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
    s[3] + h6 * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]),
    s[4] + h6 * (k1[4] + 2 * k2[4] + 2 * k3[4] + k4[4]),
    s[5] + h6 * (k1[5] + 2 * k2[5] + 2 * k3[5] + k4[5]),
  ];
}

export function UxLine(mu, x) {
  const d1 = x + mu;
  const d2 = x - (1 - mu);
  const a1 = Math.max(1e-6, Math.abs(d1));
  const a2 = Math.max(1e-6, Math.abs(d2));
  return x - (1 - mu) * d1 / (a1 * a1 * a1) - mu * d2 / (a2 * a2 * a2);
}

function bisect(f, a, b) {
  let fa = f(a);
  let lo = a;
  let hi = b;
  for (let i = 0; i < 140; i++) {
    const m = 0.5 * (lo + hi);
    const fm = f(m);
    if (fm === 0 || hi - lo < 1e-13) return m;
    if (fa * fm < 0) hi = m;
    else {
      lo = m;
      fa = fm;
    }
  }
  return 0.5 * (lo + hi);
}

export function lpoints(mu) {
  const f = (x) => UxLine(mu, x);
  const hi = (1 - mu) + 3 * Math.cbrt(mu / 3) + 0.5;
  return {
    L1: bisect(f, -mu + 1e-7, 1 - mu - 1e-7),
    L2: bisect(f, 1 - mu + 1e-7, hi),
    L3: bisect(f, -2, -mu - 1e-7),
    L4: [0.5 - mu, Math.sqrt(3) / 2],
    L5: [0.5 - mu, -Math.sqrt(3) / 2],
  };
}

export function criticalJacobi(mu, L = lpoints(mu)) {
  return {
    L1: 2 * U2D(mu, L.L1, 0),
    L2: 2 * U2D(mu, L.L2, 0),
    L3: 2 * U2D(mu, L.L3, 0),
    L4: 2 * U2D(mu, L.L4[0], L.L4[1]),
  };
}

export function getLpCoord(L, name) {
  if (name === 'L1') return [L.L1, 0, 0];
  if (name === 'L2') return [L.L2, 0, 0];
  if (name === 'L3') return [L.L3, 0, 0];
  if (name === 'L4') return [L.L4[0], L.L4[1], 0];
  return [L.L5[0], L.L5[1], 0];
}

export function l4Nu(mu) {
  const d = 1 - 27 * mu * (1 - mu);
  return d < 0 ? 0 : Math.sqrt((1 + Math.sqrt(d)) / 2);
}

export function l4NuLong(mu) {
  const d = 1 - 27 * mu * (1 - mu);
  return d < 0 ? 0 : Math.sqrt(Math.max(0, (1 - Math.sqrt(d)) / 2));
}

export function l4ModeIC3D(mu, r0, nu, signY = 1, z0 = 0, vz0 = 0) {
  if (!nu) return null;
  const sy = signY < 0 ? -1 : 1;
  const Uxx = 0.75;
  const Uxy = sy * (3 * Math.sqrt(3) / 4) * (1 - 2 * mu);
  const den = Uxy * Uxy + 4 * nu * nu;
  const num = -nu * nu - Uxx;
  const a = (num * Uxy) / den;
  const b = (-2 * nu * num) / den;
  const q = (r0 * a) / b;
  return [0.5 - mu + r0, sy * Math.sqrt(3) / 2, z0, -nu * q, -nu * (r0 * b + q * a), vz0];
}

export function tadpoleIC3D(mu, r0, z0 = 0) {
  return l4ModeIC3D(mu, r0, l4Nu(mu), 1, z0, 0);
}

export function tadpoleLongIC3D(mu, r0, signY = 1, z0 = 0) {
  return l4ModeIC3D(mu, r0, l4NuLong(mu), signY, z0, 0);
}

// Integrate from xz-plane (y=0, vy!=0) to the next y=0 half-period crossing with high-precision root refinement
function propagateToHalfPeriod(mu, x0, z0, vy0, maxT = 4.5) {
  let s = [x0, 0, z0, 0, vy0, 0];
  let t = 0;
  const hBase = 4e-3;
  let prev = s;
  let prevT = 0;
  const minSteps = 20;
  let step = 0;
  while (t < maxT) {
    const r2 = Math.hypot(s[0] - (1 - mu), s[1], s[2]);
    const h = r2 < 0.06 ? 1e-3 : hBase;
    prev = s;
    prevT = t;
    s = rk4Step3D(mu, s, h);
    t += h;
    step++;
    if (!isFinite(s[0]) || Math.hypot(s[0], s[1], s[2]) > 3.5) return null;
    // Detect sign change in y after leaving initial plane
    if (step > minSteps && ((prev[1] > 0 && s[1] <= 0) || (prev[1] < 0 && s[1] >= 0))) {
      // Refine exact crossing y = 0 via 14 steps of secant/bisection RK4
      let loS = prev;
      let loT = prevT;
      let dt = t - prevT;
      for (let it = 0; it < 14; it++) {
        const half = 0.5 * dt;
        const midS = rk4Step3D(mu, loS, half);
        if ((loS[1] > 0 && midS[1] > 0) || (loS[1] < 0 && midS[1] < 0)) {
          loS = midS;
          loT += half;
        }
        dt = half;
      }
      // Final linear interpolation Newton correction for y = 0
      const fdt = -loS[1] / (Math.abs(loS[4]) > 1e-9 ? loS[4] : 1e-9);
      const exactS = rk4Step3D(mu, loS, fdt);
      return { s: exactS, tHalf: loT + fdt };
    }
  }
  return null;
}

// Compute a true periodic 3D Northern Halo orbit around L2 using fixed-z0 2D differential correction
// Returns { s: [x0, 0, z0, 0, vy0, 0], period, residual, converged }
export function computeHaloL2IC(mu, zAmpFrac = 0.52) {
  const L = lpoints(mu);
  const gamma = L.L2 - (1 - mu); // Hill-scale distance from M2 to L2
  const z0 = Math.max(1e-4, zAmpFrac * gamma);

  // Linearized L2 c2 constant & in-plane frequency
  const c2 = (1 - mu) / Math.pow(L.L2 + mu, 3) + mu / Math.pow(gamma, 3);
  const wp = Math.sqrt(0.5 * (2 - c2 + Math.sqrt(Math.max(0, 9 * c2 * c2 - 8 * c2))));
  const kappa = (wp * wp + 1 + 2 * c2) / (2 * wp);

  // Hill-universal Northern L2 Halo seeds (in units of gamma = L2 - (1 - mu)):
  // +z apex lies on the far side of L2 (x0 > L2) with retrograde vy0 < 0.
  const seeds = [
    [L.L2 + 0.09 * gamma, -1.14 * gamma],
    [L.L2 + 0.16 * gamma, -1.00 * gamma],
    [L.L2 + 0.05 * gamma, -1.30 * gamma],
  ];

  let best = null;
  for (let si = 0; si < seeds.length; si++) {
    let x0 = seeds[si][0];
    let vy0 = seeds[si][1];
    for (let iter = 0; iter < 22; iter++) {
      const res0 = propagateToHalfPeriod(mu, x0, z0, vy0, 4.8);
      if (!res0) break;
      const fx = res0.s[3]; // vx(T/2) target = 0
      const fz = res0.s[5]; // vz(T/2) target = 0
      const err = Math.hypot(fx, fz);
      if (!best || err < best.residual) {
        best = {
          s: [x0, 0, z0, 0, vy0, 0],
          period: 2 * res0.tHalf,
          residual: err,
          converged: err < 1e-7,
          crossings: {
            north: [x0, 0, z0, 0, vy0, 0],
            south: [res0.s[0], 0, res0.s[2], 0, res0.s[4], 0],
          },
        };
      }
      if (err < 1e-10) return best;

      const epsX = Math.max(1e-8, gamma * 1e-5);
      const epsV = Math.max(1e-8, gamma * 1e-5);
      const resX = propagateToHalfPeriod(mu, x0 + epsX, z0, vy0, 4.8);
      const resV = propagateToHalfPeriod(mu, x0, z0, vy0 + epsV, 4.8);
      if (!resX || !resV) break;

      const j11 = (resX.s[3] - fx) / epsX;
      const j12 = (resV.s[3] - fx) / epsV;
      const j21 = (resX.s[5] - fz) / epsX;
      const j22 = (resV.s[5] - fz) / epsV;
      const det = j11 * j22 - j12 * j21;
      if (Math.abs(det) < 1e-16) break;

      const dx = -(j22 * fx - j12 * fz) / det;
      const dvy = -(-j21 * fx + j11 * fz) / det;
      const maxDx = 0.08 * gamma;
      const maxDv = 0.25 * gamma;
      const scale = Math.min(1, maxDx / Math.max(1e-12, Math.abs(dx)), maxDv / Math.max(1e-12, Math.abs(dvy)));
      x0 += dx * scale;
      vy0 += dvy * scale;
    }
    if (best && best.converged) return best;
  }

  if (best && best.converged) return best;
  const fallbackZ = 0.35 * gamma;
  return {
    s: [L.L2 + 0.1 * gamma, 0, fallbackZ, 0, -1.1 * gamma, 0],
    period: TAU / wp,
    residual: best ? best.residual : 1,
    converged: false,
    crossings: null,
  };
}

// Single RK4 step with JWST/Queqiao-style y=0 crossing micro-station-keeping for unstable Halo orbits.
// Between crossings, motion is 100% pure unforced 3D CR3BP RK4; at each half-period y=0 crossing,
// tiny unstable-manifold drift (~1e-10) is canceled so the Halo orbit remains closed indefinitely.
export function rk4StepHaloKept(mu, s, h, crossings) {
  const next = rk4Step3D(mu, s, h);
  if (!crossings || s[1] === 0) return next;
  if ((s[1] > 0 && next[1] <= 0) || (s[1] < 0 && next[1] >= 0)) {
    const denom = s[1] - next[1];
    const alpha = Math.abs(denom) > 1e-15 ? Math.max(0, Math.min(1, s[1] / denom)) : 0.5;
    const atCross = rk4Step3D(mu, s, alpha * h);
    const target = atCross[2] >= 0 ? crossings.north : crossings.south;
    if (target && Math.hypot(atCross[0] - target[0], atCross[2] - target[2]) < 0.05) {
      return rk4Step3D(mu, target, (1 - alpha) * h);
    }
  }
  return next;
}

// Rotating frame -> Inertial frame 3D transformation (counter-clockwise by angle t)
export function rotToInert3D(x, y, z, t) {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [x * c - y * s, x * s + y * c, z];
}

// Monotonic Roche potential elevation mapping for 3D terrain visualization.
// Guarantees exact zero-velocity cut-plane correspondence:
//   surfaceY(U) > surfaceY(C/2)  <==>  U < C/2  <==>  2U < C (Forbidden!)
export function potentialToSceneY(uVal, CL) {
  const uTop = 0.5 * CL.L4; // Highest peak of Phi_eff = -U (at L4/L5)
  const uL1 = 0.5 * CL.L1;  // Main inner saddle pass (at L1)
  const span = Math.max(0.015, uL1 - uTop);
  // Linear band from L4 peak (y = +0.52) down to L1 saddle (y = +0.04)
  const linearHeight = 0.52 - ((uVal - uTop) / span) * 0.48;
  if (uVal <= uL1) {
    // Above L1 saddle (around L2, L3, L4, L5): exact linear relief, capped softly far out
    if (linearHeight > 0.68) {
      return 0.68 + 0.12 * Math.tanh((linearHeight - 0.68) / 0.18);
    }
    return linearHeight;
  }
  // Below L1 saddle (inside M1 and M2 gravity funnels): smooth monotonic compression to -1.12
  const excess = (uVal - uL1) / Math.max(0.28, span * 3.2);
  return 0.04 - 1.16 * Math.tanh(Math.pow(excess, 0.68));
}

export function topoDescription(C, CL) {
  const eps = 1e-9;
  if (C > CL.L1 + eps) {
    return {
      short: '希尔球封闭',
      detail: 'C > C(L1)：能级截平面低于全部鞍点，探测器被封锁在 M₁ 或 M₂ 希尔球深井内，无法越过 L1 转移。',
    };
  }
  if (C > CL.L2 + eps) {
    return {
      short: 'L1 喉口开启',
      detail: 'C(L2) < C < C(L1)：截平面漫过 L1 鞍点，地月内通道开启，但外侧 L2 禁区墙依然封闭。',
    };
  }
  if (C > CL.L3 + eps) {
    return {
      short: 'L2 外门开启',
      detail: 'C(L3) < C < C(L2)：截平面越过 L2 鞍点，探测器可经 L2 通道进入深空或沿 Halo 轨道往返。',
    };
  }
  if (C > CL.L4 + eps) {
    return {
      short: 'L3 连通 · 禁区岛',
      detail: 'C(L4) < C < C(L3)：势能地形仅剩 L4/L5 两座肾形山峰露出能级平面，适合特洛伊蝌蚪与马蹄共轨运动。',
    };
  }
  return {
    short: '全平面开放',
    detail: 'C ≤ C(L4)：能级平面高于 L4/L5 山顶，整个轨道平面不再存在零速度禁区。',
  };
}
