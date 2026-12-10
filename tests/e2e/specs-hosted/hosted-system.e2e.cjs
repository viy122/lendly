// Hosted system tests: checks that only matter once the app is deployed — security settings,
// error pages, speed over the internet, HTTPS-only resources, phone layout, browser location and
// data consistency between public and admin views. View-only.
const assert = require('assert');
const a = require('../support/actions.cjs');
const { freshSession } = require('../support/session.cjs');
const LoginPage = require('../pages/LoginPage.cjs');

const PAGES = ['/', '/listings', '/map', '/login', '/register'];
const LIMIT_MS = 3000;

// Page load time from the browser's Navigation Timing API (request start to page fully loaded).
async function loadTime(url) {
  await browser.url(url);
  await browser.waitUntil(() => browser.execute(() => document.readyState === 'complete'));
  return browser.execute(() => {
    const [nav] = performance.getEntriesByType('navigation');
    return Math.round(nav.loadEventEnd - nav.startTime);
  });
}

// Sets the browser's reported location through ChromeDriver's DevTools endpoint and grants the
// location permission, as a user clicking "Allow" would.
async function setLocation(latitude, longitude) {
  const { protocol = 'http', hostname = 'localhost', port } = browser.options;
  const base = `${protocol}://${hostname}:${port}/session/${browser.sessionId}/goog/cdp/execute`;
  const send = (cmd, params) => fetch(base, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cmd, params }) });
  await send('Browser.grantPermissions', { permissions: ['geolocation'], origin: new URL(browser.options.baseUrl).origin });
  await send('Emulation.setGeolocationOverride', { latitude, longitude, accuracy: 20 });
}

describe('Hosted system tests', () => {
  it('HST-01 login cookies are Secure and the session cookie is HttpOnly (NFR-06, NFR-08)', async () => {
    await freshSession();
    await browser.url('/login');
    const cookies = await browser.getCookies();
    const session = cookies.find((c) => /session/i.test(c.name));
    const xsrf = cookies.find((c) => c.name === 'XSRF-TOKEN');
    assert.ok(session && xsrf, `cookies missing: ${cookies.map((c) => c.name).join(', ')}`);
    assert.ok(session.secure && session.httpOnly, `session cookie secure=${session.secure} httpOnly=${session.httpOnly}`);
    assert.ok(xsrf.secure, 'XSRF cookie not Secure');
  });

  it('HST-02 a missing page shows a plain "Not Found" page without error details (NFR-06, NFR-10)', async () => {
    await browser.url('/listings/99999999');
    const text = await a.pageText();
    assert.ok(/Not Found|404/i.test(text), `unexpected page: ${text.slice(0, 120)}`);
    assert.ok(!/Stack trace|Whoops|vendor\/laravel|SQLSTATE|APP_KEY|\.php on line/i.test(text), 'debug details are visible');
  });

  it(`HST-03 public pages load within ${LIMIT_MS / 1000} seconds over the internet (NFR-05)`, async () => {
    const times = {};
    for (const p of PAGES) times[p] = await loadTime(p);
    console.log(`      load times (ms): ${JSON.stringify(times)}`);
    const slow = Object.entries(times).filter(([, ms]) => ms > LIMIT_MS);
    assert.ok(!slow.length, `slow pages: ${JSON.stringify(slow)}`);
  });

  it('HST-04 every page file (styles, scripts, images, map tiles) loads over HTTPS (NFR-08)', async () => {
    const insecure = [];
    for (const p of PAGES) {
      await browser.url(p);
      await browser.pause(1500);
      const found = await browser.execute(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith('http:')));
      insecure.push(...found);
      assert.ok(await browser.execute(() => document.styleSheets.length > 0), `${p}: no stylesheet loaded`);
    }
    assert.deepStrictEqual(insecure, [], `insecure files: ${insecure.join(', ')}`);
  });

  it('HST-05 search results update over the internet within 3 seconds (FR-09, NFR-05)', async () => {
    await browser.url('/listings');
    const input = await $('input[wire\\:model\\.live\\.debounce\\.400ms="keyword"]');
    await input.waitForDisplayed();
    await browser.execute(() => performance.clearResourceTimings());
    await input.setValue('zzqx-speed-check');
    // Time the Livewire request the search box sends to the hosted server.
    const ms = await browser.waitUntil(() => browser.execute(() => {
      const req = performance.getEntriesByType('resource').find((r) => r.name.includes('/livewire') && r.responseEnd > 0);
      return req ? Math.round(req.responseEnd - req.startTime) : false;
    }), { timeout: 15000, timeoutMsg: 'search request never completed' });
    await a.waitForText('No listings match your filters');
    console.log(`      search request round trip: ${ms} ms`);
    assert.ok(ms <= LIMIT_MS, `search took ${ms} ms`);
  });

  it('HST-06 at phone width (390 px) the pages fit the screen without sideways scrolling (NFR-15)', async () => {
    await browser.setWindowSize(390, 844);
    const overflow = {};
    for (const p of ['/', '/listings', '/login', '/register']) {
      await browser.url(p);
      await browser.pause(800);
      overflow[p] = await browser.execute(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    }
    const wide = Object.entries(overflow).filter(([, px]) => px > 1);
    assert.ok(!wide.length, `pages wider than the phone screen (px): ${JSON.stringify(wide)}`);
    await browser.url('/listings');
    await (await $('input[wire\\:model\\.live\\.debounce\\.400ms="keyword"]')).waitForDisplayed();
    // The phone-size window stays for the screenshot; HST-07 maximizes it again.
  });

  it('HST-07 "Use my location" on the map works on the hosted site after permission is given (FR-49, NFR-17)', async () => {
    await browser.maximizeWindow();
    await browser.url('/map');
    await setLocation(14.0723, 120.6328);
    await browser.refresh();
    await browser.waitUntil(async () => (await $$('.leaflet-tile-loaded')).length > 0, { timeout: 30000, timeoutMsg: 'map did not load' });
    await a.scrollClick('button[aria-label="Use my location"]');
    await a.waitForText('Location set');
  });

  it('HST-08 the public marketplace and the admin dashboard agree on the number of listings (NFR-03)', async () => {
    await freshSession();
    await browser.url('/listings');
    await a.waitForText('items found');
    const publicCount = Number(((await a.pageText()).match(/(\d+)\s+items? found/) || [])[1]);
    await LoginPage.open();
    await LoginPage.loginAs(process.env.E2E_ADMIN_EMAIL, process.env.E2E_ADMIN_PASSWORD);
    await a.waitForUrl(/\/admin\/dashboard/);
    await a.waitForTextI('Active listings');
    const adminCount = Number(((await a.pageText()).match(/active listings\s*(\d+)/i) || [])[1]);
    console.log(`      listings: public=${publicCount} admin=${adminCount}`);
    assert.ok(Number.isFinite(publicCount) && Number.isFinite(adminCount), `could not read counts (public=${publicCount}, admin=${adminCount})`);
    assert.strictEqual(publicCount, adminCount, 'public and admin listing counts differ');
  });

  it('HST-09 server files (.env settings, git data, logs, PHP sources) cannot be downloaded (NFR-06)', async () => {
    const paths = ['/.env', '/.git/config', '/storage/logs/laravel.log', '/composer.json', '/artisan'];
    const status = {};
    for (const p of paths) status[p] = (await fetch(origin() + p, { redirect: 'manual' })).status;
    await showEvidence('Server files reachable from the internet?', Object.entries(status).map(([p, code]) => [p, `HTTP ${code}`, code === 404 || code === 403]));
    const open = Object.entries(status).filter(([, code]) => code === 200);
    assert.deepStrictEqual(open, [], `downloadable: ${JSON.stringify(open)}`);
  });

  it('HST-10 pages send the standard browser security headers (NFR-07, NFR-08)', async () => {
    const res = await fetch(origin() + '/login');
    const wanted = {
      'strict-transport-security': 'forces HTTPS on later visits',
      'x-frame-options': 'blocks the page being framed (clickjacking)',
      'x-content-type-options': 'stops file-type guessing',
    };
    const rows = Object.entries(wanted).map(([h, why]) => [`${h} (${why})`, res.headers.get(h) || 'missing', !!res.headers.get(h)]);
    // Content-Security-Policy frame-ancestors also counts as framing protection.
    const csp = res.headers.get('content-security-policy');
    rows.push([`x-powered-by (should be hidden)`, res.headers.get('x-powered-by') || 'hidden', !res.headers.get('x-powered-by')]);
    await showEvidence('Security headers sent by the hosted site (/login)', rows);
    const missing = rows.filter(([h, , ok]) => !ok && !(h.startsWith('x-frame-options') && /frame-ancestors/.test(csp || ''))).map(([h, v]) => `${h.split(' ')[0]}: ${v}`);
    assert.deepStrictEqual(missing, [], `header problems: ${missing.join('; ')}`);
  });
});

function origin() {
  return new URL(browser.options.baseUrl).origin;
}

// Draws a result table over the current page so the full-screen screenshot shows what was checked.
// Only the page in the test browser changes; nothing is sent to the site.
async function showEvidence(title, rows) {
  await browser.url('/');
  await browser.execute((t, r) => {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:80px 15% auto 15%;z-index:99999;background:#fff;border:2px solid #1f3864;border-radius:12px;padding:20px;font:15px/1.5 Consolas,monospace;box-shadow:0 10px 40px rgba(0,0,0,.35)';
    box.innerHTML = `<div style="font:bold 18px system-ui;margin-bottom:10px;color:#1f3864">QA check: ${t}</div>` +
      r.map(([k, v, ok]) => `<div style="display:flex;gap:12px;border-top:1px solid #ddd;padding:6px 0"><span style="flex:1">${k}</span><span>${v}</span><b style="color:${ok ? '#1e7b34' : '#c00000'}">${ok ? 'OK' : 'PROBLEM'}</b></div>`).join('');
    document.body.appendChild(box);
  }, title, rows);
}
