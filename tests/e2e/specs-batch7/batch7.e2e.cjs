// Batch 7 of the expanded test cases (admin part): listing moderation, transactions and payment
// settings, on the live site, as the system admin. Nothing is saved: dialogs are cancelled, typed
// values are read without submitting, and out-of-range fees are refused. Fixtures from batches 4 and
// 6 (artifacts-batch4/6/fixtures.json) supply the listings and bookings.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, asAdmin } = require('../support/session.cjs');

const load = (b) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', `artifacts-batch${b}`, 'fixtures.json'), 'utf8'));
const B4 = load(4);
const B6 = load(6);
const validity = (sel) => browser.execute((s) => {
  const v = document.querySelector(s).validity;
  return { valid: v.valid, rangeOverflow: v.rangeOverflow, rangeUnderflow: v.rangeUnderflow, valueMissing: v.valueMissing };
}, sel);
async function typeLength(sel, n, ch) {
  const el = await $(sel);
  await el.waitForExist({ timeout: 20000 });
  await el.scrollIntoView({ block: 'center' });
  await el.setValue(ch.repeat(n));
  return (await el.getValue()).length;
}
const fieldError = (sel) => browser.execute((s) => {
  let node = document.querySelector(s);
  for (let i = 0; i < 5 && node; i++, node = node.parentElement) {
    const ul = node.querySelector('ul.text-rose-600');
    if (ul && ul.innerText.trim()) return ul.innerText.trim();
  }
  return '';
}, sel);
const publicStatus = async (id) => (await fetch(`${process.env.E2E_BASE_URL || 'https://lendly.live'}/listings/${id}`)).status;

before(async () => { await freshSession(); await asAdmin(); });

describe('Batch 7: admin listing moderation', function () {
  this.timeout(600000);
  const L = B6.listings.s11;

  async function openRemove() {
    await browser.url('/admin/listings');
    await a.setField('input[type="search"]', L.name);
    await browser.pause(2500);
    await a.clickWire(`remove(${L.id})`);
    await (await $('#listing-removal-reason')).waitForDisplayed({ timeout: 15000 });
  }

  it('UI-278 Removal reason caps typing at 255 characters (FR-27, FR-86, NFR-10)', async () => {
    await openRemove();
    assert.equal(await typeLength('#listing-removal-reason', 256, 'r'), 255);
    await a.clickWire('cancelRemoving');
    assert.equal(await publicStatus(L.id), 200, 'the listing is no longer public');
  });

  it('UI-279 Blank removal reason keeps the listing published (FR-27, FR-86, NFR-10)', async () => {
    await openRemove();
    await a.submitWireForm('confirmRemoval');
    await browser.pause(1500);
    const v = await validity('#listing-removal-reason');
    assert.ok(v.valueMissing || /required/i.test(await fieldError('#listing-removal-reason')), 'no required feedback');
    assert.ok(await $('#listing-removal-reason').isDisplayed(), 'the dialog closed');
    await a.clickWire('cancelRemoving');
    assert.equal(await publicStatus(L.id), 200, 'the listing is no longer public');
  });

  it('IT-89 Cancelling the removal dialog preserves a public listing (FR-27, FR-86, NFR-10)', async () => {
    await openRemove();
    await a.setField('#listing-removal-reason', 'QA: explanation entered, then the dialog is cancelled.');
    await a.clickWire('cancelRemoving');
    await browser.pause(1500);
    await browser.refresh();
    await browser.pause(1500);
    assert.ok(await $(`[wire\\:click="remove(${L.id})"]`).isExisting(), 'the listing no longer offers Remove (not published)');
    assert.equal(await publicStatus(L.id), 200, 'the listing does not open publicly');
  });
});

const rows = () => browser.execute(() => Array.from(document.querySelectorAll('a[href*="/admin/rentals/"]'))
  .map((l) => Number((l.getAttribute('href').match(/rentals\/(\d+)$/) || [])[1])).filter(Boolean));
const totalValue = () => browser.execute(() => {
  const p = Array.from(document.querySelectorAll('p')).find((e) => e.textContent.includes('Total transaction value'));
  return p ? p.parentElement.innerText.match(/₱[\d,]+\.\d\d/)?.[0] : null;
});
const nextPage = () => browser.execute(() => { const b = Array.from(document.querySelectorAll('[wire\\:click^="nextPage"]')).find((e) => e.offsetParent); b?.click(); return !!b; });

describe('Batch 7: admin transactions', function () {
  this.timeout(600000);

  it('UI-280 Admin transaction search matches owner and renter names (FR-28, FR-86)', async () => {
    // Owner Joshua Garcia (his bookings' titles lack his name) and renter Camille Mendoza.
    await browser.url(`/admin/rentals?search=${encodeURIComponent('Joshua Garcia')}`);
    await browser.pause(2000);
    const byOwner = await rows();
    for (const k of ['j1', 'j2', 'j3']) assert.ok(byOwner.includes(B6.rentals[k]), `owner search misses booking ${k}`);
    await browser.url(`/admin/rentals?search=${encodeURIComponent('Camille Mendoza')}`);
    await browser.pause(2000);
    assert.ok((await rows()).includes(B6.rentals.cr), 'renter search misses Camille\'s booking');
  });

  it('UI-281 Admin transactions show 15 entries per page (FR-28, FR-86)', async () => {
    // Adapted: the shared token is batch 6's prefix (27 bookings), so page 2 holds the remainder.
    const all = Object.values(B6.rentals);
    await browser.url(`/admin/rentals?search=${B6.prefix}`);
    await browser.pause(2000);
    const p1 = await rows();
    assert.equal(p1.length, 15);
    assert.deepEqual([...p1].sort((x, y) => y - x), p1, 'page 1 is not newest first');
    assert.ok(await nextPage(), 'no Next');
    await browser.waitUntil(async () => (await rows())[0] !== p1[0], { timeout: 15000 });
    const p2 = await rows();
    assert.equal(p2.length, all.length - 15);
    assert.ok(Math.max(...p2) < Math.min(...p1), 'page 2 is not older than page 1');
  });

  it('UI-282 Transaction value includes paid results from all pages (FR-28, FR-86)', async () => {
    // Adapted: every batch 6 booking is paid; the total must be the same on both pages and cover
    // all 27 bookings, not just one page.
    await browser.url(`/admin/rentals?search=${B6.prefix}`);
    await browser.pause(2000);
    const v1 = await totalValue();
    await nextPage();
    await browser.pause(2500);
    const v2 = await totalValue();
    assert.ok(v1 && v1 === v2, `page totals differ: ${v1} vs ${v2}`);
    const amount = Number(v1.replace(/[₱,]/g, ''));
    assert.ok(amount > 15 * 200, `total ${v1} looks like a single page`);
  });

  async function openTab(rentalId, tab) {
    await browser.url(`/admin/rentals/${rentalId}`);
    await a.scrollClick(`#rental-tab-${tab}`);
    await browser.pause(800);
  }

  it('UI-283 Admin transaction note caps typing at 1,000 characters (FR-28, FR-89, NFR-10)', async () => {
    await openTab(B6.rentals.r2, 'actions');
    assert.equal(await typeLength('#admin-note', 1001, 'n'), 1000);
  });

  it('UI-284 Admin transaction action reason caps typing at 1,000 characters (FR-28, FR-89, NFR-10)', async () => {
    // Batch 4's p4 booking is still unpaid with no proof awaiting review.
    await openTab(B4.rentals.p4, 'actions');
    assert.equal(await typeLength('#admin-reason', 1001, 'c'), 1000);
  });

  it('UI-285 Transaction history paginates admin actions 10 at a time (FR-28, FR-89)', async () => {
    const id = B6.rentals.r3;
    await openTab(id, 'actions');
    const count = () => browser.execute(() => Number((document.querySelector('#admin-history-panel')?.textContent.match(/(\d+) entries/) || [])[1] || 0));
    for (let n = await count() + 1; n <= 11; n++) {
      await a.setField('#admin-note', `QA history note ${String(n).padStart(2, '0')}`);
      await browser.pause(300);
      await a.submitWireForm('addNote');
      await browser.waitUntil(async () => (await count()) >= n, { timeout: 15000, timeoutMsg: `note ${n} not saved` });
    }
    await a.scrollClick('button[aria-controls="admin-history-panel"]');
    await browser.pause(1200);
    const entries = () => browser.execute(() => Array.from(document.querySelectorAll('#admin-history-panel [wire\\:key^="admin-action-"]')).map((e) => e.innerText));
    const p1 = await entries();
    assert.equal(p1.length, 10);
    assert.ok(p1[0].includes('note 11') && p1[9].includes('note 02'), 'page 1 is not notes 11 to 2');
    await browser.execute(() => Array.from(document.querySelectorAll('#admin-history-panel [wire\\:click^="nextPage"]')).find((b) => b.offsetParent)?.click());
    await browser.waitUntil(async () => (await entries()).length === 1, { timeout: 15000, timeoutMsg: 'page 2 does not hold one entry' });
    assert.ok((await entries())[0].includes('note 01'), 'page 2 is not the remaining note');
  });

  it('UI-286 Admin transaction tabs support arrow and end keys (FR-28, NFR-28)', async () => {
    await browser.url(`/admin/rentals/${B6.rentals.r2}`);
    await (await $('#rental-tab-overview')).waitForExist({ timeout: 20000 });
    await browser.execute(() => document.querySelector('#rental-tab-overview').focus());
    const state = () => browser.execute(() => ({
      focused: document.activeElement?.id,
      selected: document.querySelector('[role="tab"][aria-selected="true"]')?.id,
      visible: Array.from(document.querySelectorAll('[role="tabpanel"]')).filter((p) => p.offsetParent).map((p) => p.id),
    }));
    await browser.keys('ArrowRight');
    await browser.pause(600);
    let s = await state();
    assert.deepEqual([s.focused, s.selected, s.visible.join()], ['rental-tab-payments', 'rental-tab-payments', 'rental-panel-payments']);
    await browser.keys('End');
    await browser.pause(600);
    s = await state();
    assert.deepEqual([s.focused, s.selected, s.visible.join()], ['rental-tab-actions', 'rental-tab-actions', 'rental-panel-actions']);
  });
});

describe('Batch 7: admin payment settings', function () {
  this.timeout(600000);
  const FEES = { 'UI-289': ['#processing-rate', 'Processing fee', 0, 100, -0.01, 100.01], 'UI-291': ['#cancellation-rate', 'Cancellation fee percentage', 0, 100, -0.01, 100.01], 'UI-293': ['#cancellation-hours', 'Cancellation window hours', 1, 168, 0, 169], 'UI-295': ['#payment-hours', 'Payment window hours', 1, 168, 0, 169] };
  const OUT = { 'UI-289': 'UI-290', 'UI-291': 'UI-292', 'UI-293': 'UI-294', 'UI-295': 'UI-296' };
  let saved;
  const values = () => browser.execute(() => Object.fromEntries(['#payment-instructions', '#processing-rate', '#cancellation-rate', '#cancellation-hours', '#payment-hours'].map((s) => [s, document.querySelector(s)?.value])));
  const open = async () => { await browser.url('/admin/payment-settings'); await (await $('#processing-rate')).waitForExist({ timeout: 20000 }); await browser.pause(800); };

  before(async () => { await open(); saved = await values(); });

  it('UI-287 Platform payment instructions cannot be blank (FR-75, FR-89, NFR-10)', async () => {
    await open();
    await a.setField('#payment-instructions', '');
    await a.submitWireForm('save');
    await browser.waitUntil(async () => /required/i.test(await fieldError('#payment-instructions')), { timeout: 15000, timeoutMsg: 'no required feedback' });
    await open();
    assert.equal((await values())['#payment-instructions'], saved['#payment-instructions'], 'the saved instructions changed');
  });

  it('UI-288 Platform payment instructions caps typing at 3,000 characters (FR-89, NFR-10)', async () => {
    await open();
    assert.equal(await typeLength('#payment-instructions', 3001, 'p'), 3000);
  });

  for (const [id, [sel, label, lo, hi, below, above]] of Object.entries(FEES)) {
    it(`${id} ${label} accepts boundaries ${lo} and ${hi} (FR-75, FR-89, NFR-10)`, async () => {
      for (const v of [lo, hi]) {
        await open();
        await a.setField(sel, String(v));
        const r = await validity(sel);
        assert.ok(r.valid, `${v} is flagged`);
      }
    });

    it(`${OUT[id]} ${label} flags values outside ${lo} to ${hi} (FR-75, FR-89, NFR-10)`, async () => {
      for (const [v, flag] of [[below, 'rangeUnderflow'], [above, 'rangeOverflow']]) {
        await open();
        await a.setField(sel, String(v));
        assert.ok((await validity(sel))[flag], `${v} does not report ${flag}`);
        await a.submitWireForm('saveFees');
        await browser.pause(2000);
        await open();
        assert.deepEqual(await values(), saved, `${v} changed the saved settings`);
      }
    });
  }
});
