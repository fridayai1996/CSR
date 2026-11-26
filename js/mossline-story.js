/**
 * Mossline 5-Beat Scroll Fly-In Controller
 * Handles hero fern-overlap layout, CORS-safe video frame cache & scrubbing,
 * pointer parallax, flying moss rocks, fog bank, word-by-word reveals,
 * interactive hotspots, glass metric card + SVG sparkline, 5-row feature list,
 * and Beat 5 tilting sector cards + 4 count-up stats.
 */
(function () {
  'use strict';

  const M = window.MosslineMath;
  if (!M) return;

  const EXACT_VIDEO_URL =
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261106_025717_906b686d-9a9a-4dea-bab4-ae2454f8390e.mp4';

  const FPS = 24;
  const TOTAL_FRAMES = 121;
  const MAX_FRAME = TOTAL_FRAMES - 1;

  const story = document.getElementById('story');
  if (!story) return;

  const nav = document.getElementById('mossNav');
  const cv = document.getElementById('cv');
  const ctx = cv ? cv.getContext('2d') : null;
  const heroStill = document.getElementById('heroStill');
  const heroFront = document.getElementById('heroFront');
  const camF = document.querySelector('.camF');
  const heroCopy = document.getElementById('heroCopy');
  const heroH1 = heroCopy ? heroCopy.querySelector('h1') : null;
  const heroHud = document.getElementById('heroHud');
  const L0 = document.getElementById('L0');
  const L1 = document.getElementById('L1');
  const L2 = document.getElementById('L2');
  const L3 = document.getElementById('L3');
  const L4 = document.getElementById('L4');
  const fogEl = document.getElementById('fogLayer');
  const rk1 = document.getElementById('rk1');
  const rk3 = document.getElementById('rk3');
  const progFill = document.getElementById('progFill');
  const sparkPath = document.getElementById('sparkPath');
  const mcardVal = document.getElementById('mcardVal');
  const mcard = document.getElementById('mcard');
  const solSection = document.getElementById('sol');

  const visionWords = Array.from(document.querySelectorAll('#L2 .vision-text .w'));
  const acctWords = Array.from(document.querySelectorAll('#L3 .acct-para .w'));
  const hotspots = Array.from(document.querySelectorAll('#L3 .hs'));
  const featRows = Array.from(document.querySelectorAll('#L4 .feat-row'));
  const solCards = Array.from(document.querySelectorAll('#sol .sol-card'));
  const solStats = Array.from(document.querySelectorAll('#sol .sol-stat-val[data-sol-target]'));

  let sparkTotalLen = 420;
  if (sparkPath && typeof sparkPath.getTotalLength === 'function') {
    try {
      sparkTotalLen = sparkPath.getTotalLength() || 420;
      sparkPath.style.strokeDasharray = String(sparkTotalLen);
      sparkPath.style.strokeDashoffset = String(sparkTotalLen);
    } catch (_e) {}
  }

  // --- Mobile Nav Drawer ---
  const mobileToggle = document.getElementById('mossMobileToggle');
  const mobileDrawer = document.getElementById('mossMobileDrawer');
  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener('click', function () {
      const open = mobileDrawer.classList.toggle('is-open');
      mobileToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    mobileDrawer.querySelectorAll('a, button').forEach(function (el) {
      el.addEventListener('click', function () {
        mobileDrawer.classList.remove('is-open');
        mobileToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // --- Interactive Hotspots (one open at a time) ---
  hotspots.forEach(function (hs) {
    const btn = hs.querySelector('.hs-btn');
    if (!btn) return;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      const wasOn = hs.classList.contains('on');
      hotspots.forEach(function (other) {
        other.classList.remove('on');
        const ob = other.querySelector('.hs-btn');
        if (ob) ob.setAttribute('aria-expanded', 'false');
      });
      if (!wasOn) {
        hs.classList.add('on');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  // --- Interactive 5-Row Feature List (one open at a time) ---
  featRows.forEach(function (row) {
    row.addEventListener('click', function () {
      const wasOn = row.classList.contains('on');
      featRows.forEach(function (other) {
        other.classList.remove('on');
        other.setAttribute('aria-expanded', 'false');
      });
      if (!wasOn) {
        row.classList.add('on');
        row.setAttribute('aria-expanded', 'true');
      }
    });
  });

  // --- Beat 5 Sector Cards: 3D Pointer Tilt + Direct Filter Jump ---
  solCards.forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      const rect = card.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-ny * 7).toFixed(2)}deg) rotateY(${(nx * 8).toFixed(2)}deg) translateY(-4px)`;
    });
    card.addEventListener('pointerleave', function () {
      card.style.transform = '';
    });
    card.addEventListener('click', function () {
      const quickFund = card.getAttribute('data-sol-fund');
      const quickQuery = card.getAttribute('data-sol-query');
      if (quickFund) {
        const fundSel = document.getElementById('home-projects-fund-filter');
        if (fundSel) {
          fundSel.value = quickFund;
          fundSel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else if (quickQuery) {
        const searchInput = document.getElementById('home-projects-search-input');
        if (searchInput) {
          searchInput.value = quickQuery;
          searchInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    });
  });

  // --- Glass Metric Card 3D Pointer Tilt ---
  if (mcard) {
    mcard.addEventListener('pointermove', function (e) {
      const rect = mcard.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      mcard.style.transform = `perspective(900px) rotateX(${(-ny * 6).toFixed(2)}deg) rotateY(${(nx * 7).toFixed(2)}deg)`;
    });
    mcard.addEventListener('pointerleave', function () {
      mcard.style.transform = '';
    });
  }

  // --- Hero Fern-Overlap Layout ---
  function measureHeadlineAt100() {
    if (!heroH1) return 1080;
    const prevSize = heroH1.style.fontSize;
    const prevWrap = heroH1.style.whiteSpace;
    heroH1.style.fontSize = '100px';
    heroH1.style.whiteSpace = 'nowrap';
    const w = heroH1.scrollWidth || 1080;
    heroH1.style.fontSize = prevSize;
    heroH1.style.whiteSpace = prevWrap;
    return w;
  }

  function resizeCanvas() {
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(window.innerWidth * dpr));
    const h = Math.max(1, Math.round(window.innerHeight * dpr));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
  }

  function layoutHero() {
    resizeCanvas();
    if (!heroCopy || !heroH1) return;
    const navH = nav ? nav.getBoundingClientRect().height : 72;
    const w100 = measureHeadlineAt100();
    const geom = M.computeHeroLayout({
      vw: window.innerWidth,
      vh: window.innerHeight,
      navH: navH,
      w100: w100
    });
    heroH1.style.fontSize = geom.fontSize + 'px';
    heroCopy.style.top = geom.top + 'px';
    if (heroHud) {
      heroHud.style.top = geom.hudTop + 'px';
    }
  }

  layoutHero();
  window.addEventListener('resize', layoutHero, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(layoutHero).catch(function () {});
  }

  // --- CORS-Safe Scrubbed Fly-In Video Frame Cache ---
  const frames = new Array(TOTAL_FRAMES);
  let cachedCount = 0;
  let lastDrawnIdx = -1;
  let videoReady = false;
  let fallbackVideo = null;

  function drawCoverBitmap(src) {
    if (!ctx || !cv || !src) return;
    const cw = cv.width;
    const ch = cv.height;
    const sw = src.videoWidth || src.width || 1912;
    const sh = src.videoHeight || src.height || 1080;
    if (!sw || !sh) return;
    const scale = Math.max(cw / sw, ch / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;
    try {
      ctx.drawImage(src, dx, dy, dw, dh);
    } catch (_e) {}
  }

  function initVideoFrameCache() {
    if (!cv || !ctx) return;
    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'metadata';
    vid.src = EXACT_VIDEO_URL;
    fallbackVideo = vid;

    const grabCanvas = document.createElement('canvas');
    grabCanvas.width = 960;
    grabCanvas.height = 540;
    const grabCtx = grabCanvas.getContext('2d');

    let capturing = false;
    function captureFrameAt(idx) {
      if (!grabCtx || frames[idx]) return;
      try {
        grabCtx.drawImage(vid, 0, 0, grabCanvas.width, grabCanvas.height);
        if (typeof window.createImageBitmap === 'function') {
          window.createImageBitmap(grabCanvas).then(function (bmp) {
            frames[idx] = bmp;
            cachedCount += 1;
            if (idx === 0 && lastDrawnIdx === -1) {
              drawCoverBitmap(bmp);
              lastDrawnIdx = 0;
            }
            if (typeof scheduleRender === 'function') scheduleRender();
          }).catch(function () {});
        }
      } catch (_err) {
        // Ignore CORS/decode hiccups cleanly; high-res still remains visible
      }
    }

    vid.addEventListener('loadeddata', function () {
      videoReady = true;
      captureFrameAt(0);
      if (capturing) return;
      capturing = true;

      // Sample 25 evenly spaced keyframes smoothly without starving the main thread
      const sampleOrder = [];
      for (let i = 0; i <= MAX_FRAME; i += 5) sampleOrder.push(i);
      let cursor = 0;

      function stepSeek() {
        if (cursor >= sampleOrder.length) return;
        const targetIdx = sampleOrder[cursor++];
        const dur = vid.duration || 5.04;
        const t = M.clamp((targetIdx / MAX_FRAME) * dur, 0, Math.max(0, dur - 0.04));
        const onSeeked = function () {
          vid.removeEventListener('seeked', onSeeked);
          captureFrameAt(targetIdx);
          if (cursor < sampleOrder.length) {
            setTimeout(stepSeek, 55);
          }
        };
        vid.addEventListener('seeked', onSeeked, { once: true });
        try {
          vid.currentTime = t;
        } catch (_e) {}
      }

      setTimeout(stepSeek, 450);
    }, { once: true });

    vid.addEventListener('error', function () {
      videoReady = false;
    });

    // Defer video metadata load slightly so initial paint & hero still settle immediately
    setTimeout(function () {
      try {
        vid.load();
      } catch (_e) {}
    }, 350);
  }

  initVideoFrameCache();

  // Lazy-load official PDF modal iframes only when opened so initial page load never downloads PDFs
  ['csrProposalPdfModal', 'fundsReportPdfModal'].forEach(function (modalId) {
    const modalEl = document.getElementById(modalId);
    if (!modalEl) return;
    modalEl.addEventListener('show.bs.modal', function () {
      const frame = modalEl.querySelector('iframe[data-pdf-src]');
      if (frame && (!frame.getAttribute('src') || frame.getAttribute('src') === 'about:blank')) {
        frame.setAttribute('src', frame.getAttribute('data-pdf-src'));
      }
    });
  });

  // --- Beat 5 Solutions 4-Stat Count-Up (triggers when #sol passes 60% vh) ---
  let solStatsStarted = false;
  function maybeStartSolStats() {
    if (solStatsStarted || !solSection || solStats.length === 0) return;
    const rect = solSection.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.62) {
      solStatsStarted = true;
      const startTime = performance.now();
      const duration = 1600;
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      function tickStats(now) {
        const raw = reduced ? 1 : M.clamp((now - startTime) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - raw, 3);
        solStats.forEach(function (el) {
          const target = parseFloat(el.getAttribute('data-sol-target')) || 0;
          const decimals = parseInt(el.getAttribute('data-sol-decimals') || '0', 10);
          const prefix = el.getAttribute('data-sol-prefix') || '';
          const suffix = el.getAttribute('data-sol-suffix') || '';
          const val = raw >= 1 ? target : target * eased;
          el.textContent = M.formatStatDisplay(val, { decimals, prefix, suffix, locale: 'en-IN' });
        });
        if (raw < 1) requestAnimationFrame(tickStats);
      }

      requestAnimationFrame(tickStats);
    }
  }

  // --- Single Dirty-Flag rAF Scroll & Pointer Controller ---
  const backToTopBtn = document.querySelector('.back-to-top');
  let targetSp = 0;
  let sp = 0;
  let px = 0;
  let py = 0;
  let sx = 0;
  let sy = 0;
  let lastTs = performance.now();
  let needsRender = true;
  let rafId = 0;

  function scheduleRender() {
    needsRender = true;
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  function updateTargetScroll() {
    const rect = story.getBoundingClientRect();
    const maxScroll = Math.max(1, story.offsetHeight - window.innerHeight);
    targetSp = M.clamp(-rect.top / maxScroll, 0, 1);

    if (nav) {
      const pastHero = window.scrollY > window.innerHeight * 0.65;
      nav.classList.toggle('is-scrolled', pastHero);
    }
    if (backToTopBtn) {
      backToTopBtn.classList.toggle('moss-show-top', window.scrollY > window.innerHeight * 1.2);
    }
    maybeStartSolStats();
    scheduleRender();
  }

  window.addEventListener('scroll', updateTargetScroll, { passive: true });
  window.addEventListener(
    'pointermove',
    function (e) {
      px = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      py = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      scheduleRender();
    },
    { passive: true }
  );

  function renderFrame(now) {
    rafId = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    // Smooth scroll & pointer interpolation
    const scrollK = 1 - Math.exp(-14 * dt);
    const ptrK = 1 - Math.exp(-8 * dt);
    sp += (targetSp - sp) * scrollK;
    if (Math.abs(targetSp - sp) < 0.0005) sp = targetSp;
    sx += (px - sx) * ptrK;
    if (Math.abs(px - sx) < 0.001) sx = px;
    sy += (py - sy) * ptrK;
    if (Math.abs(py - sy) < 0.001) sy = py;

    const st = M.computeBeatState(sp);
    const rocks = M.computeRockState(sp, sx, sy);

    // Expose scroll beat state for verification & accessibility
    story.setAttribute('data-scroll-progress', sp.toFixed(3));

    // Beat 1: Hero Headline, Front Ferns & HUD
    if (L0) {
      L0.style.opacity = String(st.heroOpacity);
      L0.style.transform = `translate3d(0, ${st.heroLiftPx}px, 0)`;
    }
    if (L1) {
      L1.style.opacity = String(st.heroOpacity);
      L1.style.transform = `translate3d(0, ${(st.heroLiftPx * 0.6).toFixed(2)}px, 0)`;
    }

    // Zero-jump hero still -> scrubbed canvas video hand-off
    if (cachedCount > 0 && cv) {
      const targetIdx = Math.round(st.videoProgress * MAX_FRAME);
      const nearest = M.findNearestCachedFrame(frames, targetIdx, MAX_FRAME);
      if (nearest !== -1 && nearest !== lastDrawnIdx) {
        drawCoverBitmap(frames[nearest]);
        lastDrawnIdx = nearest;
      }
      cv.style.opacity = String(st.handoff);
      if (heroStill) heroStill.style.opacity = String(1 - st.handoff * 0.98);
      if (camF) camF.style.opacity = String(1 - st.handoff);
    } else if (heroStill) {
      const z = (1 + st.videoProgress * 0.14).toFixed(4);
      heroStill.style.transform = `scale(${z})`;
      if (heroFront) heroFront.style.transform = `scale(${z})`;
      if (camF) camF.style.opacity = String(st.heroOpacity);
    }

    // Flying Moss Rocks (Beat 2)
    if (rk1) {
      rk1.style.opacity = String(rocks.r1.opacity);
      rk1.style.transform = `translate3d(${rocks.r1.xVw}vw, ${rocks.r1.yVh}vh, 0) scale(${rocks.r1.scale}) rotate(${rocks.r1.rotDeg}deg)`;
    }
    if (rk3) {
      rk3.style.opacity = String(rocks.r3.opacity);
      rk3.style.transform = `translate3d(${rocks.r3.xVw}vw, ${rocks.r3.yVh}vh, 0) scale(${rocks.r3.scale}) rotate(${rocks.r3.rotDeg}deg)`;
    }

    // Beat 2: Vision Statement out of blur
    if (L2) {
      L2.style.opacity = String(st.visionOpacity);
      L2.style.filter = st.visionBlurPx > 0.2 ? `blur(${st.visionBlurPx}px)` : 'none';
      const litV = Math.round(st.visionWordProgress * visionWords.length);
      for (let i = 0; i < visionWords.length; i++) {
        visionWords[i].classList.toggle('on', i < litV);
      }
    }

    // Fog Bank
    if (fogEl) {
      fogEl.style.opacity = String(st.fogOpacity);
      fogEl.style.transform = `translate3d(${st.fogTranslateX}%, 0, 0)`;
    }

    // Beat 3: Landscape Accounting Paragraph + 4 Hotspots
    if (L3) {
      L3.style.opacity = String(st.landscapeOpacity);
      L3.classList.toggle('is-active', st.landscapeOpacity > 0.25);
      const litA = Math.round(st.landscapeWordProgress * acctWords.length);
      for (let i = 0; i < acctWords.length; i++) {
        acctWords[i].classList.toggle('on', i < litA);
      }
      for (let i = 0; i < hotspots.length; i++) {
        const thresh = i / Math.max(1, hotspots.length);
        hotspots[i].classList.toggle('show', st.hotspotsProgress >= thresh + 0.05);
      }
    }

    // Beat 4: Station Glass Metric Card + Sparkline + 5-Row List
    if (L4) {
      L4.style.opacity = String(st.stationOpacity);
      L4.classList.toggle('is-active', st.stationOpacity > 0.25);
      if (sparkPath) {
        const dashOff = sparkTotalLen * (1 - st.stationCardProgress);
        sparkPath.style.strokeDashoffset = dashOff.toFixed(1);
      }
      if (mcardVal) {
        const targetOutlay = 3821.27;
        const curr = targetOutlay * M.ease(st.stationCardProgress);
        mcardVal.textContent = M.formatStatDisplay(curr, {
          decimals: 2,
          prefix: '₹',
          suffix: ' L',
          locale: 'en-IN'
        });
      }
    }

    // Scroll Progress Bar
    if (progFill) {
      progFill.style.width = (sp * 100).toFixed(2) + '%';
    }

    // Continue animating only until scroll & pointer lerp settles
    needsRender = sp !== targetSp || sx !== px || sy !== py;
    if (needsRender) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  updateTargetScroll();
})();
