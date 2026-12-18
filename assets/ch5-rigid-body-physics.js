(function (root) {
  'use strict';

  var TAU = Math.PI * 2;
  var DEG2RAD = Math.PI / 180;
  var RAD2DEG = 180 / Math.PI;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // ==================== 0. SO(3) & Unit Quaternion S^3 Algebra ====================
  // Convention: q = [w, x, y, z] maps body vectors to world vectors: v_world = q * (0, v_body) * q*
  function quatNormalize(q) {
    var w = q[0], x = q[1], y = q[2], z = q[3];
    var n = Math.hypot(w, x, y, z);
    if (n < 1e-15) return [1, 0, 0, 0];
    var inv = 1 / n;
    return [w * inv, x * inv, y * inv, z * inv];
  }

  function quatConj(q) {
    return [q[0], -q[1], -q[2], -q[3]];
  }

  function quatMul(a, b) {
    var aw = a[0], ax = a[1], ay = a[2], az = a[3];
    var bw = b[0], bx = b[1], by = b[2], bz = b[3];
    return [
      aw * bw - ax * bx - ay * by - az * bz,
      aw * bx + ax * bw + ay * bz - az * by,
      aw * by - ax * bz + ay * bw + az * bx,
      aw * bz + ax * by - ay * bx + az * bw
    ];
  }

  function quatFromAxisAngle(axis, angleRad) {
    var ax = axis[0], ay = axis[1], az = axis[2];
    var n = Math.hypot(ax, ay, az);
    if (n < 1e-15) return [1, 0, 0, 0];
    var half = 0.5 * angleRad;
    var s = Math.sin(half) / n;
    return [Math.cos(half), ax * s, ay * s, az * s];
  }

  function quatExpOmega(omegaBody, dt) {
    var wx = omegaBody[0] * dt;
    var wy = omegaBody[1] * dt;
    var wz = omegaBody[2] * dt;
    var theta = Math.hypot(wx, wy, wz);
    if (theta < 1e-10) {
      return quatNormalize([1, 0.5 * wx, 0.5 * wy, 0.5 * wz]);
    }
    var half = 0.5 * theta;
    var s = Math.sin(half) / theta;
    return [Math.cos(half), wx * s, wy * s, wz * s];
  }

  function quatStepBodyOmega(q, omegaBody, dt) {
    // Exact exponential step on S^3 preserving continuous double-cover sign!
    var dq = quatExpOmega(omegaBody, dt);
    return quatNormalize(quatMul(q, dq));
  }

  function quatDerivBody(q, omegaBody) {
    // dq/dt = 0.5 * q * (0, omegaBody)
    var prod = quatMul(q, [0, omegaBody[0], omegaBody[1], omegaBody[2]]);
    return [0.5 * prod[0], 0.5 * prod[1], 0.5 * prod[2], 0.5 * prod[3]];
  }

  function quatRotateVec(q, v) {
    var qw = q[0], qx = q[1], qy = q[2], qz = q[3];
    var vx = v[0], vy = v[1], vz = v[2];
    // t = 2 * cross(q_vec, v)
    var tx = 2 * (qy * vz - qz * vy);
    var ty = 2 * (qz * vx - qx * vz);
    var tz = 2 * (qx * vy - qy * vx);
    return [
      vx + qw * tx + (qy * tz - qz * ty),
      vy + qw * ty + (qz * tx - qx * tz),
      vz + qw * tz + (qx * ty - qy * tx)
    ];
  }

  function quatRotateVecInv(q, v) {
    return quatRotateVec(quatConj(q), v);
  }

  function quatToMat3(q) {
    var nq = quatNormalize(q);
    var w = nq[0], x = nq[1], y = nq[2], z = nq[3];
    var xx = x * x, yy = y * y, zz = z * z;
    var xy = x * y, xz = x * z, yz = y * z;
    var wx = w * x, wy = w * y, wz = w * z;
    return [
      1 - 2 * (yy + zz), 2 * (xy - wz),     2 * (xz + wy),
      2 * (xy + wz),     1 - 2 * (xx + zz), 2 * (yz - wx),
      2 * (xz - wy),     2 * (yz + wx),     1 - 2 * (xx + yy)
    ];
  }

  function mat3Mul(A, B) {
    return [
      A[0] * B[0] + A[1] * B[3] + A[2] * B[6],
      A[0] * B[1] + A[1] * B[4] + A[2] * B[7],
      A[0] * B[2] + A[1] * B[5] + A[2] * B[8],

      A[3] * B[0] + A[4] * B[3] + A[5] * B[6],
      A[3] * B[1] + A[4] * B[4] + A[5] * B[7],
      A[3] * B[2] + A[4] * B[5] + A[5] * B[8],

      A[6] * B[0] + A[7] * B[3] + A[8] * B[6],
      A[6] * B[1] + A[7] * B[4] + A[8] * B[7],
      A[6] * B[2] + A[7] * B[5] + A[8] * B[8]
    ];
  }

  function mat3Transpose(A) {
    return [
      A[0], A[3], A[6],
      A[1], A[4], A[7],
      A[2], A[5], A[8]
    ];
  }

  function rotAxisMat3(axisChar, angleRad) {
    var c = Math.cos(angleRad), s = Math.sin(angleRad);
    if (axisChar === 'x' || axisChar === 'X') {
      return [1, 0, 0,  0, c, -s,  0, s, c];
    }
    if (axisChar === 'y' || axisChar === 'Y') {
      return [c, 0, s,  0, 1, 0,  -s, 0, c];
    }
    return [c, -s, 0,  s, c, 0,  0, 0, 1];
  }

  function so3GeodesicAngle(R1, R2) {
    var diff = mat3Mul(R1, mat3Transpose(R2));
    var tr = diff[0] + diff[4] + diff[8];
    return Math.acos(clamp(0.5 * (tr - 1), -1, 1));
  }

  // ==================== 1. M33: Spherical Cap Centroid & Mass Slice Integral (07-rigid-body) ====================
  function sphericalCapMetrics(params) {
    var p = params || {};
    var R = Math.max(1e-6, p.R === undefined ? 1.5 : Number(p.R));
    var hRaw = p.h === undefined ? R : Number(p.h);
    var h = clamp(hRaw, 1e-6 * R, 2 * R);
    var M = Math.max(1e-6, p.M === undefined ? 1.0 : Number(p.M));
    var slices = Math.max(1, Math.round(p.slices === undefined ? 14 : Number(p.slices)));

    var b = R - h; // cut plane height z = b in [-R, R); cap is z in [b, R]
    var vFull = (4 / 3) * Math.PI * R * R * R;
    var rho = M / vFull;
    var vCap = (Math.PI * h * h * (3 * R - h)) / 3;
    var mCap = rho * vCap;

    // Height of cap centroid above cut plane z = b: d = h(4R - h) / (4(3R - h))
    var d = (h * (4 * R - h)) / (4 * (3 * R - h));
    var zCm = b + d; // = 3(2R - h)^2 / (4(3R - h))

    // Midpoint Riemann thin-disk summation
    var dz = h / slices;
    var vSum = 0;
    var momSum = 0;
    var disks = [];
    for (var i = 0; i < slices; i++) {
      var zMid = b + (i + 0.5) * dz;
      var rDisk = Math.sqrt(Math.max(0, R * R - zMid * zMid));
      var dv = Math.PI * rDisk * rDisk * dz;
      vSum += dv;
      momSum += (zMid - b) * dv;
      disks.push({ z: zMid, radius: rDisk, dz: dz, dv: dv });
    }
    var dRiemann = vSum > 0 ? momSum / vSum : d;

    return {
      R: R,
      h: h,
      hOverR: h / R,
      M: M,
      b: b,
      rho: rho,
      vFull: vFull,
      vCap: vCap,
      mCap: mCap,
      massFraction: mCap / M,
      d: d,
      dOverR: d / R,
      zCm: zCm,
      zCmOverR: zCm / R,
      dRiemann: dRiemann,
      zCmRiemann: b + dRiemann,
      riemannRelErr: Math.abs(dRiemann - d) / Math.max(1e-12, d),
      disks: disks
    };
  }

  // ==================== 2. M34: Beetle on Free vs Pinned Ring (62-beetle-ring) ====================
  function beetleRingState(params) {
    var p = params || {};
    var M = Math.max(1e-6, p.M === undefined ? 1.0 : Number(p.M));
    var m = Math.max(0, p.m === undefined ? 1.0 : Number(p.m));
    var R = Math.max(1e-6, p.R === undefined ? 1.6 : Number(p.R));
    var theta = p.theta === undefined ? 0 : Number(p.theta); // beetle crawl angle on ring
    var crawlRate = p.crawlRate === undefined ? 1.0 : Number(p.crawlRate);
    var pinned = Boolean(p.pinned);

    var phi, psi, phiDot, psiDot, aC, aB, rCx, rCy, rBx, rBy, Lring, Lbeetle;

    if (pinned) {
      // Ring axle pinned at origin: I_ring * phiDot + m * R^2 * (phiDot + thetaDot) = 0
      var ratioPin = m / (M + m);
      phi = -ratioPin * theta;
      psi = theta + phi;
      phiDot = -ratioPin * crawlRate;
      psiDot = crawlRate + phiDot;
      aC = 0;
      aB = R;
      rCx = 0;
      rCy = 0;
      rBx = R * Math.cos(psi);
      rBy = R * Math.sin(psi);
      Lring = M * R * R * phiDot;
      Lbeetle = m * R * R * psiDot;
    } else {
      // Free ring on frictionless horizontal plane (Homework 4 Q2):
      // Total system CM remains strictly fixed at origin (0, 0).
      // L_total = M R^2 phiDot + (M m / (M + m)) R^2 (phiDot + thetaDot) = 0
      // => phi = -[m / (M + 2m)] * theta
      var ratioFree = m / (M + 2 * m);
      phi = -ratioFree * theta;
      psi = theta + phi; // = [(M + m) / (M + 2m)] * theta
      phiDot = -ratioFree * crawlRate;
      psiDot = crawlRate + phiDot;

      aC = (m / (M + m)) * R;
      aB = (M / (M + m)) * R;
      rCx = -aC * Math.cos(psi);
      rCy = -aC * Math.sin(psi);
      rBx = aB * Math.cos(psi);
      rBy = aB * Math.sin(psi);

      // Angular momentum about fixed system CM (0,0):
      Lring = M * R * R * phiDot + M * aC * aC * psiDot;
      Lbeetle = m * aB * aB * psiDot;
    }

    var cmX = (M * rCx + m * rBx) / (M + m);
    var cmY = (M * rCy + m * rBy) / (M + m);
    var oneLapRingDeg = -(pinned ? (m / (M + m)) : (m / (M + 2 * m))) * 360;

    return {
      M: M,
      m: m,
      massRatio: m / M,
      R: R,
      pinned: pinned,
      theta: theta,
      phi: phi,
      psi: psi,
      phiDeg: phi * RAD2DEG,
      psiDeg: psi * RAD2DEG,
      thetaDeg: theta * RAD2DEG,
      oneLapRingDeg: oneLapRingDeg,
      phiDot: phiDot,
      psiDot: psiDot,
      aC: aC,
      aB: aB,
      ringCenter: [rCx, rCy],
      beetlePos: [rBx, rBy],
      systemCm: [cmX, cmY],
      Lring: Lring,
      Lbeetle: Lbeetle,
      Ltotal: Lring + Lbeetle
    };
  }

  // ==================== 3. M35: Newton Spherical Shell & Solid Sphere Theorem (63-newton-shell) ====================
  function newtonShellEval(params) {
    var p = params || {};
    var R = Math.max(1e-6, p.R === undefined ? 1.5 : Number(p.R));
    var M = Math.max(1e-6, p.M === undefined ? 1.0 : Number(p.M));
    var G = Math.max(1e-9, p.G === undefined ? 1.0 : Number(p.G));
    var r = Math.max(0, p.r === undefined ? 0.8 : Number(p.r));

    var isInside = r < R - 1e-9;
    var gShell = isInside ? 0 : (G * M) / (r * r);
    var vShell = r <= R ? -(G * M) / R : -(G * M) / r;
    var mEncShell = isInside ? 0 : M;

    var gSolid, vSolid, mEncSolid;
    if (r <= R) {
      var u = r / R;
      gSolid = (G * M * r) / (R * R * R);
      vSolid = -((G * M) / (2 * R)) * (3 - u * u);
      mEncSolid = M * u * u * u;
    } else {
      gSolid = (G * M) / (r * r);
      vSolid = -(G * M) / r;
      mEncSolid = M;
    }

    return {
      R: R,
      M: M,
      G: G,
      r: r,
      rOverR: r / R,
      isInside: isInside,
      gShell: gShell,
      vShell: vShell,
      mEncShell: mEncShell,
      gSolid: gSolid,
      vSolid: vSolid,
      mEncSolid: mEncSolid
    };
  }

  function newtonShellZoneForces(params) {
    // Integrates axial gravitational attraction dF_r from N spherical belt zones theta in [0, pi]
    // onto test point at z = r > 0 along polar axis. Positive = attraction toward origin (-z)!
    var p = params || {};
    var R = Math.max(1e-6, p.R === undefined ? 1.5 : Number(p.R));
    var M = Math.max(1e-6, p.M === undefined ? 1.0 : Number(p.M));
    var G = Math.max(1e-9, p.G === undefined ? 1.0 : Number(p.G));
    var r = Math.max(0, p.r === undefined ? 0.8 : Number(p.r));
    var zones = Math.max(4, Math.round(p.zones === undefined ? 36 : Number(p.zones)));

    var dth = Math.PI / zones;
    var sumInward = 0;
    var forwardPull = 0;  // zones pulling toward +z (away from center when r < R and R cos(th) > r)
    var backwardPull = 0; // zones pulling toward -z (toward center)
    var list = [];

    for (var i = 0; i < zones; i++) {
      var th = (i + 0.5) * dth;
      var c = Math.cos(th), s = Math.sin(th);
      var dm = 0.5 * M * s * dth; // since integral_0^pi 0.5 sin(th) dth = 1
      var dz = r - R * c;
      var sDist = Math.sqrt(R * R + r * r - 2 * R * r * c);
      var dfInward = sDist > 1e-7 ? (G * dm * dz) / (sDist * sDist * sDist) : 0;
      sumInward += dfInward;
      if (dfInward >= 0) backwardPull += dfInward;
      else forwardPull += (-dfInward);
      list.push({ theta: th, zRing: R * c, rRing: R * s, dfInward: dfInward });
    }

    return {
      netInward: sumInward,
      backwardPull: backwardPull,
      forwardPull: forwardPull,
      zones: list
    };
  }

  // ==================== 4. M36: Free Rigid Body, Tennis Racket & Poinsot Ellipsoid (17-free-rigid-body) ====================
  function freeRigidOmegaDot(I, w) {
    var I1 = I[0], I2 = I[1], I3 = I[2];
    var w1 = w[0], w2 = w[1], w3 = w[2];
    return [
      ((I2 - I3) * w2 * w3) / I1,
      ((I3 - I1) * w3 * w1) / I2,
      ((I1 - I2) * w1 * w2) / I3
    ];
  }

  function freeRigidStateDerivs(I, st) {
    var dw = freeRigidOmegaDot(I, st.w);
    var dq = quatDerivBody(st.q, st.w);
    return { dq: dq, dw: dw };
  }

  function freeRigidStepRK4(I, state, dt) {
    var q0 = state.q, w0 = state.w;

    function addState(hScale, d) {
      return {
        q: [
          q0[0] + hScale * d.dq[0],
          q0[1] + hScale * d.dq[1],
          q0[2] + hScale * d.dq[2],
          q0[3] + hScale * d.dq[3]
        ],
        w: [
          w0[0] + hScale * d.dw[0],
          w0[1] + hScale * d.dw[1],
          w0[2] + hScale * d.dw[2]
        ]
      };
    }

    var k1 = freeRigidStateDerivs(I, state);
    var k2 = freeRigidStateDerivs(I, addState(0.5 * dt, k1));
    var k3 = freeRigidStateDerivs(I, addState(0.5 * dt, k2));
    var k4 = freeRigidStateDerivs(I, addState(dt, k3));

    var qNext = quatNormalize([
      q0[0] + (dt / 6) * (k1.dq[0] + 2 * k2.dq[0] + 2 * k3.dq[0] + k4.dq[0]),
      q0[1] + (dt / 6) * (k1.dq[1] + 2 * k2.dq[1] + 2 * k3.dq[1] + k4.dq[1]),
      q0[2] + (dt / 6) * (k1.dq[2] + 2 * k2.dq[2] + 2 * k3.dq[2] + k4.dq[2]),
      q0[3] + (dt / 6) * (k1.dq[3] + 2 * k2.dq[3] + 2 * k3.dq[3] + k4.dq[3])
    ]);
    var wNext = [
      w0[0] + (dt / 6) * (k1.dw[0] + 2 * k2.dw[0] + 2 * k3.dw[0] + k4.dw[0]),
      w0[1] + (dt / 6) * (k1.dw[1] + 2 * k2.dw[1] + 2 * k3.dw[1] + k4.dw[1]),
      w0[2] + (dt / 6) * (k1.dw[2] + 2 * k2.dw[2] + 2 * k3.dw[2] + k4.dw[2])
    ];
    return { q: qNext, w: wNext };
  }

  function freeRigidInvariants(I, state) {
    var w = state.w;
    var q = state.q || [1, 0, 0, 0];
    var Lb = [I[0] * w[0], I[1] * w[1], I[2] * w[2]];
    var Lw = quatRotateVec(q, Lb);
    var ww = quatRotateVec(q, w);
    var Lmag = Math.hypot(Lb[0], Lb[1], Lb[2]);
    var wMag = Math.hypot(w[0], w[1], w[2]);
    var T = 0.5 * (I[0] * w[0] * w[0] + I[1] * w[1] * w[1] + I[2] * w[2] * w[2]);
    var semiAxes = [
      Math.sqrt(Math.max(0, 2 * T) / Math.max(1e-9, I[0])),
      Math.sqrt(Math.max(0, 2 * T) / Math.max(1e-9, I[1])),
      Math.sqrt(Math.max(0, 2 * T) / Math.max(1e-9, I[2]))
    ];
    var invariableDist = Lmag > 1e-12 ? (2 * T) / Lmag : 0;
    var cosAngleLW = (Lmag > 1e-12 && wMag > 1e-12) ? clamp((2 * T) / (Lmag * wMag), -1, 1) : 1;

    return {
      Lbody: Lb,
      Lworld: Lw,
      omegaWorld: ww,
      Lmag: Lmag,
      omegaMag: wMag,
      T: T,
      semiAxes: semiAxes,
      invariableDist: invariableDist,
      angleLW: Math.acos(cosAngleLW)
    };
  }

  function tennisRacketGrowthRate(I, omegaMid) {
    var arr = [I[0], I[1], I[2]].slice().sort(function (a, b) { return a - b; });
    var Imin = arr[0], Imid = arr[1], Imax = arr[2];
    var num = (Imid - Imin) * (Imax - Imid);
    var den = Math.max(1e-12, Imin * Imax);
    var lam = Math.abs(omegaMid) * Math.sqrt(Math.max(0, num / den));
    return {
      Imin: Imin,
      Imid: Imid,
      Imax: Imax,
      lambda: lam
    };
  }

  // ==================== 5. M37: Heavy Symmetric Top Precession, Nutation & Routh V_eff (21-heavy-top) ====================
  function heavyTopSteadyBranches(params) {
    var p = params || {};
    var I1 = Math.max(1e-6, p.I1 === undefined ? 1.0 : Number(p.I1));
    var I3 = Math.max(1e-6, p.I3 === undefined ? 0.6 : Number(p.I3));
    var omega3 = p.omega3 === undefined ? 12.0 : Number(p.omega3);
    var theta0 = p.theta0 === undefined ? 45 * DEG2RAD : Number(p.theta0);
    var Mgl = Math.max(0, p.Mgl === undefined ? 0.5 : Number(p.Mgl));

    var h = I3 * omega3;
    var c0 = Math.cos(theta0);
    var s0 = Math.sin(theta0);
    var omega3Crit = Math.sqrt(4 * I1 * Mgl) / I3; // sleeping top critical spin at theta0 -> 0

    if (Math.abs(c0) < 1e-10) {
      var om90 = Math.abs(h) > 1e-10 ? Mgl / h : Infinity;
      return {
        real: Number.isFinite(om90),
        discriminant: h * h,
        h: h,
        omegaSlow: om90,
        omegaFast: Infinity,
        omegaNutation: Math.abs(h) / I1,
        omega3Crit: omega3Crit,
        isSleepingStable: Math.abs(omega3) >= omega3Crit
      };
    }

    var disc = h * h - 4 * I1 * Mgl * c0;
    if (disc < -1e-12) {
      return {
        real: false,
        discriminant: disc,
        h: h,
        omegaSlow: NaN,
        omegaFast: NaN,
        omegaNutation: NaN,
        omega3Crit: omega3Crit,
        isSleepingStable: Math.abs(omega3) >= omega3Crit
      };
    }

    var root = Math.sqrt(Math.max(0, disc));
    var r1 = (h - root) / (2 * I1 * c0);
    var r2 = (h + root) / (2 * I1 * c0);
    var slow = Math.abs(r1) <= Math.abs(r2) ? r1 : r2;
    var fast = Math.abs(r1) <= Math.abs(r2) ? r2 : r1;
    var term = h / I1 - 2 * slow * c0;
    var omegaNut = Math.sqrt(term * term + slow * slow * s0 * s0);

    return {
      real: true,
      discriminant: disc,
      h: h,
      omegaSlow: slow,
      omegaFast: fast,
      omegaNutation: omegaNut,
      omega3Crit: omega3Crit,
      isSleepingStable: Math.abs(omega3) >= omega3Crit
    };
  }

  function heavyTopMomentaFromInit(params) {
    var I1 = Math.max(1e-6, params.I1 === undefined ? 1.0 : Number(params.I1));
    var I3 = Math.max(1e-6, params.I3 === undefined ? 0.6 : Number(params.I3));
    var omega3 = params.omega3 === undefined ? 12.0 : Number(params.omega3);
    var theta0 = clamp(params.theta0 === undefined ? 45 * DEG2RAD : Number(params.theta0), 1e-5, Math.PI - 1e-5);
    var phiDot0 = params.phiDot0 === undefined ? 0 : Number(params.phiDot0);
    var s0 = Math.sin(theta0);
    var pPsi = I3 * omega3;
    var pPhi = I1 * phiDot0 * s0 * s0 + pPsi * Math.cos(theta0);
    return { I1: I1, I3: I3, pPsi: pPsi, pPhi: pPhi, Mgl: params.Mgl === undefined ? 0.5 : Number(params.Mgl) };
  }

  function heavyTopVeff(momParams, theta) {
    var I1 = momParams.I1;
    var pPhi = momParams.pPhi;
    var pPsi = momParams.pPsi;
    var Mgl = momParams.Mgl;
    var c = Math.cos(theta);
    var s = Math.sin(theta);

    var centrifugalRatio;
    if (Math.abs(pPhi - pPsi) < 1e-11) {
      // Exact singularity-free rewrite near theta = 0: (1 - cos)^2 / sin^2 = (1 - cos) / (1 + cos)
      centrifugalRatio = (pPsi * pPsi * (1 - c)) / Math.max(1e-14, 1 + c);
    } else if (Math.abs(pPhi + pPsi) < 1e-11) {
      centrifugalRatio = (pPsi * pPsi * (1 + c)) / Math.max(1e-14, 1 - c);
    } else {
      var diff = pPhi - pPsi * c;
      centrifugalRatio = (diff * diff) / Math.max(1e-14, s * s);
    }
    return centrifugalRatio / (2 * I1) + Mgl * c;
  }

  function heavyTopDerivs(momParams, state) {
    var I1 = momParams.I1;
    var I3 = momParams.I3;
    var pPhi = momParams.pPhi;
    var pPsi = momParams.pPsi;
    var Mgl = momParams.Mgl;

    var th = clamp(state.theta, 1e-5, Math.PI - 1e-5);
    var thDot = state.thetaDot;
    var c = Math.cos(th);
    var s = Math.sin(th);

    var phiDot, thDDot;
    if (Math.abs(pPhi - pPsi) < 1e-11) {
      var op = Math.max(1e-12, 1 + c);
      phiDot = pPsi / (I1 * op);
      // -dV_eff/dtheta / I1 = (Mgl * s - [pPsi^2 / I1] * s / (1 + c)^2) / I1
      thDDot = (s / I1) * (Mgl - (pPsi * pPsi) / (I1 * op * op));
    } else if (Math.abs(pPhi + pPsi) < 1e-11) {
      var om = Math.max(1e-12, 1 - c);
      phiDot = -pPsi / (I1 * om);
      thDDot = (s / I1) * (Mgl + (pPsi * pPsi) / (I1 * om * om));
    } else {
      var s2 = Math.max(1e-12, s * s);
      var diff = pPhi - pPsi * c;
      phiDot = diff / (I1 * s2);
      thDDot = (s / I1) * (Mgl + (diff * (pPhi * c - pPsi)) / (I1 * s2 * s2));
    }

    var psiDot = pPsi / I3 - phiDot * c;
    return { dTheta: thDot, dThetaDot: thDDot, dPhi: phiDot, dPsi: psiDot };
  }

  function heavyTopStepRK4(momParams, state, dt) {
    function stepFrom(d, sc) {
      return {
        theta: clamp(state.theta + sc * d.dTheta, 1e-5, Math.PI - 1e-5),
        thetaDot: state.thetaDot + sc * d.dThetaDot,
        phi: state.phi + sc * d.dPhi,
        psi: state.psi + sc * d.dPsi
      };
    }
    var k1 = heavyTopDerivs(momParams, state);
    var k2 = heavyTopDerivs(momParams, stepFrom(k1, 0.5 * dt));
    var k3 = heavyTopDerivs(momParams, stepFrom(k2, 0.5 * dt));
    var k4 = heavyTopDerivs(momParams, stepFrom(k3, dt));

    return {
      theta: clamp(state.theta + (dt / 6) * (k1.dTheta + 2 * k2.dTheta + 2 * k3.dTheta + k4.dTheta), 1e-5, Math.PI - 1e-5),
      thetaDot: state.thetaDot + (dt / 6) * (k1.dThetaDot + 2 * k2.dThetaDot + 2 * k3.dThetaDot + k4.dThetaDot),
      phi: state.phi + (dt / 6) * (k1.dPhi + 2 * k2.dPhi + 2 * k3.dPhi + k4.dPhi),
      psi: state.psi + (dt / 6) * (k1.dPsi + 2 * k2.dPsi + 2 * k3.dPsi + k4.dPsi)
    };
  }

  function heavyTopEnergy(momParams, state) {
    var veff = heavyTopVeff(momParams, state.theta);
    var kinTheta = 0.5 * momParams.I1 * state.thetaDot * state.thetaDot;
    var spinTerm = (momParams.pPsi * momParams.pPsi) / (2 * momParams.I3);
    return {
      Ered: kinTheta + veff,
      Etotal: kinTheta + veff + spinTerm - momParams.Mgl * Math.cos(state.theta) + momParams.Mgl * Math.cos(state.theta),
      Veff: veff,
      Ktheta: kinTheta
    };
  }

  function heavyTopTurningPoints(momParams, Ered, currentTheta) {
    // Finds nutation latitude band [thetaMin, thetaMax] where V_eff(theta) <= Ered + eps
    var N = 240;
    var thLo = 0.004, thHi = Math.PI - 0.004;
    var minFound = currentTheta !== undefined ? currentTheta : 0.5;
    var maxFound = minFound;
    var any = false;
    for (var i = 0; i <= N; i++) {
      var th = thLo + ((thHi - thLo) * i) / N;
      if (heavyTopVeff(momParams, th) <= Ered + 1e-5) {
        if (!any) { minFound = th; maxFound = th; any = true; }
        else {
          if (th < minFound) minFound = th;
          if (th > maxFound) maxFound = th;
        }
      }
    }
    return { thetaMin: minFound, thetaMax: maxFound };
  }

  // ==================== 6. M38: Cylinder Rolling vs Slipping on Incline (33-rolling-cylinder) ====================
  function rollingInclineMetrics(params) {
    var p = params || {};
    var alphaDeg = clamp(p.alphaDeg === undefined ? 20 : Number(p.alphaDeg), 0.5, 85);
    var alpha = alphaDeg * DEG2RAD;
    var k = Math.max(0, p.k === undefined ? 0.5 : Number(p.k)); // I / (m R^2)
    var mu = Math.max(0, p.mu === undefined ? 0.6 : Number(p.mu));
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var R = Math.max(1e-6, p.R === undefined ? 0.35 : Number(p.R));
    var g = p.g === undefined ? 9.81 : Number(p.g);

    var sa = Math.sin(alpha), ca = Math.cos(alpha), ta = Math.tan(alpha);
    var muMin = k > 0 ? (k * ta) / (1 + k) : 0;
    var isPureRolling = mu >= muMin - 1e-12;

    var a, f, beta, aSlip;
    if (isPureRolling) {
      a = (g * sa) / (1 + k);
      f = (k / (1 + k)) * m * g * sa;
      beta = a / R;
      aSlip = 0;
    } else {
      a = g * (sa - mu * ca);
      f = mu * m * g * ca;
      beta = k > 1e-12 ? (mu * g * ca) / (k * R) : 0;
      aSlip = Math.max(0, a - beta * R);
    }

    return {
      alphaDeg: alphaDeg,
      alpha: alpha,
      k: k,
      mu: mu,
      muMin: muMin,
      m: m,
      R: R,
      g: g,
      isPureRolling: isPureRolling,
      a: a,
      f: f,
      N: m * g * ca,
      beta: beta,
      aSlip: aSlip,
      rotEnergyShare: isPureRolling ? k / (1 + k) : 0,
      transEnergyShare: isPureRolling ? 1 / (1 + k) : 1
    };
  }

  function rollingInclineStateAt(params, t, slopeLenVal) {
    var met = rollingInclineMetrics(params);
    var slopeLen = slopeLenVal === undefined ? 4.2 : Number(slopeLenVal);
    var tEnd = met.a > 1e-12 ? Math.sqrt((2 * slopeLen) / met.a) : Infinity;
    var tc = clamp(t, 0, tEnd);

    var s = 0.5 * met.a * tc * tc;
    var v = met.a * tc;
    var theta = 0.5 * met.beta * tc * tc;
    var omega = met.beta * tc;
    var vSlip = Math.max(0, v - omega * met.R);

    var Ktrans = 0.5 * met.m * v * v;
    var Krot = 0.5 * (met.k * met.m * met.R * met.R) * omega * omega;
    var slipDist = Math.max(0, s - met.R * theta);
    var Qheat = met.f * slipDist;
    var Udrop = met.m * met.g * s * Math.sin(met.alpha);
    var Urem = met.m * met.g * Math.max(0, slopeLen - s) * Math.sin(met.alpha);

    return {
      t: tc,
      tEnd: tEnd,
      finished: t >= tEnd - 1e-12,
      s: s,
      v: v,
      theta: theta,
      omega: omega,
      vSlip: vSlip,
      Ktrans: Ktrans,
      Krot: Krot,
      Qheat: Qheat,
      Udrop: Udrop,
      Urem: Urem,
      energyBalanceErr: Math.abs((Ktrans + Krot + Qheat) - Udrop),
      metrics: met
    };
  }

  // ==================== 7. M39: Physical Pendulum Period & Huygens Conjugate Pivot (39-physical-pendulum-period) ====================
  function agm(a0, b0) {
    var a = a0, b = b0;
    for (var i = 0; i < 10; i++) {
      var an = 0.5 * (a + b);
      var bn = Math.sqrt(a * b);
      a = an;
      b = bn;
      if (Math.abs(a - b) < 1e-15) break;
    }
    return a;
  }

  function physicalPendulumMetrics(params) {
    var p = params || {};
    var L = Math.max(0.1, p.L === undefined ? 1.6 : Number(p.L));
    var dRatio = clamp(p.dRatio === undefined ? 0.2887 : Number(p.dRatio), 0.02, 0.5);
    var theta0Deg = clamp(p.theta0Deg === undefined ? 20 : Number(p.theta0Deg), 0.1, 175);
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var g = p.g === undefined ? 9.81 : Number(p.g);

    var d = dRatio * L;
    var kG2 = (L * L) / 12;
    var Icm = m * kG2;
    var IO = Icm + m * d * d;
    var lEq = (kG2 + d * d) / d;

    var dMinRatio = 1 / Math.sqrt(12); // ~0.2886751346
    var dMin = dMinRatio * L;
    var lEqMin = L / Math.sqrt(3);
    var Tmin = TAU * Math.sqrt(lEqMin / g);

    var T0 = TAU * Math.sqrt(lEq / g);
    var theta0 = theta0Deg * DEG2RAD;
    var Texact = T0 / agm(1, Math.cos(0.5 * theta0));
    var T2 = T0 * (1 + (theta0 * theta0) / 16);

    // Huygens conjugate (Kater reversible) pivot on opposite side of CM: d' = L^2 / (12 d)
    var dConj = kG2 / d;
    var dConjRatio = dConj / L;
    var conjInsideRod = dConj <= 0.5 * L + 1e-9;

    return {
      L: L,
      d: d,
      dRatio: dRatio,
      theta0Deg: theta0Deg,
      theta0: theta0,
      m: m,
      g: g,
      Icm: Icm,
      IO: IO,
      lEq: lEq,
      dMin: dMin,
      dMinRatio: dMinRatio,
      lEqMin: lEqMin,
      Tmin: Tmin,
      T0: T0,
      T2: T2,
      Texact: Texact,
      anharmonicPct: ((Texact - T0) / T0) * 100,
      dConj: dConj,
      dConjRatio: dConjRatio,
      conjInsideRod: conjInsideRod
    };
  }

  function physicalPendulumStepRK4(lEq, gVal, state, dt) {
    var g = gVal === undefined ? 9.81 : gVal;
    var c = g / Math.max(1e-6, lEq);
    var th = state[0], om = state[1];
    var k1x = om, k1v = -c * Math.sin(th);
    var k2x = om + 0.5 * dt * k1v, k2v = -c * Math.sin(th + 0.5 * dt * k1x);
    var k3x = om + 0.5 * dt * k2v, k3v = -c * Math.sin(th + 0.5 * dt * k2x);
    var k4x = om + dt * k3v, k4v = -c * Math.sin(th + dt * k3x);
    return [
      th + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
      om + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v)
    ];
  }

  // ==================== 8. M40: Finite Rotation Non-Commutativity, Gimbal Lock & Double Cover (50-rotation-gimbal-quaternion) ====================
  function finiteRotationCompare(alphaDeg, betaDeg) {
    var a = (alphaDeg === undefined ? 90 : Number(alphaDeg)) * DEG2RAD;
    var b = (betaDeg === undefined ? 90 : Number(betaDeg)) * DEG2RAD;

    // Sequence AB: first rotate around fixed X by alpha, then around fixed Y by beta => R_AB = R_y(beta) * R_x(alpha)
    // Sequence BA: first rotate around fixed Y by beta, then around fixed X by alpha => R_BA = R_x(alpha) * R_y(beta)
    var Rx = rotAxisMat3('x', a);
    var Ry = rotAxisMat3('y', b);
    var qx = quatFromAxisAngle([1, 0, 0], a);
    var qy = quatFromAxisAngle([0, 1, 0], b);

    var RAB = mat3Mul(Ry, Rx);
    var RBA = mat3Mul(Rx, Ry);
    var qAB = quatMul(qy, qx);
    var qBA = quatMul(qx, qy);

    var frob2 = 0;
    for (var i = 0; i < 9; i++) {
      var d = RAB[i] - RBA[i];
      frob2 += d * d;
    }
    var devRad = so3GeodesicAngle(RAB, RBA);

    return {
      alphaDeg: alphaDeg,
      betaDeg: betaDeg,
      RAB: RAB,
      RBA: RBA,
      qAB: qAB,
      qBA: qBA,
      commutatorNorm: Math.sqrt(frob2),
      geodesicRad: devRad,
      geodesicDeg: devRad * RAD2DEG
    };
  }

  function gimbalZYXMetrics(psiDeg, thetaDeg, phiDeg) {
    var psi = (psiDeg === undefined ? 30 : Number(psiDeg)) * DEG2RAD;
    var theta = (thetaDeg === undefined ? 0 : Number(thetaDeg)) * DEG2RAD;
    var phi = (phiDeg === undefined ? 25 : Number(phiDeg)) * DEG2RAD;

    var Rz = rotAxisMat3('z', psi);
    var Ry = rotAxisMat3('y', theta);
    var Rx = rotAxisMat3('x', phi);
    var R = mat3Mul(mat3Mul(Rz, Ry), Rx);

    var q = quatMul(
      quatMul(quatFromAxisAngle([0, 0, 1], psi), quatFromAxisAngle([0, 1, 0], theta)),
      quatFromAxisAngle([1, 0, 0], phi)
    );

    // Three gimbal axes in world frame:
    // Outer yaw axis: e_z = [0, 0, 1]
    // Middle pitch axis: R_z(psi) e_y = [-sin(psi), cos(psi), 0]
    // Inner roll axis: R_z(psi) R_y(theta) e_x = [cos(psi)cos(theta), sin(psi)cos(theta), -sin(theta)]
    var cp = Math.cos(psi), sp = Math.sin(psi);
    var ct = Math.cos(theta), st = Math.sin(theta);
    var axisOuter = [0, 0, 1];
    var axisMiddle = [-sp, cp, 0];
    var axisInner = [cp * ct, sp * ct, -st];

    // Jacobian columns [axisOuter, axisMiddle, axisInner]: det(J) = (-sin^2 psi - cos^2 psi) * (-cos theta) ?
    // Wait: det([[0, -sp, cp*ct], [0, cp, sp*ct], [1, 0, -st]]) = 1 * (-sp*sp*ct - cp*cp*ct) = -cos(theta), |det J| = |cos(theta)|!
    var detJ = Math.cos(theta);
    var axisAlignCos = Math.abs(st); // |axisOuter . axisInner| = |sin(theta)| -> 1 at +-90 deg!

    return {
      psiDeg: psiDeg,
      thetaDeg: thetaDeg,
      phiDeg: phiDeg,
      R: R,
      q: q,
      axisOuter: axisOuter,
      axisMiddle: axisMiddle,
      axisInner: axisInner,
      detJ: detJ,
      absDetJ: Math.abs(detJ),
      rankDeficient: Math.abs(detJ) < 0.08,
      axisAlignDeg: Math.acos(clamp(axisAlignCos, 0, 1)) * RAD2DEG // angle between outer and inner axes (0 deg at lock!)
    };
  }

  function doubleCoverState(totalAngleRad, axisVal) {
    var axis = axisVal || [0, 0, 1];
    var q = quatFromAxisAngle(axis, totalAngleRad);
    var R = quatToMat3(q);
    var identityErr = so3GeodesicAngle(R, [1, 0, 0,  0, 1, 0,  0, 0, 1]);
    var distPlusOne = Math.hypot(q[0] - 1, q[1], q[2], q[3]);
    var distMinusOne = Math.hypot(q[0] + 1, q[1], q[2], q[3]);
    // Belt twist parity: mod 4pi
    var turns2Pi = totalAngleRad / TAU;
    return {
      totalAngleRad: totalAngleRad,
      totalAngleDeg: totalAngleRad * RAD2DEG,
      turns2Pi: turns2Pi,
      q: q,
      R: R,
      so3AngleFromIdentityDeg: identityErr * RAD2DEG,
      distPlusOne: distPlusOne,
      distMinusOne: distMinusOne,
      sheetSign: q[0] >= 0 ? 1 : -1
    };
  }

  // ==================== 9. M41: Moffatt-Shimomura Asymmetric Spinning Boiled Egg (51-spinning-egg) ====================
  function eggBodyProperties(params) {
    var p = params || {};
    var b = Math.max(0.1, p.b === undefined ? 1.0 : Number(p.b));
    var aspect = clamp(p.aspect === undefined ? 1.42 : Number(p.aspect), 1.05, 2.2);
    var a = p.a === undefined ? aspect * b : Number(p.a);
    var eps = clamp(p.eps === undefined ? 0.12 : Number(p.eps), 0, 0.32);
    var M = Math.max(1e-6, p.M === undefined ? 1.0 : Number(p.M));
    var g = p.g === undefined ? 9.81 : Number(p.g);

    // Asymmetric ovoid meridian: rho(phi) = b sin(phi)(1 + eps cos(phi)), z_fig(phi) = -a cos(phi), phi in [0, pi]
    // phi = 0 => z_fig = -a (wider blunt end when eps > 0)
    // phi = pi => z_fig = +a (narrower pointed tip when eps > 0)
    var N = 240;
    var dphi = Math.PI / N;
    var V = 0, zMom = 0;
    var samples = [];
    var i;

    for (i = 0; i < N; i++) {
      var phi = (i + 0.5) * dphi;
      var s = Math.sin(phi), c = Math.cos(phi);
      var rho = b * s * (1 + eps * c);
      var zFig = -a * c;
      var dz = a * s * dphi;
      var dv = Math.PI * rho * rho * dz;
      V += dv;
      zMom += zFig * dv;
      samples.push({ phi: phi, rho: rho, zFig: zFig, dv: dv });
    }

    var zCm = zMom / Math.max(1e-12, V); // negative for eps > 0 (shifted toward blunt end)
    var density = M / Math.max(1e-12, V);
    var I3 = 0, I1 = 0;

    for (i = 0; i < N; i++) {
      var smp = samples[i];
      var zTilde = smp.zFig - zCm;
      var r2 = smp.rho * smp.rho;
      I3 += density * 0.5 * r2 * smp.dv;
      I1 += density * (0.25 * r2 + zTilde * zTilde) * smp.dv;
    }

    var hBlunt = a + zCm; // CM height when standing on blunt end (theta = 0, c = +1)
    var hTip = a - zCm;   // CM height when standing on pointed tip (theta = pi, c = -1); hTip > hBlunt for eps > 0!

    return {
      a: a,
      b: b,
      aspect: a / b,
      eps: eps,
      M: M,
      g: g,
      volume: V,
      zCm: zCm,
      I1: I1,
      I3: I3,
      hBlunt: hBlunt,
      hTip: hTip
    };
  }

  function eggSupportBody(props, kBody) {
    // kBody = R(q)^T * [0, 0, 1] is world vertical-up unit vector expressed in body frame.
    // Finds lowest contact point rC_body on egg surface where rC_body . kBody is minimized!
    var a = props.a, b = props.b, eps = props.eps, zCm = props.zCm;
    var k1 = kBody[0], k2 = kBody[1], c = clamp(kBody[2], -1, 1);
    var sTheta = Math.hypot(k1, k2);

    // Solve f(phi) = rho'(phi)*sTheta - z'(phi)*c = b(cos(phi) + eps*cos(2*phi))*sTheta - a*sin(phi)*c = 0 on [0, pi]
    var phiC;
    if (sTheta < 1e-8) {
      phiC = c >= 0 ? 0 : Math.PI;
    } else if (Math.abs(eps) < 1e-12) {
      phiC = Math.atan2(b * sTheta, a * c);
      if (phiC < 0) phiC += Math.PI;
    } else {
      // At phi = 0: f(0) = b(1 + eps)*sTheta > 0; at phi = pi: f(pi) = b(-1 + eps)*sTheta < 0 (since eps < 1).
      // Strict monotonic root on (0, pi) via 28-step bisection + 3 Newton steps!
      var lo = 0, hi = Math.PI;
      for (var it = 0; it < 26; it++) {
        var mid = 0.5 * (lo + hi);
        var fm = b * (Math.cos(mid) + eps * Math.cos(2 * mid)) * sTheta - a * Math.sin(mid) * c;
        if (fm > 0) lo = mid;
        else hi = mid;
      }
      phiC = 0.5 * (lo + hi);
      for (var nw = 0; nw < 3; nw++) {
        var cp = Math.cos(phiC), sp = Math.sin(phiC);
        var c2 = Math.cos(2 * phiC), s2 = Math.sin(2 * phiC);
        var fVal = b * (cp + eps * c2) * sTheta - a * sp * c;
        var dfVal = -b * (sp + 2 * eps * s2) * sTheta - a * cp * c;
        if (Math.abs(dfVal) > 1e-12) {
          phiC = clamp(phiC - fVal / dfVal, lo, hi);
        }
      }
    }

    var spC = Math.sin(phiC), cpC = Math.cos(phiC);
    var rhoC = b * spC * (1 + eps * cpC);
    var zTildeC = -a * cpC - zCm;

    // Singularity-free ratio rhoC / sTheta even when sTheta -> 0:
    var transverseScale;
    if (sTheta > 1e-6) {
      transverseScale = rhoC / sTheta;
    } else {
      var endFactor = c >= 0 ? (1 + eps) : (1 - eps);
      transverseScale = (b * b * endFactor * endFactor) / a;
    }

    var rCbody = [-transverseScale * k1, -transverseScale * k2, zTildeC];
    var hSupport = -(rCbody[0] * k1 + rCbody[1] * k2 + rCbody[2] * c); // = rhoC * sTheta - zTildeC * c > 0

    return {
      phiC: phiC,
      c: c,
      theta: Math.acos(c),
      rhoC: rhoC,
      zTildeC: zTildeC,
      h: hSupport,
      rCbody: rCbody
    };
  }

  function eggDerivsAndObservables(props, simParams, state) {
    var mu = simParams.mu === undefined ? 0.18 : Number(simParams.mu);
    var vReg = simParams.vReg === undefined ? 0.045 : Number(simParams.vReg);
    var q = state.q;
    var w = state.w; // body angular velocity [w1, w2, w3]

    var kBody = quatRotateVecInv(q, [0, 0, 1]);
    var sup = eggSupportBody(props, kBody);
    var rCb = sup.rCbody;
    var rCw = quatRotateVec(q, rCb);
    var omegaW = quatRotateVec(q, w);

    // Kinematic vertical velocity of CM from unilateral rolling/sliding contact Z_cm = h(c):
    // Since contact surface is horizontal z = 0, Z_cm = -rCw[2], and v_Cz = Z_dot + (omegaW x rCw)_z = 0
    // => Z_dot = -(omegaW x rCw)_z
    var wxrX = omegaW[1] * rCw[2] - omegaW[2] * rCw[1];
    var wxrY = omegaW[2] * rCw[0] - omegaW[0] * rCw[2];
    var wxrZ = omegaW[0] * rCw[1] - omegaW[1] * rCw[0];
    var vz = -wxrZ;

    // Horizontal slip velocity at contact point P: v_P = v_cm + omegaW x rCw
    var vSlipX = state.vx + wxrX;
    var vSlipY = state.vy + wxrY;
    var slipMag = Math.hypot(vSlipX, vSlipY);

    // Normal reaction N (quasi-steady + centripetal normal support >= 0)
    var N = props.M * props.g;
    var denom = Math.sqrt(slipMag * slipMag + vReg * vReg);
    var Ffx = -mu * N * (vSlipX / denom);
    var Ffy = -mu * N * (vSlipY / denom);
    var Fcw = [Ffx, Ffy, N];

    // Torque about CM in world frame: tau_w = rCw x Fcw
    var tauW = [
      rCw[1] * Fcw[2] - rCw[2] * Fcw[1],
      rCw[2] * Fcw[0] - rCw[0] * Fcw[2],
      rCw[0] * Fcw[1] - rCw[1] * Fcw[0]
    ];
    var tauB = quatRotateVecInv(q, tauW);

    // Euler equations in body frame: I1 dw1 = (I2 - I3) w2 w3 + tauB1, with I1 = I2
    var I1 = props.I1, I3 = props.I3;
    var dw = [
      ((I1 - I3) * w[1] * w[2] + tauB[0]) / I1,
      ((I3 - I1) * w[2] * w[0] + tauB[1]) / I1,
      tauB[2] / I3
    ];
    var dq = quatDerivBody(q, w);

    // Angular momentum & Jellett invariant J = -L . rC
    var Lb = [I1 * w[0], I1 * w[1], I3 * w[2]];
    var Lw = quatRotateVec(q, Lb);
    var jellett = -(Lb[0] * rCb[0] + Lb[1] * rCb[1] + Lb[2] * rCb[2]);

    var Trot = 0.5 * (I1 * (w[0] * w[0] + w[1] * w[1]) + I3 * w[2] * w[2]);
    var Ttrans = 0.5 * props.M * (state.vx * state.vx + state.vy * state.vy + vz * vz);
    var U = props.M * props.g * sup.h;

    return {
      dq: dq,
      dw: dw,
      dvx: Ffx / props.M,
      dvy: Ffy / props.M,
      dx: state.vx,
      dy: state.vy,
      support: sup,
      rCworld: rCw,
      omegaWorld: omegaW,
      vSlip: [vSlipX, vSlipY, 0],
      slipSpeed: slipMag,
      frictionForce: [Ffx, Ffy, 0],
      normalForce: N,
      torqueWorld: tauW,
      Lworld: Lw,
      jellett: jellett,
      Trot: Trot,
      Ttrans: Ttrans,
      U: U,
      Etotal: Trot + Ttrans + U
    };
  }

  function eggStepRK4(props, simParams, state, dt) {
    function adv(d, sc) {
      return {
        q: quatNormalize([
          state.q[0] + sc * d.dq[0],
          state.q[1] + sc * d.dq[1],
          state.q[2] + sc * d.dq[2],
          state.q[3] + sc * d.dq[3]
        ]),
        w: [
          state.w[0] + sc * d.dw[0],
          state.w[1] + sc * d.dw[1],
          state.w[2] + sc * d.dw[2]
        ],
        vx: state.vx + sc * d.dvx,
        vy: state.vy + sc * d.dvy,
        x: state.x + sc * d.dx,
        y: state.y + sc * d.dy
      };
    }

    var k1 = eggDerivsAndObservables(props, simParams, state);
    var k2 = eggDerivsAndObservables(props, simParams, adv(k1, 0.5 * dt));
    var k3 = eggDerivsAndObservables(props, simParams, adv(k2, 0.5 * dt));
    var k4 = eggDerivsAndObservables(props, simParams, adv(k3, dt));

    return {
      q: quatNormalize([
        state.q[0] + (dt / 6) * (k1.dq[0] + 2 * k2.dq[0] + 2 * k3.dq[0] + k4.dq[0]),
        state.q[1] + (dt / 6) * (k1.dq[1] + 2 * k2.dq[1] + 2 * k3.dq[1] + k4.dq[1]),
        state.q[2] + (dt / 6) * (k1.dq[2] + 2 * k2.dq[2] + 2 * k3.dq[2] + k4.dq[2]),
        state.q[3] + (dt / 6) * (k1.dq[3] + 2 * k2.dq[3] + 2 * k3.dq[3] + k4.dq[3])
      ]),
      w: [
        state.w[0] + (dt / 6) * (k1.dw[0] + 2 * k2.dw[0] + 2 * k3.dw[0] + k4.dw[0]),
        state.w[1] + (dt / 6) * (k1.dw[1] + 2 * k2.dw[1] + 2 * k3.dw[1] + k4.dw[1]),
        state.w[2] + (dt / 6) * (k1.dw[2] + 2 * k2.dw[2] + 2 * k3.dw[2] + k4.dw[2])
      ],
      vx: state.vx + (dt / 6) * (k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx),
      vy: state.vy + (dt / 6) * (k1.dvy + 2 * k2.dvy + 2 * k3.dvy + k4.dvy),
      x: state.x + (dt / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx),
      y: state.y + (dt / 6) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy)
    };
  }

  function eggCreateInitialState(props, initParams) {
    var ip = initParams || {};
    var theta0 = (ip.theta0Deg === undefined ? 104 : Number(ip.theta0Deg)) * DEG2RAD;
    var spin0 = ip.spin0 === undefined ? 26 : Number(ip.spin0);
    // Tilt body e3 away from world +z around X by theta0:
    // R_x(theta0) maps body [0, 0, 1] -> world [0, -sin(theta0), cos(theta0)]
    // and world vertical [0, 0, 1] -> body [0, sin(theta0), cos(theta0)]
    var q0 = quatFromAxisAngle([1, 0, 0], theta0);
    var w0;
    if (ip.mode === 'body') {
      w0 = [0, 0, spin0];
    } else {
      // Realistic tabletop finger twist: initial angular momentum L(0) vertical along +z (Moffatt-Shimomura gyroscopic state)
      // L_body = Lz0 * [0, sin(theta0), cos(theta0)] with Lz0 = I1 * spin0
      var Lz0 = props.I1 * spin0;
      w0 = [
        0,
        (Lz0 * Math.sin(theta0)) / props.I1,
        (Lz0 * Math.cos(theta0)) / props.I3
      ];
    }
    return { q: q0, w: w0, vx: 0, vy: 0, x: 0, y: 0 };
  }

  // ==================== 10. M42: Earth Vacuum Rotation & Euler/Chandler Free Precession (52-earth-vacuum-rotation) ====================
  function earthVacuumMetrics(params) {
    var p = params || {};
    // fI = (C - A) / A; rigid Earth = 0.00327379 (~305.45 sidereal days), elastic Chandler effective = 0.00230947 (~433.0 days)
    var fI = Math.max(1e-6, p.fI === undefined ? 0.00327379 : Number(p.fI));
    var alpha0Deg = clamp(p.alpha0Deg === undefined ? 14.0 : Number(p.alpha0Deg), 0, 75);
    var spinRatio = Math.max(0.05, p.spinRatio === undefined ? 1.0 : Number(p.spinRatio));
    var omegaSidereal = p.omegaEarth === undefined ? TAU : Number(p.omegaEarth); // rad per sidereal day

    var alpha0 = alpha0Deg * DEG2RAD;
    var omegaMag = spinRatio * omegaSidereal;
    var wPerp = omegaMag * Math.sin(alpha0);
    var w3 = omegaMag * Math.cos(alpha0);

    var I1 = 1.0;
    var I3 = 1.0 + fI;

    // Euler polar motion rate in body frame: Omega_E = [(I3 - I1) / I1] * w3 = fI * w3
    var omegaEulerBody = fI * w3;
    var periodEulerDays = omegaEulerBody > 1e-12 ? TAU / omegaEulerBody : Infinity;

    // Angle gamma between figure axis e3 and angular momentum L: tan(gamma) = (I1 / I3) * tan(alpha0)
    var gamma = Math.atan2(I1 * Math.sin(alpha0), I3 * Math.cos(alpha0));
    // Space cone half-angle between L and omega: for oblate I3 > I1, L lies between e3 and omega => beta_space = alpha0 - gamma
    var spaceConeHalfRad = Math.abs(alpha0 - gamma);
    var bodyConeHalfRad = alpha0;

    var Lmag = Math.hypot(I1 * wPerp, I3 * w3);
    var omegaSpace = Lmag / I1; // inertial precession rate of figure axis e3 around fixed L
    var periodSpaceDays = omegaSpace > 1e-12 ? TAU / omegaSpace : Infinity;

    return {
      I: [I1, I1, I3],
      fI: fI,
      alpha0Deg: alpha0Deg,
      alpha0: alpha0,
      spinRatio: spinRatio,
      omegaMag: omegaMag,
      wInit: [wPerp, 0, w3],
      omegaEulerBody: omegaEulerBody,
      periodEulerDays: periodEulerDays,
      gammaRad: gamma,
      gammaDeg: gamma * RAD2DEG,
      bodyConeHalfRad: bodyConeHalfRad,
      bodyConeHalfDeg: bodyConeHalfRad * RAD2DEG,
      spaceConeHalfRad: spaceConeHalfRad,
      spaceConeHalfDeg: spaceConeHalfRad * RAD2DEG,
      Lmag: Lmag,
      omegaSpace: omegaSpace,
      periodSpaceDays: periodSpaceDays
    };
  }

  // ==================== 11. M43: Earth Precession of the Equinoxes (53-earth-precession) ====================
  function earthPrecessionMetrics(params) {
    var p = params || {};
    // H = (C - A) / C; standard Earth dynamical ellipticity H0 = 3.273795e-3
    var H = Math.max(0, p.H === undefined ? 3.273795e-3 : Number(p.H));
    var epsDeg = clamp(p.epsDeg === undefined ? 23.43929 : Number(p.epsDeg), 0, 89.5);
    var massRatio = Math.max(0, p.massRatio === undefined ? 1.0 : Number(p.massRatio)); // M / M_sun
    var distAU = Math.max(0.1, p.distAU === undefined ? 1.0 : Number(p.distAU));        // r / AU
    var spinRatio = Math.max(0.05, p.spinRatio === undefined ? 1.0 : Number(p.spinRatio)); // omega / omega_0
    var includeLunar = Boolean(p.includeLunar);
    var retrograde = p.retrograde === undefined ? true : Boolean(p.retrograde);

    var eps = epsDeg * DEG2RAD;
    // Number of sidereal Earth rotations per sidereal year:
    var siderealRotPerYear = 366.256363004;
    var arcsecPerRev = 360 * 3600; // 1,296,000 arcsec

    // Pure solar secular precession in revolutions per year:
    // Omega_p / n_sun = (3/2) * (n_sun / omega) * (M / M_sun) / (r / AU)^3 * H * cos(eps)
    var solarRevPerYr = 1.5 * (1 / (siderealRotPerYear * spinRatio)) * (massRatio / (distAU * distAU * distAU)) * H * Math.cos(eps);
    // Lunar tidal torque is ~2.155x solar torque (total luni-solar ~50.29 arcsec/yr, ~25,771 yr)
    var luniSolarFactor = includeLunar ? 3.155 : 1.0;
    var totalRevPerYr = solarRevPerYr * luniSolarFactor;

    var arcsecPerYr = totalRevPerYr * arcsecPerRev;
    var signedArcsecPerYr = retrograde ? -arcsecPerYr : arcsecPerYr;
    var periodYears = totalRevPerYr > 1e-15 ? 1 / totalRevPerYr : Infinity;

    // Dimensionless tidal torque amplitude proportional to (M / r^3) * H * sin(eps) * cos(eps)
    var torqueNorm = (massRatio / (distAU * distAU * distAU)) * (H / 3.273795e-3) * Math.sin(2 * eps) / Math.sin(2 * 23.43929 * DEG2RAD);

    return {
      H: H,
      epsDeg: epsDeg,
      eps: eps,
      massRatio: massRatio,
      distAU: distAU,
      spinRatio: spinRatio,
      includeLunar: includeLunar,
      retrograde: retrograde,
      solarArcsecPerYr: solarRevPerYr * arcsecPerRev,
      arcsecPerYr: arcsecPerYr,
      signedArcsecPerYr: signedArcsecPerYr,
      radPerYr: totalRevPerYr * TAU * (retrograde ? -1 : 1),
      periodYears: periodYears,
      torqueNorm: torqueNorm
    };
  }

  // ==================== 12. M44: Basketball Rolling Without Slipping Inside Hoop Rim (54-basketball-rim) ====================
  function basketballRimMetrics(params) {
    var p = params || {};
    var r = Math.max(0.01, p.r === undefined ? 0.12 : Number(p.r));     // ball radius (m)
    var R = Math.max(0.02, p.R === undefined ? 0.225 : Number(p.R));    // hoop rim radius (m)
    var thetaDeg = clamp(p.thetaDeg === undefined ? 45 : Number(p.thetaDeg), 1, 88.5);
    var m = Math.max(1e-4, p.m === undefined ? 0.62 : Number(p.m));     // basketball mass (kg)
    var g = p.g === undefined ? 9.81 : Number(p.g);
    var k = p.inertiaFactor === undefined ? (2 / 3) : Number(p.inertiaFactor); // thin spherical shell = 2/3

    var theta = thetaDeg * DEG2RAD;
    var ct = Math.cos(theta), st = Math.sin(theta), tt = Math.tan(theta);

    // Geometric non-intersection: ball CM orbit radius rho = R - r cos(theta) > 0, and ball must clear opposite side (r < R or rho > 0)
    var rho = R - r * ct;
    var h = r * st;

    // Morin 9.21 denominator: for k = 2/3, 5 R tan(theta) - 3 r sin(theta) > 0; general k: 3 * [(1 + k) R tan(theta) - r sin(theta)]
    var denomMorin = 3 * ((1 + k) * R * tt - r * st);
    var geomValid = rho > 1e-5;
    var dynValid = denomMorin > 1e-5;
    var valid = geomValid && dynValid;

    // Critical minimum angle theta_crit where denomMorin = 0: (1+k) R / cos(theta_c) = r => cos(theta_c) = (1+k) R / r (if r > (1+k)R)
    // and geometric clearance cos(theta) < R / r
    var cosGeomLim = R / r;
    var cosDynLim = ((1 + k) * R) / r;
    var thetaMinGeomDeg = cosGeomLim < 1 ? Math.acos(clamp(cosGeomLim, -1, 1)) * RAD2DEG : 0;
    var thetaMinDynDeg = cosDynLim < 1 ? Math.acos(clamp(cosDynLim, -1, 1)) * RAD2DEG : 0;
    var thetaMinValidDeg = Math.max(thetaMinGeomDeg, thetaMinDynDeg);

    if (!valid) {
      return {
        valid: false,
        geomValid: geomValid,
        dynValid: dynValid,
        reason: !geomValid ? '几何穿模：R ≤ r cosθ（球心越过筐心）' : '无稳态实根：5R tanθ ≤ 3r sinθ',
        r: r,
        R: R,
        thetaDeg: thetaDeg,
        theta: theta,
        rho: rho,
        h: h,
        thetaMinValidDeg: thetaMinValidDeg,
        Omega: NaN,
        omega0: NaN,
        period: NaN,
        vCm: NaN,
        Lz: NaN,
        Lperp: NaN,
        torqueMag: NaN
      };
    }

    var Omega = Math.sqrt((3 * g) / denomMorin);
    var omega0 = (Omega * R) / r; // spin rate around body-fixed diameter t_hat
    var I = k * m * r * r;
    var vCm = rho * Omega;

    // Angular velocity: omega_vec = Omega k_hat - omega0 t_hat = -omega0 sin(theta) e_rho + (Omega - omega0 cos(theta)) k_hat
    var Lz = I * (Omega - omega0 * ct);
    var Lperp = I * omega0 * st;
    var Lmag = Math.hypot(Lz, Lperp);
    var torqueMag = Omega * Lperp; // = m r (g cos(theta) - rho Omega^2 sin(theta))

    // Normal & friction reaction at rim contact P: F_rho = -m rho Omega^2 (inward), F_z = m g (upward)
    // Along contact normal n_hat_inward = -cos(theta) e_rho + sin(theta) k_hat:
    var Fn = m * rho * Omega * Omega * ct + m * g * st;
    var Ft = Math.abs(-m * rho * Omega * Omega * st + m * g * ct);
    var muReq = Fn > 1e-9 ? Ft / Fn : Infinity;

    return {
      valid: true,
      geomValid: true,
      dynValid: true,
      reason: '',
      r: r,
      R: R,
      m: m,
      g: g,
      I: I,
      thetaDeg: thetaDeg,
      theta: theta,
      thetaMinValidDeg: thetaMinValidDeg,
      rho: rho,
      h: h,
      denomMorin: denomMorin,
      Omega: Omega,
      omega0: omega0,
      period: TAU / Omega,
      vCm: vCm,
      Lz: Lz,
      Lperp: Lperp,
      Lmag: Lmag,
      torqueMag: torqueMag,
      Fn: Fn,
      Ft: Ft,
      muReq: muReq
    };
  }

  function basketballRimAttitudeAt(met, Phi) {
    // Exact no-slip great-circle rolling orientation at orbital azimuth Phi = Omega * t:
    // Contact point on rim: P = (R cos Phi, R sin Phi, 0)
    // Ball CM: C = (rho cos Phi, rho sin Phi, h)
    // Meridional tangent axis t_hat(Phi) = sin(theta) e_rho(Phi) + cos(theta) k_hat.
    // Ball first aligns body Z axis with t_hat(Phi), and spins around body Z by psi = -(R / r) * Phi!
    var cP = Math.cos(Phi), sP = Math.sin(Phi);
    var qAz = quatFromAxisAngle([0, 0, 1], Phi);
    var qTilt = quatFromAxisAngle([0, 1, 0], Math.PI * 0.5 - met.theta); // maps body +X to n_hat? Let's map body +Z to t_hat: R_y(theta) maps [0,0,1] -> [sin(theta), 0, cos(theta)]!
    var qAlignT = quatMul(qAz, quatFromAxisAngle([0, 1, 0], met.theta));
    var psiSpin = -(met.R / met.r) * Phi;
    var qSpin = quatFromAxisAngle([0, 0, 1], psiSpin);
    var qBall = quatNormalize(quatMul(qAlignT, qSpin));

    return {
      Phi: Phi,
      psiSpin: psiSpin,
      cmPos: [met.rho * cP, met.rho * sP, met.h],
      contactPos: [met.R * cP, met.R * sP, 0],
      q: qBall,
      qUnusedTilt: qTilt
    };
  }

  var api = {
    TAU: TAU,
    DEG2RAD: DEG2RAD,
    RAD2DEG: RAD2DEG,
    clamp: clamp,
    // SO(3) & Quaternions
    quatNormalize: quatNormalize,
    quatConj: quatConj,
    quatMul: quatMul,
    quatFromAxisAngle: quatFromAxisAngle,
    quatExpOmega: quatExpOmega,
    quatStepBodyOmega: quatStepBodyOmega,
    quatDerivBody: quatDerivBody,
    quatRotateVec: quatRotateVec,
    quatRotateVecInv: quatRotateVecInv,
    quatToMat3: quatToMat3,
    mat3Mul: mat3Mul,
    mat3Transpose: mat3Transpose,
    rotAxisMat3: rotAxisMat3,
    so3GeodesicAngle: so3GeodesicAngle,
    // M33
    sphericalCapMetrics: sphericalCapMetrics,
    // M34
    beetleRingState: beetleRingState,
    // M35
    newtonShellEval: newtonShellEval,
    newtonShellZoneForces: newtonShellZoneForces,
    // M36
    freeRigidOmegaDot: freeRigidOmegaDot,
    freeRigidStepRK4: freeRigidStepRK4,
    freeRigidInvariants: freeRigidInvariants,
    tennisRacketGrowthRate: tennisRacketGrowthRate,
    // M37
    heavyTopSteadyBranches: heavyTopSteadyBranches,
    heavyTopMomentaFromInit: heavyTopMomentaFromInit,
    heavyTopVeff: heavyTopVeff,
    heavyTopDerivs: heavyTopDerivs,
    heavyTopStepRK4: heavyTopStepRK4,
    heavyTopEnergy: heavyTopEnergy,
    heavyTopTurningPoints: heavyTopTurningPoints,
    // M38
    rollingInclineMetrics: rollingInclineMetrics,
    rollingInclineStateAt: rollingInclineStateAt,
    // M39
    agm: agm,
    physicalPendulumMetrics: physicalPendulumMetrics,
    physicalPendulumStepRK4: physicalPendulumStepRK4,
    // M40
    finiteRotationCompare: finiteRotationCompare,
    gimbalZYXMetrics: gimbalZYXMetrics,
    doubleCoverState: doubleCoverState,
    // M41
    eggBodyProperties: eggBodyProperties,
    eggSupportBody: eggSupportBody,
    eggDerivsAndObservables: eggDerivsAndObservables,
    eggStepRK4: eggStepRK4,
    eggCreateInitialState: eggCreateInitialState,
    // M42
    earthVacuumMetrics: earthVacuumMetrics,
    // M43
    earthPrecessionMetrics: earthPrecessionMetrics,
    // M44
    basketballRimMetrics: basketballRimMetrics,
    basketballRimAttitudeAt: basketballRimAttitudeAt
  };

  root.TMCh5Physics = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
