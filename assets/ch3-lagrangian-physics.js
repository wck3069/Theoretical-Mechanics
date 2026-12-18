(function (root) {
  'use strict';

  var TAU = Math.PI * 2;

  function det3(a, b, c, d, e, f, g, h, i) {
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  }

  function wrapNear(a, ref) {
    while (a - ref > Math.PI) a -= TAU;
    while (a - ref < -Math.PI) a += TAU;
    return a;
  }

  // ==================== 1. M20: Virtual Work & Leaning Ladder Statics / Dynamics ====================
  var LADDER_I_CM = 1 / 12;

  function ladderThetaMinRad(mu) {
    return Math.atan(1.0 / (2.0 * Math.max(1e-9, mu)));
  }

  function ladderThetaMinDeg(mu) {
    return ladderThetaMinRad(mu) * 180 / Math.PI;
  }

  function ladderFrictionConeRad(mu) {
    return Math.atan(Math.max(0, mu));
  }

  function ladderStaticForces(thetaRad, Pw) {
    var P = Pw === undefined ? 1.0 : Pw;
    var t = Math.max(1e-6, Math.min(Math.PI * 0.5 - 1e-6, thetaRad));
    var Nw = P / (2.0 * Math.tan(t));
    return {
      Nw: Nw,
      Nf: P,
      f: Nw,
      V: 0.5 * P * Math.sin(t)
    };
  }

  function ladderGeneralizedForce(thetaRad, fFloor, Pw) {
    // Virtual work dW = (-P/2 cos(theta) + f_floor sin(theta)) d_theta
    var P = Pw === undefined ? 1.0 : Pw;
    return -0.5 * P * Math.cos(thetaRad) + fFloor * Math.sin(thetaRad);
  }

  function ladderSolveContacts(th, om, mu) {
    var s = Math.sin(th), c = Math.cos(th), w2 = om * om;
    var sg = om > 1e-9 ? -1 : 1;
    var a11 = 0.5 * s, a12 = 1, a13 = -sg * mu;
    var a21 = 0.5 * c, a22 = 0, a23 = -1;
    var a31 = LADDER_I_CM, a32 = -0.5 * s, a33 = 0.5 * (c - sg * mu * s);
    var b1 = -0.5 * c * w2, b2 = 0.5 * s * w2 - 1, b3 = 0;
    var D = det3(a11, a12, a13, a21, a22, a23, a31, a32, a33);
    if (Math.abs(D) < 1e-12) {
      return { alpha: -1.5 * c, W: 0, N: 1, F: 0, sigma: sg };
    }
    var alpha = det3(b1, a12, a13, b2, a22, a23, b3, a32, a33) / D;
    var Wc = det3(a11, b1, a13, a21, b2, a23, a31, b3, a33) / D;
    var Nc = det3(a11, a12, b1, a21, a22, b2, a31, a32, b3) / D;
    return { alpha: alpha, W: Wc, N: Nc, F: sg * mu * Nc, sigma: sg };
  }

  function ladderStepSlideRK4(th, om, dt, mu) {
    function deriv(t0, w0) {
      var r = ladderSolveContacts(t0, w0, mu);
      return { dth: w0, dom: r.alpha, W: r.W, N: r.N, F: r.F, alpha: r.alpha };
    }
    var k1 = deriv(th, om);
    var k2 = deriv(th + 0.5 * dt * k1.dth, om + 0.5 * dt * k1.dom);
    var k3 = deriv(th + 0.5 * dt * k2.dth, om + 0.5 * dt * k2.dom);
    var k4 = deriv(th + dt * k3.dth, om + dt * k3.dom);
    return {
      th: th + (dt / 6) * (k1.dth + 2 * k2.dth + 2 * k3.dth + k4.dth),
      om: om + (dt / 6) * (k1.dom + 2 * k2.dom + 2 * k3.dom + k4.dom),
      alpha: k1.alpha,
      W: k4.W,
      N: k4.N,
      F: k4.F
    };
  }

  function ladderSolveFloor(th, om, vB, mu) {
    var s = Math.sin(th), c = Math.cos(th), w2 = om * om;
    var sg = vB < -1e-9 ? 1 : (vB > 1e-9 ? -1 : (om <= 0 ? 1 : -1));
    var A = LADDER_I_CM, B = -0.5 * (sg * mu * s - c), C = 0.5 * c, D = -1;
    var det = A * D - B * C;
    var b1 = 0, b2 = 0.5 * s * w2 - 1;
    var alpha = (b1 * D - B * b2) / det;
    var N = (A * b2 - b1 * C) / det;
    var aB = 0.5 * (s * alpha + c * w2) + sg * mu * N;
    return { alpha: alpha, N: N, aB: aB, F: sg * mu * N, sigma: sg };
  }

  function ladderStepFloorRK4(th, om, xB, vB, dt, mu) {
    function deriv(t0, w0, x0, v0) {
      var r = ladderSolveFloor(t0, w0, v0, mu);
      return { dth: w0, dom: r.alpha, dxB: v0, dvB: r.aB, N: r.N, F: r.F, alpha: r.alpha };
    }
    var k1 = deriv(th, om, xB, vB);
    var k2 = deriv(th + 0.5 * dt * k1.dth, om + 0.5 * dt * k1.dom, xB + 0.5 * dt * k1.dxB, vB + 0.5 * dt * k1.dvB);
    var k3 = deriv(th + 0.5 * dt * k2.dth, om + 0.5 * dt * k2.dom, xB + 0.5 * dt * k2.dxB, vB + 0.5 * dt * k2.dvB);
    var k4 = deriv(th + dt * k3.dth, om + dt * k3.dom, xB + dt * k3.dxB, vB + dt * k3.dvB);
    return {
      th: th + (dt / 6) * (k1.dth + 2 * k2.dth + 2 * k3.dth + k4.dth),
      om: om + (dt / 6) * (k1.dom + 2 * k2.dom + 2 * k3.dom + k4.dom),
      xB: xB + (dt / 6) * (k1.dxB + 2 * k2.dxB + 2 * k3.dxB + k4.dxB),
      vB: vB + (dt / 6) * (k1.dvB + 2 * k2.dvB + 2 * k3.dvB + k4.dvB),
      alpha: k1.alpha,
      N: k4.N,
      F: k4.F
    };
  }

  // ==================== 2. M21: Massive-Pulley Atwood Machine ====================
  function atwoodState(m1, m2, I, R, gVal) {
    var g = gVal === undefined ? 9.81 : gVal;
    var inertiaMass = I / (R * R);
    var Meff = m1 + m2 + inertiaMass;
    var a = ((m2 - m1) * g) / Meff;
    var T1 = m1 * (g + a);
    var T2 = m2 * (g - a);
    return {
      g: g,
      Meff: Meff,
      inertiaMass: inertiaMass,
      rotShare: inertiaMass / Meff,
      a: a,
      alpha: a / R,
      T1: T1,
      T2: T2,
      dT: T2 - T1,
      torque: (T2 - T1) * R
    };
  }

  function atwoodKinematics(m1, m2, I, R, t, gVal) {
    var st = atwoodState(m1, m2, I, R, gVal);
    var s = 0.5 * st.a * t * t;
    var v = st.a * t;
    var Ktrans = 0.5 * (m1 + m2) * v * v;
    var Krot = 0.5 * I * (v / R) * (v / R);
    var dU = -(m2 - m1) * st.g * s;
    return {
      s: s,
      v: v,
      phi: s / R,
      omega: v / R,
      Ktrans: Ktrans,
      Krot: Krot,
      dU: dU,
      Etotal: Ktrans + Krot + dU
    };
  }

  // ==================== 3. M22: Nonholonomic Rolling Disk (d'Alembert vs Vakonomic) ====================
  function diskParams(Om, om, R, C1, C2, mVal) {
    var m = mVal === undefined ? 1 : mVal;
    return {
      Om: Om,
      om: om,
      R: R,
      C1: C1,
      C2: C2,
      m: m,
      Iphi: 0.5 * m * R * R,
      Ith: 0.25 * m * R * R,
      Ieff: 1.5 * m * R * R
    };
  }

  function diskDAlembert(p, t) {
    var th = p.om * t;
    var cs = Math.cos(th), sn = Math.sin(th);
    var vx = p.R * p.Om * cs, vy = p.R * p.Om * sn;
    var x, y, rc;
    if (Math.abs(p.om) < 1e-10) {
      x = p.R * p.Om * t;
      y = 0;
      rc = Infinity;
    } else {
      rc = (p.R * p.Om) / p.om;
      x = rc * sn;
      y = rc * (1 - cs);
    }
    return {
      x: x,
      y: y,
      th: th,
      phi: p.Om * t,
      vx: vx,
      vy: vy,
      Om: p.Om,
      om: p.om,
      l1: -p.m * p.R * p.Om * p.om * sn,
      l2: p.m * p.R * p.Om * p.om * cs,
      px: p.m * vx,
      py: p.m * vy,
      rc: rc
    };
  }

  function diskPPhi(p) {
    return p.Ieff * p.Om - p.R * p.C1;
  }

  function diskVaOmega(p, Pp, th) {
    return (Pp + p.R * (p.C1 * Math.cos(th) + p.C2 * Math.sin(th))) / p.Ieff;
  }

  function diskVaDeriv(s, p, Pp) {
    var th = s[0];
    var O = diskVaOmega(p, Pp, th);
    return [
      s[1],
      (p.R * O * (p.C1 * Math.sin(th) - p.C2 * Math.cos(th))) / p.Ith,
      O,
      p.R * O * Math.cos(th),
      p.R * O * Math.sin(th)
    ];
  }

  function diskVaStepRK4(s, h, p, Pp) {
    var k1 = diskVaDeriv(s, p, Pp);
    var a = [0, 0, 0, 0, 0];
    var i;
    for (i = 0; i < 5; i++) a[i] = s[i] + 0.5 * h * k1[i];
    var k2 = diskVaDeriv(a, p, Pp);
    for (i = 0; i < 5; i++) a[i] = s[i] + 0.5 * h * k2[i];
    var k3 = diskVaDeriv(a, p, Pp);
    for (i = 0; i < 5; i++) a[i] = s[i] + h * k3[i];
    var k4 = diskVaDeriv(a, p, Pp);
    var out = [0, 0, 0, 0, 0];
    for (i = 0; i < 5; i++) {
      out[i] = s[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    return out;
  }

  function diskVaPoint(p, Pp, s) {
    var th = s[0];
    var O = diskVaOmega(p, Pp, th);
    var vx = p.R * O * Math.cos(th);
    var vy = p.R * O * Math.sin(th);
    return {
      x: s[3],
      y: s[4],
      th: th,
      phi: s[2],
      vx: vx,
      vy: vy,
      Om: O,
      om: s[1],
      px: p.m * vx,
      py: p.m * vy,
      l1: p.C1 - p.m * vx,
      l2: p.C2 - p.m * vy
    };
  }

  function diskVaEnergy(p, Pp, s) {
    var O = diskVaOmega(p, Pp, s[0]);
    return 0.5 * p.Ieff * O * O + 0.5 * p.Ith * s[1] * s[1];
  }

  // ==================== 4. M23: Driven Rotating Rod & Collar (Jacobi E_L vs Energy Budget) ====================
  function rodRegime(p) {
    var d = p.k - p.m * p.Omega * p.Omega;
    return d > 1e-10 ? 'osc' : (d < -1e-10 ? 'escape' : 'critical');
  }

  function rodJacobi(p, r, v) {
    return 0.5 * p.m * v * v + 0.5 * (p.k - p.m * p.Omega * p.Omega) * r * r;
  }

  function rodMechanical(p, r, v) {
    return 0.5 * p.m * (v * v + r * r * p.Omega * p.Omega) + 0.5 * p.k * r * r;
  }

  function rodAngularMomentum(p, r) {
    return p.m * r * r * p.Omega;
  }

  function rodNormalForce(p, v) {
    return 2 * p.m * p.Omega * v;
  }

  function rodMotorPower(p, r, v) {
    return rodNormalForce(p, v) * p.Omega * r;
  }

  function rodDerivatives(p, y) {
    return [
      y[1],
      ((p.m * p.Omega * p.Omega - p.k) * y[0]) / p.m,
      rodMotorPower(p, y[0], y[1])
    ];
  }

  function rodStepRK4(p, y, h) {
    var k1 = rodDerivatives(p, y);
    var y2 = [y[0] + 0.5 * h * k1[0], y[1] + 0.5 * h * k1[1], y[2] + 0.5 * h * k1[2]];
    var k2 = rodDerivatives(p, y2);
    var y3 = [y[0] + 0.5 * h * k2[0], y[1] + 0.5 * h * k2[1], y[2] + 0.5 * h * k2[2]];
    var k3 = rodDerivatives(p, y3);
    var y4 = [y[0] + h * k3[0], y[1] + h * k3[1], y[2] + h * k3[2]];
    var k4 = rodDerivatives(p, y4);
    return [
      y[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      y[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      y[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
    ];
  }

  function rodAnalytic(p, t) {
    var d = p.k / p.m - p.Omega * p.Omega;
    if (Math.abs(d) < 1e-12) {
      return { r: p.r0 + p.v0 * t, v: p.v0 };
    }
    if (d > 0) {
      var w = Math.sqrt(d), co = Math.cos(w * t), si = Math.sin(w * t);
      return { r: p.r0 * co + (p.v0 / w) * si, v: -p.r0 * w * si + p.v0 * co };
    }
    var a = Math.sqrt(-d), ch = Math.cosh(a * t), sh = Math.sinh(a * t);
    return { r: p.r0 * ch + (p.v0 / a) * sh, v: p.r0 * a * sh + p.v0 * ch };
  }

  // ==================== 5. M24: Unilateral Pendulum Slack Constraint & Projectile Switch ====================
  function pendulumTension(theta, omega, mVal, lVal, gVal) {
    var m = mVal === undefined ? 1 : mVal;
    var l = lVal === undefined ? 1 : lVal;
    var g = gVal === undefined ? 9.8 : gVal;
    return m * (l * omega * omega + g * Math.cos(theta));
  }

  function pendulumAnalyticSlackCos(u) {
    return (2 - u * u) / 3;
  }

  function pendulumStepTautRK4(y, h, lVal, gVal) {
    var l = lVal === undefined ? 1 : lVal;
    var g = gVal === undefined ? 9.8 : gVal;
    function f(s) { return [s[1], -(g / l) * Math.sin(s[0])]; }
    var k1 = f(y);
    var k2 = f([y[0] + 0.5 * h * k1[0], y[1] + 0.5 * h * k1[1]]);
    var k3 = f([y[0] + 0.5 * h * k2[0], y[1] + 0.5 * h * k2[1]]);
    var k4 = f([y[0] + h * k3[0], y[1] + h * k3[1]]);
    return [
      y[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      y[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
    ];
  }

  function pendulumStepProjectileRK4(q, h, gVal) {
    var g = gVal === undefined ? 9.8 : gVal;
    function f(s) { return [s[2], s[3], 0, -g]; }
    var k1 = f(q);
    var k2 = f([q[0] + 0.5 * h * k1[0], q[1] + 0.5 * h * k1[1], q[2] + 0.5 * h * k1[2], q[3] + 0.5 * h * k1[3]]);
    var k3 = f([q[0] + 0.5 * h * k2[0], q[1] + 0.5 * h * k2[1], q[2] + 0.5 * h * k2[2], q[3] + 0.5 * h * k2[3]]);
    var k4 = f([q[0] + h * k3[0], q[1] + h * k3[1], q[2] + h * k3[2], q[3] + h * k3[3]]);
    return [
      q[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      q[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      q[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
      q[3] + (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3])
    ];
  }

  function pendulumPolarToCart(theta, omega, lVal) {
    var l = lVal === undefined ? 1 : lVal;
    return [
      l * Math.sin(theta),
      -l * Math.cos(theta),
      l * omega * Math.cos(theta),
      l * omega * Math.sin(theta)
    ];
  }

  function pendulumMechanical(q, mVal, gVal) {
    var m = mVal === undefined ? 1 : mVal;
    var g = gVal === undefined ? 9.8 : gVal;
    return 0.5 * m * (q[2] * q[2] + q[3] * q[3]) + m * g * q[1];
  }

  function pendulumFindSlack(u, mVal, lVal, gVal, hStepVal) {
    var m = mVal === undefined ? 1 : mVal;
    var l = lVal === undefined ? 1 : lVal;
    var g = gVal === undefined ? 9.8 : gVal;
    var hStep = hStepVal === undefined ? 0.001 : hStepVal;
    var y = [0, u * Math.sqrt(g / l)];
    var t = 0;
    for (var i = 0; i < 20000; i++) {
      var yn = pendulumStepTautRK4(y, hStep, l, g);
      if (pendulumTension(yn[0], yn[1], m, l, g) <= 0 && yn[1] > 1e-10) {
        var lo = 0, hi = hStep;
        for (var j = 0; j < 52; j++) {
          var mid = 0.5 * (lo + hi);
          var yr = pendulumStepTautRK4(y, mid, l, g);
          if (pendulumTension(yr[0], yr[1], m, l, g) > 0) lo = mid;
          else hi = mid;
        }
        var tau = 0.5 * (lo + hi);
        var root = pendulumStepTautRK4(y, tau, l, g);
        return { theta: root[0], omega: root[1], t: t + tau };
      }
      y = yn;
      t += hStep;
    }
    return null;
  }

  function pendulumPredictFlight(u, mVal, lVal, gVal, hStepVal) {
    var m = mVal === undefined ? 1 : mVal;
    var l = lVal === undefined ? 1 : lVal;
    var g = gVal === undefined ? 9.8 : gVal;
    var hStep = hStepVal === undefined ? 0.001 : hStepVal;
    var sl = pendulumFindSlack(u, m, l, g, hStep);
    if (!sl) return null;
    var q = pendulumPolarToCart(sl.theta, sl.omega, l);
    var pts = [{ x: q[0], y: q[1] }];
    for (var i = 0; i < 20000; i++) {
      var qn = pendulumStepProjectileRK4(q, hStep, g);
      var r0 = Math.hypot(q[0], q[1]);
      var rn = Math.hypot(qn[0], qn[1]);
      if (r0 < l - 1e-12 && rn >= l) {
        var lo = 0, hi = hStep;
        for (var j = 0; j < 52; j++) {
          var mid = 0.5 * (lo + hi);
          var qr = pendulumStepProjectileRK4(q, mid, g);
          if (Math.hypot(qr[0], qr[1]) < l) lo = mid;
          else hi = mid;
        }
        var root = pendulumStepProjectileRK4(q, 0.5 * (lo + hi), g);
        pts.push({ x: root[0], y: root[1] });
        return { slack: sl, impact: root, pts: pts };
      }
      if (i % 6 === 0) pts.push({ x: qn[0], y: qn[1] });
      q = qn;
    }
    return { slack: sl, impact: null, pts: pts };
  }

  function pendulumApplyImpact(q, collisionMode, thetaRef, mVal, lVal, gVal) {
    var m = mVal === undefined ? 1 : mVal;
    var l = lVal === undefined ? 1 : lVal;
    var g = gVal === undefined ? 9.8 : gVal;
    var r = Math.max(1e-9, Math.hypot(q[0], q[1]));
    var ex = q[0] / r, ey = q[1] / r;
    var vr = q[2] * ex + q[3] * ey;
    var vtx = q[2] - vr * ex, vty = q[3] - vr * ey;
    var loss = 0, vx, vy;
    if (collisionMode === 'inelastic') {
      loss = 0.5 * m * vr * vr;
      vx = vtx;
      vy = vty;
    } else {
      vx = vtx - vr * ex;
      vy = vty - vr * ey;
    }
    var nextTheta = wrapNear(Math.atan2(q[0], -q[1]), thetaRef);
    var nextOmega = (q[0] * vy - q[1] * vx) / (l * l);
    var nextMode = 'free';
    var nextFree = [q[0], q[1], vx, vy];
    if (collisionMode === 'inelastic') {
      if (pendulumTension(nextTheta, nextOmega, m, l, g) >= -1e-9) {
        nextMode = 'taut';
        nextFree = null;
      }
    }
    return {
      mode: nextMode,
      theta: nextTheta,
      omega: nextOmega,
      freeState: nextFree,
      loss: loss,
      vr: vr
    };
  }

  root.TMCh3Physics = {
    wrapNear: wrapNear,
    // M20
    ladderThetaMinRad: ladderThetaMinRad,
    ladderThetaMinDeg: ladderThetaMinDeg,
    ladderFrictionConeRad: ladderFrictionConeRad,
    ladderStaticForces: ladderStaticForces,
    ladderGeneralizedForce: ladderGeneralizedForce,
    ladderSolveContacts: ladderSolveContacts,
    ladderStepSlideRK4: ladderStepSlideRK4,
    ladderSolveFloor: ladderSolveFloor,
    ladderStepFloorRK4: ladderStepFloorRK4,
    // M21
    atwoodState: atwoodState,
    atwoodKinematics: atwoodKinematics,
    // M22
    diskParams: diskParams,
    diskDAlembert: diskDAlembert,
    diskPPhi: diskPPhi,
    diskVaOmega: diskVaOmega,
    diskVaDeriv: diskVaDeriv,
    diskVaStepRK4: diskVaStepRK4,
    diskVaPoint: diskVaPoint,
    diskVaEnergy: diskVaEnergy,
    // M23
    rodRegime: rodRegime,
    rodJacobi: rodJacobi,
    rodMechanical: rodMechanical,
    rodAngularMomentum: rodAngularMomentum,
    rodNormalForce: rodNormalForce,
    rodMotorPower: rodMotorPower,
    rodDerivatives: rodDerivatives,
    rodStepRK4: rodStepRK4,
    rodAnalytic: rodAnalytic,
    // M24
    pendulumTension: pendulumTension,
    pendulumAnalyticSlackCos: pendulumAnalyticSlackCos,
    pendulumStepTautRK4: pendulumStepTautRK4,
    pendulumStepProjectileRK4: pendulumStepProjectileRK4,
    pendulumPolarToCart: pendulumPolarToCart,
    pendulumMechanical: pendulumMechanical,
    pendulumFindSlack: pendulumFindSlack,
    pendulumPredictFlight: pendulumPredictFlight,
    pendulumApplyImpact: pendulumApplyImpact
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
