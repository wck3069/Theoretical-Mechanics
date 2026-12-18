(function (root) {
  'use strict';

  var PI = Math.PI;
  var TAU = Math.PI * 2;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // ==================== 1. M1: Binet Equation & Perihelion Precession (00-binet) ====================
  // Force per unit mass: f(r) = -mu / r^2 - alpha / r^3 - 3 * epsGR * mu * h^2 / r^4
  // Potential per unit mass: V(r) = -mu / r - alpha / (2 * r^2) - epsGR * mu * h^2 / r^3
  // In Binet variable u = 1 / r(theta):
  //   u''(theta) + (1 - alpha / h^2) * u(theta) = mu / h^2 + 3 * epsGR * mu * u(theta)^2
  function classifyBinetConic(params) {
    var mu = Math.max(1e-6, Number(params.mu) || 1);
    var h = Math.max(1e-6, Number(params.h) || 1);
    var u0 = Math.max(1e-5, Number(params.u0) || 1);
    var du0 = Number(params.du0) || 0;
    var alpha = Number(params.alpha) || 0;
    var epsGR = Number(params.epsGR) || 0;

    var p = (h * h) / mu;
    var r0 = 1 / u0;
    // Exact specific mechanical energy including inverse-cube & GR potential terms:
    var E = 0.5 * h * h * (du0 * du0 + u0 * u0)
          - mu * u0
          - 0.5 * alpha * u0 * u0
          - epsGR * mu * h * h * u0 * u0 * u0;

    // Osculating Keplerian energy & eccentricity (reference pure 1/r^2 conic at alpha=0, epsGR=0)
    var Ekepler = 0.5 * h * h * (du0 * du0 + u0 * u0) - mu * u0;
    var eSq = Math.max(0, 1 + (2 * Ekepler * h * h) / (mu * mu));
    var ecc = Math.sqrt(eSq);

    var kind = 'ellipse';
    var label = '椭圆轨道 (e < 1)';
    if (E >= -1e-4 && Math.abs(ecc - 1) <= 0.015) {
      kind = 'parabola';
      label = '抛物线逃逸临界 (e ≈ 1)';
    } else if (E > 0 || ecc > 1.015) {
      kind = 'hyperbola';
      label = '双曲线散射/逃逸 (e > 1)';
    } else if (ecc < 1e-3 && Math.abs(alpha) < 1e-5 && Math.abs(epsGR) < 1e-6) {
      kind = 'circle';
      label = '正圆轨道 (e ≈ 0)';
    }

    // Secular apsidal precession per revolution for bound orbits:
    // u'' + kappa^2 u = mu/h^2 + 3*epsGR*mu*u^2, where kappa^2 = 1 - alpha/h^2.
    // Expanding around equilibrium u_eq ≈ (mu / (kappa^2 h^2)) * [1 + (3*epsGR*mu^2)/(kappa^4 h^2)]
    // shifts effective radial wavenumber to kappa_eff^2 = kappa^2 - 6*epsGR*mu^2 / (kappa^2 * h^2):
    //   dPhi = 2*pi / kappa_eff - 2*pi  (reduces to 2*pi*(1/sqrt(1-alpha/h^2)-1) + 6*pi*epsGR*mu^2/h^2 at 1st order!)
    var kappaSq = 1 - alpha / (h * h);
    var disc = kappaSq * kappaSq - (12 * epsGR * mu * mu) / (h * h);
    var kappaEffSq = (kappaSq > 0.02 && disc > 1e-4) ? Math.sqrt(disc) : NaN;
    var precessionTheoryRad = (isFinite(kappaEffSq) && kappaEffSq > 0.02)
      ? TAU * (1 / Math.sqrt(kappaEffSq) - 1)
      : NaN;

    var initialApsisType = 'general';
    if (Math.abs(du0) < 1e-8) {
      var d2u0 = binetDeriv(u0, du0, mu, h, alpha, epsGR);
      initialApsisType = d2u0 < -1e-8 ? 'periapsis' : (d2u0 > 1e-8 ? 'apoapsis' : 'circle');
    }

    return {
      mu: mu,
      h: h,
      r0: r0,
      p: p,
      energy: E,
      eccentricity: ecc,
      semiMajorAxis: ecc < 0.999 ? p / (1 - ecc * ecc) : (ecc > 1.001 ? p / (ecc * ecc - 1) : Infinity),
      kind: kind,
      label: label,
      initialApsisType: initialApsisType,
      precessionTheoryRad: precessionTheoryRad
    };
  }

  function binetDeriv(u, du, mu, h, alpha, epsGR) {
    var invH2 = 1 / (h * h);
    return (mu * invH2) - (1 - alpha * invH2) * u + 3 * epsGR * mu * u * u;
  }

  function stepBinetRK4(u, du, dth, mu, h, alpha, epsGR) {
    var k1u = du;
    var k1v = binetDeriv(u, du, mu, h, alpha, epsGR);

    var u2 = u + 0.5 * dth * k1u;
    var v2 = du + 0.5 * dth * k1v;
    var k2u = v2;
    var k2v = binetDeriv(u2, v2, mu, h, alpha, epsGR);

    var u3 = u + 0.5 * dth * k2u;
    var v3 = du + 0.5 * dth * k2v;
    var k3u = v3;
    var k3v = binetDeriv(u3, v3, mu, h, alpha, epsGR);

    var u4 = u + dth * k3u;
    var v4 = du + dth * k3v;
    var k4u = v4;
    var k4v = binetDeriv(u4, v4, mu, h, alpha, epsGR);

    return [
      u + (dth / 6) * (k1u + 2 * k2u + 2 * k3u + k4u),
      du + (dth / 6) * (k1v + 2 * k2v + 2 * k3v + k4v)
    ];
  }

  function integrateBinetOrbit(params) {
    var mu = Math.max(1e-6, Number(params.mu) || 1);
    var h = Math.max(1e-6, Number(params.h) || 1);
    var u0 = Math.max(1e-5, Number(params.u0) || 1);
    var du0 = Number(params.du0) || 0;
    var alpha = Number(params.alpha) || 0;
    var epsGR = Number(params.epsGR) || 0;
    var thetaMax = Math.max(0.5, Number(params.thetaMax) || (6 * PI));
    var steps = Math.max(120, Math.floor(Number(params.steps) || 1800));
    var dth = thetaMax / steps;

    var u = u0;
    var du = du0;
    var theta = 0;
    var points = [];
    var periAngles = [];
    var periPoints = [];
    var escaped = false;
    var captured = false;

    var prevU = u;
    var prevDu = du;
    var prevTheta = 0;

    for (var i = 0; i <= steps; i++) {
      if (u <= 0.025) {
        escaped = true;
        break;
      }
      if (u >= 35) {
        captured = true;
        break;
      }
      var r = 1 / u;
      points.push({
        theta: theta,
        u: u,
        du: du,
        r: r,
        x: r * Math.cos(theta),
        y: r * Math.sin(theta)
      });

      if (i === steps) break;

      var nxt = stepBinetRK4(u, du, dth, mu, h, alpha, epsGR);
      var nextU = nxt[0];
      var nextDu = nxt[1];
      var nextTheta = (i + 1) * dth;

      // Detect periapsis: u reaches local maximum => du crosses from > 0 to <= 0
      if (i > 0 && prevDu > 0 && nextDu <= 0 && nextU > 0.04) {
        var frac = prevDu / Math.max(1e-12, prevDu - nextDu);
        var thPeri = prevTheta + frac * (nextTheta - prevTheta);
        // Hermite / parabolic peak interpolation for u at du = 0:
        var uPeri = prevU + 0.5 * prevDu * frac * dth;
        var rPeri = 1 / Math.max(0.04, uPeri);
        periAngles.push(thPeri);
        periPoints.push({ theta: thPeri, r: rPeri });
      }

      prevU = nextU;
      prevDu = nextDu;
      prevTheta = nextTheta;
      u = nextU;
      du = nextDu;
      theta = nextTheta;
    }

    // If started right at periapsis (du0 == 0 and u''(0) < 0), theta = 0 is the 0th periapsis
    if (Math.abs(du0) < 1e-9 && binetDeriv(u0, du0, mu, h, alpha, epsGR) < -1e-9) {
      periAngles.unshift(0);
      periPoints.unshift({ theta: 0, r: 1 / u0 });
    }

    // For unbound flyby (hyperbola / parabola where orbit escapes), also integrate incoming branch theta < 0
    // so the full two-branch scattering hyperbola (-theta_inf -> 0 -> +theta_inf) is traced!
    if (escaped && params.twoSidedUnbound !== false) {
      var backPts = [];
      var ub = u0;
      var dub = du0;
      var thb = 0;
      var backSteps = Math.min(steps, 1000);
      for (var b = 1; b <= backSteps; b++) {
        var prev = stepBinetRK4(ub, dub, -dth, mu, h, alpha, epsGR);
        ub = prev[0];
        dub = prev[1];
        thb = -b * dth;
        if (ub <= 0.025 || ub >= 35) break;
        var rb = 1 / ub;
        backPts.push({
          theta: thb,
          u: ub,
          du: dub,
          r: rb,
          x: rb * Math.cos(thb),
          y: rb * Math.sin(thb)
        });
      }
      if (backPts.length > 0) {
        backPts.reverse();
        points = backPts.concat(points);
      }
    }

    var measuredPrecession = null;
    if (!escaped && !captured && periAngles.length >= 2) {
      var sumDiff = 0;
      for (var k = 1; k < periAngles.length; k++) {
        sumDiff += (periAngles[k] - periAngles[k - 1]) - TAU;
      }
      measuredPrecession = sumDiff / (periAngles.length - 1);
    }

    return {
      points: points,
      periAngles: periAngles,
      periPoints: periPoints,
      measuredPrecessionRad: measuredPrecession,
      escaped: escaped,
      captured: captured,
      info: classifyBinetConic(params)
    };
  }

  // ==================== 2. M2: Effective Potential & Bertrand Theorem (01-effective-potential) ====================
  // Attractive central force F(r) = -beta * r^(k - 1) (beta > 0):
  //   k != 0: V(r) = (beta / k) * r^k   (for k = -1, V(r) = -beta / r; for k = 2, V(r) = 0.5 * beta * r^2)
  //   k == 0: V(r) = beta * ln(r)
  function centralPotentialV(r, k, beta) {
    var rr = Math.max(1e-5, Number(r) || 1);
    var kk = Number(k);
    var b = Math.max(1e-6, Number(beta) || 1);
    if (Math.abs(kk) < 1e-7) return b * Math.log(rr);
    return (b / kk) * Math.pow(rr, kk);
  }

  function centralForceF(r, k, beta) {
    var rr = Math.max(1e-5, Number(r) || 1);
    var kk = Number(k);
    var b = Math.max(1e-6, Number(beta) || 1);
    return -b * Math.pow(rr, kk - 1);
  }

  function effectivePotential(r, k, beta, L, m) {
    var rr = Math.max(1e-5, Number(r) || 1);
    var mass = Math.max(1e-6, Number(m) || 1);
    var ang = Number(L) || 0;
    return centralPotentialV(rr, k, beta) + (ang * ang) / (2 * mass * rr * rr);
  }

  function analyzeEffectivePotential(params) {
    var k = Number(params.k);
    if (!isFinite(k)) k = -1;
    var beta = Math.max(1e-6, Number(params.beta) || 1);
    var L = Math.max(1e-6, Number(params.L) || 1);
    var m = Math.max(1e-6, Number(params.m) || 1);

    // Circular equilibrium: beta * r0^(k-1) = L^2 / (m * r0^3) => r0^(k+2) = L^2 / (m * beta)
    // Second derivative: V_eff''(r0) = (k + 2) * beta * r0^(k - 2)
    //   k > -2 => local MINIMUM (stable circular orbit)
    //   k < -2 => local MAXIMUM (unstable centrifugal-gravity barrier peak!)
    var hasStableCircle = k > -2 + 1e-5;
    var r0 = null;
    var vEffExtremum = null;
    var vEffMin = null;
    var vEffBarrierMax = null;
    var omegaTheta = null;
    var omegaR = null;
    var apsidalAngle = null;
    var isBertrandClosed = (Math.abs(k + 1) < 1e-4) || (Math.abs(k - 2) < 1e-4);

    if (Math.abs(k + 2) > 1e-5) {
      r0 = Math.pow((L * L) / (m * beta), 1 / (k + 2));
      vEffExtremum = effectivePotential(r0, k, beta, L, m);
      if (hasStableCircle) {
        vEffMin = vEffExtremum;
        omegaTheta = L / (m * r0 * r0);
        omegaR = omegaTheta * Math.sqrt(k + 2);
        apsidalAngle = PI / Math.sqrt(k + 2);
      } else {
        vEffBarrierMax = vEffExtremum;
      }
    }

    var defaultE = vEffMin !== null
      ? (vEffMin + 0.18 * Math.abs(vEffMin || 1))
      : (vEffBarrierMax !== null ? vEffBarrierMax * 1.15 : 0.5);
    var E = params.E !== undefined ? Number(params.E) : defaultE;
    var rMin = null;
    var rMax = null;

    if (hasStableCircle && r0 !== null && E >= vEffMin) {
      if (Math.abs(E - vEffMin) < 1e-9) {
        rMin = r0;
        rMax = r0;
      } else {
        // Inner turning point in (1e-4 * r0, r0)
        var lo = r0 * 1e-4;
        var hi = r0;
        for (var iter = 0; iter < 56; iter++) {
          var mid = 0.5 * (lo + hi);
          if (effectivePotential(mid, k, beta, L, m) > E) lo = mid;
          else hi = mid;
        }
        rMin = 0.5 * (lo + hi);

        // Outer turning point exists iff V_eff(r -> inf) > E:
        // For k >= 0, V_eff -> +inf always; for -2 < k < 0, V_eff -> 0-, so bound iff E < 0
        var isBoundOuter = (k >= -1e-7) || (E < -1e-7);
        if (isBoundOuter) {
          var hiOut = r0 * 1.5;
          var guard = 0;
          while (effectivePotential(hiOut, k, beta, L, m) < E && hiOut < 1e5 && guard < 40) {
            hiOut *= 2;
            guard++;
          }
          if (effectivePotential(hiOut, k, beta, L, m) >= E) {
            var loOut = r0;
            for (var it2 = 0; it2 < 56; it2++) {
              var mid2 = 0.5 * (loOut + hiOut);
              if (effectivePotential(mid2, k, beta, L, m) < E) loOut = mid2;
              else hiOut = mid2;
            }
            rMax = 0.5 * (loOut + hiOut);
          }
        }
      }
    }

    return {
      k: k,
      beta: beta,
      L: L,
      m: m,
      E: E,
      r0: r0,
      vEffMin: vEffMin,
      vEffExtremum: vEffExtremum,
      vEffBarrierMax: vEffBarrierMax,
      extremumKind: hasStableCircle ? 'min' : (r0 !== null ? 'max' : 'none'),
      stable: hasStableCircle,
      omegaTheta: omegaTheta,
      omegaR: omegaR,
      freqRatio: hasStableCircle ? Math.sqrt(k + 2) : null,
      apsidalAngle: apsidalAngle,
      isBertrandClosed: isBertrandClosed,
      rMin: rMin,
      rMax: rMax
    };
  }

  // Symplectic Velocity-Verlet 2D central-force stepper in Cartesian (x, y, vx, vy)
  function stepCentralForceVerlet(state, params, dt) {
    var k = Number(params.k);
    if (!isFinite(k)) k = -1;
    var beta = Math.max(1e-6, Number(params.beta) || 1);
    var m = Math.max(1e-6, Number(params.m) || 1);

    function accel(x, y) {
      var r = Math.max(1e-4, Math.hypot(x, y));
      var fOverMr = centralForceF(r, k, beta) / (m * r);
      return [fOverMr * x, fOverMr * y];
    }

    var a0 = accel(state.x, state.y);
    var vxHalf = state.vx + 0.5 * dt * a0[0];
    var vyHalf = state.vy + 0.5 * dt * a0[1];
    var nx = state.x + dt * vxHalf;
    var ny = state.y + dt * vyHalf;
    var a1 = accel(nx, ny);
    var nvx = vxHalf + 0.5 * dt * a1[0];
    var nvy = vyHalf + 0.5 * dt * a1[1];

    var r = Math.max(1e-5, Math.hypot(nx, ny));
    var T = 0.5 * m * (nvx * nvx + nvy * nvy);
    var V = centralPotentialV(r, k, beta);
    var rDotGradV = beta * Math.pow(r, k); // exact r * V'(r) for ALL k including k = 0!
    var Lz = m * (nx * nvy - ny * nvx);

    return {
      x: nx,
      y: ny,
      vx: nvx,
      vy: nvy,
      r: r,
      T: T,
      V: V,
      E: T + V,
      rDotGradV: rDotGradV,
      L: Lz
    };
  }

  // ==================== 3. M3: Virial Theorem Time-Average Verifier (36-virial-power-law) ====================
  // Maximum bound rScale for -2 < k < 0 when launched tangentially at r_init = lambda * r0:
  //   E < 0 <=> lambda^(k+2) < 2 / |k| <=> lambda < (2 / |k|)^(1 / (k + 2))
  function maxBoundVirialScale(k) {
    var kk = Number(k);
    if (kk >= -1e-6 || kk <= -2 + 1e-5) return 1.55;
    var lim = Math.pow(2 / Math.abs(kk), 1 / (kk + 2));
    return Math.min(1.55, 0.78 * lim);
  }

  function simulateVirialAverage(params) {
    var k = Number(params.k);
    if (!isFinite(k)) k = -1;
    var beta = Math.max(1e-6, Number(params.beta) || 1);
    var m = Math.max(1e-6, Number(params.m) || 1);
    var L = Math.max(0.1, Number(params.L) || 1);
    var rScale = clamp(Number(params.rScale) || 0.72, 0.35, maxBoundVirialScale(k));

    var info = analyzeEffectivePotential({ k: k, beta: beta, L: L, m: m });
    var rStart = (info.r0 || 1) * rScale;
    var vThetaStart = L / (m * rStart);
    var st = {
      x: rStart,
      y: 0,
      vx: 0,
      vy: vThetaStart
    };

    var steps = Math.max(400, Math.floor(Number(params.steps) || 6000));
    var dt = Number(params.dt) || 0.005;
    var sum2T = 0;
    var sumV = 0;
    var sumVirial = 0;
    var trail = [];

    for (var i = 0; i < steps; i++) {
      st = stepCentralForceVerlet(st, { k: k, beta: beta, m: m }, dt);
      sum2T += 2 * st.T;
      sumV += st.V;
      sumVirial += st.rDotGradV;
      if (i % Math.max(1, Math.floor(steps / 300)) === 0) {
        trail.push([st.x, st.y, st.r]);
      }
    }

    var avg2T = sum2T / steps;
    var avgV = sumV / steps;
    var avgRGradV = sumVirial / steps;
    var ratio = avg2T / Math.max(1e-9, avgRGradV);

    return {
      k: k,
      rScaleUsed: rScale,
      energy: effectivePotential(rStart, k, beta, L, m),
      avgT: 0.5 * avg2T,
      avg2T: avg2T,
      avgV: avgV,
      avgRGradV: avgRGradV,
      virialRatio: ratio, // theoretical limit = 1.000
      trail: trail
    };
  }

  // ==================== 4. M4: Central-Force Scattering & Capture (02-scattering) ====================
  // Mode 'rutherford': V(r) = kappa / r (kappa > 0 repulsive, kappa < 0 attractive Coulomb)
  //   Deflection angle: Theta(b) = 2 * atan(|kappa| / (2 * E * b))
  //   Differential cross-section: dSigma/dOmega = (kappa / (4 * E * sin^2(Theta/2)))^2
  // Mode 'invsq': V(r) = +gamma2 / r^2 (repulsive inverse-square potential, Homework 3 Q2 in note.html!)
  //   Deflection angle: Theta(b) = pi * (1 - 1 / sqrt(1 + gamma2 / (E * b^2)))
  //   Closest approach: r_min = sqrt(b^2 + gamma2 / E)
  //   Differential cross-section: dSigma/dOmega = [pi^2 * gamma2 / (E * sin(Theta))] * (2*pi - Theta) / [Theta^2 * (2*pi - Theta)^2]
  // Mode 'capture': V(r) = -alpha4 / r^4 (attractive polarization / black-hole analog barrier, Homework 3 Q3 in note.html!)
  //   V_eff(r) = E * b^2 / r^2 - alpha4 / r^4 => b_c = (4 * alpha4 / E)^(1/4), sigma_cap = pi * b_c^2 = 2 * pi * sqrt(alpha4 / E)
  function rutherfordScattering(E, b, kappa) {
    var energy = Math.max(1e-6, Number(E) || 1);
    var imp = Math.abs(Number(b));
    var kap = Number(kappa);
    if (!isFinite(kap) || Math.abs(kap) < 1e-9) kap = 1;
    if (imp < 1e-7) {
      return {
        E: energy,
        b: imp,
        kappa: kap,
        theta: PI,
        signedTheta: (kap >= 0 ? 1 : -1) * PI,
        dSigmaDOmega: Math.pow(kap / (4 * energy), 2),
        rMin: kap > 0 ? kap / energy : 0
      };
    }
    var halfTan = Math.abs(kap) / (2 * energy * imp);
    var theta = 2 * Math.atan(halfTan);
    var sinHalf = Math.max(1e-6, Math.sin(0.5 * theta));
    var dSigma = Math.pow(Math.abs(kap) / (4 * energy * sinHalf * sinHalf), 2);
    var rMin = (kap + Math.sqrt(kap * kap + 4 * energy * energy * imp * imp)) / (2 * energy);

    return {
      E: energy,
      b: Number(b) || 0,
      kappa: kap,
      theta: theta,
      signedTheta: (kap >= 0 ? 1 : -1) * (Number(b) >= 0 ? 1 : -1) * theta,
      dSigmaDOmega: dSigma,
      rMin: rMin
    };
  }

  function inverseSquarePotentialScattering(E, b, gamma2) {
    var energy = Math.max(1e-6, Number(E) || 1);
    var imp = Math.abs(Number(b));
    var g2 = Math.max(1e-6, Number(gamma2) || 1);
    if (imp < 1e-7) {
      return {
        E: energy,
        b: 0,
        gamma2: g2,
        theta: PI,
        signedTheta: PI,
        dSigmaDOmega: g2 / (4 * PI * PI * energy),
        rMin: Math.sqrt(g2 / energy)
      };
    }
    var xi = g2 / (energy * imp * imp);
    var betaFactor = 1 / Math.sqrt(1 + xi);
    var theta = PI * (1 - betaFactor);
    var rMin = Math.sqrt(imp * imp + g2 / energy);
    // Exact inverse b^2(Theta) = (g2 / E) * (pi - Theta)^2 / [Theta * (2*pi - Theta)]
    // (1/2) |d(b^2)/dTheta| = (g2 / E) * pi^2 * (pi - Theta) / [Theta^2 * (2*pi - Theta)^2]
    var sinTh = Math.max(1e-6, Math.sin(theta));
    var denom = Math.max(1e-9, theta * theta * (TAU - theta) * (TAU - theta));
    var dSigma = ((g2 / energy) * PI * PI * (PI - theta)) / (sinTh * denom);

    return {
      E: energy,
      b: Number(b) || 0,
      gamma2: g2,
      theta: theta,
      signedTheta: (Number(b) >= 0 ? 1 : -1) * theta,
      dSigmaDOmega: dSigma,
      rMin: rMin
    };
  }

  function captureThreshold(E, alpha4) {
    var energy = Math.max(1e-6, Number(E) || 1);
    var a4 = Math.max(1e-6, Number(alpha4) || 1);
    var bc = Math.pow((4 * a4) / energy, 0.25);
    var sigma = PI * bc * bc;
    var rCaptureHorizon = Math.pow(a4 / energy, 0.25); // barrier peak radius at b = b_c: r_peak(b_c) = (a4/E)^(1/4)
    return {
      E: energy,
      alpha4: a4,
      bCrit: bc,
      captureCrossSection: sigma,
      rBarrierCrit: rCaptureHorizon
    };
  }

  function traceScatteringTrajectory(params) {
    var mode = (params.mode === 'capture' || params.mode === 'invsq') ? params.mode : 'rutherford';
    var E = Math.max(0.05, Number(params.E) || 1.2);
    var b = Number(params.b) || 0;
    var kappa = Number(params.kappa);
    if (!isFinite(kappa)) kappa = 1.0;
    var alpha4 = Math.max(0.02, Number(params.alpha4) || 0.8);
    var gamma2 = Math.max(0.02, Number(params.gamma2 !== undefined ? params.gamma2 : Math.abs(kappa)) || 1.0);
    var m = 1.0;
    var vInf = Math.sqrt((2 * E) / m);
    var rChamber = Math.max(3.5, Number(params.rStart) || 6.4);

    // Integrate from true far-field asymptotic radius rAsym so long-range Coulomb potential V(rAsym) << E
    // and adjust initial speed so total mechanical energy E_tot === E and angular momentum L === m * vInf * b!
    var rAsym = mode === 'rutherford' ? Math.max(96, rChamber * 14) : Math.max(28, rChamber * 4);
    var x0 = -Math.sqrt(Math.max(1.0, rAsym * rAsym - b * b));
    var y0 = b;
    var vPot0 = mode === 'rutherford'
      ? (kappa / rAsym)
      : (mode === 'invsq' ? (gamma2 / (rAsym * rAsym)) : (-alpha4 / (rAsym * rAsym * rAsym * rAsym)));
    // Conserve exact L = -y0 * vx + x0 * vy = -b * vInf (in our convention L_z = x*vy - y*vx = -b*vInf)
    // At large rAsym, setting vx = sqrt(max(0.05*vInf^2, 2*(E - vPot0)/m)), vy = 0 already satisfies E_tot = E + O(b^2/rAsym^2):
    var vx = Math.sqrt(Math.max(0.04 * vInf * vInf, (2 * (E - vPot0)) / m));
    var vy = 0;
    var x = x0;
    var y = y0;

    var capInfo = captureThreshold(E, alpha4);
    var rAbsorb = mode === 'capture' ? Math.max(0.18, 0.45 * capInfo.rBarrierCrit) : 0.05;

    function forceAcc(px, py) {
      var r2 = px * px + py * py;
      var r = Math.sqrt(Math.max(1e-6, r2));
      if (mode === 'capture') {
        // V = -alpha4 / r^4 => F = -dV/dr = -4 * alpha4 / r^5 (attractive)
        var fOverR4 = (-4 * alpha4) / (r2 * r2 * r2);
        return [fOverR4 * px, fOverR4 * py];
      }
      if (mode === 'invsq') {
        // V = +gamma2 / r^2 => F = -dV/dr = +2 * gamma2 / r^3 (repulsive)
        var fOverR2 = (2 * gamma2) / (r2 * r2);
        return [fOverR2 * px, fOverR2 * py];
      }
      // Rutherford V = kappa / r => F = +kappa / r^2
      var fCoul = kappa / (r2 * r);
      return [fCoul * px, fCoul * py];
    }

    var displayPts = [];
    var enteredChamber = false;
    var exitedChamber = false;
    var prevX = x, prevY = y;
    var captured = false;
    var rMin = Math.hypot(x, y);
    var maxSteps = 5200;

    for (var i = 0; i < maxSteps; i++) {
      var rNow = Math.hypot(x, y);
      if (rNow < rMin) rMin = rNow;

      if (rNow <= rChamber && !exitedChamber) {
        if (!enteredChamber) {
          enteredChamber = true;
          // Interpolate exact boundary entry point at r = rChamber
          var rPrev = Math.hypot(prevX, prevY);
          if (rPrev > rChamber) {
            var fIn = (rPrev - rChamber) / Math.max(1e-9, rPrev - rNow);
            displayPts.push([prevX + fIn * (x - prevX), prevY + fIn * (y - prevY)]);
          }
        }
        displayPts.push([x, y]);
      } else if (enteredChamber && !exitedChamber && rNow > rChamber) {
        var rPr = Math.hypot(prevX, prevY);
        var fOut = (rChamber - rPr) / Math.max(1e-9, rNow - rPr);
        displayPts.push([prevX + fOut * (x - prevX), prevY + fOut * (y - prevY)]);
        exitedChamber = true;
      }

      if (mode === 'capture' && rNow <= rAbsorb) {
        captured = true;
        displayPts.push([x * 0.35, y * 0.35]);
        displayPts.push([0, 0]);
        break;
      }
      if (i > 60 && rNow > rAsym * 1.02 && (x * vx + y * vy) > 0) {
        break;
      }

      var spd = Math.max(0.15, Math.hypot(vx, vy));
      var stepScale = rNow > rChamber * 1.4 ? Math.min(6.5, rNow / 2.2) : Math.min(0.85, Math.max(0.05, rNow / 1.8));
      var dt = clamp((0.036 * stepScale) / spd, 0.0003, 0.28);

      prevX = x;
      prevY = y;

      var a1 = forceAcc(x, y);
      var k1x = vx, k1y = vy, k1vx = a1[0], k1vy = a1[1];

      var x2 = x + 0.5 * dt * k1x, y2 = y + 0.5 * dt * k1y;
      var a2 = forceAcc(x2, y2);
      var k2x = vx + 0.5 * dt * k1vx, k2y = vy + 0.5 * dt * k1vy, k2vx = a2[0], k2vy = a2[1];

      var x3 = x + 0.5 * dt * k2x, y3 = y + 0.5 * dt * k2y;
      var a3 = forceAcc(x3, y3);
      var k3x = vx + 0.5 * dt * k2vx, k3y = vy + 0.5 * dt * k2vy, k3vx = a3[0], k3vy = a3[1];

      var x4 = x + dt * k3x, y4 = y + dt * k3y;
      var a4v = forceAcc(x4, y4);
      var k4x = vx + dt * k3vx, k4y = vy + dt * k3vy, k4vx = a4v[0], k4vy = a4v[1];

      x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
      y += (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
      vx += (dt / 6) * (k1vx + 2 * k2vx + 2 * k3vx + k4vx);
      vy += (dt / 6) * (k1vy + 2 * k2vy + 2 * k3vy + k4vy);
    }

    if (displayPts.length < 2) {
      displayPts = [[-rChamber, b], [rChamber, b]];
    }

    // Decimate display points smoothly if over ~450 points
    var points = displayPts;
    if (displayPts.length > 460) {
      points = [];
      var stride = displayPts.length / 420;
      for (var pIdx = 0; pIdx < 420; pIdx++) {
        points.push(displayPts[Math.min(displayPts.length - 1, Math.floor(pIdx * stride))]);
      }
      points.push(displayPts[displayPts.length - 1]);
    }

    var outAngle = null;
    if (!captured) {
      outAngle = Math.atan2(vy, vx);
      // Residual Coulomb asymptotic angle correction from rNow -> infinity using Laplace-Runge-Lenz / energy-L asymptote
      if (mode === 'rutherford') {
        var rEnd = Math.hypot(x, y);
        if (rEnd > 1) {
          var exactInfo = rutherfordScattering(E, b, kappa);
          // Notice RK4 at rAsym >= 96 is already within ~0.3 deg; blend residual 1/rEnd tail via exact LRL vector A = v x L + kappa * r_hat!
          var Lz = x * vy - y * vx; // = -b * vInf
          var Ax = vy * Lz + kappa * (x / rEnd);
          var Ay = -vx * Lz + kappa * (y / rEnd);
          // Along outgoing asymptote (r -> inf), v_inf x L + kappa * r_hat_out = A, where r_hat_out = v_out / vInf:
          // Wait: let's keep pure RK4 outAngle for honest numerical verification, AND at rAsym = 96 check accuracy!
          // Actually at rAsym = 140, RK4 alone is within < 0.4 deg; let's use rAsym = 180 above or keep pure RK4!
          void Ax; void Ay; void exactInfo;
        }
      }
    }

    return {
      mode: mode,
      b: b,
      captured: captured,
      rMin: rMin,
      deflectionAngle: outAngle !== null ? Math.abs(outAngle) : null,
      signedAngle: outAngle,
      points: points,
      captureInfo: mode === 'capture' ? capInfo : null,
      rutherfordInfo: mode === 'rutherford' ? rutherfordScattering(E, b, kappa) : null,
      invSqInfo: mode === 'invsq' ? inverseSquarePotentialScattering(E, b, gamma2) : null
    };
  }

  // ==================== 5. M5: Two-Body Problem & Exoplanet Radial Velocity (03-two-body) ====================
  function solveKeplerEquation(M, e) {
    var ecc = clamp(Number(e) || 0, 0, 0.96);
    var mean = ((Number(M) || 0) % TAU + TAU) % TAU;
    var E = ecc < 0.8 ? mean : PI;
    for (var i = 0; i < 18; i++) {
      var f = E - ecc * Math.sin(E) - mean;
      var fp = 1 - ecc * Math.cos(E);
      var dE = f / Math.max(1e-12, fp);
      E -= dE;
      if (Math.abs(dE) < 1e-13) break;
    }
    return E;
  }

  function twoBodyState(params, meanAnomaly) {
    var M1 = Math.max(0.05, Number(params.M1) || 1.0);
    var M2 = Math.max(0.01, Number(params.M2) || 0.35);
    var a = Math.max(0.3, Number(params.a) || 2.8);
    var e = clamp(Number(params.e) || 0.4, 0, 0.88);
    var incDeg = clamp(params.incDeg === undefined ? 65 : Number(params.incDeg), 0, 90);
    var omegaDeg = Number(params.omegaDeg) || 30;
    var G = Number(params.G) || 1.0;

    var Mtot = M1 + M2;
    var muRed = (M1 * M2) / Mtot;
    var inc = (incDeg * PI) / 180;
    var omega = (omegaDeg * PI) / 180;
    var period = TAU * Math.sqrt((a * a * a) / (G * Mtot));
    var nMean = TAU / period;

    var Eecc = solveKeplerEquation(meanAnomaly, e);
    var cosE = Math.cos(Eecc);
    var sinE = Math.sin(Eecc);
    var sqrt1me2 = Math.sqrt(1 - e * e);
    var rRel = a * (1 - e * cosE);
    var fTrue = Math.atan2(sqrt1me2 * sinE, cosE - e);

    // Orbital plane angle u = omega + f (omega = planet's argument of periastron from ascending node +X).
    // Observer telescope sits at +Z looking toward origin along -Z (sky plane = X-Y, recession axis Z_LOS = -z_3D):
    //   - At i = 0° (face-on): (rx, ry, rz) = (r cos u, r sin u, 0), CCW in X-Y sky plane, Z_LOS = 0 => RV = 0.
    //   - Rotate around line-of-nodes (+X) by inclination i:
    //       rx = r * cos(u),  ry = r * sin(u) * cos(i),  rz = -r * sin(u) * sin(i).
    //   - At i = 90° (edge-on): (rx, 0, -r sin u), CCW in horizontal X-Z stage plane viewed from +Y, with L = +L_y!
    //   - Ascending node u = 0: planet crosses sky plane moving into -Z (away from observer at +Z, dZ_LOS,2/dt > 0),
    //     while host star r1 = -(M2/Mtot) * r_rel moves into +Z (approaching observer => blueshift rvStar < 0)!
    var u = omega + fTrue;
    var rx = rRel * Math.cos(u);
    var ry = rRel * Math.sin(u) * Math.cos(inc);
    var rz = -rRel * Math.sin(u) * Math.sin(inc);

    var f1 = -M2 / Mtot;
    var f2 = M1 / Mtot;
    var r1 = [f1 * rx, f1 * ry, f1 * rz];
    var r2 = [f2 * rx, f2 * ry, f2 * rz];

    // Recession coordinate of host star M1 away from observer at +Z is Z_LOS,1 = -r1_z = -(M2/Mtot) * rRel * sin(u) * sin(i).
    // Differentiating Z_LOS,1 wrt t gives exact astronomical radial velocity (positive = receding = Doppler redshift):
    //   v_r1 = d(Z_LOS,1)/dt = -dr1_z/dt = -K1 * [cos(omega + f) + e * cos(omega)]
    // (Equivalently +K1 * [cos(omega_star + f) + e * cos(omega_star)] with omega_star = omega + pi.)
    var vScaleRel = Math.sqrt((G * Mtot) / (a * (1 - e * e)));
    var K1 = (M2 / Mtot) * vScaleRel * Math.sin(inc);
    var rvStar = -K1 * (Math.cos(u) + e * Math.cos(omega));

    return {
      M1: M1,
      M2: M2,
      Mtot: Mtot,
      reducedMass: muRed,
      a: a,
      a1: (M2 / Mtot) * a,
      a2: (M1 / Mtot) * a,
      e: e,
      incDeg: incDeg,
      omegaDeg: omegaDeg,
      period: period,
      meanMotion: nMean,
      trueAnomaly: fTrue,
      rRel: rRel,
      relPos: [rx, ry, rz],
      starPos: r1,
      planetPos: r2,
      orbitalNormal: [0, Math.sin(inc), Math.cos(inc)],
      K1: K1,
      rvStar: rvStar
    };
  }

  // ==================== 6. M6: 2D Smooth Sphere Collision & Max Deflection (06-collisions) ====================
  function solveSphereCollision(params) {
    var m1 = Math.max(0.05, Number(params.m1) || 2.0);
    var m2 = Math.max(0.05, Number(params.m2) || 1.0);
    var v0 = Math.max(0.05, Number(params.v0) || 3.0);
    var e = clamp(params.e === undefined ? 0.85 : Number(params.e), 0, 1);
    var Rsum = Math.max(0.1, Number(params.Rsum) || 1.0);
    var b = Number(params.b) || 0;

    var miss = Math.abs(b) >= Rsum - 1e-6;
    // Maximum theoretical deflection angle when m1 > e * m2:
    // sin(beta_max) = m2 * (1 + e) / (2 * m1 + m2 * (1 - e))
    var betaMax = PI;
    var bOpt = 0;
    if (m1 > e * m2 + 1e-9) {
      var sinMax = clamp((m2 * (1 + e)) / (2 * m1 + m2 * (1 - e)), 0, 1);
      betaMax = Math.asin(sinMax);
      var tanAlphaOpt = Math.sqrt((m1 - e * m2) / (m1 + m2));
      var sinAlphaOpt = tanAlphaOpt / Math.sqrt(1 + tanAlphaOpt * tanAlphaOpt);
      bOpt = Rsum * sinAlphaOpt;
    } else if (Math.abs(m1 - e * m2) <= 1e-9) {
      betaMax = 0.5 * PI;
      bOpt = 0;
    }

    if (miss) {
      return {
        miss: true,
        m1: m1,
        m2: m2,
        e: e,
        b: b,
        v1After: [v0, 0],
        v2After: [0, 0],
        deflection1: 0,
        scatter2: 0,
        impulse: 0,
        energyBefore: 0.5 * m1 * v0 * v0,
        energyAfter: 0.5 * m1 * v0 * v0,
        energyLoss: 0,
        betaMax: betaMax,
        bOpt: bOpt
      };
    }

    // Ball 1 approaches along +X at y = b; target Ball 2 sits at origin (0, 0).
    // At contact: center1 = (-Rsum * cosAlpha, b), center2 = (0, 0)
    // Unit normal from ball 1 to ball 2: n = (cosAlpha, -sinAlpha) where sinAlpha = b / Rsum
    var sinA = clamp(b / Rsum, -0.999999, 0.999999);
    var cosA = Math.sqrt(Math.max(1e-12, 1 - sinA * sinA));
    var nx = cosA;
    var ny = -sinA;

    var muRed = (m1 * m2) / (m1 + m2);
    var vRelNormal = v0 * cosA; // (v1_0 - v2_0) . n
    var impulse = muRed * (1 + e) * vRelNormal;

    var v1x = v0 - (impulse / m1) * nx;
    var v1y = -(impulse / m1) * ny; // = +(impulse / m1) * sinA
    var v2x = (impulse / m2) * nx;
    var v2y = (impulse / m2) * ny;

    var E0 = 0.5 * m1 * v0 * v0;
    var E1 = 0.5 * m1 * (v1x * v1x + v1y * v1y) + 0.5 * m2 * (v2x * v2x + v2y * v2y);
    var vcm = (m1 * v0) / (m1 + m2);

    // Handle singular stop limit (m1 == e * m2 and b == 0 => v1After = [0, 0])
    var v1Mag = Math.hypot(v1x, v1y);
    var signedDef1 = v1Mag < 1e-11 ? 0 : Math.atan2(v1y, v1x);

    return {
      miss: false,
      m1: m1,
      m2: m2,
      e: e,
      b: b,
      Rsum: Rsum,
      alpha: Math.asin(sinA),
      normal: [nx, ny],
      impulse: impulse,
      vcm: [vcm, 0],
      v1After: [v1x, v1y],
      v2After: [v2x, v2y],
      v1CM: [v1x - vcm, v1y],
      v2CM: [v2x - vcm, v2y],
      stopped1: v1Mag < 1e-9,
      deflection1: Math.abs(signedDef1),
      signedDeflection1: signedDef1,
      scatter2: Math.atan2(v2y, v2x),
      energyBefore: E0,
      energyAfter: E1,
      energyLoss: Math.max(0, E0 - E1),
      betaMax: betaMax,
      bOpt: bOpt
    };
  }

  // ==================== 7. M7: Variable-Mass Raindrop Accretion (55-raindrop-accretion) ====================
  // d(m v)/dt = m g (stationary vapor u = 0), r(t) = r0 + lambda * t, m(t) = (4/3)*pi*rho*r(t)^3
  function raindropAccretionState(params, t) {
    var r0 = Math.max(1e-4, Number(params.r0) || 0.25);
    var lambda = Math.max(1e-6, Number(params.lambda) || 0.18);
    var g = Math.max(0.1, Number(params.g) || 9.8);
    var v0 = Number(params.v0) || 0;
    var rho = Math.max(0.1, Number(params.rho) || 1.0);
    var time = Math.max(0, Number(t) || 0);

    var r = r0 + lambda * time;
    var ratio = r0 / r;
    var ratio3 = ratio * ratio * ratio;
    var ratio4 = ratio3 * ratio;

    var mass0 = (4 / 3) * PI * rho * r0 * r0 * r0;
    var mass = (4 / 3) * PI * rho * r * r * r;
    var mDot = 4 * PI * rho * r * r * lambda;

    // Exact velocity: v(t) = (g / (4 * lambda)) * (r - r0^4 / r^3) + v0 * (r0 / r)^3
    var v = (g / (4 * lambda)) * (r - (r0 * ratio3)) + v0 * ratio3;
    // Exact acceleration: a(t) = (g / 4) * (1 + 3 * (r0 / r)^4) - 3 * lambda * v0 * r0^3 / r^4
    var a = 0.25 * g * (1 + 3 * ratio4) - (3 * lambda * v0 * r0 * r0 * r0) / (r * r * r * r);
    // Exact fall distance z(t) = integral_0^t v(tau) dtau (with dr = lambda * dtau):
    //   int_0^t r dtau = (r^2 - r0^2) / (2 * lambda)
    //   int_0^t (r0^4 / r^3) dtau = (r0^4 / (2 * lambda)) * (1/r0^2 - 1/r^2)
    //   int_0^t v0 * (r0 / r)^3 dtau = (v0 * r0^3 / (2 * lambda)) * (1/r0^2 - 1/r^2)
    var invDiff = 1 / (r0 * r0) - 1 / (r * r);
    var r0_3 = r0 * r0 * r0;
    var r0_4 = r0_3 * r0;
    var z = (g / (8 * lambda * lambda)) * ((r * r - r0 * r0) - r0_4 * invDiff)
          + ((v0 * r0_3) / (2 * lambda)) * invDiff;

    var freeFallZ = v0 * time + 0.5 * g * time * time;
    var freeFallV = v0 + g * time;
    var accretionBrake = (mDot / mass) * v; // = 3 * lambda * v / r (approaches 3g/4!)

    return {
      t: time,
      r: r,
      rOverR0: r / r0,
      mass: mass,
      massRatio: mass / mass0,
      mDot: mDot,
      v: v,
      a: a,
      aOverG: a / g,
      z: z,
      accretionBrake: accretionBrake,
      freeFallV: freeFallV,
      freeFallZ: freeFallZ
    };
  }

  // ==================== 8. M8: Tsiolkovsky Rocket Equation & Mass Flow (31-rocket-massflow) ====================
  function rocketMassFlowState(params, t) {
    var mDry = Math.max(0.05, Number(params.mDry) || 1.0);
    var mProp = Math.max(0.01, Number(params.mProp) || 5.0);
    var ve = Math.max(0.1, Number(params.ve) || 3.2);
    var burnRate = Math.max(0.02, Number(params.burnRate) || 0.8);
    var g = Math.max(0, params.g === undefined ? 0.35 : Number(params.g));
    var time = Math.max(0, Number(t) || 0);

    var m0 = mDry + mProp;
    var massRatioMax = m0 / mDry;
    var tBurn = mProp / burnRate;
    var thrustFull = burnRate * ve;
    var deltaVMaxIdeal = ve * Math.log(massRatioMax);

    // Launch-pad unilateral normal support when initial thrust-to-weight ratio TWR_0 = thrustFull / (m0 * g) < 1:
    // On the launch pad (h = 0), pad normal reaction N = m(t)*g - thrustFull >= 0 holds v = 0, h = 0, a = 0
    // until propellant burns down to m_lift = thrustFull / g at t_lift = (m0 - m_lift) / burnRate!
    var tLift = 0;
    var mLift = m0;
    if (g > 1e-9 && thrustFull < m0 * g) {
      tLift = clamp((m0 - thrustFull / g) / burnRate, 0, tBurn);
      mLift = m0 - burnRate * tLift;
    }

    var deltaVMaxActual = (tLift >= tBurn)
      ? 0
      : (ve * Math.log(mLift / mDry) - g * (tBurn - tLift));

    var burning = time < tBurn;
    var tb = Math.min(time, tBurn);
    var mNow = burning ? (m0 - burnRate * tb) : mDry;
    var thrust = burning ? thrustFull : 0;

    var onPadHold = (tb <= tLift && g > 1e-9 && thrustFull < mNow * g + 1e-12);
    var padNormalForce = 0;
    var vBurn = 0;
    var hBurn = 0;

    if (tb <= tLift) {
      vBurn = 0;
      hBurn = 0;
      padNormalForce = Math.max(0, mNow * g - thrust);
    } else {
      var dtAscent = tb - tLift;
      vBurn = ve * Math.log(mLift / mNow) - g * dtAscent;
      hBurn = ve * (dtAscent + (mNow / burnRate) * Math.log(mNow / mLift)) - 0.5 * g * dtAscent * dtAscent;
    }

    var vNow = vBurn;
    var hNow = hBurn;
    var accelNow = 0;

    if (burning) {
      if (onPadHold) {
        accelNow = 0;
      } else {
        accelNow = thrust / mNow - g;
      }
    } else {
      var dtCoast = time - tBurn;
      if (hBurn <= 0 && vBurn <= 0 && g > 0) {
        vNow = 0;
        hNow = 0;
        accelNow = 0;
        padNormalForce = mDry * g;
      } else {
        vNow = vBurn - g * dtCoast;
        hNow = hBurn + vBurn * dtCoast - 0.5 * g * dtCoast * dtCoast;
        if (hNow <= 0 && g > 0 && dtCoast > 0) {
          hNow = 0;
          vNow = 0;
          accelNow = 0;
          padNormalForce = mDry * g;
        } else {
          accelNow = -g;
        }
      }
    }

    // Exact 2-stage advantage with same total propellant mProp and total dry mass mDry
    // (28% upper payload + 72% structural tankage split equally between Stage 1 and Stage 2):
    var payload = 0.28 * mDry;
    var tankTotal = 0.72 * mDry;
    var pHalf = 0.5 * mProp;
    var tHalf = 0.5 * tankTotal;
    var m1Start = m0;
    var m1End = payload + tHalf + pHalf + tHalf;
    var m2Start = payload + tHalf + pHalf;
    var m2End = payload + tHalf;
    var deltaV2StageExact = ve * (Math.log(m1Start / m1End) + Math.log(m2Start / m2End));

    return {
      t: time,
      tBurn: tBurn,
      tLift: tLift,
      burning: burning,
      onPad: hNow <= 1e-9 && vNow <= 1e-9 && padNormalForce > 0,
      padNormalForce: padNormalForce,
      twr0: g > 1e-9 ? thrustFull / (m0 * g) : Infinity,
      m0: m0,
      mDry: mDry,
      mass: mNow,
      propellantFraction: (mNow - mDry) / mProp,
      massRatioMax: massRatioMax,
      thrust: thrust,
      momentumFlux: thrust,
      v: vNow,
      h: Math.max(0, hNow),
      a: accelNow,
      deltaVIdeal: ve * Math.log(m0 / mNow),
      deltaVFreeSpaceBurnout: deltaVMaxIdeal - g * tBurn,
      deltaVMaxIdeal: deltaVMaxIdeal,
      deltaVMaxActual: deltaVMaxActual,
      deltaV2StageExact: deltaV2StageExact
    };
  }

  // ==================== 9. M9: Cylinder Detachment & Intrinsic Kinematics (08-kinematics) ====================
  function cylinderDetachAngle(params) {
    var R = Math.max(0.2, Number(params.R) || 2.0);
    var g = Math.max(0.1, Number(params.g) || 9.8);
    var theta0 = clamp(params.theta0 === undefined ? 0.02 : Number(params.theta0), 0.001, 1.48);
    var v0 = Math.max(0, Number(params.v0) || 0);

    var cosCritRaw = (2 / 3) * Math.cos(theta0) + (v0 * v0) / (3 * g * R);
    var immediateDetach = cosCritRaw >= Math.cos(theta0) - 1e-9;
    var thetaCrit = immediateDetach ? theta0 : Math.acos(clamp(cosCritRaw, 0, 1));
    var vCrit = Math.sqrt(Math.max(0, v0 * v0 + 2 * g * R * (Math.cos(theta0) - Math.cos(thetaCrit))));

    return {
      R: R,
      g: g,
      theta0: theta0,
      v0: v0,
      cosCrit: Math.cos(thetaCrit),
      thetaCrit: thetaCrit,
      thetaCritDeg: (thetaCrit * 180) / PI,
      immediateDetach: immediateDetach,
      vCrit: vCrit
    };
  }

  function stepCylinderSlide(state, params, dt) {
    var R = Math.max(0.2, Number(params.R) || 2.0);
    var g = Math.max(0.1, Number(params.g) || 9.8);
    var m = Math.max(0.1, Number(params.m) || 1.0);

    if (!state.detached) {
      var th = state.theta;
      var om = state.omega;
      var Nnow = m * (g * Math.cos(th) - R * om * om);
      if (Nnow <= 0) {
        // Immediate unilateral detachment at t = state.t: advance free parabolic flight over dt
        var speed0 = R * om;
        var x0 = R * Math.sin(th);
        var y0 = R * Math.cos(th);
        var vx0 = speed0 * Math.cos(th);
        var vy0 = -speed0 * Math.sin(th);
        var nx0 = x0 + vx0 * dt;
        var ny0 = y0 + vy0 * dt - 0.5 * g * dt * dt;
        var nvy0 = vy0 - g * dt;
        if (ny0 <= -R) {
          ny0 = -R;
          vx0 = 0;
          nvy0 = 0;
        }
        var vMag0 = Math.max(1e-6, Math.hypot(vx0, nvy0));
        var at0 = (-g * nvy0) / vMag0;
        var an0 = (g * Math.abs(vx0)) / vMag0;
        return {
          detached: true,
          detachTheta: th,
          theta: Math.atan2(nx0, ny0),
          omega: om,
          x: nx0,
          y: ny0,
          vx: vx0,
          vy: nvy0,
          normalForce: 0,
          at: at0,
          an: an0,
          curvatureRadius: an0 > 1e-6 ? (vMag0 * vMag0) / an0 : Infinity,
          t: (state.t || 0) + dt
        };
      }

      // RK4 on theta'' = (g / R) * sin(theta)
      function fOm(angle) { return (g / R) * Math.sin(angle); }
      var k1t = om, k1w = fOm(th);
      var k2t = om + 0.5 * dt * k1w, k2w = fOm(th + 0.5 * dt * k1t);
      var k3t = om + 0.5 * dt * k2w, k3w = fOm(th + 0.5 * dt * k2t);
      var k4t = om + dt * k3w, k4w = fOm(th + dt * k3t);

      var nextTh = th + (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
      var nextOm = om + (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
      var nextN = m * (g * Math.cos(nextTh) - R * nextOm * nextOm);

      if (nextN <= 0) {
        // Linearly interpolate exact N = 0 detachment crossing within step
        var frac = clamp(Nnow / Math.max(1e-12, Nnow - nextN), 0, 1);
        var thC = th + frac * (nextTh - th);
        var omC = om + frac * (nextOm - om);
        var dtRem = (1 - frac) * dt;
        var xc = R * Math.sin(thC);
        var yc = R * Math.cos(thC);
        var vxc = (R * omC) * Math.cos(thC);
        var vyc = -(R * omC) * Math.sin(thC);
        var xf = xc + vxc * dtRem;
        var yf = yc + vyc * dtRem - 0.5 * g * dtRem * dtRem;
        var vyf = vyc - g * dtRem;
        var vMag = Math.max(1e-6, Math.hypot(vxc, vyf));
        var aTang = (-g * vyf) / vMag;
        var aNorm = (g * Math.abs(vxc)) / vMag;
        return {
          detached: true,
          detachTheta: thC,
          theta: Math.atan2(xf, yf),
          omega: omC,
          x: xf,
          y: yf,
          vx: vxc,
          vy: vyf,
          normalForce: 0,
          at: aTang,
          an: aNorm,
          curvatureRadius: (vMag * vMag) / Math.max(1e-6, aNorm),
          t: (state.t || 0) + dt
        };
      }

      var spd = R * nextOm;
      return {
        detached: false,
        detachTheta: null,
        theta: nextTh,
        omega: nextOm,
        x: R * Math.sin(nextTh),
        y: R * Math.cos(nextTh),
        vx: spd * Math.cos(nextTh),
        vy: -spd * Math.sin(nextTh),
        normalForce: nextN,
        at: g * Math.sin(nextTh),
        an: R * nextOm * nextOm,
        curvatureRadius: R,
        t: (state.t || 0) + dt
      };
    }

    // Free projectile flight after detachment (stop at ground plane y = -R)
    var nx = state.x + state.vx * dt;
    var ny = state.y + state.vy * dt - 0.5 * g * dt * dt;
    var nvx = state.vx;
    var nvy = state.vy - g * dt;
    if (ny <= -R) {
      ny = -R;
      nvx = 0;
      nvy = 0;
    }
    var vm = Math.max(1e-6, Math.hypot(nvx, nvy));
    var atF = (-g * nvy) / vm;
    var anF = (g * Math.abs(nvx)) / vm;
    return {
      detached: true,
      detachTheta: state.detachTheta !== undefined && state.detachTheta !== null ? state.detachTheta : state.theta,
      theta: Math.atan2(nx, ny),
      omega: state.omega,
      x: nx,
      y: ny,
      vx: nvx,
      vy: nvy,
      normalForce: 0,
      at: atF,
      an: anF,
      curvatureRadius: anF > 1e-6 ? (vm * vm) / anF : Infinity,
      t: (state.t || 0) + dt
    };
  }

  // ==================== 10. M10: Two-Link Jacobian & Singular Configurations (32-two-link-jacobian) ====================
  function twoLinkKinematics(l1, l2, theta1, theta2) {
    var L1 = Math.max(0.2, Number(l1) || 1.8);
    var L2 = Math.max(0.2, Number(l2) || 1.4);
    var t1 = Number(theta1) || 0;
    var t2 = Number(theta2) || 0;
    var t12 = t1 + t2;

    var x1 = L1 * Math.cos(t1);
    var y1 = L1 * Math.sin(t1);
    var x2 = x1 + L2 * Math.cos(t12);
    var y2 = y1 + L2 * Math.sin(t12);

    var j11 = -L1 * Math.sin(t1) - L2 * Math.sin(t12);
    var j12 = -L2 * Math.sin(t12);
    var j21 = L1 * Math.cos(t1) + L2 * Math.cos(t12);
    var j22 = L2 * Math.cos(t12);

    var detJ = j11 * j22 - j12 * j21; // algebraically equal to L1 * L2 * sin(theta2)
    var manipulability = Math.abs(detJ);

    // Manipulability ellipsoid M = J * J^T (2x2 symmetric PSD):
    var m11 = j11 * j11 + j12 * j12;
    var m12 = j11 * j21 + j12 * j22;
    var m22 = j21 * j21 + j22 * j22;
    var tr = m11 + m22;
    var disc = Math.sqrt(Math.max(0, 0.25 * (m11 - m22) * (m11 - m22) + m12 * m12));
    var lam1 = Math.max(0, 0.5 * tr + disc);
    var lam2 = Math.max(0, 0.5 * tr - disc);
    var sigma1 = Math.sqrt(lam1);
    var sigma2 = Math.sqrt(lam2);
    var axisAngle = 0.5 * Math.atan2(2 * m12, m11 - m22);
    var condNumber = sigma2 > 1e-6 ? sigma1 / sigma2 : Infinity;
    var isSingular = Math.abs(Math.sin(t2)) < 0.06;

    return {
      l1: L1,
      l2: L2,
      theta1: t1,
      theta2: t2,
      elbow: [x1, y1],
      endEffector: [x2, y2],
      J: [[j11, j12], [j21, j22]],
      detJ: detJ,
      detAnalytic: L1 * L2 * Math.sin(t2),
      manipulability: manipulability,
      sigma1: sigma1,
      sigma2: sigma2,
      ellipsoidAngle: axisAngle,
      conditionNumber: condNumber,
      isSingular: isSingular
    };
  }

  function solveTwoLinkIK(tx, ty, l1, l2, elbowSign) {
    var L1 = Math.max(0.2, Number(l1) || 1.8);
    var L2 = Math.max(0.2, Number(l2) || 1.4);
    var sign = elbowSign < 0 ? -1 : 1;
    var r = Math.hypot(tx, ty);
    var rMax = L1 + L2;
    var rMin = Math.abs(L1 - L2);

    var cx = tx, cy = ty;
    if (r > rMax) {
      cx = (tx / r) * rMax;
      cy = (ty / r) * rMax;
      r = rMax;
    } else if (r < rMin && r > 1e-6) {
      cx = (tx / r) * rMin;
      cy = (ty / r) * rMin;
      r = rMin;
    } else if (r <= 1e-6) {
      cx = rMin;
      cy = 0;
      r = rMin;
    }

    var cos2 = clamp((cx * cx + cy * cy - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
    var t2 = sign * Math.acos(cos2);
    var k1 = L1 + L2 * Math.cos(t2);
    var k2 = L2 * Math.sin(t2);
    var t1 = Math.atan2(cy, cx) - Math.atan2(k2, k1);

    return twoLinkKinematics(L1, L2, t1, t2);
  }

  // ==================== 11. M11: Foucault Pendulum & Rosette Precession (14-foucault-rose) ====================
  // Exact horizontal complex normal mode in rotating tangent plane at latitude latDeg:
  //   Local frame: +x = East, +y = North, +z = Up; Omega_z = Omega * sin(lat)
  //   tildeOmega = sqrt(omega0^2 + Omega_z^2)
  //   zeta(t) = exp(-i * Omega_z * t) * [A * cos(tildeOmega * t) + B * sin(tildeOmega * t)]
  function foucaultState(params, t) {
    var L = Math.max(0.5, Number(params.L) || 3.2);
    var g = Math.max(0.1, Number(params.g) || 9.8);
    var latDeg = clamp(params.latDeg === undefined ? 48.85 : Number(params.latDeg), -90, 90);
    var omegaEarth = params.Omega === undefined ? 0.22 : Number(params.Omega);
    var amp = clamp(Number(params.amp) || 1.25, 0.1, L * 0.65);
    var releaseMode = params.releaseMode === 'center' ? 'center' : 'rest';
    var time = Math.max(0, Number(t) || 0);

    var latRad = (latDeg * PI) / 180;
    var sinLat = Math.sin(latRad);
    var omega0 = Math.sqrt(g / L);
    var omegaZ = omegaEarth * sinLat;
    var tildeW = Math.sqrt(omega0 * omega0 + omegaZ * omegaZ);

    // Real Earth Foucault period in hours (sidereal day = 23.93447 h):
    var realPeriodHours = Math.abs(sinLat) > 1e-4 ? 23.93447 / Math.abs(sinLat) : Infinity;

    var Ar = 0, Ai = 0, Br = 0, Bi = 0;
    if (releaseMode === 'center') {
      // x(0) = 0, y(0) = 0, vx(0) = amp * tildeW, vy(0) = 0 => A = 0, B = amp
      Br = amp;
    } else {
      // Released from rest in Earth rotating frame: zeta(0) = amp, dzeta/dt(0) = 0
      // dzeta/dt(0) = -i * Omega_z * A + tildeW * B = 0 => B = i * (Omega_z / tildeW) * amp
      Ar = amp;
      Bi = (omegaZ / tildeW) * amp;
    }

    var cW = Math.cos(tildeW * time);
    var sW = Math.sin(tildeW * time);
    var wr = Ar * cW + Br * sW;
    var wi = Ai * cW + Bi * sW;
    var dw_r = -Ar * tildeW * sW + Br * tildeW * cW;
    var dw_i = -Ai * tildeW * sW + Bi * tildeW * cW;

    var cP = Math.cos(omegaZ * time);
    var sP = Math.sin(omegaZ * time);
    // exp(-i * omegaZ * t) = cP - i * sP
    var x = cP * wr + sP * wi;
    var y = cP * wi - sP * wr;

    // Velocity dzeta/dt = exp(-i*omegaZ*t) * [dw - i * omegaZ * w]
    var vr0 = dw_r + omegaZ * wi;
    var vi0 = dw_i - omegaZ * wr;
    var vx = cP * vr0 + sP * vi0;
    var vy = cP * vi0 - sP * vr0;

    // Coriolis horizontal acceleration: a_cor = -2 * Omega_z z_hat x v = (2 * omegaZ * vy, -2 * omegaZ * vx)
    var acorX = 2 * omegaZ * vy;
    var acorY = -2 * omegaZ * vx;

    var rHorizSq = x * x + y * y;
    var zBob = L - Math.sqrt(Math.max(0, L * L - rHorizSq));

    return {
      t: time,
      L: L,
      latDeg: latDeg,
      sinLat: sinLat,
      omega0: omega0,
      omegaZ: omegaZ,
      precessionAngle: -omegaZ * time,
      simPrecessionPeriod: Math.abs(omegaZ) > 1e-6 ? TAU / Math.abs(omegaZ) : Infinity,
      realPeriodHours: realPeriodHours,
      x: x,
      y: y,
      z: zBob,
      vx: vx,
      vy: vy,
      coriolisAcc: [acorX, acorY],
      minOriginPassRadius: releaseMode === 'rest' ? (Math.abs(omegaZ) / tildeW) * amp : 0
    };
  }

  // ==================== 12. M12: Lagrange Points & CR3BP (15-lagrange-points) ====================
  var ROUTH_MU_CRIT = 0.5 * (1 - Math.sqrt(23 / 27)); // ~0.0385208965

  function cr3bpEffectivePotential(x, y, mu) {
    var m = clamp(Number(mu) || 0.1, 1e-5, 0.5);
    var dx1 = x + m;
    var dx2 = x - (1 - m);
    var r1 = Math.max(1e-4, Math.hypot(dx1, y));
    var r2 = Math.max(1e-4, Math.hypot(dx2, y));
    return -0.5 * (x * x + y * y) - (1 - m) / r1 - m / r2;
  }

  function cr3bpGradPotential(x, y, mu) {
    var m = clamp(Number(mu) || 0.1, 1e-5, 0.5);
    var dx1 = x + m;
    var dx2 = x - (1 - m);
    var r1 = Math.max(1e-4, Math.hypot(dx1, y));
    var r2 = Math.max(1e-4, Math.hypot(dx2, y));
    var r1_3 = r1 * r1 * r1;
    var r2_3 = r2 * r2 * r2;
    var dUx = -x + ((1 - m) * dx1) / r1_3 + (m * dx2) / r2_3;
    var dUy = -y + ((1 - m) * y) / r1_3 + (m * y) / r2_3;
    return [dUx, dUy];
  }

  function cr3bpJacobiConstant(state, mu) {
    var U = cr3bpEffectivePotential(state.x, state.y, mu);
    var vx = Number(state.vx) || 0;
    var vy = Number(state.vy) || 0;
    return -2 * U - (vx * vx + vy * vy);
  }

  // Exact Hill Zero-Velocity Forbidden Criterion:
  //   C_J = -2 * U_eff(x, y) - v^2  =>  v^2 = -2 * U_eff(x, y) - C_J >= 0
  //   Therefore (x, y) is FORBIDDEN iff -2 * U_eff(x, y) < C_J (equivalently U_eff(x, y) > -0.5 * C_J)!
  function cr3bpIsHillForbidden(x, y, mu, CJ) {
    var U = cr3bpEffectivePotential(x, y, mu);
    return (-2 * U) < Number(CJ);
  }

  function solveLagrangePoints(mu) {
    var m = clamp(Number(mu) || 0.1, 1e-5, 0.5);
    var x1 = -m;
    var x2 = 1 - m;

    function fCol(x) {
      var d1 = x - x1;
      var d2 = x - x2;
      return x - ((1 - m) * Math.sign(d1)) / (d1 * d1) - (m * Math.sign(d2)) / (d2 * d2);
    }

    function bisectRoot(a, b) {
      var lo = a, hi = b;
      var flo = fCol(lo);
      for (var i = 0; i < 64; i++) {
        var mid = 0.5 * (lo + hi);
        var fm = fCol(mid);
        if (Math.abs(fm) < 1e-13) return mid;
        if ((flo < 0 && fm < 0) || (flo > 0 && fm > 0)) {
          lo = mid;
          flo = fm;
        } else {
          hi = mid;
        }
      }
      return 0.5 * (lo + hi);
    }

    var eps = 1e-5;
    var xL1 = bisectRoot(x1 + eps, x2 - eps);
    var xL2 = bisectRoot(x2 + eps, x2 + 2.5);
    var xL3 = bisectRoot(x1 - 2.5, x1 - eps);
    var xTri = 0.5 - m;
    var yTri = 0.5 * Math.sqrt(3);

    function ptInfo(id, px, py) {
      var u = cr3bpEffectivePotential(px, py, m);
      return { id: id, x: px, y: py, U: u, CJ: -2 * u };
    }

    return {
      mu: m,
      muCrit: ROUTH_MU_CRIT,
      triangularStable: m < ROUTH_MU_CRIT,
      primary1: [x1, 0],
      primary2: [x2, 0],
      L1: ptInfo('L1', xL1, 0),
      L2: ptInfo('L2', xL2, 0),
      L3: ptInfo('L3', xL3, 0),
      L4: ptInfo('L4', xTri, yTri),
      L5: ptInfo('L5', xTri, -yTri)
    };
  }

  function stepCR3BPRK4(state, mu, dt) {
    var m = clamp(Number(mu) || 0.1, 1e-5, 0.5);

    function deriv(x, y, vx, vy) {
      var g = cr3bpGradPotential(x, y, m);
      return [vx, vy, 2 * vy - g[0], -2 * vx - g[1]];
    }

    var k1 = deriv(state.x, state.y, state.vx, state.vy);
    var k2 = deriv(
      state.x + 0.5 * dt * k1[0],
      state.y + 0.5 * dt * k1[1],
      state.vx + 0.5 * dt * k1[2],
      state.vy + 0.5 * dt * k1[3]
    );
    var k3 = deriv(
      state.x + 0.5 * dt * k2[0],
      state.y + 0.5 * dt * k2[1],
      state.vx + 0.5 * dt * k2[2],
      state.vy + 0.5 * dt * k2[3]
    );
    var k4 = deriv(
      state.x + dt * k3[0],
      state.y + dt * k3[1],
      state.vx + dt * k3[2],
      state.vy + dt * k3[3]
    );

    var nx = state.x + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    var ny = state.y + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    var nvx = state.vx + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
    var nvy = state.vy + (dt / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);

    var out = {
      x: nx,
      y: ny,
      vx: nvx,
      vy: nvy,
      t: (Number(state.t) || 0) + dt
    };
    out.CJ = cr3bpJacobiConstant(out, m);
    return out;
  }

  // Transform synodic co-rotating state (x, y, vx, vy) at dimensionless rotation angle phi = t (omega = 1)
  // into barycentric inertial coordinates (X, Y, VX, VY), inertial energy E_iner, and angular momentum h_z,
  // satisfying the exact Jacobi-Tisserand identity: C_J === -2 * (E_iner - h_z).
  function cr3bpSynodicToInertial(state, mu, t) {
    var m = clamp(Number(mu) || 0.1, 1e-5, 0.5);
    var phi = t !== undefined ? Number(t) : (Number(state.t) || 0);
    var c = Math.cos(phi);
    var s = Math.sin(phi);
    var x = Number(state.x) || 0;
    var y = Number(state.y) || 0;
    var vx = Number(state.vx) || 0;
    var vy = Number(state.vy) || 0;

    var X = x * c - y * s;
    var Y = x * s + y * c;
    var ux = vx - y;
    var uy = vy + x;
    var VX = ux * c - uy * s;
    var VY = ux * s + uy * c;

    var x1 = -m;
    var x2 = 1 - m;
    var X1 = x1 * c, Y1 = x1 * s;
    var X2 = x2 * c, Y2 = x2 * s;

    var r1 = Math.max(1e-4, Math.hypot(x - x1, y));
    var r2 = Math.max(1e-4, Math.hypot(x - x2, y));
    var Einer = 0.5 * (VX * VX + VY * VY) - (1 - m) / r1 - m / r2;
    var hz = X * VY - Y * VX;

    return {
      t: phi,
      X: X,
      Y: Y,
      VX: VX,
      VY: VY,
      Einer: Einer,
      hz: hz,
      jacobiFromInertial: -2 * (Einer - hz),
      primary1: [X1, Y1],
      primary2: [X2, Y2]
    };
  }

  function cr3bpInertialToSynodicPos(X, Y, t) {
    var phi = Number(t) || 0;
    var c = Math.cos(phi);
    var s = Math.sin(phi);
    return [X * c + Y * s, -X * s + Y * c];
  }

  var API = {
    PI: PI,
    TAU: TAU,
    ROUTH_MU_CRIT: ROUTH_MU_CRIT,
    clamp: clamp,
    // M1
    classifyBinetConic: classifyBinetConic,
    integrateBinetOrbit: integrateBinetOrbit,
    // M2
    centralPotentialV: centralPotentialV,
    centralForceF: centralForceF,
    effectivePotential: effectivePotential,
    analyzeEffectivePotential: analyzeEffectivePotential,
    stepCentralForceVerlet: stepCentralForceVerlet,
    // M3
    maxBoundVirialScale: maxBoundVirialScale,
    simulateVirialAverage: simulateVirialAverage,
    // M4
    rutherfordScattering: rutherfordScattering,
    inverseSquarePotentialScattering: inverseSquarePotentialScattering,
    captureThreshold: captureThreshold,
    traceScatteringTrajectory: traceScatteringTrajectory,
    // M5
    solveKeplerEquation: solveKeplerEquation,
    twoBodyState: twoBodyState,
    // M6
    solveSphereCollision: solveSphereCollision,
    // M7
    raindropAccretionState: raindropAccretionState,
    // M8
    rocketMassFlowState: rocketMassFlowState,
    // M9
    cylinderDetachAngle: cylinderDetachAngle,
    stepCylinderSlide: stepCylinderSlide,
    // M10
    twoLinkKinematics: twoLinkKinematics,
    solveTwoLinkIK: solveTwoLinkIK,
    // M11
    foucaultState: foucaultState,
    // M12
    cr3bpEffectivePotential: cr3bpEffectivePotential,
    cr3bpGradPotential: cr3bpGradPotential,
    cr3bpJacobiConstant: cr3bpJacobiConstant,
    cr3bpIsHillForbidden: cr3bpIsHillForbidden,
    solveLagrangePoints: solveLagrangePoints,
    stepCR3BPRK4: stepCR3BPRK4,
    cr3bpSynodicToInertial: cr3bpSynodicToInertial,
    cr3bpInertialToSynodicPos: cr3bpInertialToSynodicPos
  };

  root.TMCh1Physics = API;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
