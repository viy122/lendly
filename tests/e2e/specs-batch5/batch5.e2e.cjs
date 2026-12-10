// Batch 5 of the expanded test cases: scheduling and handover, cancellation, returns and condition
// records, and disputes, on the live site. Data comes from 00-setup (same run). Owner O1 = renter1,
// renter R = renter2, admin = the system admin account.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, loginAs, asAdmin } = require('../support/session.cjs');
const { sizedPng } = require('../support/png.cjs');

const ARTIFACTS = process.env.E2E_ARTIFACTS;
const FILE = path.join(ARTIFACTS, 'fixtures.json');
let fx;
let T;
// Root hooks also run around 00-setup (same worker), so the data is (re)loaded before each test.
beforeEach(function () {
  if (/^SETUP/.test(this.currentTest.title)) return;
  fx = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  T = fx.prefix;
});
const save = () => fs.writeFileSync(FILE, JSON.stringify(fx, null, 2));
const acct = (k) => ({ email: process.env[`E2E_${k}_EMAIL`], password: process.env[`E2E_${k}_PASSWORD`] });
const O1 = acct('OWNER');
const RN = acct('RENTER');
const as = async (who, iface) => { await freshSession(); await loginAs(who.email, iface, who.password); };
const rental = (k) => fx.rentals[k];
// Day n of s1's request timeline (s1 runs from day 10 to day 12), as a date from today.
const S1 = (n) => {
  const shift = Math.round((new Date(`${a.daysFromNow(0)}T00:00:00`) - new Date(`${fx.s1Base || a.daysFromNow(0)}T00:00:00`)) / 86400000);
  return a.daysFromNow(n - shift);
};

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
const validity = (sel) => browser.execute((s) => {
  const el = document.querySelector(s);
  const v = el.validity;
  return { valid: v.valid, valueMissing: v.valueMissing, rangeOverflow: v.rangeOverflow, rangeUnderflow: v.rangeUnderflow, message: el.validationMessage };
}, sel);
// Types n letters through WebDriver keys and returns the length the field kept.
async function typeLength(sel, n, ch = 'a') {
  const el = await $(sel);
  await el.waitForExist({ timeout: 20000 });
  await el.scrollIntoView({ block: 'center' });
  await el.setValue(ch.repeat(n));
  return (await el.getValue()).length;
}
const hasText = async (text) => (await a.pageText()).includes(text);
const badgeTexts = () => browser.execute(() => Array.from(document.querySelectorAll('span, p')).filter((e) => !e.children.length).map((e) => e.textContent.trim()));

// Exchange-schedule helpers (renter or owner booking page).
const timeSel = (k) => `#exchange-time-${rental(k)}`;
const addrSel = (k) => `#exchange-address-${rental(k)}`;
const notesSel = (k) => `#exchange-notes-${rental(k)}`;
async function openProposal(iface, k) {
  await browser.url(`/${iface}/rentals/${rental(k)}`);
  await a.clickWire('startProposal');
  await (await $(timeSel(k))).waitForDisplayed({ timeout: 15000 });
}
async function propose(k, when, address, notes = '') {
  await a.setField(timeSel(k), when);
  await a.setField(addrSel(k), address);
  if (notes) await a.setField(notesSel(k), notes);
  await browser.pause(500);
  await a.submitWireForm('propose');
}
const NO_SCHEDULE = 'No pickup or delivery schedule has been proposed.';

describe('Batch 5: scheduling and handover', function () {
  this.timeout(600000);

  it('UI-196 Schedule requires a nonblank address (FR-18, FR-43, FR-44)', async () => {
    await as(RN, 'renter');
    await openProposal('renter', 's1');
    await propose('s1', `${S1(11)}T10:00`, '     ');
    const error = await waitFieldError(addrSel('s1'));
    assert.match(error, /required/i);
    await browser.refresh();
    await a.waitForText(NO_SCHEDULE);
  });

  it('UI-197 Schedule rejects a past time (FR-18, FR-43, FR-44)', async () => {
    await openProposal('renter', 's1');
    await propose('s1', `${a.daysFromNow(-1)}T10:00`, 'QA Nasugbu town plaza');
    const error = await waitFieldError(timeSel('s1'));
    assert.match(error, /future/i);
    await browser.refresh();
    await a.waitForText(NO_SCHEDULE);
  });

  it('UI-198 Schedule rejects a future date outside the booking window (FR-18, FR-43, FR-44)', async () => {
    // s1 runs from day +10 to day +12; the day after the last rental day is day +13.
    await openProposal('renter', 's1');
    await propose('s1', `${S1(13)}T10:00`, 'QA Nasugbu town plaza');
    const error = await waitFieldError(timeSel('s1'));
    assert.match(error, /within the rental period/i);
    await browser.refresh();
    await a.waitForText(NO_SCHEDULE);
  });

  it('UI-199 Exchange address caps typing at 500 characters (FR-18, NFR-10)', async () => {
    await openProposal('renter', 's1');
    assert.equal(await typeLength(addrSel('s1'), 501), 500);
  });

  it('UI-200 Exchange notes caps typing at 1,000 characters (FR-18, NFR-10)', async () => {
    await openProposal('renter', 's1');
    assert.equal(await typeLength(notesSel('s1'), 1001, 'n'), 1000);
  });

  it('IT-60 A revised proposal resets earlier confirmations (FR-18, FR-43, FR-44)', async () => {
    // Renter proposes and confirms; the owner then proposes a different time and address.
    await openProposal('renter', 's1');
    await propose('s1', `${S1(11)}T10:00`, `${T} renter address A`);
    await a.waitForText('Proposed schedule — awaiting confirmation');
    await a.clickWire(await browser.execute(() => document.querySelector('[wire\\:click^="confirm("]').getAttribute('wire:click')));
    await a.waitForText('Renter: Confirmed');
    await as(O1, 'owner');
    await openProposal('owner', 's1');
    await propose('s1', `${S1(11)}T14:00`, `${T} owner address B`);
    await a.waitForText(`Address: ${T} owner address B`);
    await a.waitForText('Owner: Awaiting confirmation · Renter: Awaiting confirmation');
    await as(RN, 'renter');
    await browser.url(`/renter/rentals/${rental('s1')}`);
    await a.waitForText(`Address: ${T} owner address B`);
    await a.waitForText('Renter: Awaiting confirmation');
    assert.ok(await $('[wire\\:click^="confirm("]').isExisting(), 'the renter is not asked to confirm the revision');
  });

  it('IT-61 Renter confirmation alone keeps a booking paid (FR-18, FR-43, FR-44)', async () => {
    await browser.url(`/renter/rentals/${rental('s2')}`);
    await a.clickWire('confirmPickup');
    await a.waitForText('You confirmed handover');
    await browser.refresh();
    await a.waitForText('Waiting on owner confirmation');
    assert.ok((await badgeTexts()).includes('Paid'), 'the booking no longer shows Paid');
    assert.ok(!(await $('[wire\\:click="confirmReturn"]').isExisting()), 'the booking became active');
  });
});

describe('Batch 5: cancellation', function () {
  this.timeout(600000);

  // The cards for the two "Pending Cancel" requests (same listing, different dates).
  const pendingCards = () => browser.execute((name) => Array.from(document.querySelectorAll('div, li, article'))
    .filter((el) => el.innerText.includes(name) && el.innerText.includes('Reason:')
      && !Array.from(el.children).some((c) => c.innerText.includes(name) && c.innerText.includes('Reason:')))
    .map((el) => el.innerText), `${T} Pending Cancel`);

  it('UI-201 Pending-request reason is optional and has a 500-character input cap (FR-34, FR-35, FR-37, FR-84)', async () => {
    await as(RN, 'renter');
    for (const [k, reason] of [['q1', ''], ['q2', 'b'.repeat(501)]]) {
      const id = fx.requests[k];
      await browser.url('/renter/rental-requests');
      await a.clickWire(`startCancelling(${id})`);
      const sel = `#cancellation-reason-${id}`;
      await (await $(sel)).waitForDisplayed({ timeout: 15000 });
      if (reason) assert.equal(await typeLength(sel, 501, 'b'), 500);
      await a.autoConfirm();
      await a.submitWireForm(`cancel(${id})`);
      await browser.pause(400);
      await a.acceptDialogIfOpen();
      await browser.waitUntil(async () => !(await $(`[wire\\:click="startCancelling(${id})"]`).isExisting()), { timeout: 20000, timeoutMsg: `request ${k} was not cancelled` });
    }
    await browser.url('/renter/rental-requests?filter=cancelled');
    await browser.pause(1500);
    const cards = await pendingCards();
    assert.ok(cards.some((c) => c.includes('No reason provided.')), 'the blank-reason cancellation is missing');
    assert.ok(cards.some((c) => c.includes(`Reason: ${'b'.repeat(500)}`) && !c.includes('b'.repeat(501))), 'the 500-character reason was not recorded');
  });

  it('UI-202 Confirmed-booking cancellation reason caps entry at 500 characters (FR-34, FR-35, FR-37, FR-84)', async () => {
    await browser.url(`/renter/rentals/${rental('s1')}`);
    await a.clickWire("$toggle('showCancelForm')");
    assert.equal(await typeLength('#cancellation_reason', 501, 'c'), 500);
    await a.clickWire("$set('showCancelForm', false)");
    await browser.refresh();
    assert.ok(!(await hasText('This booking was cancelled.')));
  });

  it('UI-205 Dismissing the cancel confirmation keeps the booking (FR-34, FR-35, FR-37, FR-84)', async () => {
    await as(RN, 'renter');
    await browser.url(`/renter/rentals/${rental('s4')}`);
    await a.clickWire("$toggle('showCancelForm')");
    await a.type('#cancellation_reason', 'QA: checking the dismiss path');
    // The driver session auto-accepts native dialogs, so answer the confirm as Cancel in the page
    // and record its question.
    await browser.execute(() => { window.__confirmAsked = null; window.confirm = (q) => { window.__confirmAsked = q; return false; }; });
    await a.scrollClick('[wire\\:click="cancelRental"]');
    await browser.pause(1500);
    const prompt = await browser.execute(() => window.__confirmAsked || '');
    assert.match(prompt, /Are you sure you want to cancel this booking\?/);
    await browser.pause(2000);
    await browser.refresh();
    await a.waitForText('Cancel this booking');
    assert.ok(!(await hasText('This booking was cancelled.')), 'the booking was cancelled');
    assert.ok(!(await hasText('Cancellation request:')), 'a cancellation was recorded');
  });

  it('UI-203 Close-window cancellation rejects a blank reason (FR-34, FR-35, FR-37, FR-84)', async () => {
    await browser.url(`/renter/rentals/${rental('c1')}`);
    await a.clickWire("$toggle('showCancelForm')");
    await a.waitForText('Reason for cancellation (required)');
    await a.clickWire('cancelRental');
    const error = await waitFieldError('#cancellation_reason');
    assert.match(error, /required/i);
    await browser.refresh();
    await browser.pause(1500);
    assert.ok(!(await hasText('Cancellation request:')), 'a pending cancellation review was created');
  });

  it('UI-206 Cancellation review notes caps typing at 1,000 characters (FR-84, NFR-10)', async () => {
    // Prerequisite: the renter requests cancellation of the packed booking with a reason.
    if (!fx.meta || !fx.meta.c1Requested) {
      await browser.url(`/renter/rentals/${rental('c1')}`);
      await a.clickWire("$toggle('showCancelForm')");
      await a.type('#cancellation_reason', 'QA: plans changed, requesting cancellation for review.');
      await a.clickWire('cancelRental');
      await a.waitForText('Cancellation requested');
      fx.meta = { ...(fx.meta || {}), c1Requested: true };
      save();
    }
    await as(O1, 'owner');
    await browser.url(`/owner/rentals/${rental('c1')}`);
    await a.waitForText('Cancellation request: pending');
    assert.equal(await typeLength('#cancellation-review-notes', 1001, 'r'), 1000);
  });

  it('UI-204 Booking cancellation is unavailable after handover (FR-34, FR-35, FR-37, FR-84)', async () => {
    await as(RN, 'renter');
    await browser.url(`/renter/rentals/${rental('s3')}`);
    await a.waitForText('Owner confirmed handover');
    assert.ok(!(await $(`[wire\\:click="$toggle('showCancelForm')"]`).isExisting()), 'the cancel action is still offered');
    assert.ok(!(await hasText('Cancel this booking')));
  });
});

describe('Batch 5: returns, condition and deposits', function () {
  this.timeout(600000);

  const AFTER_FORM = 'Record condition after rental';
  async function afterForm(k, { damage = false } = {}) {
    await browser.url(`/owner/rentals/${rental(k)}`);
    await a.waitForText(AFTER_FORM);
    if (damage) {
      await a.scrollClick('input[type="checkbox"][wire\\:model\\.live="after_has_damage"]');
      await (await $('#damage_type')).waitForDisplayed({ timeout: 15000 });
    }
  }
  async function saveAfter() {
    await browser.pause(500);
    await a.submitWireForm('recordAfterCondition');
    await browser.pause(2500);
  }
  async function assertAfterUnsaved(k) {
    await browser.url(`/owner/rentals/${rental(k)}`);
    // The form is replaced by the saved record once one exists.
    await a.waitForText(AFTER_FORM);
    assert.ok(await $('form[wire\\:submit="recordAfterCondition"]').isExisting(), 'an after-condition record was saved');
  }

  it('UI-207 After-condition damage fields become required when damage is declared (FR-21, FR-22, FR-77, FR-80, FR-81, FR-82)', async () => {
    await as(O1, 'owner');
    await afterForm('r1', { damage: true });
    await saveAfter();
    for (const sel of ['#damage_type', '#damage_description', '#damage_estimated_cost']) {
      assert.match(await waitFieldError(sel), /required/i, `${sel} has no required error`);
    }
    await assertAfterUnsaved('r1');
  });

  it('UI-208 Damage estimate rejects a negative cent (FR-21, FR-22, FR-77, FR-80, FR-81, FR-82)', async () => {
    await afterForm('r1', { damage: true });
    await a.setField('#damage_type', 'QA scratch');
    await a.setField('#damage_description', 'QA: small scratch on the casing.');
    await a.setField('#damage_estimated_cost', '-0.01');
    await saveAfter();
    assert.match(await waitFieldError('#damage_estimated_cost'), /0/);
    await assertAfterUnsaved('r1');
  });

  it('UI-215 After-condition notes reject 1,001 characters (FR-21, FR-77, NFR-10)', async () => {
    await afterForm('r1');
    await a.setField('#after_notes', 'x'.repeat(1001));
    await saveAfter();
    await assertAfterUnsaved('r1');
  });

  it('UI-217 Damage type rejects 256 characters (FR-80, NFR-10)', async () => {
    await afterForm('r1', { damage: true });
    await a.setField('#damage_type', 't'.repeat(256));
    await a.setField('#damage_description', 'QA: valid description.');
    await a.setField('#damage_estimated_cost', '50');
    await saveAfter();
    assert.match(await waitFieldError('#damage_type'), /255/);
    await assertAfterUnsaved('r1');
  });

  it('UI-219 Damage description rejects 1,001 characters (FR-80, NFR-10)', async () => {
    await afterForm('r1', { damage: true });
    await a.setField('#damage_type', 'QA dent');
    await a.setField('#damage_description', 'd'.repeat(1001));
    await a.setField('#damage_estimated_cost', '50');
    await saveAfter();
    assert.match(await waitFieldError('#damage_description'), /1000|1,000/);
    await assertAfterUnsaved('r1');
  });

  it('UI-209 Damage estimate accepts a zero amount (FR-21, FR-22, FR-77, FR-80, FR-81, FR-82)', async () => {
    await afterForm('r2', { damage: true });
    await a.setField('#damage_type', 'QA cosmetic mark');
    await a.setField('#damage_description', 'QA: cosmetic mark, no repair needed.');
    await a.setField('#damage_estimated_cost', '0');
    await saveAfter();
    await a.waitForText('Damage reported');
    await a.waitForText('Estimated repair: ₱0.00');
  });

  it('UI-214 After-condition notes accept 1,000 characters (FR-21, FR-77, NFR-10)', async () => {
    const notes = 'n'.repeat(1000);
    await afterForm('r3');
    await a.setField('#after_notes', notes);
    await saveAfter();
    await a.waitForText('Condition after rental');
    assert.ok(await hasText(notes), 'the 1,000-character notes are not shown');
  });

  it('UI-216 Damage type accepts 255 characters (FR-80, NFR-10)', async () => {
    const type = 't'.repeat(255);
    await afterForm('r4', { damage: true });
    await a.setField('#damage_type', type);
    await a.setField('#damage_description', 'QA: valid description.');
    await a.setField('#damage_estimated_cost', '50');
    await saveAfter();
    await a.waitForText('Damage reported');
    assert.ok(await hasText(`${type}: QA: valid description.`), 'the 255-character type is not shown');
  });

  it('UI-218 Damage description accepts 1,000 characters (FR-80, NFR-10)', async () => {
    const text = 'd'.repeat(1000);
    await afterForm('r5', { damage: true });
    await a.setField('#damage_type', 'QA dent');
    await a.setField('#damage_description', text);
    await a.setField('#damage_estimated_cost', '50');
    await saveAfter();
    await a.waitForText('Damage reported');
    assert.ok(await hasText(`QA dent: ${text}`), 'the 1,000-character description is not shown');
  });

  it('UI-210 Condition photo larger than 4 MiB is blocked (FR-21, FR-22, FR-77, FR-80, FR-81, FR-82)', async () => {
    const big = sizedPng(path.join(ARTIFACTS, 'photos'), 'over-4mib.png', 4 * 1024 * 1024 + 50 * 1024);
    await as(O1, 'owner');
    await browser.url(`/owner/rentals/${rental('s4')}`);
    await a.waitForText('Record condition before rental');
    await a.upload('#before_photos', big);
    await browser.pause(6000);
    await a.submitWireForm('recordBeforeCondition');
    const error = await waitFieldError('#before_photos', 30000);
    assert.match(error, /4096|kilobytes|greater/i);
    await browser.refresh();
    await a.waitForText('Record condition before rental');
  });

  it('UI-213 Before-condition notes reject 1,001 characters (FR-77, NFR-10)', async () => {
    await browser.url(`/owner/rentals/${rental('s4')}`);
    await a.waitForText('Record condition before rental');
    await a.setField('#before_notes', 'x'.repeat(1001));
    await browser.pause(500);
    await a.submitWireForm('recordBeforeCondition');
    await browser.pause(3000);
    await browser.refresh();
    await a.waitForText('Record condition before rental');
    assert.ok(await $('form[wire\\:submit="recordBeforeCondition"]').isExisting(), 'a before-condition record was saved');
  });

  it('UI-212 Before-condition notes accept 1,000 characters (FR-77, NFR-10)', async () => {
    const notes = 'b'.repeat(1000);
    await browser.url(`/owner/rentals/${rental('s4')}`);
    await a.waitForText('Record condition before rental');
    await a.setField('#before_condition', 'good');
    await a.setField('#before_notes', notes);
    await browser.pause(500);
    await a.submitWireForm('recordBeforeCondition');
    await a.waitForText('Condition before rental');
    await browser.waitUntil(() => hasText(notes), { timeout: 20000, timeoutMsg: 'the 1,000-character notes are not shown' });
  });

  it('IT-71 Owner can close a return without renter acknowledgment (FR-21, FR-22, FR-78)', async () => {
    await as(O1, 'owner');
    await browser.url(`/owner/rentals/${rental('r6')}`);
    // Confirming the return turns the booking Returned, which removes the return panel.
    if (await $('[wire\\:click="confirmReturn"]').isExisting()) {
      await a.clickWire('confirmReturn');
      await browser.waitUntil(async () => !(await $('[wire\\:click="confirmReturn"]').isExisting()), { timeout: 20000, timeoutMsg: 'the return was not confirmed' });
    }
    await a.setField('#after_condition', 'good');
    await a.setField('#after_notes', 'QA: returned in good condition.');
    await browser.pause(500);
    await a.submitWireForm('recordAfterCondition');
    await a.waitForText('Condition after rental');
    await browser.refresh();
    await browser.waitUntil(async () => (await badgeTexts()).includes('Completed'), { timeout: 20000, timeoutMsg: 'the booking is not Completed' });
  });

  it('UI-211 Deposit receipt confirmation is hidden until release is recorded (FR-21, FR-22, FR-77, FR-80, FR-81, FR-82)', async () => {
    await as(RN, 'renter');
    await browser.url(`/renter/rentals/${rental('r6')}`);
    await a.waitForText('Security deposit');
    await a.waitForText('₱100.00');
    assert.ok(!(await hasText('Confirm deposit received')), 'the receipt confirmation is offered before release');
  });
});

describe('Batch 5: disputes and damage reports', function () {
  this.timeout(600000);

  const disputeCount = () => browser.execute(() => document.querySelectorAll('[wire\\:key^="dispute-"]').length);
  async function openDisputeForm(k) {
    await browser.url(`/renter/rentals/${rental(k)}`);
    await a.clickWire("$set('showDisputeForm', true)");
    await (await $('#dispute_reason')).waitForDisplayed({ timeout: 15000 });
  }
  const pickReason = async () => {
    const v = await browser.execute(() => Array.from(document.querySelectorAll('#dispute_reason option')).map((o) => o.value).find(Boolean));
    await a.setField('#dispute_reason', v);
  };

  it('UI-261 Dispute requires a reason and description (FR-29, NFR-10)', async () => {
    await as(RN, 'renter');
    await openDisputeForm('r6');
    const before = await disputeCount();
    await a.submitWireForm('createDispute');
    assert.match(await waitFieldError('#dispute_reason'), /required/i);
    assert.match(await waitFieldError('#dispute_description'), /required/i);
    await browser.refresh();
    await browser.pause(1500);
    assert.equal(await disputeCount(), before);
  });

  it('UI-260 Dispute description rejects 1,001 characters (FR-29, NFR-10)', async () => {
    await openDisputeForm('r6');
    const before = await disputeCount();
    await pickReason();
    await a.setField('#dispute_description', 'e'.repeat(1001));
    await browser.pause(500);
    await a.submitWireForm('createDispute');
    assert.match(await waitFieldError('#dispute_description'), /1000|1,000/);
    await browser.refresh();
    await browser.pause(1500);
    assert.equal(await disputeCount(), before);
  });

  it('UI-259 Dispute description accepts 1,000 characters (FR-29, NFR-10)', async () => {
    const text = 'd'.repeat(1000);
    await openDisputeForm('r6');
    await pickReason();
    await a.setField('#dispute_description', text);
    await browser.pause(500);
    await a.submitWireForm('createDispute');
    await a.waitForText('Your dispute has been submitted');
    assert.ok(await hasText(text), 'the full description is not shown');
  });

  async function adminResolveForm(k, resolution) {
    await browser.url(`/admin/disputes?rentalId=${rental(k)}`);
    await a.clickWire(await browser.execute(() => document.querySelector('[wire\\:click^="startResolving("]').getAttribute('wire:click')));
    await (await $('#resolution')).waitForDisplayed({ timeout: 15000 });
    await a.setField('#resolution', resolution);
    await browser.pause(1500);
  }

  it('UI-262 Other dispute resolution requires an explanation (FR-30, FR-46, FR-80, NFR-10)', async () => {
    await freshSession();
    await asAdmin();
    await adminResolveForm('r6', 'other');
    await (await $('#other-resolution')).waitForDisplayed({ timeout: 15000 });
    await a.submitWireForm('confirmResolve');
    await browser.pause(2000);
    const v = await validity('#other-resolution');
    const server = await fieldError('#other-resolution');
    assert.ok(v.valueMissing || /required/i.test(server), 'no required feedback for the explanation');
    await browser.refresh();
    await browser.pause(1500);
    assert.ok(await $('[wire\\:click^="startResolving("]').isExisting(), 'the dispute is no longer open');
  });

  it('UI-263 Other resolution text is limited to 1,000 characters (FR-30, FR-46, FR-80, NFR-10)', async () => {
    await adminResolveForm('r6', 'other');
    assert.equal(await typeLength('#other-resolution', 1001, 'o'), 1000);
  });

  it('UI-264 Partial deduction cannot exceed the deposit (FR-30, FR-46, FR-80, NFR-10)', async () => {
    // Prerequisite: r2 (₱300 deposit, zero-cost damage recorded in UI-209) is closed by the owner and
    // the renter disputes the damage claim.
    if (!fx.meta || !fx.meta.r2Disputed) {
      await as(O1, 'owner');
      await browser.url(`/owner/rentals/${rental('r2')}`);
      await a.clickWire('confirmReturn');
      await browser.pause(2500);
      await as(RN, 'renter');
      await browser.url(`/renter/rentals/${rental('r2')}`);
      await a.type('#damage_response_notes', 'QA: disputing the damage claim for the resolution checks.');
      await a.clickWire('disputeDamageClaim');
      await browser.pause(2500);
      fx.meta = { ...(fx.meta || {}), r2Disputed: true };
      save();
      await freshSession();
      await asAdmin();
    }
    await adminResolveForm('r2', 'partial_compensation');
    await (await $('#partial_amount')).waitForDisplayed({ timeout: 15000 });
    assert.equal(Number(await $('#partial_amount').getAttribute('max')), 300);
    await a.type('#partial_amount', '300.01');
    const over = await validity('#partial_amount');
    assert.ok(over.rangeOverflow, '300.01 is not flagged as above the maximum');
    await a.type('#partial_amount', '300');
    const exact = await validity('#partial_amount');
    assert.ok(!exact.rangeOverflow && exact.valid, 'the exact deposit amount is flagged');
  });

  it('UI-265 Partial deduction cannot be negative (FR-30, FR-46, FR-80, NFR-10)', async () => {
    await adminResolveForm('r2', 'partial_compensation');
    await (await $('#partial_amount')).waitForDisplayed({ timeout: 15000 });
    await a.type('#partial_amount', '-0.01');
    assert.ok((await validity('#partial_amount')).rangeUnderflow, '-0.01 is not flagged as below the minimum');
    await a.type('#partial_amount', '0');
    const zero = await validity('#partial_amount');
    assert.ok(!zero.rangeUnderflow && zero.valid, 'zero is flagged');
  });
});
