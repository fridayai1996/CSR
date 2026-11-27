const test = require('node:test');
const assert = require('node:assert/strict');

const FORBIDDEN_EXACT_FILES = new Set([
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/bun.lock",
  "/metadata.json",
  "/firebase-applet-config.json",
  "/wrangler.jsonc",
  "/wrangler.json",
  "/wrangler.toml"
]);

function isForbiddenPath(pathname) {
  const p = pathname.toLowerCase();
  if (
    p.startsWith("/.") ||
    p.startsWith("/src/") ||
    p.startsWith("/data/") ||
    p.startsWith("/tests/") ||
    p.startsWith("/node_modules/") ||
    p.startsWith("/migrations/") ||
    p.startsWith("/.agents/") ||
    p.startsWith("/.gemini/")
  ) {
    return true;
  }
  if (FORBIDDEN_EXACT_FILES.has(p)) {
    return true;
  }
  if (
    p.endsWith(".env") ||
    p.includes(".env.") ||
    p.endsWith(".sql") ||
    p.endsWith(".log") ||
    p.endsWith(".md") ||
    p.endsWith(".yml") ||
    p.endsWith(".yaml")
  ) {
    return true;
  }
  return false;
}

function checkOrigin(origin) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    return (
      host === "srisathyasaicsr.com" ||
      host === "www.srisathyasaicsr.com" ||
      host === "sss-csr-portal.sss-collector-peshi.workers.dev" ||
      host === "localhost" ||
      host === "127.0.0.1"
    );
  } catch (_e) {
    return false;
  }
}

test('isForbiddenPath blocks sensitive server files and hidden directories', () => {
  assert.equal(isForbiddenPath('/server.js'), true);
  assert.equal(isForbiddenPath('/bun.lock'), true);
  assert.equal(isForbiddenPath('/package.json'), true);
  assert.equal(isForbiddenPath('/package-lock.json'), true);
  assert.equal(isForbiddenPath('/wrangler.jsonc'), true);
  assert.equal(isForbiddenPath('/.env.example'), true);
  assert.equal(isForbiddenPath('/.git/config'), true);
  assert.equal(isForbiddenPath('/src/index.js'), true);
  assert.equal(isForbiddenPath('/tests/map-and-annotations.test.js'), true);
  assert.equal(isForbiddenPath('/migrations/0001_init.sql'), true);
  assert.equal(isForbiddenPath('/data/portal-state.json'), true);
  assert.equal(isForbiddenPath('/data/csr-funds-2026-08-27.json'), true);
  assert.equal(isForbiddenPath('/README.md'), true);
});

test('isForbiddenPath permits legitimate public client assets', () => {
  assert.equal(isForbiddenPath('/index.html'), false);
  assert.equal(isForbiddenPath('/projects.html'), false);
  assert.equal(isForbiddenPath('/about-district.html'), false);
  assert.equal(isForbiddenPath('/main.js'), false);
  assert.equal(isForbiddenPath('/js/district-map.js'), false);
  assert.equal(isForbiddenPath('/css/premium.css'), false);
  assert.equal(isForbiddenPath('/img/csr_logo.png'), false);
  assert.equal(isForbiddenPath('/img/collector.jpg'), false);
});

test('checkOrigin accepts trusted production and local hosts, rejects rogue domains', () => {
  assert.equal(checkOrigin('https://srisathyasaicsr.com'), true);
  assert.equal(checkOrigin('https://www.srisathyasaicsr.com'), true);
  assert.equal(checkOrigin('https://sss-csr-portal.sss-collector-peshi.workers.dev'), true);
  assert.equal(checkOrigin('http://localhost:3000'), true);
  assert.equal(checkOrigin('http://127.0.0.1:8787'), true);

  // Rejects arbitrary wildcard pages.dev or workers.dev accounts
  assert.equal(checkOrigin('https://malicious-attacker.pages.dev'), false);
  assert.equal(checkOrigin('https://evil-worker.workers.dev'), false);
  assert.equal(checkOrigin('https://phishing-srisathyasaicsr.com.attacker.com'), false);
});
