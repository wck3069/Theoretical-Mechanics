// Pure 3D Keplerian Two-Body & Exoplanet Radial-Velocity Physics Engine
// Units: M_sun = 1, AU = 1, yr = 1 => G = 4 * pi^2
// Coordinate frame (Right-handed 3D, matching Three.js):
//   - Sky reference plane: X-Y plane (Z = 0)
//   - Observer line of sight: looking from +Z toward origin (0, 0, 0)
//   - Orbital plane tilted around X-axis (line of nodes) by inclination i in [0, 90 deg]:
//       i = 0 deg  (face-on): orbital plane == X-Y sky plane => Z = 0, v_r = 0
//       i = 90 deg (edge-on): orbital plane == X-Z plane     => Y = 0, max |v_r|
//   - Radial velocity (positive = receding toward -Z = Redshift): v_r = -Vz = +vyo * sin(i)

export const G = 4 * Math.PI * Math.PI;
export const AU_YR_TO_MS = 4740.0;
export const C_LIGHT = 3e8;
export const M_JUP = 0.000954588;
export const M_EARTH = 3.00349e-6;

export const PRESETS = {
  binary:    { M1: 1.00, M2: 0.55,     a: 4.80,  e: 0.25, inc: 64, wArg: 30, speed: 1.0, label: '偏心双星' },
  hotjup:    { M1: 1.11, M2: 0.00045,  a: 0.052, e: 0.02, inc: 80, wArg: 0,  speed: 1.0, label: '热木星 51 Peg b' },
  jupiter:   { M1: 1.00, M2: 0.000954, a: 5.20,  e: 0.05, inc: 84, wArg: 15, speed: 1.0, label: '太阳–木星' },
  earth:     { M1: 1.00, M2: 0.000003, a: 1.00,  e: 0.02, inc: 86, wArg: 0,  speed: 1.0, label: '太阳–地球' },
  eccentric: { M1: 1.00, M2: 0.0045,   a: 1.80,  e: 0.60, inc: 74, wArg: 35, speed: 1.0, label: '高偏心率行星' },
};

export const RANGE = {
  M1: [0.1, 5.0],
  M2: [3e-6, 5.0],
  a: [0.04, 10.0],
  e: [0, 0.75],
  inc: [0, 90],
  wArg: [0, 360],
  speed: [0.1, 3.0],
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export function reducedMass(M1, M2) {
  return (M1 * M2) / (M1 + M2);
}

export function comR1(M1, M2, a) {
  return (M2 / (M1 + M2)) * a;
}

export function comR2(M1, M2, a) {
  return (M1 / (M1 + M2)) * a;
}

export function omega(M1, M2, a) {
  return Math.sqrt((G * (M1 + M2)) / Math.pow(a, 3));
}

export function period(M1, M2, a) {
  return (2 * Math.PI) / omega(M1, M2, a);
}

export function circularStarSpeed(M1, M2, a) {
  return omega(M1, M2, a) * comR1(M1, M2, a);
}

export function rvSemiAmp(M1, M2, a, e, incDeg) {
  const sinI = Math.sin((incDeg * Math.PI) / 180);
  const r1 = comR1(M1, M2, a);
  return ((omega(M1, M2, a) * r1) / Math.sqrt(Math.max(1e-6, 1 - e * e))) * sinI;
}

export function dopplerShiftNm(vrAuYr, lambdaNm = 656.28) {
  return (lambdaNm * (vrAuYr * AU_YR_TO_MS)) / C_LIGHT;
}

// Solve Kepler's equation E - e sin(E) = M via Newton-Raphson (< 1e-13 residual)
export function solveKepler(M, e) {
  let m = M % (2 * Math.PI);
  if (m < 0) m += 2 * Math.PI;
  if (e < 1e-9) return m;
  let E = e < 0.8 ? m + e * Math.sin(m) + 0.5 * e * e * Math.sin(2 * m) : Math.PI;
  for (let iter = 0; iter < 12; iter++) {
    const f = E - e * Math.sin(E) - m;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < 1e-13) break;
  }
  return E;
}

// Convert orbital-plane (xo, yo) to 3D observer-frame (X, Y, Z)
export function orbitalToWorld3D(xo, yo, incDeg) {
  const inc = (incDeg * Math.PI) / 180;
  const ci = Math.cos(inc);
  const si = Math.sin(inc);
  return [xo, yo * ci, -yo * si];
}

// Unit normal to the tilted orbital plane (direction of angular momentum L)
export function orbitalNormal3D(incDeg) {
  const inc = (incDeg * Math.PI) / 180;
  return [0, Math.sin(inc), Math.cos(inc)];
}

// Compute exact 3D two-body state at mean anomaly M (radians)
export function orbitalState3D(P, M) {
  const { M1, M2, a, e, inc, wArg } = P;
  const w = omega(M1, M2, a);
  const E = solveKepler(M, e);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sq = Math.sqrt(Math.max(1e-9, 1 - e * e));
  const r = a * (1 - e * cosE);

  const xpf = a * (cosE - e);
  const ypf = a * sq * sinE;
  const vxpf = -((a * a * w) / r) * sinE;
  const vypf = ((a * a * w * sq) / r) * cosE;

  const wp = (wArg * Math.PI) / 180;
  const cw = Math.cos(wp);
  const sw = Math.sin(wp);
  const xo = xpf * cw - ypf * sw;
  const yo = xpf * sw + ypf * cw;
  const vxo = vxpf * cw - vypf * sw;
  const vyo = vxpf * sw + vypf * cw;

  const f1 = M2 / (M1 + M2);
  const f2 = M1 / (M1 + M2);

  // Orbital-plane coordinates
  const x1o = -f1 * xo;
  const y1o = -f1 * yo;
  const vx1o = -f1 * vxo;
  const vy1o = -f1 * vyo;

  const x2o = f2 * xo;
  const y2o = f2 * yo;
  const vx2o = f2 * vxo;
  const vy2o = f2 * vyo;

  // 3D world coordinates (sky plane = X-Y, observer = +Z)
  const p1 = orbitalToWorld3D(x1o, y1o, inc);
  const v1 = orbitalToWorld3D(vx1o, vy1o, inc);
  const p2 = orbitalToWorld3D(x2o, y2o, inc);
  const v2 = orbitalToWorld3D(vx2o, vy2o, inc);

  // Radial velocity: positive = receding from observer at +Z (v_z < 0 => Redshift)
  const vr = -v1[2];

  return {
    M,
    E,
    r,
    // Orbital-plane 2D (useful for wobble inset & verification)
    x1o, y1o, vx1o, vy1o,
    x2o, y2o, vx2o, vy2o,
    // Full 3D world vectors [x, y, z]
    p1, v1, p2, v2,
    vr,
    vRel: Math.hypot(vxo, vyo),
    // 3D specific angular momentum L_rel = r_rel x v_rel
    hVec: [
      (p2[1] - p1[1]) * (v2[2] - v1[2]) - (p2[2] - p1[2]) * (v2[1] - v1[1]),
      (p2[2] - p1[2]) * (v2[0] - v1[0]) - (p2[0] - p1[0]) * (v2[2] - v1[2]),
      (p2[0] - p1[0]) * (v2[1] - v1[1]) - (p2[1] - p1[1]) * (v2[0] - v1[0]),
    ],
  };
}

// Sample closed 3D orbital curves for both bodies (in AU)
export function sampleOrbits3D(P, n = 220) {
  const { M1, M2, a, e, inc, wArg } = P;
  const sq = Math.sqrt(Math.max(1e-9, 1 - e * e));
  const wp = (wArg * Math.PI) / 180;
  const cw = Math.cos(wp);
  const sw = Math.sin(wp);
  const f1 = M2 / (M1 + M2);
  const f2 = M1 / (M1 + M2);
  const pts1 = [];
  const pts2 = [];
  for (let i = 0; i <= n; i++) {
    const E = (2 * Math.PI * i) / n;
    const xpf = a * (Math.cos(E) - e);
    const ypf = a * sq * Math.sin(E);
    const xo = xpf * cw - ypf * sw;
    const yo = xpf * sw + ypf * cw;
    pts1.push(orbitalToWorld3D(-f1 * xo, -f1 * yo, inc));
    pts2.push(orbitalToWorld3D(f2 * xo, f2 * yo, inc));
  }
  return { pts1, pts2 };
}

// Sample 2-period RV curve for the telemetry chart
export function sampleRVCurve(P, n = 260) {
  const pts = [];
  let maxAbs = 1e-9;
  for (let i = 0; i <= n; i++) {
    const M = (4 * Math.PI * i) / n;
    const st = orbitalState3D(P, M);
    pts.push({ frac: i / n, vr: st.vr });
    if (Math.abs(st.vr) > maxAbs) maxAbs = Math.abs(st.vr);
  }
  const kRef = omega(P.M1, P.M2, P.a) * comR1(P.M1, P.M2, P.a) / Math.sqrt(Math.max(1e-6, 1 - P.e * P.e));
  if (maxAbs < kRef * 0.06) maxAbs = Math.max(1e-9, kRef);
  return { pts, maxAbs };
}
