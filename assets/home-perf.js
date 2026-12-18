/* ============================================================================
   home-perf.js · 首页星图自适应画质与核显流畅调度策略（纯逻辑模块）
   根据设备核心数/内存/屏幕 DPR 与实时帧耗时自动切换画质档位，并允许用户手动切换。
   ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TM_HOME_PERF = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'tm-home-perf';
  var VALID_MODES = ['auto', 'eco', 'high'];

  var TIER_PRESETS = {
    eco: {
      tier: 'eco',
      starDprCap: 1.0,
      orbitDprCap: 1.0,
      targetFps: 45,
      minFrameMs: 21,
      starfieldIntervalMs: 68,
      staticStarsDesktop: 110,
      staticStarsMobile: 65,
      liveStarsDesktop: 44,
      liveStarsMobile: 26,
      dustDesktop: 0,
      dustMobile: 0,
      trailMax: 22,
      trailChunks: 3,
      sunMultiLayer: false,
      auraSegments: 8,
      allowHiOnZoom: false
    },
    balanced: {
      tier: 'balanced',
      starDprCap: 1.0,
      orbitDprCap: 1.35,
      targetFps: 60,
      minFrameMs: 15.5,
      starfieldIntervalMs: 48,
      staticStarsDesktop: 120,
      staticStarsMobile: 75,
      liveStarsDesktop: 64,
      liveStarsMobile: 38,
      dustDesktop: 26,
      dustMobile: 14,
      trailMax: 30,
      trailChunks: 4,
      sunMultiLayer: true,
      auraSegments: 10,
      allowHiOnZoom: false
    },
    high: {
      tier: 'high',
      starDprCap: 1.25,
      orbitDprCap: 1.75,
      targetFps: 60,
      minFrameMs: 15.5,
      starfieldIntervalMs: 32,
      staticStarsDesktop: 140,
      staticStarsMobile: 85,
      liveStarsDesktop: 96,
      liveStarsMobile: 56,
      dustDesktop: 42,
      dustMobile: 24,
      trailMax: 38,
      trailChunks: 5,
      sunMultiLayer: true,
      auraSegments: 12,
      allowHiOnZoom: true
    }
  };

  function normalizeMode(mode) {
    return VALID_MODES.indexOf(mode) !== -1 ? mode : 'auto';
  }

  function nextMode(mode) {
    var cur = normalizeMode(mode);
    if (cur === 'auto') return 'eco';
    if (cur === 'eco') return 'high';
    return 'auto';
  }

  function detectInitialTier(env) {
    env = env || {};
    if (env.reducedMotion) return 'eco';
    var cores = Number(env.hardwareConcurrency) || 0;
    var mem = Number(env.deviceMemory) || 0;
    var dpr = Number(env.devicePixelRatio) || 1;
    var pixels = (Number(env.innerWidth) || 1440) * (Number(env.innerHeight) || 900);
    // 低核数/低内存笔记本或超高分辨率核显屏幕直接启用轻量平衡或流畅档
    if ((cores > 0 && cores <= 4) || (mem > 0 && mem <= 4)) return 'eco';
    if (dpr >= 2 && pixels >= 2200000 && cores > 0 && cores <= 8) return 'eco';
    return 'balanced';
  }

  function resolveTier(mode, autoTier) {
    var m = normalizeMode(mode);
    if (m === 'eco') return 'eco';
    if (m === 'high') return 'high';
    return autoTier === 'eco' ? 'eco' : 'balanced';
  }

  function getPreset(tier) {
    return TIER_PRESETS[tier] || TIER_PRESETS.balanced;
  }

  function computeCanvasDpr(rawDpr, tier) {
    var r = Math.max(1, Number(rawDpr) || 1);
    var p = getPreset(tier);
    return {
      starDpr: Math.min(r, p.starDprCap),
      orbitDpr: Math.min(r, p.orbitDprCap)
    };
  }

  function createWatchdog(opts) {
    opts = opts || {};
    var drawLimitMs = opts.drawLimitMs || 11.5;
    var deltaLimitMs = opts.deltaLimitMs || 28.0;
    var requiredSlowFrames = opts.requiredSlowFrames || 36;
    var warmupFrames = opts.warmupFrames || 18;
    var alpha = opts.emaAlpha || 0.14;

    var frames = 0;
    var slowStreak = 0;
    var emaDrawMs = 0;
    var emaDeltaMs = 16.7;
    var downgraded = false;

    return {
      reset: function () {
        frames = 0;
        slowStreak = 0;
        emaDrawMs = 0;
        emaDeltaMs = 16.7;
        downgraded = false;
      },
      sample: function (drawMs, frameDeltaMs, active) {
        if (!active || downgraded) return false;
        if (!isFinite(drawMs) || !isFinite(frameDeltaMs)) return false;
        // 忽略标签页切回产生的瞬时超大帧间隔
        if (frameDeltaMs > 180) return false;
        frames++;
        if (frames === 1) {
          emaDrawMs = drawMs;
          emaDeltaMs = frameDeltaMs;
        } else {
          emaDrawMs = emaDrawMs * (1 - alpha) + drawMs * alpha;
          emaDeltaMs = emaDeltaMs * (1 - alpha) + frameDeltaMs * alpha;
        }
        if (frames <= warmupFrames) return false;
        if (emaDrawMs > drawLimitMs || emaDeltaMs > deltaLimitMs) {
          slowStreak++;
          if (slowStreak >= requiredSlowFrames) {
            downgraded = true;
            return true;
          }
        } else if (slowStreak > 0) {
          slowStreak = Math.max(0, slowStreak - 2);
        }
        return false;
      },
      stats: function () {
        return {
          frames: frames,
          slowStreak: slowStreak,
          emaDrawMs: Number(emaDrawMs.toFixed(2)),
          emaDeltaMs: Number(emaDeltaMs.toFixed(2)),
          downgraded: downgraded
        };
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    TIER_PRESETS: TIER_PRESETS,
    normalizeMode: normalizeMode,
    nextMode: nextMode,
    detectInitialTier: detectInitialTier,
    resolveTier: resolveTier,
    getPreset: getPreset,
    computeCanvasDpr: computeCanvasDpr,
    createWatchdog: createWatchdog
  };
});
