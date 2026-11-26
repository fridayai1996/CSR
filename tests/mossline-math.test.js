const test = require('node:test');
const assert = require('node:assert/strict');
const {
  clamp,
  seg,
  ease,
  computeHeroLayout,
  computeRockState,
  computeBeatState,
  findNearestCachedFrame,
  formatStatDisplay
} = require('../js/mossline-math.js');

test('clamp, seg, and ease enforce strict bounds and smoothstep endpoints', () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(clamp(4, 0, 10), 4);

  assert.equal(seg(0.1, 0.2, 0.5), 0);
  assert.ok(Math.abs(seg(0.35, 0.2, 0.5) - 0.5) < 1e-12);
  assert.equal(seg(0.9, 0.2, 0.5), 1);

  assert.equal(ease(0), 0);
  assert.equal(ease(0.5), 0.5);
  assert.equal(ease(1), 1);
  assert.ok(ease(0.25) < 0.25);
  assert.ok(ease(0.75) > 0.75);
});

test('computeHeroLayout returns valid desktop and mobile fern-overlap coordinates', () => {
  const desktop = computeHeroLayout({ vw: 1440, vh: 900, navH: 72, w100: 1120 });
  assert.ok(desktop.fontSize >= 42 && desktop.fontSize <= 118);
  assert.ok(desktop.top >= 90 && desktop.top <= 900 * 0.34);
  assert.ok(desktop.hudTop > desktop.top);

  const mobile = computeHeroLayout({ vw: 390, vh: 844, navH: 64, w100: 1120 });
  assert.ok(mobile.fontSize >= 28 && mobile.fontSize <= 54);
  assert.ok(mobile.top >= 76);
});

test('computeBeatState transitions cleanly across all five scroll beats', () => {
  const b1 = computeBeatState(0);
  assert.equal(b1.heroOpacity, 1);
  assert.equal(b1.visionOpacity, 0);
  assert.equal(b1.landscapeOpacity, 0);
  assert.equal(b1.stationOpacity, 0);

  const b2 = computeBeatState(0.26);
  assert.equal(b2.heroOpacity, 0);
  assert.equal(b2.visionOpacity, 1);
  assert.equal(b2.visionBlurPx, 0);
  assert.ok(b2.videoProgress > 0.45 && b2.videoProgress < 0.55);

  const b3 = computeBeatState(0.56);
  assert.equal(b3.landscapeOpacity, 1);
  assert.equal(b3.fogOpacity, 1);
  assert.equal(b3.videoProgress, 1);

  const b4 = computeBeatState(0.84);
  assert.equal(b4.landscapeOpacity, 0);
  assert.equal(b4.stationOpacity, 1);
  assert.ok(b4.stationCardProgress > 0.65);
});

test('computeRockState reveals rocks during fly-in and hides them at hero and station', () => {
  const start = computeRockState(0, 0, 0);
  assert.equal(start.r1.opacity, 0);
  assert.equal(start.r3.opacity, 0);

  const mid = computeRockState(0.26, 0.2, -0.1);
  assert.equal(mid.r1.opacity, 1);
  assert.equal(mid.r3.opacity, 1);
  assert.ok(mid.r1.scale > 0.8);

  const end = computeRockState(0.6, 0, 0);
  assert.equal(end.r1.opacity, 0);
  assert.equal(end.r3.opacity, 0);
});

test('findNearestCachedFrame returns exact frame or nearest cached neighbor', () => {
  const sparse = { 0: { id: 0 }, 12: { id: 12 }, 25: { id: 25 } };
  assert.equal(findNearestCachedFrame(sparse, 12, 120), 12);
  assert.equal(findNearestCachedFrame(sparse, 10, 120), 12);
  assert.equal(findNearestCachedFrame(sparse, 5, 120), 0);
  assert.equal(findNearestCachedFrame({}, 5, 120), -1);
});

test('formatStatDisplay formats official 27.08.2026 district outlays cleanly', () => {
  assert.equal(
    formatStatDisplay(3821.27, { decimals: 2, prefix: '₹', suffix: ' L', locale: 'en-IN' }),
    '₹3,821.27 L'
  );
  assert.equal(
    formatStatDisplay(92, { decimals: 0, suffix: ' Works', locale: 'en-IN' }),
    '92 Works'
  );
});
