(function (root) {
  'use strict';

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // ==================== 1. Cycloid Tautochrone vs Circular Pendulum (M13) ====================
  function cycloidStateFromArc(s, a) {
    var maxS = 4 * a;
    var ratio = clamp(s / maxS, -1, 1);
    var halfAlpha = Math.asin(ratio); // [-pi/2, pi/2]
    var alpha = 2 * halfAlpha;        // [-pi, pi]
    return {
      alpha: alpha,
      x: a * (alpha + Math.sin(alpha)),
      y: a * (1 - Math.cos(alpha))
    };
  }

  function cycloidDescentTime(a, g) {
    // Drop time from any release point s0 to lowest point y=0 is T_desc = pi * sqrt(a / g) (1/4 of full period)
    return Math.PI * Math.sqrt(a / g);
  }

  function cycloidFullPeriod(a, g) {
    // Full harmonic oscillation period for s'' + (g / 4a) s = 0 is T = 2*pi / omega = 4 * pi * sqrt(a / g)
    return 4 * Math.PI * Math.sqrt(a / g);
  }

  // Backward-compatible alias (returns descent time to bottom T_desc = pi*sqrt(a/g))
  var cycloidTautochronePeriod = cycloidDescentTime;

  function cycloidAnalyticArc(s0, t, a, g) {
    var omega = Math.sqrt(g / (4 * a));
    return {
      s: s0 * Math.cos(omega * t),
      v: -s0 * omega * Math.sin(omega * t),
      omega: omega
    };
  }

  function circlePendulumStepRK4(theta, omegaTheta, dt, R, g) {
    var k = g / R;
    function acc(th) { return -k * Math.sin(th); }
    var k1t = omegaTheta, k1w = acc(theta);
    var k2t = omegaTheta + 0.5 * dt * k1w, k2w = acc(theta + 0.5 * dt * k1t);
    var k3t = omegaTheta + 0.5 * dt * k2w, k3w = acc(theta + 0.5 * dt * k2t);
    var k4t = omegaTheta + dt * k3w, k4w = acc(theta + dt * k3t);
    return {
      theta: theta + (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t),
      omega: omegaTheta + (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w)
    };
  }

  function circleDropTimeNumeric(theta0, R, g, steps) {
    var n = steps || 4000;
    var th = Math.abs(theta0);
    if (th < 1e-9) return 0.5 * Math.PI * Math.sqrt(R / g);
    var w = 0, t = 0, dt = (0.5 * Math.PI * Math.sqrt(R / g)) / (n * 0.4);
    for (var i = 0; i < n * 2; i++) {
      var prevTh = th;
      var next = circlePendulumStepRK4(th, w, dt, R, g);
      if (next.theta <= 0) {
        var frac = prevTh / (prevTh - next.theta);
        return t + frac * dt;
      }
      th = next.theta;
      w = next.omega;
      t += dt;
    }
    return t;
  }

  // ==================== 2. Fermat Principle & Snell's Law (M14) ====================
  function fermatOpticalTime(x, sx, sy, tx, ty, yI, n1, n2) {
    var d1 = Math.hypot(x - sx, yI - sy);
    var d2 = Math.hypot(tx - x, ty - yI);
    return n1 * d1 + n2 * d2;
  }

  function fermatDerivative(x, sx, sy, tx, ty, yI, n1, n2) {
    var d1 = Math.hypot(x - sx, yI - sy);
    var d2 = Math.hypot(tx - x, ty - yI);
    var s1 = d1 > 1e-12 ? (x - sx) / d1 : 0;
    var s2 = d2 > 1e-12 ? (tx - x) / d2 : 0;
    return n1 * s1 - n2 * s2;
  }

  function solveSnellCrossing(sx, sy, tx, ty, yI, n1, n2) {
    var lo = Math.min(sx, tx), hi = Math.max(sx, tx);
    if (Math.abs(hi - lo) < 1e-12) {
      var d1z = Math.abs(yI - sy), d2z = Math.abs(ty - yI);
      return {
        x: lo, d1: d1z, d2: d2z, t1: n1 * d1z, t2: n2 * d2z,
        totalTime: n1 * d1z + n2 * d2z, sin1: 0, sin2: 0,
        theta1: 0, theta2: 0, snellResidual: 0
      };
    }
    for (var it = 0; it < 90; it++) {
      var mid = 0.5 * (lo + hi);
      var df = fermatDerivative(mid, sx, sy, tx, ty, yI, n1, n2);
      if (df < 0) lo = mid; else hi = mid;
    }
    var xStar = 0.5 * (lo + hi);
    var d1 = Math.hypot(xStar - sx, yI - sy);
    var d2 = Math.hypot(tx - xStar, ty - yI);
    var sin1 = d1 > 1e-12 ? Math.abs(xStar - sx) / d1 : 0;
    var sin2 = d2 > 1e-12 ? Math.abs(tx - xStar) / d2 : 0;
    return {
      x: xStar,
      d1: d1,
      d2: d2,
      t1: n1 * d1,
      t2: n2 * d2,
      totalTime: n1 * d1 + n2 * d2,
      sin1: sin1,
      sin2: sin2,
      theta1: Math.asin(clamp(sin1, 0, 1)),
      theta2: Math.asin(clamp(sin2, 0, 1)),
      snellResidual: n1 * sin1 - n2 * sin2
    };
  }

  function fermatPhotonPosition(phase, sx, sy, tx, ty, xCross, yI, n1, n2) {
    var d1 = Math.hypot(xCross - sx, yI - sy);
    var d2 = Math.hypot(tx - xCross, ty - yI);
    var t1 = n1 * d1, t2 = n2 * d2, total = t1 + t2;
    if (total < 1e-12) return { x: sx, y: sy, medium: 1 };
    var tau = clamp(phase, 0, 1) * total;
    if (tau <= t1 && t1 > 1e-12) {
      var f1 = tau / t1;
      return { x: sx + (xCross - sx) * f1, y: sy + (yI - sy) * f1, medium: 1 };
    }
    var f2 = t2 > 1e-12 ? (tau - t1) / t2 : 1;
    return { x: xCross + (tx - xCross) * f2, y: yI + (ty - yI) * f2, medium: 2 };
  }

  function criticalAngleRad(n1, n2) {
    if (n1 <= n2 || n1 <= 0) return null;
    return Math.asin(clamp(n2 / n1, 0, 1));
  }

  // ==================== 3. Shortest Path / Geodesic Functional (M15) ====================
  function shortestEta(u, coeffs) {
    return (coeffs[0] || 0) * Math.sin(Math.PI * u) +
           (coeffs[1] || 0) * Math.sin(2 * Math.PI * u) +
           (coeffs[2] || 0) * Math.sin(3 * Math.PI * u);
  }

  function shortestEtaPrime(u, coeffs) {
    return (coeffs[0] || 0) * Math.PI * Math.cos(Math.PI * u) +
           (coeffs[1] || 0) * 2 * Math.PI * Math.cos(2 * Math.PI * u) +
           (coeffs[2] || 0) * 3 * Math.PI * Math.cos(3 * Math.PI * u);
  }

  function shortestArcLength(L0, eps, coeffs, N) {
    var n = N || 400;
    if (n % 2 !== 0) n += 1;
    var h = 1 / n;
    function integrand(u) {
      var ep = eps * shortestEtaPrime(u, coeffs);
      return Math.sqrt(L0 * L0 + ep * ep);
    }
    var sum = integrand(0) + integrand(1);
    for (var i = 1; i < n; i++) {
      sum += (i % 2 === 1 ? 4 : 2) * integrand(i * h);
    }
    return sum * h / 3;
  }

  function shortestFirstVariationSlope(L0, eps, coeffs, N) {
    var n = N || 400;
    if (n % 2 !== 0) n += 1;
    var h = 1 / n;
    function integrand(u) {
      var etp = shortestEtaPrime(u, coeffs);
      var denom = Math.sqrt(L0 * L0 + eps * eps * etp * etp);
      return denom > 1e-12 ? (eps * etp * etp) / denom : 0;
    }
    var sum = integrand(0) + integrand(1);
    for (var i = 1; i < n; i++) {
      sum += (i % 2 === 1 ? 4 : 2) * integrand(i * h);
    }
    return sum * h / 3;
  }

  function shortestSecondVariationAtZero(L0, coeffs) {
    var c1 = coeffs[0] || 0, c2 = coeffs[1] || 0, c3 = coeffs[2] || 0;
    return (Math.PI * Math.PI / (2 * Math.max(L0, 1e-9))) * (c1 * c1 + 4 * c2 * c2 + 9 * c3 * c3);
  }

  // Variational gradient-flow relaxation step for mode amplitudes [a1, a2, a3] = eps * [c1, c2, c3]
  function shortestGradientStep(L0, modes, dt, rate) {
    var r = rate || 1.6;
    var n = 120, h = 1 / n;
    var grad = [0, 0, 0];
    for (var i = 0; i <= n; i++) {
      var u = i * h;
      var w = (i === 0 || i === n) ? 0.5 : 1;
      var yp = shortestEtaPrime(u, modes);
      var denom = Math.sqrt(L0 * L0 + yp * yp);
      var factor = denom > 1e-12 ? (yp / denom) * w * h : 0;
      grad[0] += factor * Math.PI * Math.cos(Math.PI * u);
      grad[1] += factor * 2 * Math.PI * Math.cos(2 * Math.PI * u);
      grad[2] += factor * 3 * Math.PI * Math.cos(3 * Math.PI * u);
    }
    // Stable semi-implicit decay matching exact modal stiffness n^2 * pi^2 / (2 L0)
    return [
      modes[0] - Math.min(0.65, r * dt) * grad[0],
      modes[1] - Math.min(0.65, r * dt) * grad[1] * 0.45,
      modes[2] - Math.min(0.65, r * dt) * grad[2] * 0.25
    ];
  }

  // ==================== 4. Catenary & Minimum Potential Energy (M16) ====================
  function solveCatenaryA(L, s) {
    var lo = 1e-3, hi = 1e4;
    for (var i = 0; i < 200; i++) {
      var a = 0.5 * (lo + hi);
      var f = a * Math.cosh(L / (2 * a)) - a - s;
      if (f > 0) lo = a; else hi = a;
    }
    return 0.5 * (lo + hi);
  }

  function catenarySummary(L, s) {
    var a = solveCatenaryA(L, s);
    var ropeLen = 2 * a * Math.sinh(L / (2 * a));
    var T0 = a;
    var Tmax = a + s;
    var slopeEnd = Math.sinh(L / (2 * a));
    var angEnd = Math.atan(slopeEnd);

    function parArcLen(cp) {
      var u = cp * L;
      if (u < 1e-9) return L;
      return (L * 0.5) * (Math.sqrt(1 + u * u) + Math.asinh(u) / u);
    }
    var plo = 0, phi = 50;
    for (var b = 0; b < 70; b++) {
      var cm = 0.5 * (plo + phi);
      if (parArcLen(cm) < ropeLen) plo = cm; else phi = cm;
    }
    var cp = 0.5 * (plo + phi);
    var sagPar = cp * L * L * 0.25;

    // Centroid depths below anchor line (larger depth = lower gravitational potential!)
    var Ic = 0, Ip = 0, Dc = 0, Dp = 0, Nint = 240, dx = L / Nint;
    for (var i = 0; i < Nint; i++) {
      var xr = -L * 0.5 + (i + 0.5) * dx;
      var ds1 = Math.cosh(xr / a) * dx;
      var depCat = a * (Math.cosh(L / (2 * a)) - Math.cosh(xr / a));
      Dc += depCat * ds1; Ic += ds1;
      var ds2 = Math.sqrt(1 + 4 * cp * cp * xr * xr) * dx;
      var depPar = cp * (L * L * 0.25 - xr * xr);
      Dp += depPar * ds2; Ip += ds2;
    }
    var avgDepCat = Dc / Ic;
    var avgDepPar = Dp / Ip;
    var dH = Math.max(0, avgDepCat - avgDepPar);
    return {
      a: a,
      ropeLen: ropeLen,
      T0: T0,
      Tmax: Tmax,
      angEnd: angEnd,
      cp: cp,
      sagPar: sagPar,
      avgDepCat: avgDepCat,
      avgDepPar: avgDepPar,
      dH: dH,
      dV: ropeLen * dH
    };
  }

  // ==================== 5. Second Variation & Conjugate Points (M17) ====================
  function secondVarLambdas(tau) {
    var x = 1 / (tau * tau);
    return [x - 1, 4 * x - 1, 9 * x - 1];
  }

  function secondVarMorseIndex(tau) {
    var ls = secondVarLambdas(tau), n = 0;
    for (var i = 0; i < ls.length; i++) {
      if (ls[i] < -1e-12) n++;
    }
    return n;
  }

  function secondVarEtaAt(u, A, derivative, T) {
    var val = 0;
    for (var n = 1; n <= 3; n++) {
      var k = n * Math.PI / T;
      val += (A[n - 1] || 0) * (derivative ? k * Math.cos(k * T * u) : Math.sin(k * T * u));
    }
    return val;
  }

  function secondVarCoeff(tau, A, mass, omega) {
    var m = mass === undefined ? 1 : mass;
    var w = omega === undefined ? Math.PI : omega;
    var T = tau * Math.PI / w;
    var ls = secondVarLambdas(tau), sum = 0;
    for (var i = 0; i < 3; i++) {
      sum += (A[i] || 0) * (A[i] || 0) * ls[i];
    }
    return m * T * w * w * sum * 0.25;
  }

  function secondVarSimpsonAction(tau, A, N, omega, mass) {
    var m = mass === undefined ? 1 : mass;
    var w = omega === undefined ? Math.PI : omega;
    var T = tau * Math.PI / w;
    var h = T / N;
    function f(u) {
      var eta = secondVarEtaAt(u, A, false, T);
      var dot = secondVarEtaAt(u, A, true, T);
      return m * 0.5 * (dot * dot - w * w * eta * eta);
    }
    var sum = f(0) + f(1);
    for (var i = 1; i < N; i++) {
      sum += (i % 2 ? 4 : 2) * f(i / N);
    }
    return sum * h / 3;
  }

  function jacobiRK4Step(y, v, h, omega) {
    var w2 = omega * omega;
    var k1y = v, k1v = -w2 * y;
    var k2y = v + 0.5 * h * k1v, k2v = -w2 * (y + 0.5 * h * k1y);
    var k3y = v + 0.5 * h * k2v, k3v = -w2 * (y + 0.5 * h * k2y);
    var k4y = v + h * k3v, k4v = -w2 * (y + h * k3y);
    return [
      y + h * (k1y + 2 * k2y + 2 * k3y + k4y) / 6,
      v + h * (k1v + 2 * k2v + 2 * k3v + k4v) / 6
    ];
  }

  // ==================== 6. Natural Boundary & Transversality (M18) ====================
  function zermeloTargetVal(target, x) {
    if (target === 'line') return 3.5 - 0.6 * x;
    if (target === 'parabola') return 0.95 + 0.35 * (x - 2.3) * (x - 2.3);
    return x;
  }

  function zermeloTargetSlope(target, x) {
    if (target === 'line') return -0.6;
    if (target === 'parabola') return 0.70 * (x - 2.3);
    return Infinity;
  }

  function zermeloEndpoint(target, param) {
    return target === 'vertical' ? { x: 3.0, y: param } : { x: param, y: zermeloTargetVal(target, param) };
  }

  function zermeloEval(target, param, alpha) {
    var pt = zermeloEndpoint(target, param);
    var k = pt.y / pt.x;
    var h = Math.hypot(1, k);
    var L = h + alpha * k;
    var dLdk = k / h + alpha;
    var J = pt.x * L;
    var g1 = zermeloTargetSlope(target, pt.x);
    var R = target === 'vertical' ? dLdk : L + (g1 - k) * dLdk;
    var dot = target === 'vertical' ? k : 1 + k * g1;
    var angle = target === 'vertical'
      ? Math.acos(clamp(Math.abs(k) / h, 0, 1))
      : Math.acos(clamp(Math.abs(1 + k * g1) / (h * Math.hypot(1, g1)), 0, 1));
    return { x1: pt.x, y1: pt.y, k: k, L: L, dLdk: dLdk, J: J, g1: g1, R: R, dot: dot, angle: angle };
  }

  function zermeloSolveOptimal(target, alpha) {
    if (target === 'vertical') {
      return -3.0 * alpha / Math.sqrt(Math.max(1e-12, 1 - alpha * alpha));
    }
    var lo = 0.5, hi = 4.0, best = lo, bestJ = Infinity;
    for (var i = 0; i <= 70; i++) {
      var x = lo + (hi - lo) * i / 70;
      var v = zermeloEval(target, x, alpha).J;
      if (v < bestJ) { bestJ = v; best = x; }
    }
    var a = Math.max(lo, best - 0.14), b = Math.min(hi, best + 0.14);
    var fa = zermeloEval(target, a, alpha).R;
    for (var it = 0; it < 64; it++) {
      var m = 0.5 * (a + b);
      var fm = zermeloEval(target, m, alpha).R;
      if (fa * fm <= 0) b = m; else { a = m; fa = fm; }
    }
    return 0.5 * (a + b);
  }

  // ==================== 7. GRIN Ray Bending & Mirage (M19) ====================
  function grinRefractiveIndex(mode, y, alpha, y0) {
    if (mode === 'sech') return 1 / Math.cosh(alpha * y);
    if (mode === 'parabolic') return Math.max(0.12, 1 - 0.5 * alpha * alpha * y * y);
    return y0 / Math.max(y, 1e-4);
  }

  function grinDndy(mode, y, alpha, y0) {
    if (mode === 'sech') {
      var c = Math.cosh(alpha * y);
      return -alpha * Math.sinh(alpha * y) / (c * c);
    }
    if (mode === 'parabolic') return -alpha * alpha * y;
    var yc = Math.max(y, 1e-4);
    return -y0 / (yc * yc);
  }

  function grinTraceRay(mode, thetaDeg, alpha, xMax, y0, steps) {
    var rad = thetaDeg * Math.PI / 180;
    var nSteps = steps || 360;
    if (mode === 'mirage') {
      var y0v = y0 || 0.5;
      var s0 = y0v / Math.max(1e-4, Math.cos(rad)); // exact radius R of circular arc
      var fullArc = s0 * (Math.PI * 0.5 + rad);
      var ds = fullArc / nSteps;
      var x = 0, y = y0v, th = rad;
      var pts = [{ x: x, y: y, th: th }];
      var C0 = grinRefractiveIndex('mirage', y, alpha, y0v) * Math.cos(th);
      var maxDrift = 0;
      for (var i = 0; i < nSteps; i++) {
        function rhsM(yy, tt) {
          var nv = grinRefractiveIndex('mirage', yy, alpha, y0v);
          var dnv = grinDndy('mirage', yy, alpha, y0v);
          return [Math.cos(tt), Math.sin(tt), (dnv / nv) * Math.cos(tt)];
        }
        var k1 = rhsM(y, th);
        var k2 = rhsM(y + 0.5 * ds * k1[1], th + 0.5 * ds * k1[2]);
        var k3 = rhsM(y + 0.5 * ds * k2[1], th + 0.5 * ds * k2[2]);
        var k4 = rhsM(y + ds * k3[1], th + ds * k3[2]);
        var nx = x + (ds / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
        var ny = y + (ds / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
        var nth = th + (ds / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
        if (ny <= 0.015) {
          // One sub-step to land cleanly right above y=0.015 while preserving RK4 circle accuracy
          var frac = Math.max(0, Math.min(1, (y - 0.015) / Math.max(1e-9, y - ny)));
          var dSub = ds * frac;
          if (dSub > 1e-7) {
            var s1 = rhsM(y, th);
            var s2 = rhsM(y + 0.5 * dSub * s1[1], th + 0.5 * dSub * s1[2]);
            var s3 = rhsM(y + 0.5 * dSub * s2[1], th + 0.5 * dSub * s2[2]);
            var s4 = rhsM(y + dSub * s3[1], th + dSub * s3[2]);
            x += (dSub / 6) * (s1[0] + 2 * s2[0] + 2 * s3[0] + s4[0]);
            y += (dSub / 6) * (s1[1] + 2 * s2[1] + 2 * s3[1] + s4[1]);
            th += (dSub / 6) * (s1[2] + 2 * s2[2] + 2 * s3[2] + s4[2]);
            pts.push({ x: x, y: y, th: th });
          }
          break;
        }
        x = nx; y = ny; th = nth;
        var drift = Math.abs(grinRefractiveIndex('mirage', y, alpha, y0v) * Math.cos(th) - C0);
        if (drift > maxDrift) maxDrift = drift;
        pts.push({ x: x, y: y, th: th });
      }
      return { pts: pts, C: C0, maxDrift: maxDrift };
    }

    // Fiber modes (sech / parabolic): y'' = (1 + y'^2) * (dn/dy) / n
    var h = xMax / nSteps;
    var yf = 0, pf = Math.tan(rad);
    var C = grinRefractiveIndex(mode, 0, alpha, 1) / Math.hypot(1, pf);
    var ptsF = [{ x: 0, y: yf, p: pf }];
    var driftF = 0, firstFocus = null;
    for (var j = 0; j < nSteps; j++) {
      var prevY = yf, prevX = j * h;
      function accF(yy, pp) {
        var nv = grinRefractiveIndex(mode, yy, alpha, 1);
        var dnv = grinDndy(mode, yy, alpha, 1);
        return (1 + pp * pp) * dnv / nv;
      }
      var f1y = pf, f1p = accF(yf, pf);
      var f2y = pf + 0.5 * h * f1p, f2p = accF(yf + 0.5 * h * f1y, f2y);
      var f3y = pf + 0.5 * h * f2p, f3p = accF(yf + 0.5 * h * f2y, f3y);
      var f4y = pf + h * f3p, f4p = accF(yf + h * f3y, f4y);
      yf += (h / 6) * (f1y + 2 * f2y + 2 * f3y + f4y);
      pf += (h / 6) * (f1p + 2 * f2p + 2 * f3p + f4p);
      var xn = (j + 1) * h;
      if (firstFocus === null && j > 2 && ((prevY > 0 && yf <= 0) || (prevY < 0 && yf >= 0))) {
        firstFocus = prevX + h * Math.abs(prevY) / (Math.abs(prevY) + Math.abs(yf));
      }
      var d = Math.abs(grinRefractiveIndex(mode, yf, alpha, 1) / Math.hypot(1, pf) - C);
      if (d > driftF) driftF = d;
      ptsF.push({ x: xn, y: yf, p: pf });
    }
    return { pts: ptsF, C: C, maxDrift: driftF, firstFocus: firstFocus };
  }

  function computeOpticalPathCumulative(pts, nFn) {
    var opl = [0];
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i].x - pts[i - 1].x;
      var dy = pts[i].y - pts[i - 1].y;
      var ds = Math.hypot(dx, dy);
      var yMid = 0.5 * (pts[i].y + pts[i - 1].y);
      var nMid = Math.max(1e-6, nFn(yMid));
      opl.push(opl[i - 1] + nMid * ds);
    }
    return opl;
  }

  function sampleRayAtOPL(pts, opl, targetOpl) {
    var total = opl[opl.length - 1];
    if (targetOpl <= 0 || pts.length <= 1) return pts[0];
    if (targetOpl >= total) return pts[pts.length - 1];
    var lo = 0, hi = opl.length - 1;
    while (lo + 1 < hi) {
      var mid = (lo + hi) >> 1;
      if (opl[mid] <= targetOpl) lo = mid; else hi = mid;
    }
    var seg = opl[hi] - opl[lo];
    var f = seg > 1e-12 ? (targetOpl - opl[lo]) / seg : 0;
    return {
      x: pts[lo].x + (pts[hi].x - pts[lo].x) * f,
      y: pts[lo].y + (pts[hi].y - pts[lo].y) * f
    };
  }

  root.TMCh2Physics = {
    clamp: clamp,
    // M13
    cycloidStateFromArc: cycloidStateFromArc,
    cycloidDescentTime: cycloidDescentTime,
    cycloidFullPeriod: cycloidFullPeriod,
    cycloidTautochronePeriod: cycloidTautochronePeriod,
    cycloidAnalyticArc: cycloidAnalyticArc,
    circlePendulumStepRK4: circlePendulumStepRK4,
    circleDropTimeNumeric: circleDropTimeNumeric,
    // M14
    fermatOpticalTime: fermatOpticalTime,
    fermatDerivative: fermatDerivative,
    solveSnellCrossing: solveSnellCrossing,
    fermatPhotonPosition: fermatPhotonPosition,
    criticalAngleRad: criticalAngleRad,
    // M15
    shortestEta: shortestEta,
    shortestEtaPrime: shortestEtaPrime,
    shortestArcLength: shortestArcLength,
    shortestFirstVariationSlope: shortestFirstVariationSlope,
    shortestSecondVariationAtZero: shortestSecondVariationAtZero,
    shortestGradientStep: shortestGradientStep,
    // M16
    solveCatenaryA: solveCatenaryA,
    catenarySummary: catenarySummary,
    // M17
    secondVarLambdas: secondVarLambdas,
    secondVarMorseIndex: secondVarMorseIndex,
    secondVarEtaAt: secondVarEtaAt,
    secondVarCoeff: secondVarCoeff,
    secondVarSimpsonAction: secondVarSimpsonAction,
    jacobiRK4Step: jacobiRK4Step,
    // M18
    zermeloTargetVal: zermeloTargetVal,
    zermeloTargetSlope: zermeloTargetSlope,
    zermeloEndpoint: zermeloEndpoint,
    zermeloEval: zermeloEval,
    zermeloSolveOptimal: zermeloSolveOptimal,
    // M19
    grinRefractiveIndex: grinRefractiveIndex,
    grinDndy: grinDndy,
    grinTraceRay: grinTraceRay,
    computeOpticalPathCumulative: computeOpticalPathCumulative,
    sampleRayAtOPL: sampleRayAtOPL
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
