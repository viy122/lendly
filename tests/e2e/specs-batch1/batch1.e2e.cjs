// Batch 1 of the expanded test cases (Test-Cases-and-Results-Sequential-IDs.xlsx): login and workspace
// access, marketplace search, the map, and listing details. Test IDs are the sequential IDs from that file.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, loginAs } = require('../support/session.cjs');

// fixtures.json is written by 00-setup in the same run, so it is read just before the tests start.
let fx;
let T;
let X;
// Root hooks also run around 00-setup (same worker), so the data is (re)loaded before each batch 1
// test, after setup has written it.
beforeEach(function () {
  if (/^SETUP/.test(this.currentTest.title)) return;
  fx = JSON.parse(fs.readFileSync(path.join(process.env.E2E_ARTIFACTS, 'fixtures.json'), 'utf8'));
  T = fx.prefix;
  X = fx.listings;
});
// A test that fails after opening a second tab (IT-11) can leave it behind, and the full-screen
// capture then shows that blank tab for later tests. Keep one window per test.
beforeEach(async () => {
  const handles = await browser.getWindowHandles();
  if (handles.length < 2) return;
  for (const h of handles.slice(1)) { await browser.switchToWindow(h); await browser.closeWindow(); }
  await browser.switchToWindow(handles[0]);
});
const owner = { email: process.env.E2E_OWNER_EMAIL, password: process.env.E2E_OWNER_PASSWORD };
const renter = { email: process.env.E2E_RENTER_EMAIL, password: process.env.E2E_RENTER_PASSWORD };
const spare = { email: process.env.E2E_SPARE_EMAIL, password: process.env.E2E_SPARE_PASSWORD };
const tester = { email: process.env.E2E_TESTER_EMAIL, password: process.env.E2E_TESTER_PASSWORD };

const attr = (sel, name) => browser.execute((s, n) => document.querySelector(s)?.getAttribute(n), sel, name);
const settle = (ms = 2500) => browser.pause(ms);
// The pager is rendered twice (phone and desktop layouts); click the visible control.
const pager = (rel) => browser.execute((r) => {
  const method = r === 'next' ? 'nextPage' : 'previousPage';
  const el = Array.from(document.querySelectorAll(`button[wire\\:click*="${method}"], a[rel="${r}"], button[rel="${r}"]`)).find((e) => e.offsetParent !== null);
  el?.scrollIntoView({ block: 'center' }); el?.click(); return !!el;
}, rel);

// ---------- Browse helpers ----------
const KEYWORD = 'input[wire\\:model\\.live\\.debounce\\.400ms="keyword"]';
const LOCATION = 'input[aria-label="Filter by city or area"]';
const MIN = 'input[wire\\:model\\.live\\.debounce\\.400ms="minPrice"]';
const MAX = 'input[wire\\:model\\.live\\.debounce\\.400ms="maxPrice"]';
async function openFilters() {
  if ((await attr('button[aria-controls="listing-filters"]', 'aria-expanded')) !== 'true') await a.scrollClick('button[aria-controls="listing-filters"]');
  await browser.pause(400);
}
// Names of this run's cards on the current Browse page, in display order.
const cards = () => browser.execute((t) => Array.from(document.querySelectorAll('h2, h3'))
  .map((h) => h.textContent.trim()).filter((n) => n.startsWith(t)), T);
async function browse(keyword, extra = {}) {
  await browser.url('/listings');
  await (await $(KEYWORD)).waitForExist({ timeout: 20000 });
  await a.type(KEYWORD, keyword);
  if (extra.unit) await a.setField('select[aria-label="Rental pricing unit"]', extra.unit);
  await settle();
}

// ---------- Map helpers ----------
const MAP_KEYWORD = 'input[wire\\:model\\.live\\.debounce\\.400ms="keyword"][placeholder="Search"]';
// Replaces the browser's location lookup: a fixed position, or a permission error (code 1).
const mockLocation = (lat, lng) => browser.execute((la, ln) => {
  const geo = navigator.geolocation;
  const answer = (ok, err) => (la === null ? err({ code: 1, message: 'User denied Geolocation', PERMISSION_DENIED: 1 }) : ok({ coords: { latitude: la, longitude: ln, accuracy: 10 }, timestamp: Date.now() }));
  Object.defineProperty(geo, 'getCurrentPosition', { value: answer, configurable: true });
  Object.defineProperty(geo, 'watchPosition', { value: (ok, err) => { answer(ok, err); return 1; }, configurable: true });
}, lat, lng);
async function openMap(keyword) {
  await browser.url('/map');
  await (await $(MAP_KEYWORD)).waitForExist({ timeout: 20000 });
  await browser.pause(1500);
  if (keyword) { await a.type(MAP_KEYWORD, keyword); await settle(); }
}
const mapResults = () => browser.execute(() => Array.from(document.querySelectorAll('section[aria-labelledby="map-results-title"] ol li')).map((li) => ({
  name: li.querySelector('.font-semibold')?.textContent.trim(),
  distance: li.querySelector('span.text-blue-700')?.textContent.trim() || null,
  href: li.querySelector('a')?.getAttribute('href'),
})));
const mapCount = () => browser.execute(() => (document.querySelector('section[aria-labelledby="map-results-title"] [role="status"]')?.textContent.match(/(\d+) listing/) || [])[1]);
const pinCount = () => browser.execute(() => document.querySelectorAll('.leaflet-marker-icon').length);
const useMyLocation = async () => {
  await browser.execute(() => Array.from(document.querySelectorAll('button')).find((b) => /Use my location/.test(b.textContent) && b.offsetParent !== null)?.click());
  await settle(3000);
};

describe('Batch 1 — Login and workspace access', () => {
  it('UI-09 Login field accepts 73 typed characters (FR-03, NFR-10)', async () => {
    await freshSession();
    await browser.url('/login');
    const value = 'Q'.repeat(36) + 'w'.repeat(36) + '7';
    await a.type('#password', value);
    assert.equal((await (await $('#password')).getValue()).length, 73);
    assert.equal(await attr('#password', 'maxlength'), null, 'password has a maxlength');
    assert.equal(await attr('#password', 'minlength'), null, 'password has a minlength');
  });

  it('UI-10 Login email accepts 255 and 256 typed characters (FR-03, NFR-10)', async () => {
    await freshSession();
    await browser.url('/login');
    for (const total of [255, 256]) {
      const domain = '@example.com';
      const value = 'a'.repeat(total - domain.length) + domain;
      await a.type('#email', value);
      assert.equal((await (await $('#email')).getValue()).length, total, `email of ${total} characters not retained`);
    }
    assert.equal(await attr('#email', 'maxlength'), null, 'email has a maxlength');
  });

  it('UI-11 Opening the picker re-masks a revealed password (FR-03, NFR-10)', async () => {
    await freshSession();
    await browser.url('/login');
    await a.type('#email', renter.email);
    await a.type('#password', renter.password);
    await a.scrollClick('button[aria-controls="password"]');
    assert.equal(await attr('#password', 'type'), 'text', 'password was not revealed');
    await a.submitWireForm('login');
    await (await $('#interface-picker-title')).waitForDisplayed({ timeout: 20000 });
    await a.scrollClick('button[aria-label="Close interface picker"]');
    await (await $('#interface-picker-title')).waitForDisplayed({ reverse: true, timeout: 10000 });
    assert.equal(await attr('#password', 'type'), 'password', 'password still visible after the picker');
    assert.equal(await attr('button[aria-controls="password"]', 'aria-label'), 'Show password');
  });

  it('IT-03 Owner and Renter choices open their corresponding workspaces (FR-03, FR-54, NFR-07)', async () => {
    await freshSession();
    await loginAs(renter.email, 'owner', renter.password);
    assert.ok(/\/owner\/dashboard/.test(await browser.getUrl()));
    await freshSession();
    await loginAs(renter.email, 'renter', renter.password);
    assert.ok(/\/renter\/dashboard/.test(await browser.getUrl()));
  });

  it('IT-04 Active Owner workspace blocks Renter-only pages (FR-03, FR-54, NFR-07)', async () => {
    await freshSession();
    await loginAs(renter.email, 'owner', renter.password);
    await browser.url('/renter/cart');
    await browser.pause(1500);
    const text = await a.pageText();
    assert.ok(/403|Forbidden|not authori[sz]ed|interface/i.test(text) && !/My rental cart/.test(text), 'the renter cart opened in the Owner workspace');
  });

  it('IT-05 Active Renter workspace blocks Owner-only pages (FR-03, FR-54, NFR-07)', async () => {
    await freshSession();
    await loginAs(renter.email, 'renter', renter.password);
    await browser.url('/owner/listings');
    await browser.pause(1500);
    const text = await a.pageText();
    assert.ok(/403|Forbidden|not authori[sz]ed|interface/i.test(text) && !/New listing/.test(text), 'owner listings opened in the Renter workspace');
  });

  it('IT-06 Verified member cannot open the admin dashboard (FR-03, FR-54, NFR-07)', async () => {
    await freshSession();
    await loginAs(renter.email, 'renter', renter.password);
    await browser.url('/admin/dashboard');
    await browser.pause(1500);
    const text = await a.pageText();
    assert.ok(/403|Forbidden|not authori[sz]ed/i.test(text), 'admin dashboard was not forbidden');
    assert.ok(!/ID Reviews|Damage Reports/.test(text), 'admin navigation is visible');
  });

  // IT-08 and IT-10 need a member with a special password. The spare hosted account (renter4) gets it
  // through Profile › Password, and its original password is always put back afterwards.
  async function changeSparePassword(current, next) {
    await browser.url('/profile');
    await a.scrollClick('button[aria-controls="profile-password-dialog"]');
    await a.type('#update_password_current_password', current);
    await a.type('#update_password_password', next);
    await a.type('#update_password_password_confirmation', next);
    await a.submitWireForm('updatePassword');
    await browser.waitUntil(async () => !(await $('#update_password_password').isDisplayed()), { timeout: 15000, timeoutMsg: 'password not changed' });
  }
  async function withSparePassword(special, check) {
    await freshSession();
    await loginAs(spare.email, 'renter', spare.password);
    await changeSparePassword(spare.password, special);
    let current = special;
    try {
      await check();
    } finally {
      // Put the original password back, whichever form the special one was stored in.
      for (const candidate of [special, special.trim()]) {
        try {
          await freshSession();
          await loginAs(spare.email, 'renter', candidate);
          current = candidate;
          break;
        } catch { /* try the next form */ }
      }
      await changeSparePassword(current, spare.password);
    }
  }

  it('IT-08 Login accepts an exact 72-character ASCII password (FR-03, NFR-10)', async () => {
    const long = `Aa1!${'x'.repeat(68)}`;
    assert.equal(long.length, 72);
    await withSparePassword(long, async () => {
      await freshSession();
      await browser.url('/login');
      await a.type('#email', spare.email);
      await a.type('#password', long);
      assert.equal((await (await $('#password')).getValue()).length, 72);
      await a.submitWireForm('login');
      await a.scrollClick(`[wire\\:click="chooseInterface('owner')"]`);
      await a.waitForUrl(/\/owner\/dashboard/);
    });
  });

  it('IT-10 Login password keeps significant surrounding spaces (FR-03, NFR-10)', async () => {
    const spaced = '  Aa1!Spaced9  ';
    await withSparePassword(spaced, async () => {
      await freshSession();
      await browser.url('/login');
      await a.type('#email', spare.email);
      await a.type('#password', spaced);
      await a.submitWireForm('login');
      await (await $('#interface-picker-title')).waitForDisplayed({ timeout: 20000, timeoutMsg: 'the exact password with spaces was not accepted' });
      await a.scrollClick(`[wire\\:click="chooseInterface('renter')"]`);
      await a.waitForUrl(/\/renter\/dashboard/);
    });
  });

  it('IT-09 Gmail case, dots and plus tag resolve to the seeded account (FR-03, NFR-10)', async () => {
    assert.ok(tester.email && tester.password, 'E2E_TESTER_EMAIL / E2E_TESTER_PASSWORD not set');
    const [local] = tester.email.split('@');
    const variant = `${local.slice(0, 6)}.${local.slice(6)}+qa@GMAIL.COM`.toUpperCase();
    await freshSession();
    await loginAs(variant, 'renter', tester.password);
    await browser.url('/profile');
    assert.equal((await (await $('#email')).getValue()).toLowerCase(), tester.email.toLowerCase(), 'signed in as a different account');
  });

  it('IT-11 Credentials alone leave the member signed out (FR-03, NFR-10)', async () => {
    await freshSession();
    await browser.url('/login');
    await a.type('#email', renter.email);
    await a.type('#password', renter.password);
    await a.submitWireForm('login');
    await (await $('#interface-picker-title')).waitForDisplayed({ timeout: 20000 });
    const first = await browser.getWindowHandle();
    // Second tab in the same browser session (same cookies).
    const { handle } = await browser.createWindow('tab');
    await browser.switchToWindow(handle);
    await browser.url('/renter/dashboard');
    await a.waitForUrl(/\/login/);
    await browser.closeWindow();
    await browser.switchToWindow(first);
    await (await $('#interface-picker-title')).waitForDisplayed({ timeout: 10000 });
    await a.scrollClick(`[wire\\:click="chooseInterface('renter')"]`);
    await a.waitForUrl(/\/renter\/dashboard/);
  });

  it('IT-12 Remember-me creates a persistent browser cookie (FR-03, NFR-10)', async () => {
    const remember = async (checked) => {
      await freshSession();
      await browser.url('/login');
      await a.type('#email', renter.email);
      await a.type('#password', renter.password);
      if (checked) await a.scrollClick('#remember');
      await a.submitWireForm('login');
      await a.scrollClick(`[wire\\:click="chooseInterface('renter')"]`);
      await a.waitForUrl(/\/renter\/dashboard/);
      return (await browser.getCookies()).filter((c) => /^remember_web_/.test(c.name));
    };
    const withRemember = await remember(true);
    assert.equal(withRemember.length, 1, 'no remember cookie when checked');
    assert.ok(withRemember[0].expiry && withRemember[0].expiry * 1000 > Date.now() + 7 * 86400000, 'remember cookie is not persistent');
    const without = await remember(false);
    assert.equal(without.length, 0, 'remember cookie set although unchecked');
  });

  it('IT-13 Successful sign-in clears earlier failed attempts (FR-03, NFR-10)', async () => {
    const attempt = async (password) => {
      await freshSession();
      await browser.url('/login');
      await a.type('#email', spare.email);
      await a.type('#password', password);
      await a.submitWireForm('login');
      await browser.pause(3000);
    };
    await attempt('Wrong-pass-1!');
    await attempt('Wrong-pass-2!');
    await freshSession();
    await loginAs(spare.email, 'renter', spare.password);
    await freshSession();
    await attempt('Wrong-pass-3!');
    const text = await a.pageText();
    assert.ok(/credentials|incorrect|do not match/i.test(text) && !/Too many/i.test(text), `unexpected message: ${text.match(/(Too many[^.]*|[^.]*credentials[^.]*)/i)?.[0]}`);
    await freshSession();
    await loginAs(spare.email, 'renter', spare.password);
  });
});

describe('Batch 1 — Marketplace search', () => {
  before(() => freshSession());

  it('UI-123 Keyword can match a listing description alone (FR-09)', async () => {
    await browse(`${T}DSC`);
    assert.deepEqual(await cards(), [X.tri1.name]);
  });

  it('UI-124 Keyword can match a listing brand alone (FR-09)', async () => {
    await browse(`${T}BRD`);
    assert.deepEqual(await cards(), [X.tri2.name]);
  });

  it('UI-125 Root category filter includes its child listings (FR-09)', async () => {
    await browse(`${T}PRC`);
    await a.setField('.browse-category-select select', String(fx.meta.categories.root1));
    await settle();
    const shown = await cards();
    assert.deepEqual(shown.sort(), [X.prc1.name, X.prc3.name].sort());
  });

  it('UI-126 Condition filter matches the selected condition (FR-09)', async () => {
    await browse(`${T}TRI`);
    await openFilters();
    await a.setField('select[wire\\:model\\.live="condition"]', 'fair');
    await settle();
    assert.deepEqual(await cards(), [X.tri3.name]);
  });

  it('UI-127 Brand filter matches the selected brand exactly (FR-09)', async () => {
    await browse(`${T}PRC`);
    await openFilters();
    await a.setField('select[wire\\:model\\.live="brand"]', 'Lens');
    await settle();
    assert.deepEqual(await cards(), [X.prc1.name]);
  });

  it('UI-128 City filter survives reloading the filtered URL (FR-09)', async () => {
    await browse(`${T}PRC`);
    await a.type(LOCATION, 'Lipa');
    await settle();
    assert.deepEqual(await cards(), [X.prc2.name]);
    assert.ok(/location=Lipa/i.test(await browser.getUrl()), 'URL was not updated');
    await browser.refresh();
    await settle();
    assert.equal(await (await $(LOCATION)).getValue(), 'Lipa');
    assert.deepEqual(await cards(), [X.prc2.name]);
  });

  it('UI-129 An equal minimum and maximum price includes the boundary (FR-09)', async () => {
    await browse(`${T}PRC`);
    await openFilters();
    await a.type(MIN, '300');
    await a.type(MAX, '300');
    await settle();
    assert.deepEqual(await cards(), [X.prc2.name]);
  });

  it('UI-130 Inverted prices return the empty search state (FR-09)', async () => {
    await browser.url('/listings');
    await openFilters();
    await a.type(MIN, '301');
    await a.type(MAX, '300');
    await settle();
    await a.waitForText('No listings match your filters');
  });

  it('UI-131 Cheapest sort uses ascending daily prices (FR-09)', async () => {
    await browse(`${T}TRI`);
    await a.setField('select[aria-label="Sort listings"]', 'cheapest');
    await settle();
    assert.deepEqual(await cards(), [X.tri3.name, X.tri1.name, X.tri2.name]);
  });

  it('UI-132 Most popular sort uses views (FR-09)', async () => {
    await browse(`${T}TRI`);
    await a.setField('select[aria-label="Sort listings"]', 'popular');
    await settle();
    // Views seeded in setup: Alpha 5, Charlie 3, Bravo 1.
    assert.deepEqual(await cards(), [X.tri1.name, X.tri3.name, X.tri2.name]);
  });

  it('UI-133 Newest sort uses publication creation time (FR-09)', async () => {
    await browse(`${T}TRI`);
    assert.equal(await (await $('select[aria-label="Sort listings"]')).getValue(), 'recent');
    assert.deepEqual(await cards(), [X.tri3.name, X.tri2.name, X.tri1.name]);
  });

  it('UI-134 Hourly and daily search modes show their eligible inventory (FR-09)', async () => {
    await browse(`${T}HRS`);
    assert.deepEqual((await cards()).sort(), [X.hrsDay.name, X.hrsDualA.name, X.hrsDualB.name].sort());
    await a.setField('select[aria-label="Rental pricing unit"]', 'hour');
    await settle();
    assert.deepEqual((await cards()).sort(), [X.hrsHour.name, X.hrsDualA.name, X.hrsDualB.name].sort());
    const text = await a.pageText();
    assert.ok(/₱70(\.00)?\s*\/\s*hour/i.test(text) && /₱40(\.00)?\s*\/\s*hour/i.test(text), 'hourly rates are not shown');
  });

  it('UI-135 Hourly price filter uses the hourly rate (FR-09)', async () => {
    await browse(`${T}HRS`, { unit: 'hour' });
    await openFilters();
    await a.type(MAX, '60');
    await settle();
    const shown = await cards();
    assert.ok(shown.includes(X.hrsDualB.name), 'the ₱40/hour dual-rate item is missing');
    assert.ok(!shown.includes(X.hrsDualA.name), 'the ₱90/hour dual-rate item still shows');
  });

  it('UI-136 Marketplace pagination starts at the 13th result (FR-09)', async () => {
    await browse(`${T}PAG`);
    const page1 = await cards();
    const expected = Array.from({ length: 12 }, (_, i) => X[`pag${String(13 - i).padStart(2, '0')}`].name);
    assert.deepEqual(page1, expected);
    assert.ok(await pager('next'), 'no Next control');
    await settle();
    assert.deepEqual(await cards(), [X.pag01.name]);
    assert.ok(await pager('prev'), 'no Previous control');
    await settle();
    assert.deepEqual(await cards(), expected);
  });

  it('UI-137 Changing a filter from page two resets search to page one (FR-09)', async () => {
    await browse(`${T}PAG`);
    assert.ok(await pager('next'), 'no Next control');
    await settle();
    await a.type(KEYWORD, `${T}PAG13`);
    await settle();
    assert.deepEqual(await cards(), [X.pag13.name]);
    assert.ok(!/page=2/.test(await browser.getUrl()), 'still on page 2');
  });
});

describe('Batch 1 — Listing details and calendar', () => {
  it('UI-139 Calendar month navigation restores the starting month (FR-10, FR-42, FR-66)', async () => {
    await freshSession();
    await browser.url(`/listings/${X.cal.id}`);
    const label = () => browser.execute(() => document.querySelector('[aria-label="Next month"]').parentElement.querySelector('p').textContent.trim());
    const start = await label();
    await a.scrollClick('button[aria-label="Next month"]');
    await browser.pause(500);
    const next = await label();
    const d = new Date(`1 ${start}`); d.setMonth(d.getMonth() + 1);
    assert.equal(next, d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
    await a.scrollClick('button[aria-label="Previous month"]');
    await browser.pause(500);
    assert.equal(await label(), start);
  });

  it('UI-140 Public listing thumbnails change the main image and accessible text (FR-10, NFR-28)', async () => {
    await freshSession();
    await browser.url(`/listings/${X.gal.id}`);
    const main = () => browser.execute(() => {
      const img = document.querySelector('img[alt*="— photo"]');
      return { src: img.getAttribute('src'), alt: img.getAttribute('alt') };
    });
    const first = await main();
    const seen = [first.src];
    for (const n of [2, 3]) {
      await a.scrollClick(`[aria-label="Choose an item photo"] button:nth-of-type(${n})`);
      await browser.pause(600);
      const now = await main();
      assert.ok(now.alt.endsWith(`photo ${n}`), `alt text after thumbnail ${n}: ${now.alt}`);
      assert.ok(!seen.includes(now.src), `main image did not change for thumbnail ${n}`);
      seen.push(now.src);
    }
  });

  it('IT-26 Paid and unpaid reservation dates display different calendar labels (FR-10, FR-42, FR-66)', async () => {
    await freshSession();
    await browser.url(`/listings/${X.cal.id}`);
    const dayLabel = (date) => browser.execute((iso) => {
      const want = new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      return Array.from(document.querySelectorAll('button[aria-label]')).map((b) => b.getAttribute('aria-label')).find((l) => l.startsWith(`${want}:`)) || null;
    }, date);
    const findDay = async (date) => {
      for (let i = 0; i < 4; i++) {
        const label = await dayLabel(date);
        if (label) return label;
        await a.scrollClick('button[aria-label="Next month"]');
        await browser.pause(400);
      }
      return null;
    };
    const paid = await findDay(a.daysFromNow(fx.meta.calPaid.startIn));
    assert.ok(/Reserved/.test(paid || ''), `paid day label: ${paid}`);
    await browser.refresh();
    const pending = await findDay(a.daysFromNow(fx.meta.calPending.startIn));
    assert.ok(/On hold/.test(pending || ''), `pending day label: ${pending}`);
  });
});

describe('Batch 1 — Marketplace map', () => {
  before(() => freshSession());

  it('UI-141 Map combines category and keyword filters (FR-48, FR-52, NFR-18)', async () => {
    await openMap(`${T}MAP`);
    await a.setField('select[aria-label="Category"]', String(fx.meta.categories.root1));
    await settle();
    const names = (await mapResults()).map((r) => r.name);
    assert.deepEqual(names, [X.map1.name]);
    assert.equal(await mapCount(), '1');
    assert.equal(await pinCount(), 1);
  });

  it('UI-143 Without device location the map results have no distance (FR-48, FR-52, NFR-18)', async () => {
    await openMap(`${T}MAP`);
    const results = await mapResults();
    assert.deepEqual(results.map((r) => r.name).sort(), [X.map1.name, X.map2.name].sort());
    assert.ok(results.every((r) => r.distance === null), 'distances shown without a location');
    assert.ok(!(await $('select[aria-label="Distance from your location"]').isExisting()), 'radius selector shown without a location');
  });

  it('UI-144 Clear location removes proximity filtering but keeps the query (FR-48, FR-52, NFR-18)', async () => {
    await openMap(`${T}MAP`);
    await mockLocation(14.07, 120.63);
    await useMyLocation();
    await a.setField('select[aria-label="Distance from your location"]', '25');
    await settle();
    assert.deepEqual((await mapResults()).map((r) => r.name), [X.map1.name]);
    await a.scrollClick('button[aria-label="Clear location"]');
    await settle();
    const results = await mapResults();
    assert.deepEqual(results.map((r) => r.name).sort(), [X.map1.name, X.map2.name].sort());
    assert.ok(results.every((r) => r.distance === null), 'distance labels remain');
    assert.equal(await (await $(MAP_KEYWORD)).getValue(), `${T}MAP`);
  });

  it('UI-145 Map filters both sides of a 5 km radius and supports zero coordinates (FR-48, FR-52, NFR-18)', async () => {
    await openMap(`${T}ZRO`);
    await mockLocation(0, 0);
    await useMyLocation();
    await a.setField('select[aria-label="Distance from your location"]', '5');
    await settle();
    const results = await mapResults();
    assert.deepEqual(results.map((r) => r.name), [X.zro1.name, X.zro2.name]);
    assert.ok(/^0\.0 km/.test(results[0].distance || ''), `center distance: ${results[0].distance}`);
  });

  it('UI-146 Equal-distance map results use ascending listing ID (FR-48, FR-52, NFR-18)', async () => {
    await openMap(`${T}EQD`);
    await mockLocation(14.31, 120.91);
    await useMyLocation();
    const results = await mapResults();
    assert.equal(results.length, 2);
    assert.equal(results[0].distance, results[1].distance, 'distances differ');
    const ids = results.map((r) => Number((r.href.match(/listings\/(\d+)/) || [])[1]));
    assert.ok(ids[0] < ids[1], `order by ID: ${ids}`);
  });

  it('UI-147 Location denial leaves map search usable (FR-49, FR-52, NFR-10, NFR-20)', async () => {
    await openMap();
    await mockLocation(null, null);
    await useMyLocation();
    await a.waitForText('Location access was denied');
    await a.type(MAP_KEYWORD, `${T}MAP Near`);
    await settle();
    const results = await mapResults();
    assert.deepEqual(results.map((r) => r.name), [X.map1.name]);
    assert.ok(results.every((r) => r.distance === null));
  });
});
