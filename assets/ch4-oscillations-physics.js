(function (root) {
  'use strict';

  var TAU = Math.PI * 2;

  function wrapAnglePi(a) {
    var r = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return r;
  }

  // ==================== 1. M25: Block on Movable Wedge (10-coupled-systems) ====================
  function wedgeMetrics(params) {
    var p = params || {};
    var m = p.m === undefined ? 1.0 : p.m;
    var ratio = p.ratio === undefined ? 3.0 : p.ratio; // M / m
    var M = ratio * m;
    var alphaDeg = p.alphaDeg === undefined ? 35.0 : p.alphaDeg;
    var alpha = alphaDeg * Math.PI / 180;
    var g = p.g === undefined ? 9.81 : p.g;
    var slopeLen = p.slopeLen === undefined ? 1.6 : p.slopeLen;

    var sa = Math.sin(alpha);
    var ca = Math.cos(alpha);
    var denom = M + m * sa * sa;

    var aRel = (g * sa * (M + m)) / denom;
    var aX = -(m * g * sa * ca) / denom;
    var N = (M * m * g * ca) / denom;
    var eta = (M * m * ca * ca) / ((M + m) * denom);
    var tEnd = aRel > 1e-12 ? Math.sqrt((2 * slopeLen) / aRel) : Infinity;
    var maxRecoil = (m / (M + m)) * slopeLen * ca;

    return {
      m: m,
      M: M,
      ratio: ratio,
      alphaDeg: alphaDeg,
      alpha: alpha,
      g: g,
      slopeLen: slopeLen,
      aRel: aRel,
      aX: aX,
      N: N,
      eta: eta,
      tEnd: tEnd,
      maxRecoil: maxRecoil
    };
  }

  function wedgeStateAt(params, t) {
    var met = wedgeMetrics(params);
    var tc = Math.max(0, Math.min(t, met.tEnd));
    var s = 0.5 * met.aRel * tc * tc;
    var vRel = met.aRel * tc;
    var X = 0.5 * met.aX * tc * tc;
    var vX = met.aX * tc;

    var ca = Math.cos(met.alpha);
    var sa = Math.sin(met.alpha);

    // Block position relative to initial top-of-incline origin (0, H0) where H0 = slopeLen * sin(alpha)
    var H0 = met.slopeLen * sa;
    var xb = X + s * ca;
    var yb = H0 - s * sa;
    var vbx = vX + vRel * ca;
    var vby = -vRel * sa;

    var pX = met.M * vX + met.m * vbx;
    var Xcm = (met.M * X + met.m * xb) / (met.M + met.m);

    var Kwedge = 0.5 * met.M * vX * vX;
    var Kblock = 0.5 * met.m * (vbx * vbx + vby * vby);
    var U = met.m * met.g * yb;
    var E0 = met.m * met.g * H0;

    return {
      t: tc,
      finished: t >= met.tEnd - 1e-12,
      s: s,
      vRel: vRel,
      X: X,
      vX: vX,
      xb: xb,
      yb: yb,
      vbx: vbx,
      vby: vby,
      pX: pX,
      Xcm: Xcm,
      Kwedge: Kwedge,
      Kblock: Kblock,
      U: U,
      Etotal: Kwedge + Kblock + U,
      E0: E0,
      metrics: met
    };
  }

  // ==================== 2. M26: Elastic Spring Pendulum (60-spring-pendulum) ====================
  function springEquilibrium(params) {
    var p = params || {};
    var k = p.k === undefined ? 39.24 : p.k;
    var l0 = p.l0 === undefined ? 0.75 : p.l0;
    var m = p.m === undefined ? 1.0 : p.m;
    var g = p.g === undefined ? 9.81 : p.g;
    var r0 = l0 + (m * g) / k;
    var omegaR = Math.sqrt(k / m);
    var omegaTheta = Math.sqrt(g / r0);
    return {
      k: k,
      l0: l0,
      m: m,
      g: g,
      r0: r0,
      omegaR: omegaR,
      omegaTheta: omegaTheta,
      freqRatio: omegaR / omegaTheta
    };
  }

  function springDerivs(params, state) {
    var k = params.k === undefined ? 39.24 : params.k;
    var l0 = params.l0 === undefined ? 0.75 : params.l0;
    var m = params.m === undefined ? 1.0 : params.m;
    var g = params.g === undefined ? 9.81 : params.g;
    var r = Math.max(0.06, state[0]);
    var th = state[1];
    var vr = state[2];
    var vth = state[3];

    var ar = r * vth * vth + g * Math.cos(th) - (k / m) * (r - l0);
    var ath = -(2 * vr * vth + g * Math.sin(th)) / r;
    return [vr, vth, ar, ath];
  }

  function springStepRK4(params, state, h) {
    var k1 = springDerivs(params, state);
    var s2 = [
      state[0] + 0.5 * h * k1[0],
      state[1] + 0.5 * h * k1[1],
      state[2] + 0.5 * h * k1[2],
      state[3] + 0.5 * h * k1[3]
    ];
    var k2 = springDerivs(params, s2);
    var s3 = [
      state[0] + 0.5 * h * k2[0],
      state[1] + 0.5 * h * k2[1],
      state[2] + 0.5 * h * k2[2],
      state[3] + 0.5 * h * k2[3]
    ];
    var k3 = springDerivs(params, s3);
    var s4 = [
      state[0] + h * k3[0],
      state[1] + h * k3[1],
      state[2] + h * k3[2],
      state[3] + h * k3[3]
    ];
    var k4 = springDerivs(params, s4);
    return [
      state[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      state[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      state[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
      state[3] + (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3])
    ];
  }

  function springEnergies(params, state) {
    var eq = springEquilibrium(params);
    var r = state[0], th = state[1], vr = state[2], vth = state[3];
    var T = 0.5 * eq.m * (vr * vr + r * r * vth * vth);
    var V = -eq.m * eq.g * r * Math.cos(th) + 0.5 * eq.k * (r - eq.l0) * (r - eq.l0);
    var V0 = -eq.m * eq.g * eq.r0 + 0.5 * eq.k * (eq.r0 - eq.l0) * (eq.r0 - eq.l0);
    var Etotal = T + V - V0;

    // Mode decomposition around equilibrium (r0, 0)
    var Er = 0.5 * eq.m * vr * vr + 0.5 * eq.k * (r - eq.r0) * (r - eq.r0);
    var Etheta = 0.5 * eq.m * r * r * vth * vth + eq.m * eq.g * eq.r0 * (1 - Math.cos(th));

    return {
      T: T,
      V: V - V0,
      Etotal: Etotal,
      Er: Er,
      Etheta: Etheta,
      x: r * Math.sin(th),
      y: -r * Math.cos(th)
    };
  }

  // ==================== 3. M27: Cart & Pendulum (61-cart-pendulum) ====================
  function cartMetrics(params) {
    var p = params || {};
    var m = p.m === undefined ? 1.0 : p.m;
    var ratio = p.ratio === undefined ? 2.5 : p.ratio; // M / m
    var M = ratio * m;
    var l = p.l === undefined ? 1.1 : p.l;
    var g = p.g === undefined ? 9.81 : p.g;
    var omega0 = Math.sqrt(g / l);
    var omega = Math.sqrt((g * (M + m)) / (M * l));
    return {
      m: m,
      M: M,
      ratio: ratio,
      l: l,
      g: g,
      omega0: omega0,
      omega: omega,
      period0: TAU / omega0,
      period: TAU / omega,
      freqBoost: omega / omega0
    };
  }

  function cartDerivs(params, state) {
    // Routh-reduced exact dynamics with p_X = 0 and X_cm = 0:
    // state = [theta, omega]
    var met = cartMetrics(params);
    var th = state[0];
    var om = state[1];
    var s = Math.sin(th);
    var c = Math.cos(th);
    var denom = met.l * (met.M + met.m * s * s);
    var ath = -(met.m * met.l * s * c * om * om + (met.M + met.m) * met.g * s) / denom;
    return [om, ath];
  }

  function cartStepRK4(params, state, h) {
    var k1 = cartDerivs(params, state);
    var s2 = [state[0] + 0.5 * h * k1[0], state[1] + 0.5 * h * k1[1]];
    var k2 = cartDerivs(params, s2);
    var s3 = [state[0] + 0.5 * h * k2[0], state[1] + 0.5 * h * k2[1]];
    var k3 = cartDerivs(params, s3);
    var s4 = [state[0] + h * k3[0], state[1] + h * k3[1]];
    var k4 = cartDerivs(params, s4);
    return [
      state[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      state[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
    ];
  }

  function cartKinematics(params, state) {
    var met = cartMetrics(params);
    var th = state[0];
    var om = state[1];
    var s = Math.sin(th);
    var c = Math.cos(th);
    var X = -(met.m * met.l * s) / (met.M + met.m);
    var vX = -(met.m * met.l * c * om) / (met.M + met.m);
    var xb = X + met.l * s;
    var yb = -met.l * c;
    var vbx = vX + met.l * c * om;
    var vby = met.l * s * om;

    var pX = met.M * vX + met.m * vbx;
    var Xcm = (met.M * X + met.m * xb) / (met.M + met.m);

    var Kcart = 0.5 * met.M * vX * vX;
    var Kbob = 0.5 * met.m * (vbx * vbx + vby * vby);
    var V = met.m * met.g * met.l * (1 - c);

    return {
      th: th,
      om: om,
      X: X,
      vX: vX,
      xb: xb,
      yb: yb,
      vbx: vbx,
      vby: vby,
      pX: pX,
      Xcm: Xcm,
      Kcart: Kcart,
      Kbob: Kbob,
      V: V,
      Etotal: Kcart + Kbob + V,
      metrics: met
    };
  }

  // ==================== 4. M28: Nonlinear Pendulum Period Correction (56-pendulum-period) ====================
  function pendulumSmallPeriod(L, gVal) {
    var g = gVal === undefined ? 9.81 : gVal;
    return TAU * Math.sqrt(L / g);
  }

  function pendulumPerturbPeriod(L, gVal, theta0Rad, order) {
    var T0 = pendulumSmallPeriod(L, gVal);
    var t2 = theta0Rad * theta0Rad;
    if (order === 2) {
      return T0 * (1 + t2 / 16);
    }
    return T0 * (1 + t2 / 16 + (11 * t2 * t2) / 3072);
  }

  function pendulumExactPeriodAGM(L, gVal, theta0Rad) {
    var T0 = pendulumSmallPeriod(L, gVal);
    var a0 = Math.abs(theta0Rad);
    if (a0 >= Math.PI - 1e-9) return Infinity;
    var a = 1.0;
    var b = Math.cos(0.5 * a0);
    for (var i = 0; i < 9; i++) {
      var an = 0.5 * (a + b);
      var bn = Math.sqrt(a * b);
      a = an;
      b = bn;
      if (Math.abs(a - b) < 1e-15) break;
    }
    return T0 / a;
  }

  function nlPendulumStepRK4(params, state, h) {
    var L = params.L === undefined ? 1.0 : params.L;
    var g = params.g === undefined ? 9.81 : params.g;
    var c = g / L;
    function f(s) { return [s[1], -c * Math.sin(s[0])]; }
    var k1 = f(state);
    var k2 = f([state[0] + 0.5 * h * k1[0], state[1] + 0.5 * h * k1[1]]);
    var k3 = f([state[0] + 0.5 * h * k2[0], state[1] + 0.5 * h * k2[1]]);
    var k4 = f([state[0] + h * k3[0], state[1] + h * k3[1]]);
    return [
      state[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      state[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
    ];
  }

  function nlPendulumEnergy(params, state) {
    var L = params.L === undefined ? 1.0 : params.L;
    var g = params.g === undefined ? 9.81 : params.g;
    var m = params.m === undefined ? 1.0 : params.m;
    return 0.5 * m * L * L * state[1] * state[1] + m * g * L * (1 - Math.cos(state[0]));
  }

  function nlPendulumMeasurePeriodRK4(params, theta0Rad, hVal) {
    var h = hVal === undefined ? 0.001 : hVal;
    var th0 = Math.abs(theta0Rad);
    if (th0 < 1e-9) return pendulumSmallPeriod(params.L || 1.0, params.g === undefined ? 9.81 : params.g);
    var s = [th0, 0];
    var t = 0;
    var maxSteps = Math.ceil(60 / h);
    for (var i = 0; i < maxSteps; i++) {
      var sn = nlPendulumStepRK4(params, s, h);
      if (s[0] > 0 && sn[0] <= 0) {
        // Refine quarter-period root s[0] = 0 via 44-step bisection
        var lo = 0, hi = h;
        for (var j = 0; j < 46; j++) {
          var mid = 0.5 * (lo + hi);
          var sm = nlPendulumStepRK4(params, s, mid);
          if (sm[0] > 0) lo = mid;
          else hi = mid;
        }
        return 4 * (t + 0.5 * (lo + hi));
      }
      s = sn;
      t += h;
    }
    return NaN;
  }

  // ==================== 5. M29: Double Pendulum Chaos (57-double-pendulum) ====================
  function doublePendulumDerivs(params, state) {
    var m1 = params.m1 === undefined ? 1.0 : params.m1;
    var m2 = params.m2 === undefined ? 1.0 : params.m2;
    var L1 = params.L1 === undefined ? (params.L === undefined ? 1.0 : params.L) : params.L1;
    var L2 = params.L2 === undefined ? (params.L === undefined ? 1.0 : params.L) : params.L2;
    var g = params.g === undefined ? 9.81 : params.g;

    var th1 = state[0], th2 = state[1], w1 = state[2], w2 = state[3];
    var d = th1 - th2;
    var sd = Math.sin(d), cd = Math.cos(d);

    var a11 = (m1 + m2) * L1;
    var a12 = m2 * L2 * cd;
    var a21 = L1 * cd;
    var a22 = L2;

    var b1 = -m2 * L2 * w2 * w2 * sd - (m1 + m2) * g * Math.sin(th1);
    var b2 = L1 * w1 * w1 * sd - g * Math.sin(th2);

    var det = a11 * a22 - a12 * a21; // = L1 * L2 * (m1 + m2 * sin^2(d)) > 0
    var al1 = (b1 * a22 - a12 * b2) / det;
    var al2 = (a11 * b2 - b1 * a21) / det;

    return [w1, w2, al1, al2];
  }

  function doublePendulumStepRK4(params, state, h) {
    var k1 = doublePendulumDerivs(params, state);
    var s2 = [
      state[0] + 0.5 * h * k1[0],
      state[1] + 0.5 * h * k1[1],
      state[2] + 0.5 * h * k1[2],
      state[3] + 0.5 * h * k1[3]
    ];
    var k2 = doublePendulumDerivs(params, s2);
    var s3 = [
      state[0] + 0.5 * h * k2[0],
      state[1] + 0.5 * h * k2[1],
      state[2] + 0.5 * h * k2[2],
      state[3] + 0.5 * h * k2[3]
    ];
    var k3 = doublePendulumDerivs(params, s3);
    var s4 = [
      state[0] + h * k3[0],
      state[1] + h * k3[1],
      state[2] + h * k3[2],
      state[3] + h * k3[3]
    ];
    var k4 = doublePendulumDerivs(params, s4);
    return [
      state[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      state[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      state[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
      state[3] + (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3])
    ];
  }

  function doublePendulumEnergy(params, state) {
    var m1 = params.m1 === undefined ? 1.0 : params.m1;
    var m2 = params.m2 === undefined ? 1.0 : params.m2;
    var L1 = params.L1 === undefined ? (params.L === undefined ? 1.0 : params.L) : params.L1;
    var L2 = params.L2 === undefined ? (params.L === undefined ? 1.0 : params.L) : params.L2;
    var g = params.g === undefined ? 9.81 : params.g;

    var th1 = state[0], th2 = state[1], w1 = state[2], w2 = state[3];
    var T = 0.5 * (m1 + m2) * L1 * L1 * w1 * w1 +
            0.5 * m2 * L2 * L2 * w2 * w2 +
            m2 * L1 * L2 * w1 * w2 * Math.cos(th1 - th2);
    // Shifted potential energy so hanging downward (0, 0) has V = 0
    var V = (m1 + m2) * g * L1 * (1 - Math.cos(th1)) + m2 * g * L2 * (1 - Math.cos(th2));
    return { T: T, V: V, E: T + V };
  }

  function doublePendulumCoords(params, state) {
    var L1 = params.L1 === undefined ? (params.L === undefined ? 1.0 : params.L) : params.L1;
    var L2 = params.L2 === undefined ? (params.L === undefined ? 1.0 : params.L) : params.L2;
    var x1 = L1 * Math.sin(state[0]);
    var y1 = -L1 * Math.cos(state[0]);
    var x2 = x1 + L2 * Math.sin(state[1]);
    var y2 = y1 - L2 * Math.cos(state[1]);
    return { x1: x1, y1: y1, x2: x2, y2: y2 };
  }

  function doublePendulumDistance(stA, stB) {
    var d1 = wrapAnglePi(stA[0] - stB[0]);
    var d2 = wrapAnglePi(stA[1] - stB[1]);
    return Math.hypot(d1, d2);
  }

  // ==================== 6. M30: Forced Oscillation, Resonance & Beats (20-forced-resonance) ====================
  function forcedAmp(p, wVal) {
    var w = wVal === undefined ? p.omega : wVal;
    var re = p.omega0 * p.omega0 - w * w;
    var im = 2 * p.gamma * w;
    return p.f0 / Math.sqrt(re * re + im * im);
  }

  function forcedPhase(p, wVal) {
    var w = wVal === undefined ? p.omega : wVal;
    return Math.atan2(2 * p.gamma * w, p.omega0 * p.omega0 - w * w);
  }

  function forcedAvgPower(p, wVal) {
    var w = wVal === undefined ? p.omega : wVal;
    var re = p.omega0 * p.omega0 - w * w;
    return (p.gamma * w * w * p.f0 * p.f0) / (re * re + 4 * p.gamma * p.gamma * w * w);
  }

  function forcedOmegaR(p) {
    var s = p.omega0 * p.omega0 - 2 * p.gamma * p.gamma;
    return s > 0 ? Math.sqrt(s) : 0;
  }

  function forcedHalfPower(p) {
    var s = Math.sqrt(p.omega0 * p.omega0 + p.gamma * p.gamma);
    return {
      lo: s - p.gamma,
      hi: s + p.gamma,
      bw: 2 * p.gamma,
      Q: p.omega0 / (2 * Math.max(1e-12, p.gamma)),
      Pmax: (p.f0 * p.f0) / (4 * Math.max(1e-12, p.gamma))
    };
  }

  function forcedAccel(x, v, t, p) {
    return -2 * p.gamma * v - p.omega0 * p.omega0 * x + p.f0 * Math.cos(p.omega * t);
  }

  function forcedStepRK4(p, state, t, h) {
    var x = state[0], v = state[1];
    var k1x = v, k1v = forcedAccel(x, v, t, p);
    var k2x = v + 0.5 * h * k1v, k2v = forcedAccel(x + 0.5 * h * k1x, v + 0.5 * h * k1v, t + 0.5 * h, p);
    var k3x = v + 0.5 * h * k2v, k3v = forcedAccel(x + 0.5 * h * k2x, v + 0.5 * h * k2v, t + 0.5 * h, p);
    var k4x = v + h * k3v, k4v = forcedAccel(x + h * k3x, v + h * k3v, t + h, p);
    return [
      x + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
      v + (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v)
    ];
  }

  function forcedSteadyAt(p, t) {
    var A = forcedAmp(p, p.omega);
    var delta = forcedPhase(p, p.omega);
    return A * Math.cos(p.omega * t - delta);
  }

  function beatsStateAt(params, t) {
    var w1 = params.omega1 === undefined ? 1.0 : params.omega1;
    var w2 = params.omega2 === undefined ? 1.15 : params.omega2;
    var amp = params.amp === undefined ? 1.0 : params.amp;
    var dw = Math.abs(w2 - w1);
    var x1 = amp * Math.cos(w1 * t);
    var x2 = amp * Math.cos(w2 * t);
    return {
      x1: x1,
      x2: x2,
      x: x1 + x2,
      env: 2 * amp * Math.cos(0.5 * (w2 - w1) * t),
      beatPeriod: dw > 1e-9 ? TAU / dw : Infinity,
      dw: w2 - w1
    };
  }

  // ==================== 7. M31: Periodic Lattice Dispersion & Group Velocity (35-lattice-dispersion) ====================
  function latticeCalc(params) {
    var p = params || {};
    var K = p.K === undefined ? 1.0 : p.K;
    var m = p.m === undefined ? 1.0 : p.m;
    var q = p.q === undefined ? 0.25 : p.q; // q = k a / pi in [-1, 1]
    var w0 = Math.sqrt(K / m);
    var half = 0.5 * q * Math.PI;
    var w = 2 * w0 * Math.abs(Math.sin(half));
    var sgn = q === 0 ? 1 : Math.sign(q);
    // vg = d(omega)/dq = pi * w0 * cos(pi*q/2) * sgn(q) (matches M31 convention where q = ka/pi)
    var vg = Math.PI * w0 * Math.cos(half) * sgn;
    // vgK = d(omega)/dk with a = 1 -> w0 * cos(ka/2) * sgn(k)
    var vgK = w0 * Math.cos(half) * sgn;
    var vp = Math.abs(q) > 1e-9 ? w / q : Math.PI * w0;
    var vpK = Math.abs(q) > 1e-9 ? w / (Math.PI * q) : w0;
    var lambdaOverA = 2 / Math.max(Math.abs(q), 0.02);
    return {
      K: K,
      m: m,
      q: q,
      w0: w0,
      w: w,
      wMax: 2 * w0,
      vg: vg,
      vgK: vgK,
      vp: vp,
      vpK: vpK,
      cs: Math.PI * w0, // long-wave slope in q-coordinates
      lambdaOverA: lambdaOverA
    };
  }

  // ==================== 8. M32: Three-Atom Chain Normal Modes (38-three-atom-modes) ====================
  function triAtomFreq(pMode, KVal, mVal) {
    var K = KVal === undefined ? 1.0 : KVal;
    var m = mVal === undefined ? 1.0 : mVal;
    return 2 * Math.sqrt(K / m) * Math.sin((pMode * Math.PI) / 8);
  }

  function triAtomShape(j, pMode) {
    return Math.sin((j * pMode * Math.PI) / 4);
  }

  function triAtomState(params, t) {
    var prm = params || {};
    var p = prm.p === undefined ? 1 : prm.p;
    var K = prm.K === undefined ? 1.0 : prm.K;
    var m = prm.m === undefined ? 1.0 : prm.m;

    var w1 = triAtomFreq(1, K, m);
    var w2 = triAtomFreq(2, K, m);
    var w3 = triAtomFreq(3, K, m);

    var u = [0, 0, 0];
    var v = [0, 0, 0];
    var j;
    for (j = 1; j <= 3; j++) {
      if (p === 4) {
        // Middle-atom pluck superposition: u(0) = [0, 1, 0] = 0.5*mode1 - 0.5*mode3
        u[j - 1] = 0.5 * triAtomShape(j, 1) * Math.cos(w1 * t) - 0.5 * triAtomShape(j, 3) * Math.cos(w3 * t);
        v[j - 1] = -0.5 * triAtomShape(j, 1) * w1 * Math.sin(w1 * t) + 0.5 * triAtomShape(j, 3) * w3 * Math.sin(w3 * t);
      } else {
        var wp = triAtomFreq(p, K, m);
        u[j - 1] = triAtomShape(j, p) * Math.cos(wp * t);
        v[j - 1] = -triAtomShape(j, p) * wp * Math.sin(wp * t);
      }
    }

    var strains = [u[0], u[1] - u[0], u[2] - u[1], -u[2]];
    var eAtom = [0, 0, 0];
    for (j = 1; j <= 3; j++) {
      var ke = 0.5 * m * v[j - 1] * v[j - 1];
      var pe = 0.25 * K * (strains[j - 1] * strains[j - 1] + strains[j] * strains[j]);
      eAtom[j - 1] = ke + pe;
    }

    var eKinetic = 0.5 * m * (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    var ePotential = 0.5 * K * (
      strains[0] * strains[0] +
      strains[1] * strains[1] +
      strains[2] * strains[2] +
      strains[3] * strains[3]
    );

    return {
      p: p,
      K: K,
      m: m,
      w1: w1,
      w2: w2,
      w3: w3,
      u: u,
      v: v,
      strains: strains,
      eAtom: eAtom,
      eKinetic: eKinetic,
      ePotential: ePotential,
      eTotal: eKinetic + ePotential
    };
  }

  var api = {
    wrapAnglePi: wrapAnglePi,
    // M25
    wedgeMetrics: wedgeMetrics,
    wedgeStateAt: wedgeStateAt,
    // M26
    springEquilibrium: springEquilibrium,
    springDerivs: springDerivs,
    springStepRK4: springStepRK4,
    springEnergies: springEnergies,
    // M27
    cartMetrics: cartMetrics,
    cartDerivs: cartDerivs,
    cartStepRK4: cartStepRK4,
    cartKinematics: cartKinematics,
    // M28
    pendulumSmallPeriod: pendulumSmallPeriod,
    pendulumPerturbPeriod: pendulumPerturbPeriod,
    pendulumExactPeriodAGM: pendulumExactPeriodAGM,
    nlPendulumStepRK4: nlPendulumStepRK4,
    nlPendulumEnergy: nlPendulumEnergy,
    nlPendulumMeasurePeriodRK4: nlPendulumMeasurePeriodRK4,
    // M29
    doublePendulumDerivs: doublePendulumDerivs,
    doublePendulumStepRK4: doublePendulumStepRK4,
    doublePendulumEnergy: doublePendulumEnergy,
    doublePendulumCoords: doublePendulumCoords,
    doublePendulumDistance: doublePendulumDistance,
    // M30
    forcedAmp: forcedAmp,
    forcedPhase: forcedPhase,
    forcedAvgPower: forcedAvgPower,
    forcedOmegaR: forcedOmegaR,
    forcedHalfPower: forcedHalfPower,
    forcedStepRK4: forcedStepRK4,
    forcedSteadyAt: forcedSteadyAt,
    beatsStateAt: beatsStateAt,
    // M31
    latticeCalc: latticeCalc,
    // M32
    triAtomFreq: triAtomFreq,
    triAtomShape: triAtomShape,
    triAtomState: triAtomState
  };

  root.TMCh4Physics = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
