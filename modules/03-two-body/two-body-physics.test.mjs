import test from 'node:test';
import assert from 'node:assert/strict';
import {
  G,
  PRESETS,
  comR1,
  comR2,
  omega,
  period,
  circularStarSpeed,
  rvSemiAmp,
  dopplerShiftNm,
  orbitalState3D,
  orbitalNormal3D,
  sampleOrbits3D,
} from './two-body-physics.js';

test('Kepler III, barycenter distances, and Doppler shift match reference values', () => {
  const jup = { M1: 1.0, M2: 0.000954, a: 5.2, e: 0, inc: 90, wArg: 0 };
  const r1 = comR1(jup.M1, jup.M2, jup.a);
  const r2 = comR2(jup.M1, jup.M2, jup.a);
  assert.ok(Math.abs(r1 + r2 - jup.a) < 1e-12);
  assert.ok(Math.abs(jup.M1 * r1 - jup.M2 * r2) < 1e-12);

  const w = omega(jup.M1, jup.M2, jup.a);
  assert.ok(Math.abs(w * w * Math.pow(jup.a, 3) - G * (jup.M1 + jup.M2)) < 1e-10);
  assert.ok(Math.abs(period(jup.M1, jup.M2, jup.a) - (2 * Math.PI) / w) < 1e-12);

  const vCirc = circularStarSpeed(jup.M1, jup.M2, jup.a);
  const dl500 = dopplerShiftNm(vCirc, 500);
  assert.ok(Math.abs(dl500 - (500 * 12.45) / 3e8) < 1e-4);
});

test('3D eccentric orbit satisfies Kepler equation, vis-viva, 3D COM conservation, and 3D angular momentum orthogonality', () => {
  const P = { M1: 1.0, M2: 0.55, a: 3.2, e: 0.6, inc: 64, wArg: 35 };
  const st = orbitalState3D(P, 1.2345);

  // Kepler equation residual
  assert.ok(Math.abs(st.E - P.e * Math.sin(st.E) - 1.2345) < 1e-12);

  // 3D separation equals analytical r
  const dist3D = Math.hypot(st.p2[0] - st.p1[0], st.p2[1] - st.p1[1], st.p2[2] - st.p1[2]);
  assert.ok(Math.abs(dist3D - st.r) < 1e-12);

  // 3D relative speed satisfies vis-viva
  const vRel3D = Math.hypot(st.v2[0] - st.v1[0], st.v2[1] - st.v1[1], st.v2[2] - st.v1[2]);
  const vvRef = G * (P.M1 + P.M2) * (2 / st.r - 1 / P.a);
  assert.ok(Math.abs(vRel3D * vRel3D - vvRef) / vvRef < 1e-11);

  // 3D center-of-mass position and total momentum strictly zero
  for (let k = 0; k < 3; k++) {
    assert.ok(Math.abs(P.M1 * st.p1[k] + P.M2 * st.p2[k]) < 1e-12);
    assert.ok(Math.abs(P.M1 * st.v1[k] + P.M2 * st.v2[k]) < 1e-12);
  }

  // 3D angular momentum aligns with orbitalNormal3D
  const n = orbitalNormal3D(P.inc);
  const hMag = Math.hypot(...st.hVec);
  const dot = (st.hVec[0] * n[0] + st.hVec[1] * n[1] + st.hVec[2] * n[2]) / hMag;
  assert.ok(Math.abs(dot - 1) < 1e-12, `Expected h parallel to orbital normal, dot=${dot}`);
});

test('inclination extremes: face-on (i=0) gives zero Z & zero RV; edge-on (i=90) gives zero Y & max RV', () => {
  const base = PRESETS.binary;
  const face = orbitalState3D({ ...base, inc: 0 }, 0.9);
  assert.ok(Math.abs(face.p1[2]) < 1e-15);
  assert.ok(Math.abs(face.p2[2]) < 1e-15);
  assert.ok(Math.abs(face.vr) < 1e-15);

  const edge = orbitalState3D({ ...base, inc: 90 }, 0.9);
  assert.ok(Math.abs(edge.p1[1]) < 1e-14);
  assert.ok(Math.abs(edge.p2[1]) < 1e-14);
  assert.ok(Math.abs(edge.vr - (-edge.v1[2])) < 1e-15);

  const semi = rvSemiAmp(base.M1, base.M2, base.a, base.e, 90);
  assert.ok(semi > 0);

  const { pts1, pts2 } = sampleOrbits3D(base, 64);
  assert.equal(pts1.length, 65);
  assert.equal(pts2.length, 65);
});
