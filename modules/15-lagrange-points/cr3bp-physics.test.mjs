import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MU_C,
  U3D,
  CJ3D,
  accel3D,
  forcesAt3D,
  rk4Step3D,
  lpoints,
  criticalJacobi,
  l4Nu,
  tadpoleIC3D,
  tadpoleLongIC3D,
  computeHaloL2IC,
  rk4StepHaloKept,
  potentialToSceneY,
} from './cr3bp-physics.js';

test('Routh critical mass ratio and Earth-Moon L1-L5 accuracy', () => {
  assert.ok(Math.abs(MU_C - 0.0385208965) < 1e-8);
  const mu = 1.2151e-2;
  const L = lpoints(mu);
  assert.ok(Math.abs(L.L1 - 0.836913087) < 1e-6);
  assert.ok(Math.abs(L.L2 - 1.155683759) < 1e-6);
  assert.ok(Math.abs(L.L3 + 1.005062818) < 1e-6);
  assert.ok(Math.abs(L.L4[1] - Math.sqrt(3) / 2) < 1e-12);
  for (const pt of [[L.L1, 0, 0], [L.L2, 0, 0], [L.L3, 0, 0], [L.L4[0], L.L4[1], 0]]) {
    const a = accel3D(mu, pt[0], pt[1], pt[2]);
    assert.ok(Math.hypot(a[0], a[1], a[2]) < 1e-10, `accel at ${pt} was ${a}`);
  }
  assert.ok(l4Nu(0.0123) > 0);
  assert.equal(l4Nu(0.05), 0);
});

test('3D L2 Halo orbit differential correction converges and station-keeping holds 30+ orbits', () => {
  const mu = 1.2151e-2;
  const L = lpoints(mu);
  const halo = computeHaloL2IC(mu, 0.55);
  assert.ok(halo.converged, `Halo did not converge: residual=${halo.residual}`);
  assert.ok(halo.residual < 1e-7, `Halo residual too large: ${halo.residual}`);
  assert.ok(halo.period > 2.0 && halo.period < 4.5, `Unexpected period ${halo.period}`);
  assert.ok(halo.crossings && halo.crossings.north && halo.crossings.south);

  // 1) Unforced single-period closure
  let s = halo.s.slice();
  const c0 = CJ3D(mu, ...s);
  const steps = Math.round(halo.period / 2e-3);
  const h = halo.period / steps;
  let zMin = s[2];
  let zMax = s[2];
  for (let i = 0; i < steps; i++) {
    s = rk4Step3D(mu, s, h);
    if (s[2] < zMin) zMin = s[2];
    if (s[2] > zMax) zMax = s[2];
  }
  const c1 = CJ3D(mu, ...s);
  const posErr = Math.hypot(s[0] - halo.s[0], s[1] - halo.s[1], s[2] - halo.s[2]);
  assert.ok(Math.abs(c1 - c0) < 1e-7, `Jacobi drift ${Math.abs(c1 - c0)}`);
  assert.ok(posErr < 5e-4, `Full-period closure error ${posErr}`);
  assert.ok(zMax > 0.04 && zMin < -0.04, `Must oscillate in 3D z: [${zMin}, ${zMax}]`);

  // 2) Long-horizon station-kept 3D Halo (T = 100 ≈ 30 full revolutions, zero divergence!)
  let sk = halo.s.slice();
  let maxDistL2 = 0;
  for (let i = 0; i < 50000; i++) {
    sk = rk4StepHaloKept(mu, sk, 2e-3, halo.crossings);
    const dL2 = Math.hypot(sk[0] - L.L2, sk[1], sk[2]);
    if (dL2 > maxDistL2) maxDistL2 = dL2;
  }
  const cKept = CJ3D(mu, ...sk);
  assert.ok(maxDistL2 < 0.20, `Station-kept L2 Halo diverged! maxDistL2=${maxDistL2}`);
  assert.ok(Math.abs(cKept - c0) < 1e-9, `Station-kept Jacobi drift too large: ${Math.abs(cKept - c0)}`);
});

test('3D Tadpole with out-of-plane vertical oscillation remains bounded and conserves C_J', () => {
  const mu = 1.2151e-2;
  const L = lpoints(mu);
  let s = tadpoleLongIC3D(mu, 0.045, 1, 0.06);
  const c0 = CJ3D(mu, ...s);
  let maxDist = 0;
  let zCrossings = 0;
  for (let i = 0; i < 40000; i++) {
    const prevZ = s[2];
    s = rk4Step3D(mu, s, 2e-3);
    if (prevZ * s[2] < 0) zCrossings++;
    const d = Math.hypot(s[0] - L.L4[0], s[1] - L.L4[1]);
    if (d > maxDist) maxDist = d;
  }
  const c1 = CJ3D(mu, ...s);
  assert.ok(maxDist > 0.03 && maxDist < 0.55, `maxDist=${maxDist}`);
  assert.ok(zCrossings >= 10, `expected vertical oscillations, got ${zCrossings}`);
  assert.ok(Math.abs(c1 - c0) < 1e-7, `3D C_J drift=${Math.abs(c1 - c0)}`);
});

test('Potential height mapping is strictly monotonic in U and exact across L4-L1', () => {
  const mu = 1.2151e-2;
  const CL = criticalJacobi(mu);
  const yL4 = potentialToSceneY(CL.L4 / 2, CL);
  const yL3 = potentialToSceneY(CL.L3 / 2, CL);
  const yL2 = potentialToSceneY(CL.L2 / 2, CL);
  const yL1 = potentialToSceneY(CL.L1 / 2, CL);
  const yWell = potentialToSceneY(CL.L1 / 2 + 2.5, CL);
  assert.ok(yL4 > yL3 && yL3 > yL2 && yL2 > yL1 && yL1 > yWell);
  const f = forcesAt3D(mu, 0.5 - mu, Math.sqrt(3) / 2, 0, 0.1, 0, 0);
  assert.ok(Math.hypot(...f.eff) < 1e-10);
  assert.ok(Math.abs(f.cor[1] + 0.2) < 1e-12);
});
