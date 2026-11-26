/**
 * Mossline Scroll-Story Pure Math & Layout Engine
 * Shared by browser (/js/mossline-story.js) and Node unit tests (tests/mossline-math.test.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MosslineMath = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function seg(p, a, b) {
    if (b === a) return p >= b ? 1 : 0;
    return clamp((p - a) / (b - a), 0, 1);
  }

  function ease(t) {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  /**
   * Computes exact hero headline sizing & front-island fern overlap geometry.
   * Matches the Mossline hero still 2688x1520 aspect ratio and fern-top coordinate (y = 0.258).
   */
  function computeHeroLayout(params) {
    const vw = Math.max(320, Number(params.vw) || 1440);
    const vh = Math.max(400, Number(params.vh) || 900);
    const navH = Number(params.navH) || 72;
    const isMobile = vw <= 820;

    // Cover-fit plate geometry for 2688x1520 (AR = 1.76842105)
    const AR = 2688 / 1520;
    let pw;
    let ph;
    let py;
    if (vw / vh > AR) {
      pw = vw;
      ph = vw / AR;
      py = (vh - ph) / 2;
    } else {
      ph = vh;
      pw = vh * AR;
      py = 0;
    }

    const fernTop = py + ph * 0.258;
    const maxW = vw * (isMobile ? 0.92 : 0.88);
    // Approximate width of headline at 100px if caller doesn't pass measured w100
    const w100 = Math.max(100, Number(params.w100) || 1050);

    let fs = (maxW / w100) * 100;
    const maxFs = Math.min(isMobile ? 54 : 118, vh * 0.145);
    const minFs = isMobile ? 28 : 42;
    fs = clamp(fs, minFs, maxFs);

    const lineH = fs * 1.02;
    // Anchor headline so the bottom ~28% of letters tuck cleanly behind the island ferns
    const idealTop = fernTop - lineH * 0.72;
    const top = clamp(idealTop, navH + (isMobile ? 12 : 18), Math.max(navH + 20, vh * 0.34));

    return {
      plateW: Math.round(pw),
      plateH: Math.round(ph),
      plateY: Math.round(py),
      fernTop: Math.round(fernTop),
      fontSize: +fs.toFixed(2),
      top: Math.round(top),
      hudTop: Math.round(clamp(top + lineH + (isMobile ? 22 : 34), vh * 0.34, vh * 0.56))
    };
  }

  /**
   * Computes transform parameters for the two flying moss rocks during Beat 2 fly-in.
   */
  function computeRockState(sp, pointerX, pointerY) {
    const px = Number(pointerX) || 0;
    const py = Number(pointerY) || 0;

    // Rock 1 (left foreground pass, sp 0.08 -> 0.42)
    const r1t = seg(sp, 0.08, 0.42);
    const r1e = ease(r1t);
    const r1Vis = seg(sp, 0.08, 0.15) * (1 - seg(sp, 0.34, 0.43));
    const r1 = {
      opacity: +clamp(r1Vis, 0, 1).toFixed(4),
      xVw: +(-26 + r1e * 34 + px * 2.2).toFixed(3),
      yVh: +(18 - r1e * 28 + py * 1.6).toFixed(3),
      scale: +(0.48 + r1e * 1.25).toFixed(4),
      rotDeg: +(-8 + r1e * 16).toFixed(2)
    };

    // Rock 3 (right foreground pass, sp 0.14 -> 0.48)
    const r3t = seg(sp, 0.14, 0.48);
    const r3e = ease(r3t);
    const r3Vis = seg(sp, 0.14, 0.21) * (1 - seg(sp, 0.40, 0.49));
    const r3 = {
      opacity: +clamp(r3Vis, 0, 1).toFixed(4),
      xVw: +(28 - r3e * 36 + px * 2.6).toFixed(3),
      yVh: +(24 - r3e * 32 + py * 1.8).toFixed(3),
      scale: +(0.44 + r3e * 1.32).toFixed(4),
      rotDeg: +(9 - r3e * 18).toFixed(2)
    };

    return { r1, r3 };
  }

  /**
   * Computes all five scroll-story beat opacities, video progress, fog intensity,
   * and Beat 4 sparkline / count-up progress from normalized scroll sp in [0, 1].
   */
  function computeBeatState(rawSp) {
    const sp = clamp(Number(rawSp) || 0, 0, 1);

    // Beat 1 Hero (0.00 -> 0.14)
    const heroOut = ease(seg(sp, 0.02, 0.15));
    const heroOpacity = +(1 - heroOut).toFixed(4);
    const heroLiftPx = +(-heroOut * 56).toFixed(2);

    // Zero-jump hero hand-off from high-res still to canvas video (0.00 -> 0.06)
    const handoff = ease(seg(sp, 0.005, 0.065));

    // Video scrub progress (0.02 -> 0.50 covers the full 5.04s fly-in)
    const videoProgress = +clamp(seg(sp, 0.015, 0.50), 0, 1).toFixed(5);

    // Beat 2 Vision resolves out of blur mid-flight (0.15 -> 0.42)
    const vIn = ease(seg(sp, 0.15, 0.25));
    const vOut = ease(seg(sp, 0.34, 0.43));
    const visionOpacity = +clamp(vIn * (1 - vOut), 0, 1).toFixed(4);
    const visionBlurPx = +((1 - vIn) * 14 + vOut * 10).toFixed(2);
    const visionWordProgress = +clamp(seg(sp, 0.15, 0.27), 0, 1).toFixed(4);

    // Fog bank rolls in from left for Beat 3 & softens during Beat 4
    const fogIn = ease(seg(sp, 0.41, 0.54));
    const fogHold = 1 - ease(seg(sp, 0.88, 0.99)) * 0.45;
    const fogOpacity = +clamp(fogIn * fogHold, 0, 1).toFixed(4);
    const fogTranslateX = +(-18 + fogIn * 18).toFixed(2);

    // Beat 3 Landscape accounting paragraph + 4 lime hotspots (0.44 -> 0.72)
    const l3In = ease(seg(sp, 0.44, 0.52));
    const l3Out = ease(seg(sp, 0.66, 0.74));
    const landscapeOpacity = +clamp(l3In * (1 - l3Out), 0, 1).toFixed(4);
    const landscapeWordProgress = +clamp(seg(sp, 0.45, 0.61), 0, 1).toFixed(4);
    const hotspotsProgress = +clamp(seg(sp, 0.50, 0.62), 0, 1).toFixed(4);

    // Beat 4 Station / District Impact Telemetry Card + 5-row list (0.72 -> 1.00)
    const l4In = ease(seg(sp, 0.71, 0.80));
    const l4Out = ease(seg(sp, 0.94, 1.0));
    const stationOpacity = +clamp(l4In * (1 - l4Out * 0.55), 0, 1).toFixed(4);
    const stationCardProgress = +clamp(seg(sp, 0.74, 0.88), 0, 1).toFixed(4);

    return {
      sp,
      heroOpacity,
      heroLiftPx,
      handoff,
      videoProgress,
      visionOpacity,
      visionBlurPx,
      visionWordProgress,
      fogOpacity,
      fogTranslateX,
      landscapeOpacity,
      landscapeWordProgress,
      hotspotsProgress,
      stationOpacity,
      stationCardProgress
    };
  }

  /**
   * Finds the nearest available cached video frame index for smooth scrubbing.
   */
  function findNearestCachedFrame(frames, targetIdx, maxFrame) {
    if (!frames || typeof targetIdx !== 'number' || Number.isNaN(targetIdx)) return -1;
    const clamped = clamp(Math.round(targetIdx), 0, Math.max(0, maxFrame));
    if (frames[clamped]) return clamped;
    for (let d = 1; d <= maxFrame; d++) {
      if (clamped - d >= 0 && frames[clamped - d]) return clamped - d;
      if (clamped + d <= maxFrame && frames[clamped + d]) return clamped + d;
    }
    return -1;
  }

  /**
   * Formats count-up numeric stats with exact Indian/standard decimal precision.
   */
  function formatStatDisplay(val, opts) {
    const decimals = opts && typeof opts.decimals === 'number' ? opts.decimals : 0;
    const prefix = (opts && opts.prefix) || '';
    const suffix = (opts && opts.suffix) || '';
    const locale = (opts && opts.locale) || 'en-IN';
    const num = Number(val) || 0;
    const formatted = num.toLocaleString(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
    return `${prefix}${formatted}${suffix}`;
  }

  return {
    clamp,
    seg,
    ease,
    computeHeroLayout,
    computeRockState,
    computeBeatState,
    findNearestCachedFrame,
    formatStatDisplay
  };
});
