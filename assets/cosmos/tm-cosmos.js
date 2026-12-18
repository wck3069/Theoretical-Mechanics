/* ==========================================================================
 * tm-cosmos.js —— 理论力学教学站 · 深空天文台星空背景引擎 (v1.1.0)
 * --------------------------------------------------------------------------
 * 接口契约(与 tm-cosmos.css 头部一致,其他页面按此接入):
 *   <link rel="stylesheet" href="…/assets/cosmos/tm-cosmos.css">
 *   <script defer src="…/assets/cosmos/tm-cosmos.js"></script>
 *   <body data-cosmos="page" data-cosmos-accent="#RRGGBB"(可选,默认金色)
 *         data-cosmos-nebula="pillars|crab|xdf|omega|andromeda"(可选)>
 *
 * 行为:
 *   - 脚本一执行即同步给 <html> 加 .cosmos-ready:无 JS 时 .cosmos-reveal
 *     不被隐藏,正文完整可见;JS 就绪后才启用入场动画。
 *   - body 缺少 data-cosmos="page" 时立即干净退出,不产生任何副作用。
 *   - 注入元素(均 position:fixed / pointer-events:none,追加到 body 末尾):
 *       画布 far  (z-index:-1):~240 远景星(0.5–1.1px),慢正弦微闪烁 + 缓慢漂移
 *       画布 near (z-index:-1):~90 近景星(1.2–2.4px),闪烁 + 视差 + 流星
 *       <img class="cosmos-nebula">:星云照片,径向遮罩,位于画布之下(z-index -2)
 *   - prefers-reduced-motion:静态绘制一次星空,无闪烁/漂移/流星;
 *     document.hidden 时暂停 rAF,恢复可见时继续。
 * ========================================================================== */

(function () {
  "use strict";

  /* 渐进增强预置一行:脚本运行到此即刻声明 JS 可用(先于一切其他逻辑) */
  document.documentElement.classList.add("cosmos-ready");

  /* 单一全局 + 双初始化守卫 */
  if (window.TMCosmos && window.TMCosmos.version) {
    return;
  }
  window.TMCosmos = { version: "1.0.0" };

  var body = document.body || document.getElementsByTagName("body")[0];
  if (!body || body.getAttribute("data-cosmos") !== "page") {
    return; /* 未启用:干净退出 */
  }

  var reducedMotion = false;
  if (window.matchMedia) {
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /* 主题色 accent:仅接受 6 位十六进制,写入 CSS 变量 --cosmos-accent */
  var accent = "#ffd27a";
  var accentAttr = body.getAttribute("data-cosmos-accent");
  if (accentAttr && /^#?[0-9a-fA-F]{6}$/.test(accentAttr)) {
    accent = accentAttr.charAt(0) === "#" ? accentAttr : "#" + accentAttr;
  }
  document.documentElement.style.setProperty("--cosmos-accent", accent);

  /* ---------------- 工具 ---------------- */
  var DPR_CAP = 1.5;
  function dpr() {
    var d = window.devicePixelRatio || 1;
    return d > DPR_CAP ? DPR_CAP : d;
  }
  function rand(min, max) { return min + Math.random() * (max - min); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  /* ---------------- 画布工厂:全屏 fixed、不拦截交互、位于内容之下 ---------------- */
  function makeLayer(id) {
    var c = document.createElement("canvas");
    c.id = id;
    c.setAttribute("aria-hidden", "true");
    c.style.cssText =
      "position:fixed;top:0;left:0;width:100vw;height:100vh;" +
      "pointer-events:none;z-index:-1;";
    return c;
  }

  var canvasFar = makeLayer("tm-cosmos-far");
  var canvasNear = makeLayer("tm-cosmos-near");

  /* 星云照片(opt-in),位于画布之下;z-index(-2)由 .cosmos-nebula 提供 */
  var nebulaName = body.getAttribute("data-cosmos-nebula");
  if (nebulaName === "pillars" || nebulaName === "crab" || nebulaName === "xdf" ||
      nebulaName === "omega" || nebulaName === "andromeda") {
    /* 由本脚本自身 src 推导资源目录(webp 与脚本同目录),零外链 */
    var baseDir = "";
    var selfScript = document.querySelector('script[src*="tm-cosmos.js"]');
    if (selfScript && selfScript.getAttribute("src")) {
      baseDir = selfScript.getAttribute("src").replace(/[^/]*$/, "");
    }
    var nebulaImg = document.createElement("img");
    nebulaImg.className = "cosmos-nebula";
    nebulaImg.setAttribute("alt", "");
    nebulaImg.setAttribute("aria-hidden", "true");
    nebulaImg.src = baseDir + nebulaName + ".webp";
    body.appendChild(nebulaImg);
  }

  body.appendChild(canvasFar);
  body.appendChild(canvasNear);

  var farCtx = canvasFar.getContext("2d");
  var nearCtx = canvasNear.getContext("2d");
  if (!farCtx || !nearCtx) {
    return; /* 无 2d 上下文的环境:干净退出 */
  }

  var W = 0;    /* CSS 像素宽 */
  var H = 0;    /* CSS 像素高 */
  var scale = 1;

  /* ---------------- 星场 ---------------- */
  var FAR_COUNT = 240;
  var NEAR_COUNT = 90;
  var farStars = [];
  var nearStars = [];

  function seedStars() {
    var i;
    farStars.length = 0;
    nearStars.length = 0;
    /* 远景:直径 0.5–1.1px,alpha .3–.7;漂移 ≤2px/min ≈ 0.00034px/ms */
    for (i = 0; i < FAR_COUNT; i++) {
      farStars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: rand(0.25, 0.55),
        base: rand(0.3, 0.7),
        tw: rand(0.00012, 0.00045), /* 慢正弦闪烁频率(1/ms) */
        ph: rand(0, Math.PI * 2),
        dx: rand(-0.00034, 0.00034),
        dy: rand(-0.00034, 0.00034)
      });
    }
    /* 近景:直径 1.2–2.4px;depth 决定视差权重 */
    for (i = 0; i < NEAR_COUNT; i++) {
      nearStars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: rand(0.6, 1.2),
        base: rand(0.45, 0.85),
        depth: rand(0.5, 1.0),
        tw: rand(0.0006, 0.0016),
        ph: rand(0, Math.PI * 2)
      });
    }
  }

  function drawFar(t) {
    var i, s, x, y, alpha;
    farCtx.clearRect(0, 0, W, H);
    for (i = 0; i < farStars.length; i++) {
      s = farStars[i];
      if (reducedMotion) {
        x = s.x; y = s.y;
        alpha = s.base;
      } else {
        /* 漂移取模回绕,永不越界(背景固定,滚动不影响) */
        x = ((s.x + s.dx * t) % W + W) % W;
        y = ((s.y + s.dy * t) % H + H) % H;
        alpha = s.base + 0.12 * Math.sin(t * s.tw + s.ph);
      }
      farCtx.globalAlpha = clamp(alpha, 0.05, 0.85);
      farCtx.fillStyle = "#f5e6b8";
      farCtx.beginPath();
      farCtx.arc(x, y, s.r, 0, 6.2832);
      farCtx.fill();
    }
    farCtx.globalAlpha = 1;
  }

  /* 视差状态(鼠标 ±8px / 滚动 ±4px,lerp 平滑) */
  var mouseTX = 0, mouseTY = 0, curX = 0, curY = 0;
  var scrollTX = 0, scrollCur = 0;
  var parX = 0, parY = 0;

  function drawNear(t) {
    var i, s, alpha;
    nearCtx.clearRect(0, 0, W, H);
    for (i = 0; i < nearStars.length; i++) {
      s = nearStars[i];
      alpha = reducedMotion
        ? s.base
        : s.base + 0.18 * Math.sin(t * s.tw + s.ph);
      nearCtx.globalAlpha = clamp(alpha, 0.05, 1);
      nearCtx.fillStyle = "#eef2ff";
      nearCtx.beginPath();
      nearCtx.arc(
        s.x + parX * s.depth,
        s.y + parY * s.depth,
        s.r, 0, 6.2832
      );
      nearCtx.fill();
    }
    nearCtx.globalAlpha = 1;
    drawShooting(nearCtx, t);
  }

  function onPointerMove(e) {
    if (reducedMotion) { return; }
    mouseTX = clamp((e.clientX / W) * 2 - 1, -1, 1) * 8;
    mouseTY = clamp((e.clientY / H) * 2 - 1, -1, 1) * 8;
  }
  function onScroll() {
    var max = Math.max(1, document.documentElement.scrollHeight - H);
    scrollTX = clamp((window.pageYOffset / max) * 8, 0, 4);
  }
  /* ---------------- 流星:每 9–15s 随机一颗,400ms 金白渐变拖尾 ---------------- */
  var shooting = null;

  function scheduleShooting() {
    if (reducedMotion) { return; }
    window.setTimeout(function () {
      fireShooting();
      scheduleShooting();
    }, 9000 + Math.random() * 6000);
  }

  function fireShooting() {
    if (document.hidden) { return; }
    var margin = W * 0.15;
    var ang = rand(18, 62) * Math.PI / 180; /* 向右下坠落 */
    shooting = {
      x0: rand(margin, W - margin),
      y0: rand(H * 0.05, H * 0.45),
      ux: Math.cos(ang),
      uy: Math.sin(ang),
      len: rand(120, 220),
      t0: performance.now()
    };
  }

  function drawShooting(ctx, t) {
    if (!shooting) { return; }
    var age = t - shooting.t0;
    if (age > 400) { shooting = null; return; }
    var prog = age / 400;
    var travel = 120 + prog * 260;
    var tipX = shooting.x0 + shooting.ux * travel;
    var tipY = shooting.y0 + shooting.uy * travel;
    var tailX = tipX - shooting.ux * shooting.len;
    var tailY = tipY - shooting.uy * shooting.len;
    var fade = prog < 0.25 ? prog / 0.25 : (1 - prog) / 0.75;
    var g = ctx.createLinearGradient(tailX, tailY, tipX, tipY);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.75, "rgba(255,255,255," + (0.55 * fade).toFixed(3) + ")");
    g.addColorStop(1, accent);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------------- 入场显现:IntersectionObserver,显现后 unobserve ---------------- */
  function revealAll() {
    var nodes = document.querySelectorAll(".cosmos-reveal");
    var i;
    for (i = 0; i < nodes.length; i++) {
      nodes[i].classList.add("is-visible");
    }
  }
  if ("IntersectionObserver" in window) {
    var revealObserver = new IntersectionObserver(function (entries) {
      var i;
      for (i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          entries[i].target.classList.add("is-visible");
          revealObserver.unobserve(entries[i].target);
        }
      }
    }, { root: null, rootMargin: "0px 0px -8% 0px", threshold: 0 });
    var revealNodes = document.querySelectorAll(".cosmos-reveal");
    var ri;
    for (ri = 0; ri < revealNodes.length; ri++) {
      revealObserver.observe(revealNodes[ri]);
    }
  } else {
    revealAll(); /* 极旧浏览器:直接显现,保证内容可见 */
  }

  /* ---------------- 尺寸:初始化与 resize(250ms 去抖)重排画布并重新生成 ---------------- */
  function setupCanvases() {
    W = window.innerWidth;
    H = window.innerHeight;
    scale = dpr();
    var layers = [canvasFar, canvasNear];
    var i;
    for (i = 0; i < layers.length; i++) {
      layers[i].width = Math.max(1, Math.round(W * scale));
      layers[i].height = Math.max(1, Math.round(H * scale));
    }
    farCtx.setTransform(scale, 0, 0, scale, 0, 0);
    nearCtx.setTransform(scale, 0, 0, scale, 0, 0);
    seedStars();
  }

  function drawStatic() {
    parX = 0; parY = 0;
    drawFar(0);
    drawNear(0);
  }

  var resizeTimer = null;
  function onResize() {
    if (resizeTimer !== null) { window.clearTimeout(resizeTimer); }
    resizeTimer = window.setTimeout(function () {
      resizeTimer = null;
      setupCanvases();
      drawStatic(); /* 先落一张静态帧,动画模式下随后由 rAF 接管 */
    }, 250);
  }

  /* ---------------- 主循环:far ~12fps / near ~30fps ----------------
     document.hidden 时暂停 rAF(取消并退出),恢复可见时无缝重启;
     页面高于视口时背景固定,滚动不触发重绘(仅视差插值)。 */
  var rafId = null;
  var lastFar = 0, lastNear = 0;

  function frame(now) {
    rafId = window.requestAnimationFrame(frame);

    /* 视差插值(lerp 平滑) */
    curX = lerp(curX, mouseTX, 0.06);
    curY = lerp(curY, mouseTY, 0.06);
    scrollCur = lerp(scrollCur, scrollTX, 0.08);
    parX = curX;
    parY = curY - scrollCur;

    if (now - lastFar >= 83) {
      lastFar = now;
      drawFar(now);
    }
    if (now - lastNear >= 33) {
      lastNear = now;
      drawNear(now);
    }
  }

  function startLoop() {
    if (rafId === null) {
      lastFar = lastNear = 0;
      rafId = window.requestAnimationFrame(frame);
    }
  }
  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function onVisibility() {
    if (reducedMotion) { return; }
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  }

  /* ---------------- 启动 ---------------- */
  setupCanvases();
  if (reducedMotion) {
    drawStatic(); /* 只画一次静态星空与涡旋;无闪烁/漂移/流星/月亮动画 */
  } else {
    window.addEventListener("mousemove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    startLoop();
    scheduleShooting();
  }
  window.addEventListener("resize", onResize);
})();
