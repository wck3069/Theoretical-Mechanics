(function (root) {
  'use strict';

  var TAU = Math.PI * 2;
  var PI = Math.PI;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function wrapAnglePi(q) {
    var r = ((q + PI) % TAU + TAU) % TAU - PI;
    return r;
  }

  // ==================== 1. M45: Bead on Rotating Vertical Hoop (11-rotation-and-field) ====================
  // Hoop radius R, motor angular speed Omega around vertical axis, bead mass m, gravity g.
  // Generalized coordinate theta measured from downward vertical (theta = 0 at bottom, pi at top).
  // L = 1/2 m R^2 thetaDot^2 + 1/2 m Omega^2 R^2 sin^2(theta) + m g R cos(theta)
  // U_eff(theta) = -m g R cos(theta) - 1/2 m Omega^2 R^2 sin^2(theta)
  // Equation of motion: thetaDDot = (Omega^2 cos(theta) - g / R) sin(theta)
  // Jacobi integral (rotating-frame Hamiltonian): E_jacobi = 1/2 m R^2 thetaDot^2 + U_eff(theta) = const
  // Lab mechanical energy: E_mech = 1/2 m R^2 (thetaDot^2 + Omega^2 sin^2(theta)) - m g R cos(theta)
  function hoopCriticalOmega(R, g) {
    var rSafe = Math.max(1e-6, R === undefined ? 1.0 : Number(R));
    var gSafe = Math.max(0, g === undefined ? 9.81 : Number(g));
    return Math.sqrt(gSafe / rSafe);
  }

  function hoopEquilibria(params) {
    var p = params || {};
    var R = Math.max(1e-6, p.R === undefined ? 1.0 : Number(p.R));
    var Omega = Math.abs(p.Omega === undefined ? 0 : Number(p.Omega));
    var g = Math.max(0, p.g === undefined ? 9.81 : Number(p.g));
    var omegaC = hoopCriticalOmega(R, g);
    var supercritical = Omega > omegaC + 1e-12;
    var cosEq = supercritical ? clamp(g / (Omega * Omega * R), -1, 1) : 1;
    var thetaEq = supercritical ? Math.acos(cosEq) : 0;
    // Small-oscillation frequency around stable equilibrium:
    // - For Omega < Omega_c around theta=0: omega_small^2 = g/R - Omega^2
    // - For Omega > Omega_c around theta=+-thetaEq: omega_small^2 = Omega^2 sin^2(thetaEq) = Omega^2 - (g/(Omega R))^2
    var omegaSmall = 0;
    if (supercritical) {
      omegaSmall = Omega * Math.sin(thetaEq);
    } else if (Omega < omegaC) {
      omegaSmall = Math.sqrt(Math.max(0, g / R - Omega * Omega));
    }
    return {
      R: R,
      Omega: Omega,
      g: g,
      omegaC: omegaC,
      ratio: omegaC > 0 ? Omega / omegaC : 0,
      supercritical: supercritical,
      bottomStable: !supercritical,
      thetaEq: thetaEq,
      cosEq: cosEq,
      omegaSmall: omegaSmall
    };
  }

  function hoopUeff(theta, params) {
    var p = params || {};
    var m = p.m === undefined ? 1.0 : Number(p.m);
    var R = Math.max(1e-6, p.R === undefined ? 1.0 : Number(p.R));
    var Omega = p.Omega === undefined ? 0 : Number(p.Omega);
    var g = p.g === undefined ? 9.81 : Number(p.g);
    var s = Math.sin(theta);
    return -m * g * R * Math.cos(theta) - 0.5 * m * Omega * Omega * R * R * s * s;
  }

  function hoopObservables(state, params) {
    var p = params || {};
    var m = p.m === undefined ? 1.0 : Number(p.m);
    var R = Math.max(1e-6, p.R === undefined ? 1.0 : Number(p.R));
    var Omega = p.Omega === undefined ? 0 : Number(p.Omega);
    var g = p.g === undefined ? 9.81 : Number(p.g);
    var damping = p.damping === undefined ? 0 : Number(p.damping);

    var theta = state.theta;
    var omega = state.omega; // d(theta)/dt
    var s = Math.sin(theta);
    var c = Math.cos(theta);
    var Trel = 0.5 * m * R * R * omega * omega;
    var Trot = 0.5 * m * Omega * Omega * R * R * s * s;
    var Vgrav = -m * g * R * c;
    var Ueff = Vgrav - Trot;
    var jacobi = Trel + Ueff;
    var Emech = Trel + Trot + Vgrav;
    var pTheta = m * R * R * omega;
    var pPhi = m * Omega * R * R * s * s; // angular momentum around vertical drive shaft
    var motorPower = m * Omega * Omega * R * R * s * c * omega * 2; // d(E_mech)/dt when damping=0
    var alpha = (Omega * Omega * c - g / R) * s - damping * omega;
    return {
      theta: theta,
      omega: omega,
      alpha: alpha,
      Trel: Trel,
      Trot: Trot,
      Vgrav: Vgrav,
      Ueff: Ueff,
      jacobi: jacobi,
      Emech: Emech,
      pTheta: pTheta,
      pPhi: pPhi,
      motorPower: motorPower
    };
  }

  function hoopStepRK4(state, params, dt) {
    var p = params || {};
    var R = Math.max(1e-6, p.R === undefined ? 1.0 : Number(p.R));
    var Omega = p.Omega === undefined ? 0 : Number(p.Omega);
    var g = p.g === undefined ? 9.81 : Number(p.g);
    var damping = p.damping === undefined ? 0 : Number(p.damping);
    var om2 = Omega * Omega;
    var gOverR = g / R;

    function acc(th, w) {
      return (om2 * Math.cos(th) - gOverR) * Math.sin(th) - damping * w;
    }

    var th0 = state.theta;
    var w0 = state.omega;
    var phi0 = state.phi === undefined ? 0 : state.phi;

    var k1t = w0;
    var k1w = acc(th0, w0);

    var k2t = w0 + 0.5 * dt * k1w;
    var k2w = acc(th0 + 0.5 * dt * k1t, k2t);

    var k3t = w0 + 0.5 * dt * k2w;
    var k3w = acc(th0 + 0.5 * dt * k2t, k3t);

    var k4t = w0 + dt * k3w;
    var k4w = acc(th0 + dt * k3t, k4t);

    return {
      theta: th0 + (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t),
      omega: w0 + (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w),
      phi: (phi0 + Omega * dt) % TAU
    };
  }

  // ==================== 2. M46: Charged Particle in Magnetic & Gravity Field (64-cyclotron-field) ====================
  // Motion in (x, y) plane perpendicular to uniform magnetic field B = Bz * z_hat, with gravity g along -y:
  // m xDDot = q B vy
  // m yDDot = -q B vx - m g
  // Gauges for A(x, y):
  // - 'symmetric': A = (-B y / 2, B x / 2, 0)
  // - 'landauX'  : A = (-B y, 0, 0)
  // - 'landauY'  : A = (0, B x, 0)
  // Canonical momentum: p = m v + q A (gauge-dependent!)
  // Magnetic translation Noether invariants (gauge-invariant!):
  // Q_x = m vx - q B y   (strictly conserved even when g != 0!)
  // Q_y = m vy + q B x   (strictly conserved when g = 0; satisfies dQ_y/dt = -m g)
  // Guiding center (instantaneous):
  // For g = 0: x_c = Q_y / (q B) = x + m vy / (q B),  y_c = -Q_x / (q B) = y - m vx / (q B)
  // With gravity g along -y: steady E x B / F x B drift velocity is v_d = (F x B) / (q B^2) = ((-m g y_hat) x (B z_hat)) / (q B^2) = (-m g / (q B)) x_hat!
  // Let's verify: vx = v_d = -m g / (q B), vy = 0 => m yDDot = -q B (-m g / (q B)) - m g = +m g - m g = 0! Exact!
  function cyclotronVectorPotential(x, y, B, gauge) {
    var gMode = gauge || 'symmetric';
    if (gMode === 'landauX') {
      return { Ax: -B * y, Ay: 0 };
    }
    if (gMode === 'landauY') {
      return { Ax: 0, Ay: B * x };
    }
    return { Ax: -0.5 * B * y, Ay: 0.5 * B * x };
  }

  function cyclotronObservables(state, params) {
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var q = p.q === undefined ? 1.0 : Number(p.q);
    var B = p.B === undefined ? 1.2 : Number(p.B);
    var g = p.g === undefined ? 0.0 : Number(p.g);
    var gauge = p.gauge || 'symmetric';

    var x = state.x, y = state.y, vx = state.vx, vy = state.vy;
    var A = cyclotronVectorPotential(x, y, B, gauge);
    var px = m * vx + q * A.Ax;
    var py = m * vy + q * A.Ay;

    var qB = q * B;
    var Qx = m * vx - qB * y;
    var Qy = m * vy + qB * x;

    var vDriftX = Math.abs(qB) > 1e-12 ? (-m * g) / qB : 0;
    // Instantaneous guiding center subtracting drift velocity (vx - vDriftX, vy):
    // When vx = vDriftX + v_perp_x: x_c(t) = x + m vy / (qB), y_c = y - m (vx - vDriftX) / (qB) = (-Qx + m vDriftX) / (qB) = const!
    var xc = Math.abs(qB) > 1e-12 ? x + (m * vy) / qB : x;
    var yc = Math.abs(qB) > 1e-12 ? y - (m * (vx - vDriftX)) / qB : y;

    var omegaC = Math.abs(qB) / m;
    var vGyr = Math.hypot(vx - vDriftX, vy);
    var rLarmor = omegaC > 1e-12 ? vGyr / omegaC : 0;

    var Tkin = 0.5 * m * (vx * vx + vy * vy);
    var Vgrav = m * g * y;
    var Etotal = Tkin + Vgrav; // Hamiltonian H = |p - qA|^2 / (2m) + m g y = Tkin + Vgrav!

    return {
      x: x, y: y, vx: vx, vy: vy,
      Ax: A.Ax, Ay: A.Ay,
      px: px, py: py,
      Qx: Qx, Qy: Qy,
      xc: xc, yc: yc,
      vDriftX: vDriftX,
      omegaC: omegaC,
      rLarmor: rLarmor,
      Tkin: Tkin,
      Vgrav: Vgrav,
      Etotal: Etotal
    };
  }

  function cyclotronStepRK4(state, params, dt) {
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var q = p.q === undefined ? 1.0 : Number(p.q);
    var B = p.B === undefined ? 1.2 : Number(p.B);
    var g = p.g === undefined ? 0.0 : Number(p.g);
    var wc = (q * B) / m; // signed cyclotron rate

    function deriv(s) {
      return {
        dx: s.vx,
        dy: s.vy,
        dvx: wc * s.vy,
        dvy: -wc * s.vx - g
      };
    }

    var k1 = deriv(state);
    var k2 = deriv({
      x: state.x + 0.5 * dt * k1.dx,
      y: state.y + 0.5 * dt * k1.dy,
      vx: state.vx + 0.5 * dt * k1.dvx,
      vy: state.vy + 0.5 * dt * k1.dvy
    });
    var k3 = deriv({
      x: state.x + 0.5 * dt * k2.dx,
      y: state.y + 0.5 * dt * k2.dy,
      vx: state.vx + 0.5 * dt * k2.dvx,
      vy: state.vy + 0.5 * dt * k2.dvy
    });
    var k4 = deriv({
      x: state.x + dt * k3.dx,
      y: state.y + dt * k3.dy,
      vx: state.vx + dt * k3.dvx,
      vy: state.vy + dt * k3.dvy
    });

    return {
      x: state.x + (dt / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx),
      y: state.y + (dt / 6) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy),
      vx: state.vx + (dt / 6) * (k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx),
      vy: state.vy + (dt / 6) * (k1.dvy + 2 * k2.dvy + 2 * k3.dvy + k4.dvy)
    };
  }

  // ==================== 3. M47: Phase Space & Liouville Theorem (18-phase-space) ====================
  // Dimensionless pendulum: H(q, p) = 1/2 p^2 + omega0^2 (1 - cos q), default omega0 = 1 (separatrix H_c = 2 * omega0^2).
  function pendulumHamiltonian(q, p, omega0) {
    var w = omega0 === undefined ? 1.0 : Number(omega0);
    return 0.5 * p * p + w * w * (1 - Math.cos(q));
  }

  function pendulumStepRK4(q, p, dt, omega0, damping) {
    var w2 = Math.pow(omega0 === undefined ? 1.0 : Number(omega0), 2);
    var gam = damping === undefined ? 0.0 : Number(damping);

    function f(qq, pp) {
      return [pp, -w2 * Math.sin(qq) - gam * pp];
    }

    var k1 = f(q, p);
    var k2 = f(q + 0.5 * dt * k1[0], p + 0.5 * dt * k1[1]);
    var k3 = f(q + 0.5 * dt * k2[0], p + 0.5 * dt * k2[1]);
    var k4 = f(q + dt * k3[0], p + dt * k3[1]);

    return {
      q: q + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      p: p + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
    };
  }

  // Symplectic Störmer–Verlet / Leapfrog step with exact Strang exponential damping split.
  // Preserves phase-space Jacobian det = exp(-gamma * dt) exactly (det === 1 when damping = 0).
  function pendulumStepSymplectic(q, p, dt, omega0, damping) {
    var w2 = Math.pow(omega0 === undefined ? 1.0 : Number(omega0), 2);
    var gam = damping === undefined ? 0.0 : Number(damping);
    var halfDecay = gam !== 0 ? Math.exp(-0.5 * gam * dt) : 1.0;
    var p0 = p * halfDecay;
    var pHalf = p0 - 0.5 * dt * w2 * Math.sin(q);
    var qNext = q + dt * pHalf;
    var pNext = (pHalf - 0.5 * dt * w2 * Math.sin(qNext)) * halfDecay;
    return { q: qNext, p: pNext };
  }

  function subdivideLiouvilleCloud(pts, maxEdge, maxPts) {
    var n = pts ? pts.length : 0;
    var limit = Math.max(n, Math.round(maxPts || 1024));
    var threshSq = Math.pow(maxEdge || 0.035, 2);
    if (n < 3 || n >= limit) return pts;
    var out = [];
    var added = 0;
    var budget = limit - n;
    for (var i = 0; i < n; i++) {
      var a = pts[i];
      var b = pts[(i + 1) % n];
      out.push(a);
      if (added < budget) {
        var dq = b.q - a.q;
        var dp = b.p - a.p;
        if (dq * dq + dp * dp > threshSq) {
          out.push({ q: 0.5 * (a.q + b.q), p: 0.5 * (a.p + b.p) });
          added++;
        }
      }
    }
    return added > 0 ? out : pts;
  }

  function createLiouvilleCloudLoop(q0, p0, radius, numPts) {
    var n = Math.max(8, Math.round(numPts || 48));
    var r = Math.max(1e-4, radius === undefined ? 0.35 : Number(radius));
    var pts = [];
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU;
      pts.push({
        q: q0 + r * Math.cos(ang),
        p: p0 + r * Math.sin(ang)
      });
    }
    return pts;
  }

  function stepLiouvilleCloud(pts, dt, omega0, damping, opts) {
    var out = new Array(pts.length);
    for (var i = 0; i < pts.length; i++) {
      out[i] = pendulumStepSymplectic(pts[i].q, pts[i].p, dt, omega0, damping);
    }
    if (opts && opts.maxEdge) {
      return subdivideLiouvilleCloud(out, opts.maxEdge, opts.maxPts || 1024);
    }
    return out;
  }

  function polygonSignedArea(pts) {
    var n = pts ? pts.length : 0;
    if (n < 3) return 0;
    var sum = 0;
    for (var i = 0; i < n; i++) {
      var a = pts[i];
      var b = pts[(i + 1) % n];
      sum += a.q * b.p - b.q * a.p;
    }
    return 0.5 * sum;
  }

  function polygonAreaAbs(pts) {
    return Math.abs(polygonSignedArea(pts));
  }

  // ==================== 4. M48: Symplectic Integrator Comparison (65-symplectic-integrator) ====================
  // Supports system = 'harmonic' (H = 1/2 p^2 + 1/2 w^2 q^2) or 'pendulum' (H = 1/2 p^2 + w^2 (1 - cos q)).
  function integratorForce(q, system, omega0) {
    var w2 = Math.pow(omega0 === undefined ? 1.0 : Number(omega0), 2);
    if (system === 'pendulum') return -w2 * Math.sin(q);
    return -w2 * q;
  }

  function integratorForceGrad(q, system, omega0) {
    // dF/dq = -V''(q)
    var w2 = Math.pow(omega0 === undefined ? 1.0 : Number(omega0), 2);
    if (system === 'pendulum') return -w2 * Math.cos(q);
    return -w2;
  }

  function integratorEnergy(q, p, system, omega0) {
    var w = omega0 === undefined ? 1.0 : Number(omega0);
    if (system === 'pendulum') return pendulumHamiltonian(q, p, w);
    return 0.5 * p * p + 0.5 * w * w * q * q;
  }

  function stepExplicitEuler(q, p, h, system, omega0) {
    var f = integratorForce(q, system, omega0);
    return {
      q: q + h * p,
      p: p + h * f
    };
  }

  function stepSymplecticEuler(q, p, h, system, omega0) {
    var pNext = p + h * integratorForce(q, system, omega0);
    var qNext = q + h * pNext;
    return {
      q: qNext,
      p: pNext
    };
  }

  function stepStormerVerlet(q, p, h, system, omega0) {
    var pHalf = p + 0.5 * h * integratorForce(q, system, omega0);
    var qNext = q + h * pHalf;
    var pNext = pHalf + 0.5 * h * integratorForce(qNext, system, omega0);
    return {
      q: qNext,
      p: pNext
    };
  }

  function integratorJacobianDet(method, q, h, system, omega0) {
    // Exact one-step Jacobian determinant det(d(q_{n+1}, p_{n+1})/d(q_n, p_n)):
    // Explicit Euler: [[1, h], [h F'(q), 1]] => det = 1 - h^2 F'(q) (= 1 + h^2 w^2 for harmonic oscillator!)
    // Symplectic Euler: composition of two shear maps => det === 1 identically!
    // Stormer-Verlet: composition of three shear maps => det === 1 identically!
    if (method === 'explicit') {
      return 1 - h * h * integratorForceGrad(q, system, omega0);
    }
    return 1.0;
  }

  // ==================== 5. M49: Legendre Transform & Routh Reduction (22-legendre-routh) ====================
  // Scene 1: Legendre Transform L(q, qDot) <-> H(q, p)
  // Supports potentialType = 'harmonic' (V = 1/2 k q^2) or 'anharmonic' (V = 1/2 k q^2 + 1/4 alpha q^4) or 'pendulum' (V = k(1 - cos q))
  // Kinetic energy: T(qDot) = 1/2 m qDot^2 (or relativistic-like convex T = m c^2 (sqrt(1 + qDot^2/c^2) - 1) if desired; standard convex T = 1/2 m qDot^2 + beta/4 qDot^4)
  function legendrePotential(q, params) {
    var p = params || {};
    var k = p.k === undefined ? 1.0 : Number(p.k);
    var kind = p.kind || 'harmonic';
    if (kind === 'pendulum') return k * (1 - Math.cos(q));
    return 0.5 * k * q * q;
  }

  function legendreMetrics(q, qDot, params) {
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var beta = Math.max(0, p.quarticVel === undefined ? 0.0 : Number(p.quarticVel)); // optional quartic convexity term beta/4 qDot^4
    var V = legendrePotential(q, p);
    var T = 0.5 * m * qDot * qDot + 0.25 * beta * Math.pow(qDot, 4);
    var L = T - V;
    // Canonical momentum p = dL / d(qDot) = m qDot + beta qDot^3
    var pMom = m * qDot + beta * Math.pow(qDot, 3);
    // Hamiltonian H = p * qDot - L
    var H = pMom * qDot - L;
    // Tangent line in (v = qDot_var, z) at fixed q:
    // z_tan(v) = L(q, qDot) + pMom * (v - qDot) = pMom * v - H
    // At v = 0, vertical intercept is z_tan(0) = -H!
    var interceptAtZeroVel = -H;
    // Inverse Legendre recovery: L_recovered = pMom * qDot - H === L
    var Lrecovered = pMom * qDot - H;
    return {
      q: q,
      qDot: qDot,
      m: m,
      T: T,
      V: V,
      L: L,
      p: pMom,
      H: H,
      interceptZ: interceptAtZeroVel,
      dualityGap: Math.abs(L - Lrecovered)
    };
  }

  // Scene 2: Canonical Equations vs Euler-Lagrange Trajectory Equivalence
  function canonicalVsLagrangeCompare(params) {
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var k = p.k === undefined ? 1.0 : Number(p.k);
    var kind = p.kind || 'pendulum';
    var q0 = p.q0 === undefined ? 1.15 : Number(q0 = p.q0);
    var v0 = p.v0 === undefined ? 0.45 : Number(p.v0);
    var dt = p.dt === undefined ? 0.005 : Number(p.dt);
    var steps = Math.max(1, Math.round(p.steps === undefined ? 600 : Number(p.steps)));

    function force(qq) {
      return kind === 'pendulum' ? -k * Math.sin(qq) : -k * qq;
    }

    // State A: Euler-Lagrange (q, v = qDot)
    var qL = q0, vL = v0;
    // State B: Hamilton Canonical (q, pMom = m * v)
    var qH = q0, pH = m * v0;
    var maxDiffQ = 0, maxDiffV = 0;

    for (var i = 0; i < steps; i++) {
      // RK4 Euler-Lagrange: dq/dt = v, dv/dt = F(q)/m
      var a1 = vL, b1 = force(qL) / m;
      var a2 = vL + 0.5 * dt * b1, b2 = force(qL + 0.5 * dt * a1) / m;
      var a3 = vL + 0.5 * dt * b2, b3 = force(qL + 0.5 * dt * a2) / m;
      var a4 = vL + dt * b3, b4 = force(qL + dt * a3) / m;
      qL += (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      vL += (dt / 6) * (b1 + 2 * b2 + 2 * b3 + b4);

      // RK4 Hamilton: dq/dt = dH/dp = p/m, dp/dt = -dH/dq = F(q)
      var c1 = pH / m, d1 = force(qH);
      var c2 = (pH + 0.5 * dt * d1) / m, d2 = force(qH + 0.5 * dt * c1);
      var c3 = (pH + 0.5 * dt * d2) / m, d3 = force(qH + 0.5 * dt * c2);
      var c4 = (pH + dt * d3) / m, d4 = force(qH + dt * c3);
      qH += (dt / 6) * (c1 + 2 * c2 + 2 * c3 + c4);
      pH += (dt / 6) * (d1 + 2 * d2 + 2 * d3 + d4);

      maxDiffQ = Math.max(maxDiffQ, Math.abs(qL - qH));
      maxDiffV = Math.max(maxDiffV, Math.abs(vL - pH / m));
    }

    return {
      qL: qL, vL: vL,
      qH: qH, pH: pH,
      maxDiffQ: maxDiffQ,
      maxDiffV: maxDiffV
    };
  }

  // Scene 3: Routh Reduction for Cyclic Azimuthal Coordinate theta in Central Potential
  // L(r, rDot, thetaDot) = 1/2 m (rDot^2 + r^2 thetaDot^2) - V(r)
  // Cyclic momentum p_theta = Lz = m r^2 thetaDot = const
  // Routhian (standard convention R_routh = p_theta * thetaDot - L, or Lagrangian-form R_lag = L - p_theta * thetaDot = 1/2 m rDot^2 - V_eff(r)):
  // V_eff(r) = V(r) + Lz^2 / (2 m r^2)
  // Reduced radial equation: m rDDot = -dV_eff/dr = -V'(r) + Lz^2 / (m r^3)
  function routhVeff(r, params) {
    var p = params || {};
    var rSafe = Math.max(1e-4, r);
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var Lz = p.Lz === undefined ? 0.8 : Number(p.Lz);
    var mu = p.mu === undefined ? 1.0 : Number(p.mu); // Kepler strength or harmonic stiffness
    var pot = p.potential || 'kepler';
    var V = pot === 'harmonic' ? 0.5 * mu * rSafe * rSafe : -mu / rSafe;
    var Vcent = (Lz * Lz) / (2 * m * rSafe * rSafe);
    return {
      V: V,
      Vcent: Vcent,
      Veff: V + Vcent
    };
  }

  function routhRadialForce(r, params) {
    var p = params || {};
    var rSafe = Math.max(1e-4, r);
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var Lz = p.Lz === undefined ? 0.8 : Number(p.Lz);
    var mu = p.mu === undefined ? 1.0 : Number(p.mu);
    var pot = p.potential || 'kepler';
    var dVdr = pot === 'harmonic' ? mu * rSafe : mu / (rSafe * rSafe);
    return -dVdr + (Lz * Lz) / (m * rSafe * rSafe * rSafe);
  }

  function routhStepReducedRK4(state, params, dt) {
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var Lz = p.Lz === undefined ? 0.8 : Number(p.Lz);

    function deriv(r, vr) {
      var rSafe = Math.max(1e-4, r);
      return {
        dr: vr,
        dvr: routhRadialForce(rSafe, p) / m,
        dth: Lz / (m * rSafe * rSafe)
      };
    }

    var r0 = state.r, vr0 = state.vr, th0 = state.theta === undefined ? 0 : state.theta;
    var k1 = deriv(r0, vr0);
    var k2 = deriv(r0 + 0.5 * dt * k1.dr, vr0 + 0.5 * dt * k1.dvr);
    var k3 = deriv(r0 + 0.5 * dt * k2.dr, vr0 + 0.5 * dt * k2.dvr);
    var k4 = deriv(r0 + dt * k3.dr, vr0 + dt * k3.dvr);

    return {
      r: r0 + (dt / 6) * (k1.dr + 2 * k2.dr + 2 * k3.dr + k4.dr),
      vr: vr0 + (dt / 6) * (k1.dvr + 2 * k2.dvr + 2 * k3.dvr + k4.dvr),
      theta: th0 + (dt / 6) * (k1.dth + 2 * k2.dth + 2 * k3.dth + k4.dth)
    };
  }

  function routhStepFull2DRK4(state, params, dt) {
    // Full 4D planar Cartesian integration (x, y, vx, vy) to verify exact agreement with 1D Routh reduction!
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var mu = p.mu === undefined ? 1.0 : Number(p.mu);
    var pot = p.potential || 'kepler';

    function deriv(s) {
      var r = Math.max(1e-5, Math.hypot(s.x, s.y));
      var factor = pot === 'harmonic' ? -(mu / m) : -(mu / (m * r * r * r));
      return {
        dx: s.vx,
        dy: s.vy,
        dvx: factor * s.x,
        dvy: factor * s.y
      };
    }

    var k1 = deriv(state);
    var k2 = deriv({ x: state.x + 0.5 * dt * k1.dx, y: state.y + 0.5 * dt * k1.dy, vx: state.vx + 0.5 * dt * k1.dvx, vy: state.vy + 0.5 * dt * k1.dvy });
    var k3 = deriv({ x: state.x + 0.5 * dt * k2.dx, y: state.y + 0.5 * dt * k2.dy, vx: state.vx + 0.5 * dt * k2.dvx, vy: state.vy + 0.5 * dt * k2.dvy });
    var k4 = deriv({ x: state.x + dt * k3.dx, y: state.y + dt * k3.dy, vx: state.vx + dt * k3.dvx, vy: state.vy + dt * k3.dvy });

    return {
      x: state.x + (dt / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx),
      y: state.y + (dt / 6) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy),
      vx: state.vx + (dt / 6) * (k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx),
      vy: state.vy + (dt / 6) * (k1.dvy + 2 * k2.dvy + 2 * k3.dvy + k4.dvy)
    };
  }

  // ==================== 6. M50: Action-Angle Variables & Pendulum Separatrix (43-action-angle-separatrix) ====================
  // Pendulum H = 1/2 p^2 + (1 - cos q), critical energy E_c = 2.
  // Complete elliptic integrals K(k), E(k) of modulus k in [0, 1) via Arithmetic-Geometric Mean (AGM).
  function ellipKE(kInput) {
    var k = clamp(kInput, 0, 0.999999999999);
    var a = 1.0;
    var b = Math.sqrt(Math.max(0, 1 - k * k));
    var c = k;
    var sum = 0.0;
    var pow2 = 0.5; // 2^(n-1) for n=0 is 0.5
    for (var n = 0; n < 60; n++) {
      sum += pow2 * c * c;
      var an = 0.5 * (a + b);
      var bn = Math.sqrt(a * b);
      var cn = 0.5 * (a - b);
      a = an;
      b = bn;
      c = cn;
      pow2 *= 2.0;
      if (Math.abs(a - b) < 1e-15) break;
    }
    var K = PI / (2 * a);
    var E = K * (1 - sum);
    return { K: K, E: E };
  }

  function pendulumActionAngleMetrics(Einput) {
    var E = Math.max(1e-6, Number(Einput));
    if (Math.abs(E - 2.0) < 1e-9) {
      return {
        E: E,
        regime: 'separatrix',
        J: 8 / PI,
        JrotLimit: 4 / PI,
        T: Infinity,
        omegaFreq: 0,
        area2PiJ: 16
      };
    }
    if (E < 2.0) {
      var k = Math.sqrt(0.5 * E);
      var ke = ellipKE(k);
      var Jlib = (8 / PI) * (ke.E - (1 - k * k) * ke.K);
      var Tlib = 4 * ke.K;
      return {
        E: E,
        regime: 'libration',
        k: k,
        J: Jlib,
        T: Tlib,
        omegaFreq: TAU / Tlib,
        area2PiJ: TAU * Jlib,
        qMax: Math.acos(clamp(1 - E, -1, 1))
      };
    }
    // Rotation (E > 2): single branch (p > 0 or p < 0 over q in [-pi, pi], topology S^1)
    var s = Math.sqrt(2.0 / E);
    var keRot = ellipKE(s);
    var Jrot = (4 / (PI * s)) * keRot.E;
    var Trot = 2 * s * keRot.K;
    return {
      E: E,
      regime: 'rotation',
      s: s,
      J: Jrot,
      T: Trot,
      omegaFreq: TAU / Trot,
      area2PiJ: TAU * Jrot,
      qMax: PI
    };
  }

  function adiabaticOmegaSchedule(t, Tcycle, amp) {
    var Tc = Math.max(1e-3, Tcycle === undefined ? 200 : Number(Tcycle));
    var a = amp === undefined ? 0.5 : Number(amp);
    return 1 + a * (1 - Math.cos((TAU * t) / Tc));
  }

  function adiabaticOscillatorStepRK4(q, p, t, dt, omegaFn) {
    var wf = typeof omegaFn === 'function' ? omegaFn : function (tt) { return adiabaticOmegaSchedule(tt, 200, 0.5); };
    var w1 = wf(t);
    var a1 = p, b1 = -w1 * w1 * q;

    var w2 = wf(t + 0.5 * dt);
    var a2 = p + 0.5 * dt * b1, b2 = -w2 * w2 * (q + 0.5 * dt * a1);
    var a3 = p + 0.5 * dt * b2, b3 = -w2 * w2 * (q + 0.5 * dt * a2);

    var w4 = wf(t + dt);
    var a4 = p + dt * b3, b4 = -w4 * w4 * (q + dt * a3);

    var qNext = q + (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
    var pNext = p + (dt / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
    var wNow = w4;
    var Enow = 0.5 * (pNext * pNext + wNow * wNow * qNext * qNext);
    return {
      q: qNext,
      p: pNext,
      t: t + dt,
      omega: wNow,
      E: Enow,
      J: Enow / wNow
    };
  }

  // ==================== 7. M51: 4D Volume-Preserving Non-Symplectic Counterexample & Time-Dependent F2 (45-symplectic-vs-volume) ====================
  // Ordering z = (q1, p1, q2, p2)^T, standard symplectic matrix J = diag(J2, J2), J2 = [[0, 1], [-1, 0]].
  // M_symp = diag(s, 1/s, 1/s, s)  -> det = 1, M^T J M = J (residual = 0), conjugate plane areas (1, 1)
  // M_fake = diag(s, s, 1/s, 1/s)  -> det = 1, M^T J M != J, conjugate plane areas (s^2, s^-2)
  var J4 = [
    [0, 1, 0, 0],
    [-1, 0, 0, 0],
    [0, 0, 0, 1],
    [0, 0, -1, 0]
  ];

  function mat4Mul(A, B) {
    var out = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        var s = 0;
        for (var k = 0; k < 4; k++) s += A[i][k] * B[k][j];
        out[i][j] = s;
      }
    }
    return out;
  }

  function mat4Transpose(A) {
    var out = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) out[i][j] = A[j][i];
    }
    return out;
  }

  function symplecticResidualMat4(M) {
    var prod = mat4Mul(mat4Transpose(M), mat4Mul(J4, M));
    var sumSq = 0;
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        var d = prod[i][j] - J4[i][j];
        sumSq += d * d;
      }
    }
    return Math.sqrt(sumSq);
  }

  function diagMat4(d) {
    return [
      [d[0], 0, 0, 0],
      [0, d[1], 0, 0],
      [0, 0, d[2], 0],
      [0, 0, 0, d[3]]
    ];
  }

  function symplectic4DCompare(sInput) {
    var s = Math.max(0.1, Number(sInput === undefined ? 1.6 : sInput));
    var dSymp = [s, 1 / s, 1 / s, s];
    var dFake = [s, s, 1 / s, 1 / s];
    var Msymp = diagMat4(dSymp);
    var Mfake = diagMat4(dFake);
    var resSymp = symplecticResidualMat4(Msymp);
    var resFake = symplecticResidualMat4(Mfake);
    var closedFakeRes = Math.sqrt(2 * Math.pow(s * s - 1, 2) + 2 * Math.pow(1 / (s * s) - 1, 2));
    return {
      s: s,
      sympDiag: dSymp,
      fakeDiag: dFake,
      detSymp: dSymp[0] * dSymp[1] * dSymp[2] * dSymp[3],
      detFake: dFake[0] * dFake[1] * dFake[2] * dFake[3],
      resSymp: resSymp,
      resFake: resFake,
      closedFakeRes: closedFakeRes,
      areaSymp1: Math.abs(dSymp[0] * dSymp[1]),
      areaSymp2: Math.abs(dSymp[2] * dSymp[3]),
      areaFake1: Math.abs(dFake[0] * dFake[1]),
      areaFake2: Math.abs(dFake[2] * dFake[3]),
      volRatioSymp: Math.abs(dSymp[0] * dSymp[1] * dSymp[2] * dSymp[3]),
      volRatioFake: Math.abs(dFake[0] * dFake[1] * dFake[2] * dFake[3])
    };
  }

  // Mode B: Caldirola-Kanai Damped Oscillator & Time-Dependent Generating Function F2(q, P, t) = exp(lambda t) q P
  // H(q, p, t) = e^{-2 lambda t} p^2 / (2 m) + 1/2 m w0^2 e^{2 lambda t} q^2
  // Q = dF2/dP = e^{lambda t} q,   p = dF2/dq = e^{lambda t} P => P = e^{-lambda t} p
  // K(Q, P) = H + dF2/dt = P^2 / (2 m) + 1/2 m w0^2 Q^2 + lambda Q P (Autonomous!)
  // QDot = dK/dP = P / m + lambda Q,   PDot = -dK/dQ = -m w0^2 Q - lambda P
  // Underdamped frequency Omega = sqrt(w0^2 - lambda^2) for w0 > lambda.
  function caldirolaKanaiOmega(params) {
    var p = params || {};
    var w0 = p.w0 === undefined ? 1.6 : Number(p.w0);
    var lam = p.lambda === undefined ? 0.3 : Number(p.lambda);
    return Math.sqrt(Math.max(0, w0 * w0 - lam * lam));
  }

  function caldirolaKanaiEnergyK(Q, P, params) {
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var w0 = p.w0 === undefined ? 1.6 : Number(p.w0);
    var lam = p.lambda === undefined ? 0.3 : Number(p.lambda);
    return (P * P) / (2 * m) + 0.5 * m * w0 * w0 * Q * Q + lam * Q * P;
  }

  function caldirolaKanaiStepRK4(Q, P, params, dt) {
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var w0 = p.w0 === undefined ? 1.6 : Number(p.w0);
    var lam = p.lambda === undefined ? 0.3 : Number(p.lambda);

    function deriv(qq, pp) {
      return [pp / m + lam * qq, -m * w0 * w0 * qq - lam * pp];
    }

    var k1 = deriv(Q, P);
    var k2 = deriv(Q + 0.5 * dt * k1[0], P + 0.5 * dt * k1[1]);
    var k3 = deriv(Q + 0.5 * dt * k2[0], P + 0.5 * dt * k2[1]);
    var k4 = deriv(Q + dt * k3[0], P + dt * k3[1]);

    return {
      Q: Q + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      P: P + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
    };
  }

  function caldirolaKanaiAnalytic(t, params) {
    // Initial state q(0)=q0 (default 1), qDot(0)=0 => Q(0)=q0, P(0)=0
    var p = params || {};
    var m = Math.max(1e-6, p.m === undefined ? 1.0 : Number(p.m));
    var w0 = p.w0 === undefined ? 1.6 : Number(p.w0);
    var lam = p.lambda === undefined ? 0.3 : Number(p.lambda);
    var q0 = p.q0 === undefined ? 1.0 : Number(p.q0);
    var om = Math.max(1e-9, caldirolaKanaiOmega(p));
    var co = Math.cos(om * t);
    var si = Math.sin(om * t);
    var Q = q0 * (co + (lam / om) * si);
    var P = -q0 * ((m * w0 * w0) / om) * si;
    var expMinus = Math.exp(-lam * t);
    var expPlus = Math.exp(lam * t);
    return {
      t: t,
      Q: Q,
      P: P,
      q: expMinus * Q,
      p: expPlus * P,
      K: caldirolaKanaiEnergyK(Q, P, p)
    };
  }

  // ==================== 8. M52: Hamilton-Jacobi Equation, Wavefronts & Turning-Point Branches (47-hamilton-jacobi-turning) ====================
  // 1D Harmonic Oscillator: H = p^2 / 2 + 1/2 omega^2 q^2 = E (m = 1), turning points q = +-A, A = sqrt(2 E) / omega.
  // Phase angle theta = omega * (t + beta0), q(t) = A sin(theta), p(t) = sqrt(2 E) cos(theta).
  // Branch index k = round(theta / pi):
  //   k even (k = 2n)   -> + branch (p >= 0), sheet n
  //   k odd  (k = 2n+1) -> - branch (p <= 0), sheet n
  // Shape function B(u) = asin(u) + u * sqrt(1 - u^2) for u = q / A in [-1, 1].
  // W_+(q, E; n) = (E / omega) [ B(q/A) + 2 pi n ]
  // W_-(q, E; n) = (E / omega) [ -B(q/A) + (2n + 1) pi ]
  // Stitching continuity:
  //   At q = +A (B = +pi/2): W_+(+A; n) = (E/omega)(pi/2 + 2 pi n) === W_-(+A; n) = (E/omega)(-pi/2 + 2 pi n + pi)
  //   At q = -A (B = -pi/2): W_-(-A; n) = (E/omega)(pi/2 + 2 pi n + pi) === W_+(-A; n+1) = (E/omega)(-pi/2 + 2 pi (n+1))
  // Per-cycle action increment: Delta W = 2 pi E / omega.
  // Jacobi constant of motion: beta(t) = dW_pm / dE - t === beta0 across all turning-point branch switches!
  function hjAmplitude(E, omega) {
    var eSafe = Math.max(1e-8, Number(E));
    var omSafe = Math.max(1e-8, Number(omega));
    return Math.sqrt(2 * eSafe) / omSafe;
  }

  function hjBranchAtPhase(theta) {
    var k = Math.round(theta / PI);
    // Floor division for negative k as well: Math.floor(k / 2)
    var n = Math.floor(k / 2);
    var plus = ((k % 2) + 2) % 2 === 0;
    return { k: k, n: n, plus: plus };
  }

  function hjShapeB(uInput) {
    var u = clamp(uInput, -1, 1);
    return Math.asin(u) + u * Math.sqrt(Math.max(0, 1 - u * u));
  }

  function hjCharacteristicW(q, E, omega, plus, n) {
    var A = hjAmplitude(E, omega);
    var B = hjShapeB(q / A);
    if (plus) {
      return (E / omega) * (B + TAU * n);
    }
    return (E / omega) * (-B + (2 * n + 1) * PI);
  }

  function hjActionS(q, t, E, omega, plus, n) {
    return hjCharacteristicW(q, E, omega, plus, n) - E * t;
  }

  function hjBetaAtTime(t, E, omega, beta0) {
    var theta = omega * (t + beta0);
    var br = hjBranchAtPhase(theta);
    var u = clamp(Math.sin(theta), -1, 1);
    // Exact partial derivative dW_pm / dE at fixed q = A sin(theta):
    // Note: W_+ = (E/omega)[asin(q/A) + (q/A)sqrt(1-(q/A)^2) + 2 pi n], where A = sqrt(2E)/omega => d(q/A)/dE = -(q/A)/(2E)
    // Differentiating B(u) wrt u gives dB/du = 2 sqrt(1 - u^2)!
    // Thus dW_+/dE = (1/omega)[B(u) + 2 pi n] + (E/omega) * 2 sqrt(1-u^2) * (-u / (2E))
    //              = (1/omega)[asin(u) + u sqrt(1-u^2) + 2 pi n - u sqrt(1-u^2)]
    //              = (asin(u) + 2 pi n) / omega!
    var dWdE = br.plus
      ? (Math.asin(u) + TAU * br.n) / omega
      : (-Math.asin(u) + (2 * br.n + 1) * PI) / omega;
    return dWdE - t;
  }

  function hjStateAtTime(t, params) {
    var p = params || {};
    var E = Math.max(1e-6, p.E === undefined ? 1.2 : Number(p.E));
    var omega = Math.max(1e-6, p.omega === undefined ? 1.0 : Number(p.omega));
    var beta0 = p.beta0 === undefined ? 0.0 : Number(p.beta0);
    var A = hjAmplitude(E, omega);
    var theta = omega * (t + beta0);
    var br = hjBranchAtPhase(theta);
    var q = A * Math.sin(theta);
    var pMom = Math.sqrt(2 * E) * Math.cos(theta);
    var W = hjCharacteristicW(q, E, omega, br.plus, br.n);
    var S = W - E * t;
    var beta = hjBetaAtTime(t, E, omega, beta0);
    var deltaW = (TAU * E) / omega;
    return {
      t: t,
      E: E,
      omega: omega,
      beta0: beta0,
      A: A,
      theta: theta,
      q: q,
      p: pMom,
      V: 0.5 * omega * omega * q * q,
      plus: br.plus,
      n: br.n,
      k: br.k,
      W: W,
      S: S,
      beta: beta,
      deltaW: deltaW
    };
  }

  var api = {
    clamp: clamp,
    wrapAnglePi: wrapAnglePi,
    // M45
    hoopCriticalOmega: hoopCriticalOmega,
    hoopEquilibria: hoopEquilibria,
    hoopUeff: hoopUeff,
    hoopObservables: hoopObservables,
    hoopStepRK4: hoopStepRK4,
    // M46
    cyclotronVectorPotential: cyclotronVectorPotential,
    cyclotronObservables: cyclotronObservables,
    cyclotronStepRK4: cyclotronStepRK4,
    // M47
    pendulumHamiltonian: pendulumHamiltonian,
    pendulumStepRK4: pendulumStepRK4,
    pendulumStepSymplectic: pendulumStepSymplectic,
    subdivideLiouvilleCloud: subdivideLiouvilleCloud,
    createLiouvilleCloudLoop: createLiouvilleCloudLoop,
    stepLiouvilleCloud: stepLiouvilleCloud,
    polygonSignedArea: polygonSignedArea,
    polygonAreaAbs: polygonAreaAbs,
    // M48
    integratorForce: integratorForce,
    integratorForceGrad: integratorForceGrad,
    integratorEnergy: integratorEnergy,
    stepExplicitEuler: stepExplicitEuler,
    stepSymplecticEuler: stepSymplecticEuler,
    stepStormerVerlet: stepStormerVerlet,
    integratorJacobianDet: integratorJacobianDet,
    // M49
    legendrePotential: legendrePotential,
    legendreMetrics: legendreMetrics,
    canonicalVsLagrangeCompare: canonicalVsLagrangeCompare,
    routhVeff: routhVeff,
    routhRadialForce: routhRadialForce,
    routhStepReducedRK4: routhStepReducedRK4,
    routhStepFull2DRK4: routhStepFull2DRK4,
    // M50
    ellipKE: ellipKE,
    pendulumActionAngleMetrics: pendulumActionAngleMetrics,
    adiabaticOmegaSchedule: adiabaticOmegaSchedule,
    adiabaticOscillatorStepRK4: adiabaticOscillatorStepRK4,
    // M51
    symplecticResidualMat4: symplecticResidualMat4,
    symplectic4DCompare: symplectic4DCompare,
    caldirolaKanaiOmega: caldirolaKanaiOmega,
    caldirolaKanaiEnergyK: caldirolaKanaiEnergyK,
    caldirolaKanaiStepRK4: caldirolaKanaiStepRK4,
    caldirolaKanaiAnalytic: caldirolaKanaiAnalytic,
    // M52
    hjAmplitude: hjAmplitude,
    hjBranchAtPhase: hjBranchAtPhase,
    hjShapeB: hjShapeB,
    hjCharacteristicW: hjCharacteristicW,
    hjActionS: hjActionS,
    hjBetaAtTime: hjBetaAtTime,
    hjStateAtTime: hjStateAtTime
  };

  root.TMCh6Physics = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
