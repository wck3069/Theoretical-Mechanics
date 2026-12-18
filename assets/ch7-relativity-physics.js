(function (root) {
  'use strict';

  var PI = Math.PI;
  var TAU = Math.PI * 2;
  var BETA_MAX = 1 - 1e-12;

  // Compton physical constants (keV, pm)
  var ME_KEV = 511.0;
  var HC_KEV_PM = 1239.841984;
  var LAMBDA_C_PM = HC_KEV_PM / ME_KEV; // ~2.426305 pm (exact hc / m_e c^2 self-consistency)

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function clampSubluminal(beta) {
    var b = Number(beta) || 0;
    return clamp(b, -BETA_MAX, BETA_MAX);
  }

  function gamma(beta) {
    var b = clampSubluminal(beta);
    return 1 / Math.sqrt(Math.max(1e-24, 1 - b * b));
  }

  function rapidityFromVel(v) {
    var b = clampSubluminal(v);
    return 0.5 * Math.log((1 + b) / (1 - b));
  }

  function velFromRapidity(eta) {
    var e = Number(eta) || 0;
    return clampSubluminal(Math.tanh(e));
  }

  // ==================== 1. M53: Light Cone, Worldlines & Velocity Addition (13-lightcone-worldlines) ====================
  // Natural units c = 1, signature (+, -, -): s^2 = dt^2 - dx^2 - dy^2
  function spacetimeInterval(dt, dx, dy) {
    var t = Number(dt) || 0;
    var x = Number(dx) || 0;
    var y = dy === undefined ? 0 : (Number(dy) || 0);
    return t * t - x * x - y * y;
  }

  function simultaneityBeta(dt, dx) {
    var t = Number(dt) || 0;
    var x = Number(dx) || 0;
    if (Math.abs(x) < 1e-9) return null;
    var ratio = t / x;
    if (Math.abs(ratio) >= 1 - 1e-9) return null;
    return ratio;
  }

  function classifyInterval(dt, dx, dy, eps) {
    var t = Number(dt) || 0;
    var x = Number(dx) || 0;
    var y = dy === undefined ? 0 : (Number(dy) || 0);
    var tol = eps === undefined ? 0.012 : Math.max(1e-9, Number(eps));
    var r = Math.hypot(x, y);
    var s2 = t * t - r * r;
    var bSim = simultaneityBeta(t, x);

    if (Math.abs(s2) <= tol) {
      return {
        s2: s2,
        r: r,
        kind: 'lightlike',
        cone: t >= 0 ? 'future-light' : 'past-light',
        label: '类光间隔 (光锥面)',
        tau: 0,
        sigma: 0,
        betaSim: null
      };
    }
    if (s2 > 0) {
      var future = t >= 0;
      return {
        s2: s2,
        r: r,
        kind: 'timelike',
        cone: future ? 'future' : 'past',
        label: future ? '类时间隔 · 未来光锥' : '类时间隔 · 过去光锥',
        tau: Math.sqrt(s2),
        sigma: 0,
        betaSim: null
      };
    }
    return {
      s2: s2,
      r: r,
      kind: 'spacelike',
      cone: 'spacelike',
      label: '类空间隔 · 因果不可达',
      tau: 0,
      sigma: Math.sqrt(-s2),
      betaSim: bSim
    };
  }

  function lorentzBoost1D(t, x, beta, y) {
    var tt = Number(t) || 0;
    var xx = Number(x) || 0;
    var yy = y === undefined ? 0 : (Number(y) || 0);
    var b = clampSubluminal(beta);
    var g = gamma(b);
    var tp = g * (tt - b * xx);
    var xp = g * (xx - b * tt);
    var s2 = tt * tt - xx * xx - yy * yy;
    var s2p = tp * tp - xp * xp - yy * yy;
    return {
      tPrime: tp,
      xPrime: xp,
      yPrime: yy,
      beta: b,
      gamma: g,
      s2: s2,
      s2Prime: s2p
    };
  }

  /**
   * Computes inertial straight worldline O->P vs piecewise folded twin worldline O->M->P
   * for any future timelike event P(tP, xP, yP).
   * Guarantees both legs of the folded path are strictly subluminal (|u1| < 1, |u2| < 1)
   * and tauFold < tauStraight (maximal proper-time principle of inertial worldlines).
   */
  function twinFoldedWorldline(tP, xP, uOut, yP) {
    var t = Number(tP) || 0;
    var x = Number(xP) || 0;
    var y = yP === undefined ? 0 : (Number(yP) || 0);
    var r = Math.hypot(x, y);
    var s2 = t * t - r * r;
    if (t <= 1e-6 || s2 <= 1e-6) {
      return { valid: false };
    }
    var v0 = r / t; // < 1
    var tauStraight = Math.sqrt(s2);
    var uPref = clamp(uOut === undefined ? 0.8 : Math.abs(Number(uOut)), 0.15, 0.98);
    // If v0 < uPref, outbound speed is uPref; if v0 >= uPref (very close to light cone), raise u1 into (v0, 1)
    var u1 = v0 < uPref - 1e-4 ? uPref : 0.5 * (v0 + Math.min(0.996, 0.5 * (v0 + 1)));
    if (Math.abs(u1 - v0) < 1e-4) {
      u1 = 0.5 * (v0 + 1) * 0.995;
    }

    // Direction unit vector in (x, y) plane; default to +x when event P is on ct axis
    var ex = r > 1e-9 ? x / r : 1;
    var ey = r > 1e-9 ? y / r : 0;

    var t1 = 0.5 * t;
    var t2 = t - t1;
    var r1 = u1 * t1;
    var x1 = ex * r1;
    var y1 = ey * r1;

    var dx2 = x - x1;
    var dy2 = y - y1;
    var u2Signed = (r - r1) / t2; // = 2*v0 - u1, guaranteed |u2Signed| < 1!
    var u2Mag = Math.min(BETA_MAX, Math.hypot(dx2, dy2) / t2);

    var tau1 = t1 * Math.sqrt(Math.max(0, 1 - u1 * u1));
    var tau2 = t2 * Math.sqrt(Math.max(0, 1 - u2Mag * u2Mag));
    var tauFold = tau1 + tau2;

    return {
      valid: true,
      tP: t,
      xP: x,
      yP: y,
      vStraight: v0,
      tauStraight: tauStraight,
      mid: { t: t1, x: x1, y: y1 },
      u1: u1,
      u2: u2Signed,
      u2Mag: u2Mag,
      tau1: tau1,
      tau2: tau2,
      tauFold: tauFold,
      deltaTau: tauStraight - tauFold
    };
  }

  function velocityAdd(uPrime, vFrame) {
    var up = clampSubluminal(uPrime);
    var v = clampSubluminal(vFrame);
    var denom = 1 + up * v;
    var uRel = Math.abs(denom) < 1e-15 ? Math.sign(up + v) * BETA_MAX : (up + v) / denom;
    var uClass = up + v;
    return {
      uPrime: up,
      vFrame: v,
      uRel: clampSubluminal(uRel),
      uClassical: uClass,
      exceedsClassical: Math.abs(uClass) > 1 + 1e-9,
      subluminal: Math.abs(uRel) < 1
    };
  }

  // ==================== 2. M54: Relativistic Doppler, Aberration & Headlight Beaming (16-doppler-beaming) ====================
  // Convention matching Chapter 7 manuscript:
  // - alphaRad in [0, pi]: angle in rest frame S between light propagation wavevector k and observer velocity +x.
  //   * alpha = pi (180 deg): head-on starlight arriving from dead ahead (+x sky apex) -> D = sqrt((1+b)/(1-b)) > 1 (blueshift!)
  //   * alpha = 0  (0 deg):   receding starlight arriving from dead astern (-x antapex) -> D = sqrt((1-b)/(1+b)) < 1 (redshift!)
  //   * alpha = pi/2 (90 deg): ray perpendicular in S -> omega'/omega = gamma;
  //                            ray observed at alpha' = 90 deg in S' has cos(alpha) = beta -> omega'/omega = 1/gamma!
  function aberrationCos(beta, cosAlpha) {
    var b = clamp(Number(beta) || 0, -BETA_MAX, BETA_MAX);
    var c = clamp(Number(cosAlpha) || 0, -1, 1);
    return clamp((c - b) / Math.max(1e-15, 1 - b * c), -1, 1);
  }

  function skyAberrationCos(beta, cosThetaSky) {
    // thetaSky = pi - alpha is star position angle measured from forward flight apex (+x):
    // thetaSky = 0 ahead, pi behind => cos(thetaSky') = (cos(thetaSky) + beta) / (1 + beta * cos(thetaSky))
    var b = clamp(Number(beta) || 0, -BETA_MAX, BETA_MAX);
    var c = clamp(Number(cosThetaSky) || 0, -1, 1);
    return clamp((c + b) / Math.max(1e-15, 1 + b * c), -1, 1);
  }

  function dopplerObserver(beta, alphaRad) {
    var b = clamp(Number(beta) || 0, 0, BETA_MAX);
    var a = clamp(Number(alphaRad) || 0, 0, PI);
    var g = gamma(b);
    var cosA = Math.cos(a);
    // omega' / omega = gamma * (1 - beta * cos(alpha))
    var ratio = g * (1 - b * cosA);
    var cosAp = aberrationCos(b, cosA);
    var alphaPrimeRad = Math.acos(cosAp);

    // Sky angle measured from forward apex (+x): thetaSky = pi - alpha, thetaSky' = pi - alpha'
    var thetaSkyRad = PI - a;
    var thetaSkyPrimeRad = PI - alphaPrimeRad;
    // Apparent cone half-angle for rest-frame hemisphere boundary (thetaSky = 90 deg => cos(thetaSky') = beta)
    var halfConeRad = Math.acos(b);

    return {
      beta: b,
      gamma: g,
      alphaRad: a,
      alphaDeg: (a * 180) / PI,
      alphaPrimeRad: alphaPrimeRad,
      alphaPrimeDeg: (alphaPrimeRad * 180) / PI,
      thetaSkyRad: thetaSkyRad,
      thetaSkyPrimeRad: thetaSkyPrimeRad,
      thetaSkyPrimeDeg: (thetaSkyPrimeRad * 180) / PI,
      freqRatio: ratio,
      transverseObserverRatio: 1 / g,
      frontBlueshiftMax: Math.sqrt((1 + b) / (1 - b)),
      rearRedshiftMin: Math.sqrt((1 - b) / (1 + b)),
      halfConeRad: halfConeRad,
      halfConeDeg: (halfConeRad * 180) / PI
    };
  }

  function sourceBeamingDelta(beta, cosThetaObs) {
    var b = clamp(Number(beta) || 0, 0, BETA_MAX);
    var c = clamp(Number(cosThetaObs) || 0, -1, 1);
    var g = gamma(b);
    return 1 / (g * Math.max(1e-15, 1 - b * c));
  }

  function headlightIntensity(delta, power) {
    var d = Math.max(0, Number(delta) || 0);
    var p = power === undefined ? 4 : Number(power);
    return Math.pow(d, p);
  }

  function hslToRgb01(hDeg, sPct, lPct) {
    var h = (((Number(hDeg) || 0) % 360) + 360) % 360;
    var s = clamp((Number(sPct) || 0) / 100, 0, 1);
    var l = clamp((Number(lPct) || 0) / 100, 0, 1);
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = l - c * 0.5;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: r + m, g: g + m, b: b + m };
  }

  /**
   * Maps a star's rest-frame spectral HSL and Doppler factor D = omega'/omega to RGB [0..1] + apparent intensity.
   * D > 1 shifts toward blue-violet & brightens via relativistic beaming; D < 1 shifts toward deep infrared-red & dims.
   */
  function dopplerShiftColorRGB(baseHue, baseSat, baseLum, D) {
    var dSafe = Math.max(0.03, Number(D) || 1);
    var logD = Math.log2(dSafe);
    var hue;
    var sat;
    if (logD >= 0) {
      // Blueshift toward 206 deg (electric cyan-sapphire) -> 244 deg (UV-violet) at extreme gamma
      var tBlue = 1 - Math.exp(-0.85 * logD);
      hue = baseHue + (226 - baseHue) * tBlue;
      sat = clamp(baseSat + 48 * tBlue, 32, 96);
    } else {
      // Redshift toward 8 deg (deep ruby-ember red)
      var tRed = 1 - Math.exp(0.85 * logD);
      hue = baseHue + (8 - baseHue) * tRed;
      sat = clamp(baseSat + 46 * tRed, 28, 95);
    }
    var beamGain = Math.pow(dSafe, 2.35);
    var lum = logD >= 0
      ? clamp(baseLum * 0.84 + 6 * Math.min(1, logD * 0.45), 48, 76)
      : clamp(baseLum * Math.pow(dSafe, 0.78), 12, 74);
    var rgb = hslToRgb01(hue, sat, lum);
    var brightness = clamp(beamGain, 0.06, 4.5);
    var gain = logD >= 0 ? 1.0 : clamp(0.32 + 0.68 * Math.pow(dSafe, 0.65), 0.16, 1.0);
    return {
      r: clamp(rgb.r * gain, 0.03, 1),
      g: clamp(rgb.g * gain, 0.02, 1),
      b: clamp(rgb.b * gain, 0.02, 1),
      hue: hue,
      brightness: brightness
    };
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Deterministic isotropic 4*pi star catalog around the spacecraft.
   * Each star has rest-frame sky angle thetaSky in [0, pi] from +x, azimuth phi in [0, 2pi),
   * unit direction (nx, ny, nz), and spectral class HSL.
   */
  function createDeterministicStarCatalog(count, seed) {
    var n = Math.max(1, Math.floor(count === undefined ? 1500 : count));
    var rng = mulberry32(seed === undefined ? 20260716 : seed);
    var stars = new Array(n);
    // Spectral distribution: O/B blue-white, A/F white, G warm yellow, K orange, M red-orange
    var classes = [
      { p: 0.08, hue: 215, sat: 68, lum: 84, size: 1.32 },
      { p: 0.24, hue: 205, sat: 24, lum: 88, size: 1.12 },
      { p: 0.52, hue: 46,  sat: 54, lum: 82, size: 1.00 },
      { p: 0.78, hue: 30,  sat: 72, lum: 74, size: 0.92 },
      { p: 1.00, hue: 14,  sat: 78, lum: 66, size: 0.85 }
    ];
    for (var i = 0; i < n; i++) {
      var u = rng();
      var v = rng();
      var w = rng();
      var cosThetaSky = 2 * u - 1; // [-1, 1], +1 = +x forward apex
      var sinThetaSky = Math.sqrt(Math.max(0, 1 - cosThetaSky * cosThetaSky));
      var phi = v * TAU;
      var spec = classes[classes.length - 1];
      for (var k = 0; k < classes.length; k++) {
        if (w <= classes[k].p) { spec = classes[k]; break; }
      }
      var magJitter = 0.72 + 0.56 * rng();
      stars[i] = {
        cosThetaSky: cosThetaSky,
        sinThetaSky: sinThetaSky,
        phi: phi,
        cosPhi: Math.cos(phi),
        sinPhi: Math.sin(phi),
        hue: spec.hue,
        sat: spec.sat,
        lum: spec.lum,
        baseSize: spec.size * magJitter
      };
    }
    return stars;
  }

  // ==================== 3. M55: Relativistic Collisions & Invariant Mass (19-relativistic-collisions) ====================
  function fourMomentum1D(m, u) {
    var mass = Math.max(0, Number(m) || 0);
    var vel = clampSubluminal(u);
    var g = mass > 0 ? gamma(vel) : 1;
    var E = mass * g;
    var p = E * vel;
    var K = mass * (g - 1);
    return { m: mass, u: vel, gamma: g, E: E, p: p, K: K };
  }

  function invariantMass(E, px, py, pz) {
    var e = Number(E) || 0;
    var x = Number(px) || 0;
    var y = py === undefined ? 0 : (Number(py) || 0);
    var z = pz === undefined ? 0 : (Number(pz) || 0);
    var m2 = e * e - x * x - y * y - z * z;
    return Math.sqrt(Math.max(0, m2));
  }

  function boostFourVector(E, px, beta, py) {
    var e = Number(E) || 0;
    var x = Number(px) || 0;
    var y = py === undefined ? 0 : (Number(py) || 0);
    var b = clampSubluminal(beta);
    var g = gamma(b);
    return {
      E: g * (e - b * x),
      px: g * (x - b * e),
      py: y,
      gamma: g
    };
  }

  function solveCollision1D(m1, u1, m2, u2, mode) {
    var q1 = fourMomentum1D(Math.max(0.05, Number(m1) || 1), u1);
    var q2 = fourMomentum1D(Math.max(0.05, Number(m2) || 1), u2);
    var Etot = q1.E + q2.E;
    var Ptot = q1.p + q2.p;
    var betaCM = clampSubluminal(Ptot / Math.max(1e-12, Etot));
    var gammaCM = gamma(betaCM);
    var Minv = invariantMass(Etot, Ptot);
    var restSum = q1.m + q2.m;
    var Kcm = Math.max(0, Minv - restSum);
    var willCollide = q1.u > q2.u + 1e-6;

    // Boost initial 4-momenta into CM frame
    var cm1 = boostFourVector(q1.E, q1.p, betaCM);
    var cm2 = boostFourVector(q2.E, q2.p, betaCM);
    var u1CM = cm1.px / Math.max(1e-12, cm1.E);
    var u2CM = cm2.px / Math.max(1e-12, cm2.E);

    var isInelastic = mode === 'inelastic';
    var afterLab, afterCM, residual;

    if (isInelastic) {
      // Completely inelastic merger: 1 + 2 -> Composite M = M_inv
      afterCM = {
        merged: true,
        M: Minv,
        E: Minv,
        p: 0,
        u: 0
      };
      afterLab = {
        merged: true,
        M: Minv,
        deltaM: Kcm,
        E: Etot,
        p: Ptot,
        u: betaCM,
        gamma: gammaCM
      };
      residual = Math.hypot(afterLab.E - Etot, afterLab.p - Ptot);
    } else {
      // 1D head-on elastic collision: spatial momenta flip sign in CM frame
      var cm1Out = { E: cm1.E, px: -cm1.px, u: -u1CM };
      var cm2Out = { E: cm2.E, px: -cm2.px, u: -u2CM };
      // Boost back to Lab frame with -betaCM
      var lab1Out = boostFourVector(cm1Out.E, cm1Out.px, -betaCM);
      var lab2Out = boostFourVector(cm2Out.E, cm2Out.px, -betaCM);
      var u1Out = clampSubluminal(lab1Out.px / Math.max(1e-12, lab1Out.E));
      var u2Out = clampSubluminal(lab2Out.px / Math.max(1e-12, lab2Out.E));

      afterCM = {
        merged: false,
        p1: { m: q1.m, E: cm1Out.E, p: cm1Out.px, u: cm1Out.u, gamma: gamma(cm1Out.u) },
        p2: { m: q2.m, E: cm2Out.E, p: cm2Out.px, u: cm2Out.u, gamma: gamma(cm2Out.u) }
      };
      afterLab = {
        merged: false,
        p1: { m: q1.m, E: lab1Out.E, p: lab1Out.px, u: u1Out, gamma: gamma(u1Out) },
        p2: { m: q2.m, E: lab2Out.E, p: lab2Out.px, u: u2Out, gamma: gamma(u2Out) }
      };
      residual = Math.hypot((lab1Out.E + lab2Out.E) - Etot, (lab1Out.px + lab2Out.px) - Ptot);
    }

    return {
      mode: isInelastic ? 'inelastic' : 'elastic',
      willCollide: willCollide,
      beforeLab: { p1: q1, p2: q2 },
      beforeCM: {
        p1: { m: q1.m, E: cm1.E, p: cm1.px, u: u1CM, gamma: gamma(u1CM) },
        p2: { m: q2.m, E: cm2.E, p: cm2.px, u: u2CM, gamma: gamma(u2CM) }
      },
      afterLab: afterLab,
      afterCM: afterCM,
      Etot: Etot,
      Ptot: Ptot,
      Klab: q1.K + q2.K,
      betaCM: betaCM,
      gammaCM: gammaCM,
      Minv: Minv,
      restSum: restSum,
      Kcm: Kcm,
      residual: residual
    };
  }

  function fixedTargetThreshold(ma, mb, Mf) {
    var m1 = Math.max(0.05, Number(ma) || 1);
    var m2 = Math.max(0.05, Number(mb) || 1);
    var minM = m1 + m2;
    var rawM = Number(Mf) || minM;
    var M = Math.max(minM, rawM);
    var Eth = (M * M - m1 * m1 - m2 * m2) / (2 * m2);
    var Tth = Math.max(0, Eth - m1);
    var gTh = Eth / m1;
    var uTh = Math.sqrt(Math.max(0, 1 - 1 / (gTh * gTh)));
    return {
      ma: m1,
      mb: m2,
      Mf: M,
      clamped: rawM < minM - 1e-12,
      Eth: Eth,
      Tth: Tth,
      gammaTh: gTh,
      uTh: uTh
    };
  }

  // ==================== 4. M56: Hyperbolic Motion & Constant Proper Acceleration (23-hyperbolic-motion) ====================
  // c = 1, worldline starting at x(0) = 1/a, v(0) = 0, tau(0) = 0:
  // x(t) = sqrt(t^2 + 1/a^2), x^2 - t^2 = 1/a^2, Rindler horizon x = t
  function hyperbolicAnalytic(t, a) {
    var acc = Math.max(0.05, Number(a) || 1);
    var tt = Math.max(0, Number(t) || 0);
    var invA = 1 / acc;
    var at = acc * tt;
    var g = Math.hypot(1, at);
    var x = invA * g;
    var v = clampSubluminal(at / g);
    var tau = Math.asinh(at) / acc;
    var eta = acc * tau;
    // Cancellation-free gap: sqrt(t^2 + 1/a^2) - t = (1/a) * (sqrt(1 + (at)^2) - at) = (1/a) / (g + at) = e^(-a*tau)/a > 0
    var horizonGap = invA / (g + at);
    var vNewton = at;
    var xNewton = invA + 0.5 * acc * tt * tt;
    return {
      t: tt,
      a: acc,
      x0: invA,
      x: x,
      v: v,
      gamma: g,
      tau: tau,
      eta: eta,
      photonX: tt,
      horizonGap: horizonGap,
      invariant: x * x - tt * tt,
      targetInvariant: invA * invA,
      vNewton: vNewton,
      xNewton: xNewton,
      newtonSuperluminal: vNewton > 1
    };
  }

  function hyperbolicStepRK4(state, a, h) {
    var acc = Math.max(0.05, Number(a) || 1);
    var dt = Number(h) || 0.01;
    function deriv(vRaw) {
      var v = clampSubluminal(vRaw);
      var oneMinusV2 = Math.max(0, 1 - v * v);
      var s = Math.sqrt(oneMinusV2);
      return {
        dx: v,
        dv: acc * oneMinusV2 * s,
        dtau: s
      };
    }

    var k1 = deriv(state.v);
    var k2 = deriv(state.v + 0.5 * dt * k1.dv);
    var k3 = deriv(state.v + 0.5 * dt * k2.dv);
    var k4 = deriv(state.v + dt * k3.dv);

    var nextV = clampSubluminal(state.v + (dt / 6) * (k1.dv + 2 * k2.dv + 2 * k3.dv + k4.dv));
    var nextX = state.x + (dt / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx);
    var nextTau = state.tau + (dt / 6) * (k1.dtau + 2 * k2.dtau + 2 * k3.dtau + k4.dtau);
    var nextT = state.t + dt;

    return {
      t: nextT,
      x: nextX,
      v: nextV,
      tau: nextTau
    };
  }

  function hyperbolicIntegrate(a, tEnd, h) {
    var acc = Math.max(0.05, Number(a) || 1);
    var T = Math.max(0, Number(tEnd) || 5);
    var step = Math.max(1e-4, Number(h) || 0.01);
    var nSteps = Math.max(1, Math.round(T / step));
    var dt = T / nSteps;
    var st = { t: 0, x: 1 / acc, v: 0, tau: 0 };
    var maxInvErr = 0;
    var targetInv = 1 / (acc * acc);
    for (var i = 0; i < nSteps; i++) {
      st = hyperbolicStepRK4(st, acc, dt);
      var invErr = Math.abs((st.x * st.x - st.t * st.t) - targetInv);
      if (invErr > maxInvErr) maxInvErr = invErr;
    }
    var exact = hyperbolicAnalytic(st.t, acc);
    return {
      rk4: st,
      exact: exact,
      errX: Math.abs(st.x - exact.x),
      errV: Math.abs(st.v - exact.v),
      errTau: Math.abs(st.tau - exact.tau),
      maxInvariantError: maxInvErr
    };
  }

  // ==================== 5. M57: Compton Scattering Kinematics (34-compton-scattering) ====================
  // E in keV, theta in degrees [0, 180], wavelengths in pm, m_e c^2 = 511 keV
  function comptonKinematics(energyKeV, thetaDeg) {
    var E = Math.max(0.05, Number(energyKeV) || 300);
    var thDeg = clamp(Number(thetaDeg) || 0, 0, 180);
    var thRad = (thDeg * PI) / 180;
    var cosT = Math.cos(thRad);
    var sinT = Math.sin(thRad);

    var eps = E / ME_KEV;
    var lambdaInPm = HC_KEV_PM / E;
    var deltaLambdaPm = LAMBDA_C_PM * (1 - cosT);
    var lambdaOutPm = lambdaInPm + deltaLambdaPm;
    var eOutKeV = E / (1 + eps * (1 - cosT));
    var tElectronKeV = Math.max(0, E - eOutKeV);
    var eElectronTotKeV = ME_KEV + tElectronKeV;
    var pElectronKeV = Math.sqrt(Math.max(0, tElectronKeV * (tElectronKeV + 2 * ME_KEV)));
    var betaElectron = clamp(pElectronKeV / eElectronTotKeV, 0, BETA_MAX);
    var gammaElectron = eElectronTotKeV / ME_KEV;

    // 2D scattering plane momentum components (keV/c):
    // Incident photon along +x: p_in = (E, 0)
    // Scattered photon at +theta: p_out = (E' cos(theta), E' sin(theta))
    // Recoil electron at -phi_e: p_e = (E - E' cos(theta), -E' sin(theta))
    var pInX = E, pInY = 0;
    var pOutX = eOutKeV * cosT;
    var pOutY = eOutKeV * sinT;
    var peX = pInX - pOutX;
    var peY = pInY - pOutY;

    // Forward recoil angle magnitude phi_e in [0, 90 deg)
    var phiElectronRad = thDeg <= 1e-7 ? PI * 0.5 : Math.atan2(Math.abs(peY), Math.max(1e-15, peX));
    var phiElectronDeg = (phiElectronRad * 180) / PI;

    var peVecMag = Math.hypot(peX, peY);
    var triangleResidual = Math.hypot(pInX - (pOutX + peX), pInY - (pOutY + peY)) + Math.abs(peVecMag - pElectronKeV);

    // Compton edge (theta = 180 deg) reference for current incident energy
    var eBackKeV = E / (1 + 2 * eps);
    var tComptonEdgeKeV = E - eBackKeV;

    return {
      meKeV: ME_KEV,
      hcKeVPm: HC_KEV_PM,
      lambdaCPm: LAMBDA_C_PM,
      energyKeV: E,
      thetaDeg: thDeg,
      thetaRad: thRad,
      cosTheta: cosT,
      sinTheta: sinT,
      lambdaInPm: lambdaInPm,
      deltaLambdaPm: deltaLambdaPm,
      lambdaOutPm: lambdaOutPm,
      eOutKeV: eOutKeV,
      tElectronKeV: tElectronKeV,
      eElectronTotKeV: eElectronTotKeV,
      pElectronKeV: pElectronKeV,
      betaElectron: betaElectron,
      gammaElectron: gammaElectron,
      phiElectronRad: phiElectronRad,
      phiElectronDeg: phiElectronDeg,
      pIn: { x: pInX, y: pInY },
      pOut: { x: pOutX, y: pOutY },
      pElectron: { x: peX, y: peY },
      eBackKeV: eBackKeV,
      tComptonEdgeKeV: tComptonEdgeKeV,
      triangleResidual: triangleResidual
    };
  }

  // ==================== 6. M58: Fixed-Target Threshold vs Collider (40-threshold-collider) ====================
  function colliderThresholdCompare(ma, mb, Minput) {
    var mA = Math.max(0.05, Number(ma) || 1);
    var mB = Math.max(0.05, Number(mb) || 1);
    var mMin = mA + mB;
    var rawM = Number(Minput);
    if (!Number.isFinite(rawM)) rawM = mMin;
    var clamped = rawM < mMin - 1e-12;
    var M = Math.max(mMin, rawM);

    // 1. Fixed-Target (b at rest): s = m_a^2 + m_b^2 + 2 m_b E_a = M^2
    var Elab = (M * M - mA * mA - mB * mB) / (2 * mB);
    var Tlab = Math.max(0, (M * M - mMin * mMin) / (2 * mB));
    var gammaLab = Math.max(1, Elab / mA);
    var betaLab = Math.sqrt(Math.max(0, 1 - 1 / (gammaLab * gammaLab)));
    var pLab = Math.sqrt(Math.max(0, Elab * Elab - mA * mA));
    var vCmFixed = clampSubluminal(pLab / Math.max(1e-12, Elab + mB));
    var gammaCmFixed = gamma(vCmFixed);

    // 2. Collider (CM at rest: p_a + p_b = 0, E_a + E_b = M)
    var Eca = (M * M + mA * mA - mB * mB) / (2 * M);
    var Ecb = (M * M + mB * mB - mA * mA) / (2 * M);
    var Tca = Math.max(0, Eca - mA);
    var Tcb = Math.max(0, Ecb - mB);
    var Tcoll = Math.max(0, M - mMin);
    var gammaCollA = Math.max(1, Eca / mA);
    var gammaCollB = Math.max(1, Ecb / mB);
    var betaCollA = Math.sqrt(Math.max(0, 1 - 1 / (gammaCollA * gammaCollA)));
    var betaCollB = Math.sqrt(Math.max(0, 1 - 1 / (gammaCollB * gammaCollB)));
    var pColl = Math.sqrt(Math.max(0, Eca * Eca - mA * mA));

    // Exact algebraic ratio without 0/0 singularity at M = m_a + m_b:
    // T_lab / T_coll = ((M - mMin)(M + mMin) / (2 m_b)) / (M - mMin) = (M + m_a + m_b) / (2 m_b)
    var ratio = (M + mMin) / (2 * mB);
    var wasted = Math.max(0, Tlab - Tcoll);

    return {
      ma: mA,
      mb: mB,
      mMin: mMin,
      M: M,
      clamped: clamped,
      Elab: Elab,
      Tlab: Tlab,
      pLab: pLab,
      gammaLab: gammaLab,
      betaLab: betaLab,
      vCmFixed: vCmFixed,
      gammaCmFixed: gammaCmFixed,
      Eca: Eca,
      Ecb: Ecb,
      Tca: Tca,
      Tcb: Tcb,
      Tcoll: Tcoll,
      pColl: pColl,
      gammaCollA: gammaCollA,
      gammaCollB: gammaCollB,
      betaCollA: betaCollA,
      betaCollB: betaCollB,
      wasted: wasted,
      ratio: ratio
    };
  }

  var api = {
    ME_KEV: ME_KEV,
    HC_KEV_PM: HC_KEV_PM,
    LAMBDA_C_PM: LAMBDA_C_PM,
    clamp: clamp,
    clampSubluminal: clampSubluminal,
    gamma: gamma,
    rapidityFromVel: rapidityFromVel,
    velFromRapidity: velFromRapidity,
    // M53
    spacetimeInterval: spacetimeInterval,
    simultaneityBeta: simultaneityBeta,
    classifyInterval: classifyInterval,
    lorentzBoost1D: lorentzBoost1D,
    twinFoldedWorldline: twinFoldedWorldline,
    velocityAdd: velocityAdd,
    // M54
    aberrationCos: aberrationCos,
    skyAberrationCos: skyAberrationCos,
    dopplerObserver: dopplerObserver,
    sourceBeamingDelta: sourceBeamingDelta,
    headlightIntensity: headlightIntensity,
    dopplerShiftColorRGB: dopplerShiftColorRGB,
    createDeterministicStarCatalog: createDeterministicStarCatalog,
    // M55
    fourMomentum1D: fourMomentum1D,
    invariantMass: invariantMass,
    boostFourVector: boostFourVector,
    solveCollision1D: solveCollision1D,
    fixedTargetThreshold: fixedTargetThreshold,
    // M56
    hyperbolicAnalytic: hyperbolicAnalytic,
    hyperbolicStepRK4: hyperbolicStepRK4,
    hyperbolicIntegrate: hyperbolicIntegrate,
    // M57
    comptonKinematics: comptonKinematics,
    // M58
    colliderThresholdCompare: colliderThresholdCompare
  };

  root.TMCh7Physics = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
