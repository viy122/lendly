// Batch 4 of the expanded test cases: rental requests and agreements, cart and waitlist, and payments,
// on the live site. Data comes from 00-setup (same run). Owner O1 = renter1, renter R = renter2,
// second renter R2 = renter3, second owner O2 = renter4.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, loginAs, asAdmin } = require('../support/session.cjs');
const second = require('../support/second-browser.cjs');

const ARTIFACTS = process.env.E2E_ARTIFACTS;
let fx;
let X;
let T;
// Root hooks also run around 00-setup (same worker), so the data is (re)loaded before each batch 4
// test, after setup has written it.
beforeEach(function () {
  if (/^SETUP/.test(this.currentTest.title)) return;
  fx = JSON.parse(fs.readFileSync(path.join(ARTIFACTS, 'fixtures.json'), 'utf8'));
  X = fx.listings;
  T = fx.prefix;
});
const acct = (k) => ({ email: process.env[`E2E_${k}_EMAIL`], password: process.env[`E2E_${k}_PASSWORD`] });
const O1 = acct('OWNER');
const RN = acct('RENTER');
const R2 = acct('RENTER2');
const as = async (who, iface) => { await freshSession(); await loginAs(who.email, iface, who.password); };
const PNG = () => a.ensureFixture();

const fieldError = (sel) => browser.execute((s) => {
  let node = document.querySelector(s);
  for (let i = 0; i < 5 && node; i++, node = node.parentElement) {
    const ul = node.querySelector('ul.text-rose-600');
    if (ul && ul.innerText.trim()) return ul.innerText.trim();
  }
  return '';
}, sel);
const waitFieldError = async (sel, timeout = 20000) => {
  let text = '';
  await browser.waitUntil(async () => !!(text = await fieldError(sel)), { timeout, timeoutMsg: `no error shown for ${sel}` });
  return text;
};
const anyError = () => browser.execute(() => Array.from(document.querySelectorAll('ul.text-rose-600, [role="alert"]')).map((u) => u.innerText.trim()).filter(Boolean).join(' | '));
const validity = (sel) => browser.execute((s) => { const v = document.querySelector(s).validity; return { valid: v.valid, rangeOverflow: v.rangeOverflow, rangeUnderflow: v.rangeUnderflow }; }, sel);
const quote = () => browser.execute(() => (document.querySelector('#rental-request-modal') || document.body).innerText.replace(/\s+/g, ' '));
const requestCount = async () => {
  await browser.url('/renter/rental-requests');
  await browser.pause(1500);
  return browser.execute(() => document.querySelectorAll('[wire\\:click^="startCancelling("]').length);
};

// Request modal helpers.
async function openRequest(listingId) {
  await browser.url(`/listings/${listingId}`);
  await a.scrollClick('button[aria-controls="rental-request-modal"]');
  await (await $('#start_date')).waitForDisplayed({ timeout: 15000 });
  await browser.pause(800);
}
async function setDates(startIn, endIn, { unit, start, end } = {}) {
  if (unit) { await a.setField('#rental-unit', unit); await browser.pause(800); }
  await a.setField('#start_date', a.daysFromNow(startIn));
  await browser.pause(700);
  await a.setField('#end_date', a.daysFromNow(endIn));
  await browser.pause(700);
  if (start) { await a.setField('#start-time', start); await browser.pause(600); }
  if (end) { await a.setField('#end-time', end); await browser.pause(800); }
}
async function submitRequest(acceptTerms = true) {
  if (acceptTerms && !(await (await $('#accept_terms')).isSelected())) await a.scrollClick('#accept_terms');
  await a.submitWireForm('submit');
  await browser.pause(2500);
}
const sent = async () => (await a.pageText()).includes('Rental request sent');
// Day offsets (from today) of the open request form's "Available <from> – <until>." window, so
// date-window tests do not depend on the day the fixtures were created.
async function availableWindow() {
  const text = await quote();
  const m = text.match(/Available (\w{3} \d{2}, \d{4}) – (\w{3} \d{2}, \d{4})/);
  if (!m) throw new Error('availability window not shown');
  const today = new Date(`${a.daysFromNow(0)}T00:00:00`);
  const off = (s) => Math.round((new Date(`${s} 00:00:00`) - today) / 86400000);
  return { from: off(m[1]), until: off(m[2]) };
}
// The card (largest ancestor holding only this listing's name once) containing a control.
const rowFor = (selectorPrefix, name, attr) => browser.execute((sel, n, at) => {
  const el = Array.from(document.querySelectorAll(sel)).find((b) => {
    let node = b;
    while (node && !node.innerText.includes(n)) node = node.parentElement;
    return node && node.querySelectorAll(sel).length === 1;
  });
  return el ? el.getAttribute(at) : null;
}, selectorPrefix, name, attr);

// Cart helpers (renter R).
async function clearCart() {
  await browser.url('/renter/cart');
  await browser.pause(1500);
  const items = await browser.execute(() => document.querySelectorAll('[id^="select-item-"]').length);
  if (!items) return;
  await a.autoConfirm();
  const allChecked = await browser.execute(() => Array.from(document.querySelectorAll('[id^="select-item-"]')).every((c) => c.checked));
  if (!allChecked) { await a.clickWire('selectAll'); await browser.pause(1200); }
  await a.clickWire('removeSelected');
  await browser.pause(2500);
}
async function addDraft(listingId, startIn, days = 2) {
  await openRequest(listingId);
  await setDates(startIn, startIn + days - 1);
  await a.clickWire('addToCart');
  await a.waitForUrl(/\/renter\/cart/);
  await a.waitForText('Rental draft added to your cart');
}
const cartRows = () => browser.execute(() => Array.from(document.querySelectorAll('[id^="cart-item-title-"]')).map((h) => ({ id: Number(h.id.replace('cart-item-title-', '')), name: h.textContent.trim() })));
const selectedTotal = () => browser.execute(() => {
  const label = Array.from(document.querySelectorAll('span')).find((s) => s.textContent.trim() === 'Selected estimate');
  return label ? Number(label.nextElementSibling.textContent.replace(/[^\d.]/g, '')) : null;
});
const itemSelected = (id) => browser.execute((i) => document.querySelector(`#select-item-${i}`)?.checked, id);

describe('Batch 4 — Rental request form', () => {
  before(() => as(RN, 'renter'));

  it('UI-151 Same-day daily request charges one day (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.l300.id);
    await setDates(30, 30);
    const q = await quote();
    assert.ok(/Rental fee \(1 days?\)/i.test(q) || /1 day/.test(q), `quote: ${q.match(/Rental fee[^₱]*₱[\d,.]+/)?.[0]}`);
    assert.ok(/₱300\.00/.test(q), 'rental fee is not ₱300.00');
  });

  it('UI-152 Maximum daily duration uses inclusive date counting (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.l300.id);
    await setDates(30, 32);
    assert.ok(/Rental fee \(3 days/i.test(await quote()), 'three inclusive days not quoted');
    await a.setField('#end_date', a.daysFromNow(33));
    await browser.pause(800);
    assert.ok((await validity('#end_date')).rangeOverflow, 'a fourth day is not rangeOverflow');
    const before = await requestCount();
    await openRequest(X.l300.id);
    await setDates(30, 33);
    await submitRequest();
    assert.ok(!(await sent()), 'a four-day request was sent');
    assert.equal(await requestCount(), before);
  });

  it('UI-153 Request cannot start before the owner\'s opening date (FR-11, FR-16, FR-65)', async () => {
    const before = await requestCount();
    await openRequest(X.lfut.id);
    const w = await availableWindow();
    await setDates(w.from - 1, w.from);
    const v = await validity('#start_date');
    await submitRequest();
    assert.ok(v.rangeUnderflow || (await anyError()), 'no rangeUnderflow or availability error');
    assert.ok(!(await sent()));
    assert.equal(await requestCount(), before);
  });

  it('UI-154 Request cannot end after the listing\'s available-until date (FR-11, FR-16, FR-65)', async () => {
    const before = await requestCount();
    await openRequest(X.lfut.id);
    const w = await availableWindow();
    await setDates(w.until - 1, w.until + 1);
    const v = await validity('#end_date');
    await submitRequest();
    assert.ok(v.rangeOverflow || (await anyError()), 'no rangeOverflow or availability error');
    assert.ok(!(await sent()));
    assert.equal(await requestCount(), before);
  });

  it('UI-155 Hourly-only listing opens with Hour selected (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.lhour.id);
    assert.equal(await (await $('#rental-unit')).getValue(), 'hour');
    assert.ok(!(await $('#rental-unit option[value="day"]').isExisting()), 'Daily is offered');
    assert.ok(/₱50\.00\s*\/\s*hour/i.test(await quote()));
  });

  it('UI-156 One full hour is the shortest valid hourly period (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.lhour.id);
    await setDates(2, 2, { start: '09:00', end: '09:59' });
    await submitRequest();
    assert.ok(/whole hour|full hour/i.test(await anyError()), `no whole-hour error: ${await anyError()}`);
    await a.setField('#end-time', '10:00');
    await browser.pause(800);
    await submitRequest();
    assert.ok(await sent(), 'the one-hour request was not sent');
  });

  it('UI-157 Hourly request rejects a fractional second hour (FR-11, FR-16, FR-65)', async () => {
    const before = await requestCount();
    await openRequest(X.lhour.id);
    await setDates(3, 3, { start: '09:00', end: '10:30' });
    await submitRequest();
    assert.ok(/whole hour|full hour/i.test(await waitFieldError('#end-time')), 'no whole-hour error at return time');
    assert.equal(await requestCount(), before);
  });

  it('UI-158 Hourly request rejects a start time outside the owner window (FR-11, FR-16, FR-65)', async () => {
    const before = await requestCount();
    await openRequest(X.l917.id);
    await setDates(1, 1, { unit: 'hour', start: '08:00', end: '09:00' });
    await submitRequest();
    assert.ok(/available|hours|09:00/i.test(await waitFieldError('#start-time')), 'no available-hours error at start time');
    assert.equal(await requestCount(), before);
  });

  it('UI-159 Hourly pickup and return can equal opening and closing times (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.l917.id);
    await setDates(1, 1, { unit: 'hour', start: '09:00', end: '17:00' });
    assert.ok(/8 hours/.test(await quote()), 'eight hours not quoted');
    await submitRequest();
    assert.ok(await sent(), 'the 09:00–17:00 request was not accepted');
  });

  it('UI-160 Hourly request cannot span two dates on a restricted-hours listing (FR-11, FR-16, FR-65)', async () => {
    const before = await requestCount();
    await openRequest(X.l818.id);
    await setDates(1, 2, { unit: 'hour', start: '17:00', end: '09:00' });
    await submitRequest();
    assert.ok(/available|hours/i.test(await anyError()), `no available-hours error: ${await anyError()}`);
    assert.equal(await requestCount(), before);
  });

  it('UI-161 Hourly duration 24-hour boundary uses the configured maximum (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.lhour.id);
    await setDates(4, 5, { start: '09:00', end: '10:00' });
    await submitRequest();
    assert.ok(/1 day|24 hours|maximum/i.test(await anyError()), `no one-day cap error: ${await anyError()}`);
    await a.setField('#end-time', '09:00');
    await browser.pause(800);
    assert.ok(/24 hours/.test(await quote()), '24 hours not quoted');
  });

  it('UI-162 Hourly quote separates rental fee, commission and deposit (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.l125.id);
    await setDates(1, 1, { unit: 'hour', start: '09:00', end: '11:00' });
    const q = await quote();
    for (const part of ['2 hours', '₱251.00', '₱25.10', '₱100.00', '₱376.10']) assert.ok(q.includes(part), `quote lacks ${part}`);
  });

  it('UI-163 Booking total above ₱99,999,999.99 is rejected (FR-11, FR-16, FR-65)', async () => {
    const before = await requestCount();
    await openRequest(X.l60m.id);
    await setDates(30, 31);
    await submitRequest();
    assert.ok(/total|supported|99,999,999/i.test(await anyError()), `no supported-total error: ${await anyError()}`);
    assert.equal(await requestCount(), before);
  });

  it('UI-164 Delivery-only listing preselects delivery (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.ldel.id);
    assert.ok(!(await $('input[type="radio"][value="pickup"]').isExisting()), 'a Pickup option is rendered');
    const delivery = await $('input[type="radio"][value="delivery"]');
    if (await delivery.isExisting()) assert.ok(await delivery.isSelected(), 'Delivery is not selected');
    else assert.ok(/Delivery/.test(await quote()), 'Delivery is not shown');
  });

  it('IT-41 Request can start on the first available date (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.lfut.id);
    const w = await availableWindow();
    await setDates(w.from, w.from + 1);
    await submitRequest();
    assert.ok(await sent(), 'the first available date was refused');
    await a.waitForText(X.lfut.name);
  });

  it('IT-36 A price change in another session requires fresh acceptance (FR-11, FR-16, FR-65)', async () => {
    const owner = await second.open();
    try {
      await owner.login(O1.email, O1.password);
      const before = await requestCount();
      await openRequest(X.l36.id);
      await setDates(30, 31);
      // Raise whatever the current price is, so the test also works on a re-run.
      const current = Number((await quote()).match(/₱([\d,]+\.\d\d)\/day/)[1].replace(/,/g, ''));
      const raised = current + 75;
      await a.scrollClick('#accept_terms');
      await owner.setDailyPrice(X.l36.id, raised);
      await a.submitWireForm('submit');
      await browser.pause(3000);
      assert.ok(!(await sent()), 'the stale quote created a request');
      assert.ok(/review|changed|updated/i.test(await anyError()), `no review-again error: ${await anyError()}`);
      assert.ok(!(await (await $('#accept_terms')).isSelected()), 'acceptance was not cleared');
      assert.ok((await quote()).includes(`₱${raised.toFixed(2)}`), 'updated price not shown');
      assert.equal(await requestCount(), before);
    } finally { await owner.close(); }
  });

  it('IT-37 Pausing while a request form is already open blocks submission (FR-11, FR-16, FR-65)', async () => {
    const owner = await second.open();
    try {
      await owner.login(O1.email, O1.password);
      await owner.resume(X.l37.id); // paused by an earlier run of this test
      const before = await requestCount();
      await openRequest(X.l37.id);
      await setDates(30, 31);
      await owner.pause(X.l37.id);
      await submitRequest();
      assert.ok(!(await sent()), 'a request was sent for a paused listing');
      assert.ok(/no longer available|not available|unavailable/i.test(await a.pageText()), 'no longer-available message missing');
      assert.equal(await requestCount(), before);
    } finally { await owner.close(); }
  });
});

describe('Batch 4 — Hourly overlap (second renter)', () => {
  before(() => as(R2, 'renter'));

  it('IT-38 An adjacent hourly booking can start at the previous end time (FR-11, FR-16, FR-65)', async () => {
    await openRequest(X.ladj.id);
    await setDates(6, 6, { unit: 'hour', start: '10:00', end: '11:00' });
    await submitRequest();
    assert.ok(await sent(), `adjacent 10:00–11:00 request refused: ${await anyError()}`);
  });

  it('IT-39 An overlapping hourly period stays unavailable (FR-11, FR-16, FR-65)', async () => {
    const before = await requestCount();
    await openRequest(X.ladj.id);
    await setDates(7, 7, { unit: 'hour', start: '10:00', end: '12:00' });
    await submitRequest();
    assert.ok(!(await sent()), 'the overlapping request was sent');
    assert.ok(/no longer available|not available|booked/i.test(await a.pageText()));
    assert.equal(await requestCount(), before);
  });
});

describe('Batch 4 — Owner decisions and agreements', () => {
  // The pending list is paginated: returns true once the page holding the request is open.
  const findPending = async (requestId) => {
    for (let page = 1; page <= 10; page++) {
      await browser.url(`/owner/rental-requests?filter=requested&page=${page}`);
      await browser.pause(1200);
      if (await $(`[wire\\:click="startRejecting(${requestId})"]`).isExisting()) return true;
      if (!(await browser.execute(() => document.querySelectorAll('[wire\\:click^="startRejecting("]').length))) return false;
    }
    return false;
  };
  const declineForm = async (requestId, reason) => {
    assert.ok(await findPending(requestId), `request ${requestId} is not pending`);
    await a.clickWire(`startRejecting(${requestId})`);
    await (await $('#rejection_reason')).waitForDisplayed({ timeout: 15000 });
    if (reason !== null) await a.setField('#rejection_reason', reason);
    await a.clickWire('confirmReject');
    await browser.pause(2500);
  };
  const statusOf = async (requestId) => ((await findPending(requestId)) ? 'Requested' : 'not requested');

  before(() => as(O1, 'owner'));

  it('UI-165 Declining a request requires a reason (FR-12, FR-14, FR-15)', async () => {
    await declineForm(fx.requests.dec1, null);
    assert.ok(/required/i.test(await waitFieldError('#rejection_reason')));
    assert.equal(await statusOf(fx.requests.dec1), 'Requested');
  });

  it('UI-167 Decline reason accepts 255 characters (FR-12, NFR-10)', async () => {
    const reason = `QA ${'r'.repeat(252)}`;
    // An earlier run already declined dec2 (its renter-side check then looked on the wrong page).
    if (await statusOf(fx.requests.dec2) === 'Requested') await declineForm(fx.requests.dec2, reason);
    assert.equal(await statusOf(fx.requests.dec2), 'not requested');
    await as(RN, 'renter');
    await browser.url('/renter/rental-requests?filter=rejected');
    await a.waitForText(`Reason: ${reason}`);
    await as(O1, 'owner');
  });

  it('UI-168 Decline reason rejects 256 characters (FR-12, NFR-10)', async () => {
    await declineForm(fx.requests.dec3, 'x'.repeat(256));
    assert.ok(/255/.test(await waitFieldError('#rejection_reason')));
    assert.equal(await statusOf(fx.requests.dec3), 'Requested');
  });

  it('UI-166 Agreement acceptance is blocked without checking its own box (FR-12, FR-14, FR-15)', async () => {
    await as(RN, 'renter');
    await browser.url(`/renter/rental-requests/${fx.requests.agr}/agreement`);
    await a.submitWireForm('acceptTerms');
    assert.ok(await waitFieldError('form[wire\\:submit="acceptTerms"] input[type="checkbox"]'), 'no acceptance error');
    await browser.refresh();
    await (await $('form[wire\\:submit="acceptTerms"]')).waitForExist({ timeout: 15000, timeoutMsg: 'the renter was recorded as accepted' });
  });

  it('IT-40 A request retains the agreed prices after a later listing edit (FR-12, FR-14, FR-15)', async () => {
    await as(RN, 'renter');
    // The agreement lists the 2-day rental fee: ₱480.00 at ₱240/day; ₱580.00 would mean the new price.
    await browser.url(`/renter/rental-requests/${fx.requests.a40}/agreement`);
    await a.waitForText('₱480.00');
    const owner = await second.open();
    try {
      await owner.login(O1.email, O1.password);
      await owner.setDailyPrice(X.l40.id, 290);
    } finally { await owner.close(); }
    await browser.refresh();
    await a.waitForText('₱480.00');
    assert.ok(!(await a.pageText()).includes('₱580.00'), 'the agreement shows the new price');
    await openRequest(X.l40.id);
    await setDates(40, 40);
    assert.ok(/₱290\.00/.test(await quote()), 'a new quote does not use the new price');
  });
});

describe('Batch 4 — Cart and waitlist', () => {
  it('UI-169 Empty cart shows its empty state (FR-68, FR-69)', async () => {
    await as(R2, 'renter');
    await clearCart();
    await browser.url('/renter/cart');
    await a.waitForText('Your rental cart is empty');
    assert.ok(!(await $('form[wire\\:submit="checkout"] button[type="submit"]').isExisting()) || !(await $('form[wire\\:submit="checkout"] button[type="submit"]').isEnabled()), 'Send rental requests is active');
  });

  it('UI-170 Cart group selection updates only the selected owner\'s items (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await clearCart();
    await addDraft(X.lc1.id, 50);
    await addDraft(X.lo2.id, 50);
    const rows = await cartRows();
    const own = rows.find((r) => r.name.includes(X.lc1.name));
    const other = rows.find((r) => r.name.includes(X.lo2.name));
    if (!(await itemSelected(own.id))) { await a.clickWire('selectAll'); await browser.pause(1200); }
    const ownerIds = await browser.execute(() => Array.from(document.querySelectorAll('[id^="select-owner-"]')).map((c) => c.id));
    assert.equal(ownerIds.length, 2, 'two owner groups expected');
    const otherGroup = await browser.execute((id) => document.querySelector(`#select-item-${id}`).closest('[id^="cart-owner-"], section, div').querySelector('[id^="select-owner-"]')?.id
      || Array.from(document.querySelectorAll('[id^="select-owner-"]')).find((c) => c.closest('section,div').contains(document.querySelector(`#select-item-${id}`)))?.id, other.id);
    await a.scrollClick(`#${otherGroup}`);
    await browser.pause(1500);
    assert.ok(await itemSelected(own.id), 'the other owner\'s draft was deselected too');
    assert.ok(!(await itemSelected(other.id)), 'the group was not deselected');
    // The selected estimate must equal the remaining draft's own estimated total.
    const ownEstimate = await browser.execute((id) => {
      let node = document.querySelector(`#cart-item-title-${id}`);
      while (node && !/estimated total/.test(node.innerText)) node = node.parentElement;
      const m = node && node.innerText.match(/₱([\d,]+\.\d\d)\s*estimated total/);
      return m ? Number(m[1].replace(/,/g, '')) : null;
    }, own.id);
    const total = await selectedTotal();
    assert.equal(total, ownEstimate, `selected total ${total} is not only the first owner's draft (${ownEstimate})`);
  });

  it('UI-171 Changing cart selection clears checked acceptance (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await clearCart();
    await addDraft(X.lc1.id, 50);
    await addDraft(X.lc2.id, 50);
    const rows = await cartRows();
    if (!(await itemSelected(rows[0].id)) || !(await itemSelected(rows[1].id))) { await a.clickWire('selectAll'); await browser.pause(1200); }
    const both = await selectedTotal();
    if ((await (await $('#cart-review-toggle')).getAttribute('aria-expanded')) === 'false') await a.scrollClick('#cart-review-toggle');
    await a.scrollClick('#cart-accept-terms');
    assert.ok(await (await $('#cart-accept-terms')).isSelected());
    await a.scrollClick(`#select-item-${rows[1].id}`);
    await browser.pause(1500);
    if (await $('#cart-accept-terms').isDisplayed()) assert.ok(!(await (await $('#cart-accept-terms')).isSelected()), 'terms stayed checked');
    const one = await selectedTotal();
    assert.ok(one > 0 && one < both, `total did not drop to the remaining draft (${both} → ${one})`);
  });

  it('UI-172 Checkout requires saving edited draft dates first (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await clearCart();
    await addDraft(X.lc1.id, 50);
    const [row] = await cartRows();
    const before = await requestCount();
    await browser.url('/renter/cart');
    await browser.pause(1500);
    if (!(await itemSelected(row.id))) { await a.scrollClick(`#select-item-${row.id}`); await browser.pause(1000); }
    await browser.execute((id) => { const d = document.querySelector(`#cart-item-title-${id}`).closest('article, li, section, div'); d.querySelector('details')?.setAttribute('open', ''); }, row.id);
    await a.setField(`#cart-start-${row.id}`, a.daysFromNow(52));
    await a.setField(`#cart-end-${row.id}`, a.daysFromNow(53));
    if ((await (await $('#cart-review-toggle')).getAttribute('aria-expanded')) === 'false') await a.scrollClick('#cart-review-toggle');
    if (!(await (await $('#cart-accept-terms')).isSelected())) await a.scrollClick('#cart-accept-terms');
    await a.submitWireForm('checkout');
    await a.waitForText('Save your date and handover changes before sending requests.');
    assert.equal(await requestCount(), before);
  });

  it('UI-173 Checkout with no selected drafts is disabled (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await clearCart();
    await addDraft(X.lc1.id, 50);
    await addDraft(X.lc2.id, 50);
    const rows = await cartRows();
    if (!(await itemSelected(rows[0].id)) || !(await itemSelected(rows[1].id))) { await a.clickWire('selectAll'); await browser.pause(1200); }
    await a.clickWire('selectAll');
    await browser.pause(1500);
    assert.ok(!(await itemSelected(rows[0].id)) && !(await itemSelected(rows[1].id)), 'drafts still selected');
    assert.equal(await selectedTotal(), 0);
    if ((await (await $('#cart-review-toggle')).getAttribute('aria-expanded')) === 'false') await a.scrollClick('#cart-review-toggle');
    assert.ok(!(await (await $('form[wire\\:submit="checkout"] button[type="submit"]')).isEnabled()), 'Send rental requests is enabled');
  });

  it('UI-174 Bulk remove affects only the selected cart drafts (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await clearCart();
    for (const k of ['lc1', 'lc2', 'lc3']) await addDraft(X[k].id, 50);
    const rows = await cartRows();
    if (!(await itemSelected(rows[0].id))) { await a.clickWire('selectAll'); await browser.pause(1200); }
    const keep = rows.find((r) => r.name.includes(X.lc3.name));
    await a.scrollClick(`#select-item-${keep.id}`);
    await browser.pause(1200);
    await a.autoConfirm();
    await a.clickWire('removeSelected');
    await browser.pause(2500);
    await browser.refresh();
    await browser.pause(1500);
    assert.deepEqual((await cartRows()).map((r) => r.id), [keep.id]);
  });

  it('IT-45 Checkout of a subset keeps unselected drafts in Cart (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await clearCart();
    await addDraft(X.lc1.id, 56);
    await addDraft(X.lc2.id, 56);
    const rows = await cartRows();
    const send = rows.find((r) => r.name.includes(X.lc1.name));
    const stay = rows.find((r) => r.name.includes(X.lc2.name));
    if (await itemSelected(stay.id)) { await a.scrollClick(`#select-item-${stay.id}`); await browser.pause(1200); }
    if (!(await itemSelected(send.id))) { await a.scrollClick(`#select-item-${send.id}`); await browser.pause(1200); }
    if ((await (await $('#cart-review-toggle')).getAttribute('aria-expanded')) === 'false') await a.scrollClick('#cart-review-toggle');
    await a.scrollClick('#cart-accept-terms');
    await a.submitWireForm('checkout');
    await a.waitForText('Rental requests sent!');
    await browser.url('/renter/rental-requests');
    await a.waitForText(X.lc1.name);
    await browser.url('/renter/cart');
    await browser.pause(1500);
    assert.deepEqual((await cartRows()).map((r) => r.id), [stay.id]);
  });

  it('IT-46 Saving a second draft for the same listing updates the first (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await clearCart();
    // Fixture listings are open for 60 days, so both dates stay inside the window.
    await addDraft(X.lc3.id, 40);
    await addDraft(X.lc3.id, 43);
    const rows = await cartRows();
    assert.equal(rows.length, 1, 'two rows for the same listing');
    assert.equal(await (await $(`#cart-start-${rows[0].id}`)).getValue(), a.daysFromNow(43));
  });

  it('IT-44 Checkout with a price change refreshes the draft quote (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await clearCart();
    // Raise whatever the current price is (an earlier run already raised it once).
    await openRequest(X.l44.id);
    const current = Number((await quote()).match(/₱([\d,]+\.\d\d)\/day/)[1].replace(/,/g, ''));
    const raised = current + 50;
    const revised = `₱${(2 * raised * 1.1 + 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    await addDraft(X.l44.id, 58);
    const [row] = await cartRows();
    if (!(await itemSelected(row.id))) { await a.scrollClick(`#select-item-${row.id}`); await browser.pause(1000); }
    if ((await (await $('#cart-review-toggle')).getAttribute('aria-expanded')) === 'false') await a.scrollClick('#cart-review-toggle');
    await a.scrollClick('#cart-accept-terms');
    const owner = await second.open();
    try {
      await owner.login(O1.email, O1.password);
      await owner.setDailyPrice(X.l44.id, raised);
    } finally { await owner.close(); }
    await a.submitWireForm('checkout');
    await browser.pause(3000);
    assert.ok(!(await a.pageText()).includes('Rental requests sent!'), 'checkout went through with the old totals');
    assert.ok(/price or rental terms changed/i.test(await a.pageText()), 'no changed-terms message');
    assert.ok((await a.pageText()).includes(revised), `revised estimate ${revised} not shown`);
    assert.ok(!(await (await $('#cart-accept-terms')).isSelected()), 'acceptance was not cleared');
    assert.deepEqual((await cartRows()).map((r) => r.id), [row.id]);
  });

  it('UI-175 Leaving the waitlist removes the entry (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await browser.url('/renter/cart');
    await a.waitForText(X.lwl.name);
    const leave = await rowFor('[wire\\:click^="leaveWaitlist("]', X.lwl.name, 'wire:click');
    assert.ok(leave, 'no Leave waitlist button for the entry');
    await a.clickWire(leave);
    await browser.pause(2000);
    await browser.refresh();
    await browser.pause(1500);
    const waitlist = await browser.execute(() => document.querySelector('#waitlist-title')?.closest('section, div')?.innerText || '');
    assert.ok(!waitlist.includes(X.lwl.name), 'the entry is still listed');
  });

  it('IT-48 Review dates restores the saved waitlist period (FR-68, FR-69)', async () => {
    await as(RN, 'renter');
    await browser.url('/renter/cart');
    await a.waitForText(X.lwl2.name);
    // "Review dates" links carry ?waitlist=<entry id>; pick the one in this entry's row.
    const link = await rowFor('a[href*="waitlist="]', X.lwl2.name, 'href');
    assert.ok(link, 'no Review dates link for the entry');
    // The saved period as the cart lists it, e.g. "2027-01-04 01:00 – 2027-01-05 02:00".
    const saved = await browser.execute((name) => {
        const m = document.body.innerText.split(name)[1]?.match(/(\d{4}-\d{2}-\d{2}) \d{2}:\d{2} – (\d{4}-\d{2}-\d{2})/);
        return m ? [m[1], m[2]] : null;
      }, X.lwl2.name);
    assert.ok(saved, 'saved waitlist period not shown');
    await browser.url(link);
    await (await $('#start_date')).waitForExist({ timeout: 15000 });
    await browser.pause(1500);
    assert.equal(await (await $('#start_date')).getValue(), saved[0]);
    assert.equal(await (await $('#end_date')).getValue(), saved[1]);
    const delivery = await $('input[type="radio"][value="delivery"]');
    assert.ok(await delivery.isSelected(), 'delivery not restored');
  });

  it('IT-47 Cart accepts draft 50 and rejects a 51st distinct item (FR-68, FR-69)', async function () {
    this.timeout(3600000);
    await as(R2, 'renter');
    await clearCart();
    // 51 distinct published listings from Browse (other owners' items are fine for drafts).
    const ids = [];
    for (let page = 1; ids.length < 70 && page <= 12; page++) {
      await browser.url(`/listings?page=${page}`);
      await browser.pause(1500);
      const found = await browser.execute(() => Array.from(document.querySelectorAll('a[href*="/listings/"]')).map((l) => (l.getAttribute('href').match(/\/listings\/(\d+)$/) || [])[1]).filter(Boolean));
      for (const id of found) if (!ids.includes(id)) ids.push(id);
    }
    // Day 21: inside the usual 60-day availability window of most listings.
    let added = 0;
    for (const id of ids) {
      if (added === 50) break;
      try {
        await openRequest(id);
        await setDates(21, 21);
        await a.clickWire('addToCart');
        await a.waitForUrl(/\/renter\/cart/, 15000);
        added++;
      } catch { /* listing not bookable for that date: skip */ }
    }
    assert.equal(added, 50, `only ${added} drafts could be added`);
    await browser.url('/renter/cart');
    await browser.pause(2000);
    assert.equal((await cartRows()).length, 50);
    const extra = ids.slice(-1)[0];
    await openRequest(extra);
    await setDates(21, 21);
    await a.clickWire('addToCart');
    await a.waitForText('Your cart can hold up to 50 items');
    await clearCart();
  });
});

describe('Batch 4 — Payments and receipts', () => {
  const rental = (n) => fx.rentals[`p${n}`];
  // "Pending · <reference> · ₱…" in Payment proof history once a proof awaits verification.
  const pendingProof = (ref) => browser.waitUntil(async () => (await a.pageText()).includes(`Pending · ${ref} ·`), { timeout: 20000, timeoutMsg: `no pending proof with reference ${ref}` });
  const alreadyPending = async () => !(await $('#payment-reference').isExisting()) && /Payment proof history[\s\S]*Pending ·/.test(await a.pageText());
  async function submitProof(n, reference, file = PNG()) {
    await browser.url(`/renter/rentals/${rental(n)}`);
    await browser.pause(2000);
    // An earlier run of the same test already submitted this booking's proof: keep it.
    if (await alreadyPending()) return;
    await (await $('#payment-reference')).waitForExist({ timeout: 20000 });
    await a.setField('#payment-reference', reference);
    await a.upload('#payment-proof', file);
    await browser.pause(3000);
    await a.submitWireForm('submitPaymentProof');
    await browser.pause(3000);
  }

  before(() => as(RN, 'renter'));

  it('UI-188 Payment reference accepts a single alphanumeric character (FR-41, FR-73, NFR-10, NFR-26)', async () => {
    await browser.url(`/renter/rentals/${rental(1)}`);
    await browser.pause(2000);
    // One letter; a re-run reads the letter the earlier run submitted.
    const earlier = (await a.pageText()).match(/Pending · ([A-Z0-9]) ·/);
    const ref = earlier ? earlier[1] : String.fromCharCode(65 + (Date.now() % 26));
    await submitProof(1, ref);
    await pendingProof(ref);
  });

  it('UI-189 Payment reference accepts 100 characters and stops at 101 (FR-41, FR-73, NFR-10, NFR-26)', async () => {
    const ref = `${T}${'K'.repeat(101 - T.length)}`;
    await browser.url(`/renter/rentals/${rental(2)}`);
    await (await $('#payment-reference')).click();
    await browser.keys(ref.split(''));
    const kept = await (await $('#payment-reference')).getValue();
    assert.equal(kept.length, 100);
    await a.upload('#payment-proof', PNG());
    await browser.pause(3000);
    await a.submitWireForm('submitPaymentProof');
    await a.waitForText('Payment proof submitted');
    await a.waitForText(kept);
  });

  it('UI-190 Payment reference is normalized to uppercase (FR-41, FR-73, NFR-10, NFR-26)', async () => {
    const ref = `${T.toLowerCase()}-a.b_c/d`;
    await submitProof(3, ref);
    await pendingProof(ref.toUpperCase());
  });

  it('UI-191 A reference beginning with punctuation is rejected (FR-41, FR-73, NFR-10, NFR-26)', async () => {
    await submitProof(4, '-REF123');
    assert.ok(await waitFieldError('#payment-reference'), 'no reference error');
    assert.ok(!(await a.pageText()).includes('Payment proof submitted'));
  });

  it('IT-55 Duplicate reference on a different booking is rejected (FR-41, FR-73, NFR-10, NFR-26)', async () => {
    await submitProof(4, `${T.toLowerCase()}-a.b_c/d`); // UI-190's reference
    assert.ok(/already|recorded|awaiting/i.test(await waitFieldError('#payment-reference')));
    assert.ok(!(await a.pageText()).includes('Payment proof submitted'));
  });

  it('UI-192 Exact 5 MiB PDF proof is accepted (FR-41, FR-73, NFR-10, NFR-26)', async () => {
    const file = path.join(ARTIFACTS, 'photos', 'proof-5MiB.pdf');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const head = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n';
    const tail = 'trailer<</Root 1 0 R>>\n%%EOF\n';
    const size = 5242880;
    fs.writeFileSync(file, head + '%' + 'x'.repeat(size - head.length - tail.length - 2) + '\n' + tail);
    assert.equal(fs.statSync(file).size, size);
    await submitProof(5, `${T}-PDF5MIB`, file);
    await pendingProof(`${T}-PDF5MIB`);
  });

  it('IT-56 Waiting for proof review hides the wallet switcher (FR-41, FR-73, NFR-10, NFR-26)', async () => {
    await browser.url(`/renter/rentals/${rental(6)}`);
    await browser.pause(2000);
    if (!(await alreadyPending())) {
      await (await $('#payment-wallet')).waitForExist({ timeout: 20000 });
      const alt = await browser.execute((name) => Array.from(document.querySelectorAll('#payment-wallet option')).find((o) => o.textContent.includes(name) || /maya/i.test(o.textContent))?.value, fx.meta.secondWallet);
      assert.ok(alt, 'the second wallet is not offered');
      await a.setField('#payment-wallet', alt);
      await browser.pause(2500);
      await a.setField('#payment-reference', `${T}-WALLET2`);
      await a.upload('#payment-proof', PNG());
      await browser.pause(3000);
      await a.submitWireForm('submitPaymentProof');
    }
    await pendingProof(`${T}-WALLET2`);
    await browser.refresh();
    await browser.pause(2000);
    assert.ok(!(await $('#payment-wallet').isExisting()), 'the wallet switcher is still available');
    // The renter page no longer names the wallet once proof is pending; the admin transaction
    // record shows the submission's destination.
    await freshSession();
    await asAdmin();
    await browser.url(`/admin/rentals/${rental(6)}`);
    await browser.execute(() => Array.from(document.querySelectorAll('button, a')).find((b) => /^2\.\s*Payments/.test(b.textContent.trim()))?.click());
    await a.waitForText(`Payment destination: owner's Maya account, ${fx.meta.secondWallet}.`);
  });

  describe('owner side of the submitted proofs', () => {
    before(() => as(O1, 'owner'));

    it('UI-193 Owner confirmation requires the funds-received checkbox (FR-41, FR-73, NFR-10, NFR-26)', async () => {
      await browser.url(`/owner/rentals/${rental(1)}`);
      await a.waitForText('Confirm funds received');
      await a.confirmDialogAction('confirmPaymentReceipt(').catch(() => {});
      await browser.pause(1500);
      const trigger = await browser.execute(() => Array.from(document.querySelectorAll('button')).find((b) => /Confirm funds received/.test(b.textContent) && b.offsetParent));
      if (trigger) await browser.execute((b) => b.click(), trigger);
      await browser.pause(2000);
      assert.ok(await waitFieldError('input[type="checkbox"][wire\\:model="owner_funds_received"]'), 'no acknowledgment error');
      await browser.refresh();
      assert.ok(!/Payment confirmed/.test(await a.pageText()), 'the booking was marked paid');
    });

    it('UI-194 Correction reason is required before rejecting a wallet proof (FR-41, FR-73, NFR-10, NFR-26)', async () => {
      await browser.url(`/owner/rentals/${rental(2)}`);
      const reason = await $('textarea[id^="payment-rejection-"]');
      await reason.waitForExist({ timeout: 20000 });
      await a.autoConfirm();
      const form = await browser.execute(() => document.querySelector('textarea[id^="payment-rejection-"]').closest('form').getAttribute('wire:submit'));
      await a.scrollClick(`form[wire\\:submit="${form}"] button[type="submit"]`);
      await browser.pause(1500);
      assert.ok(await browser.execute(() => document.querySelector('textarea[id^="payment-rejection-"]').validity.valueMissing), 'empty reason not blocked');
      await browser.refresh();
      await (await $('textarea[id^="payment-rejection-"]')).waitForExist({ timeout: 20000, timeoutMsg: 'the proof is no longer pending' });
    });

    it('UI-195 Proof correction reason caps typing at 1,000 characters (FR-73, NFR-10)', async () => {
      await browser.url(`/owner/rentals/${rental(3)}`);
      const sel = 'textarea[id^="payment-rejection-"]';
      await (await $(sel)).waitForExist({ timeout: 20000 });
      await (await $(sel)).click();
      await browser.keys('c'.repeat(1001).split(''));
      assert.equal((await (await $(sel)).getValue()).length, 1000);
    });
  });
});
