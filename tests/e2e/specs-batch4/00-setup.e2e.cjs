// Batch 4 test data on the live site, created through the UI. Owner O1 = hosted renter1 (Owner
// workspace), owner O2 = hosted renter4 (spare), renter R = hosted renter2, renter R2 = hosted renter3.
// Re-running skips what fixtures.json already records.
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, loginAs } = require('../support/session.cjs');
const L = require('../support/listing-form.cjs');
const R = require('../support/rental-flow.cjs');
const { solidPng } = require('../support/png.cjs');

const ARTIFACTS = process.env.E2E_ARTIFACTS;
const FILE = path.join(ARTIFACTS, 'fixtures.json');
const fx = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
fx.prefix = fx.prefix || `QD${Date.now().toString(36).slice(-4).toUpperCase()}`;
fx.listings = fx.listings || {};
fx.requests = fx.requests || {};
fx.rentals = fx.rentals || {};
fx.meta = fx.meta || {};
const save = () => fs.writeFileSync(FILE, JSON.stringify(fx, null, 2));
const T = fx.prefix;
const acct = (k) => ({ email: process.env[`E2E_${k}_EMAIL`], password: process.env[`E2E_${k}_PASSWORD`] });
const O1 = acct('OWNER');
const O2 = acct('SPARE');
const RN = acct('RENTER');
const R2 = acct('RENTER2');
const NASUGBU = [14.0717, 120.6326];
const as = async (who, iface) => { await freshSession(); await loginAs(who.email, iface, who.password); };

// Hourly request through the listing's request modal.
async function requestHourly(listingId, startIn, start, end, endIn = startIn) {
  await browser.url(`/listings/${listingId}`);
  await a.scrollClick('button[aria-controls="rental-request-modal"]');
  await (await $('#start_date')).waitForDisplayed({ timeout: 15000 });
  if (await $('#rental-unit option[value="hour"]').isExisting()) await a.setField('#rental-unit', 'hour');
  await browser.pause(800);
  await a.setField('#start_date', a.daysFromNow(startIn));
  await browser.pause(600);
  await a.setField('#end_date', a.daysFromNow(endIn));
  await browser.pause(600);
  await a.setField('#start-time', start);
  await browser.pause(600);
  await a.setField('#end-time', end);
  await browser.pause(800);
  await a.scrollClick('#accept_terms');
  await browser.pause(800);
  await a.submitWireForm('submit');
  try {
    await a.waitForUrl(/\/renter\/rental-requests/, 15000);
  } catch {
    const errors = await browser.execute(() => Array.from(document.querySelectorAll('ul.text-rose-600, [role="alert"]')).map((e) => e.innerText.trim()).filter(Boolean));
    if (errors.length) throw new Error(`request refused: ${errors.join(' | ')}`);
    await a.submitWireForm('submit');
    await a.waitForUrl(/\/renter\/rental-requests/, 20000);
  }
  await a.waitForText('Rental request sent');
  return browser.waitUntil(() => browser.execute(() => {
    const ids = Array.from(document.querySelectorAll('[wire\\:click^="startCancelling("]')).map((el) => Number((el.getAttribute('wire:click').match(/\((\d+)\)/) || [])[1])).filter(Boolean);
    return ids.length ? Math.max(...ids) : false;
  }), { timeout: 15000 });
}

// Listings by owner O1 unless `owner: 'O2'`.
function plan() {
  const base = { deposit: 100, brand: 'QA', model: 'Fixture', coords: NASUGBU };
  const P = {
    l300: { name: `${T} Daily 300`, price: 300, maxDays: 3, until: a.daysFromNow(60) },
    lfut: { name: `${T} Opens Later`, price: 250, from: a.daysFromNow(5), until: a.daysFromNow(20) },
    lhour: { name: `${T} Hour Only`, price: 400, hourly: 50, dailyOff: true, maxDays: 1 },
    l917: { name: `${T} Nine To Five`, price: 400, hourly: 40, hoursFrom: '09:00', hoursUntil: '17:00' },
    l818: { name: `${T} Eight To Six`, price: 400, hourly: 40, hoursFrom: '08:00', hoursUntil: '18:00', maxDays: 3 },
    l125: { name: `${T} Hourly 125`, price: 900, hourly: 125.5, deposit: 100 },
    l60m: { name: `${T} Sixty Million`, price: 60000000, maxDays: 3 },
    ldel: { name: `${T} Delivery Only`, price: 220, delivery: true, pickup: false },
    ldec: { name: `${T} Decline Fixture`, price: 200 },
    lagr: { name: `${T} Agreement Fixture`, price: 200 },
    ladj: { name: `${T} Adjacent Hours`, price: 400, hourly: 30 },
    lwl: { name: `${T} Waitlist One`, price: 210 },
    lwl2: { name: `${T} Waitlist Two`, price: 215, delivery: true },
    l36: { name: `${T} Price Change`, price: 200 },
    l37: { name: `${T} Paused While Open`, price: 200 },
    l40: { name: `${T} Agreement Price`, price: 240 },
    l44: { name: `${T} Cart Price Change`, price: 260 },
    lc1: { name: `${T} Cart One`, price: 150 },
    lc2: { name: `${T} Cart Two`, price: 160 },
    lc3: { name: `${T} Cart Three`, price: 170 },
    lo2: { name: `${T} Other Owner Item`, price: 180, owner: 'O2' },
  };
  for (let i = 1; i <= 6; i++) P[`lp${i}`] = { name: `${T} Pay Fixture ${i}`, price: 150 + i };
  for (const k of Object.keys(P)) P[k] = { ...base, ...P[k] };
  return P;
}

describe('Batch 4 test data (setup)', function () {
  this.timeout(7200000);

  it('SETUP-B4-01 owners publish the batch 4 listings and O1 gets a second wallet', async () => {
    const P = plan();
    for (const who of ['O1', 'O2']) {
      const todo = Object.entries(P).filter(([k, d]) => (d.owner || 'O1') === who && !fx.listings[k]);
      if (!todo.length) continue;
      await as(who === 'O1' ? O1 : O2, 'owner');
      for (const [key, d] of todo) {
        const id = await L.createListing(d);
        fx.listings[key] = { id, name: d.name, price: d.price };
        save();
      }
    }
    if (!fx.meta.secondWallet) {
      await as(O1, 'owner');
      await browser.url('/owner/payments');
      await a.waitForText('Saved Payment QR');
      await a.clickWire('toggleWalletForm');
      await (await $('#owner-payment-provider')).waitForDisplayed({ timeout: 15000 });
      await a.setField('#owner-payment-provider', 'maya');
      await a.type('#owner-payment-account-name', `${T} Maya Wallet`);
      await a.upload('#owner-payment-qr', solidPng(path.join(ARTIFACTS, 'photos'), 'maya-qr.png', [30, 140, 90]));
      await browser.pause(2500);
      const enabled = await $('input[type="checkbox"][wire\\:model="enabled"]');
      if (!(await enabled.isSelected())) await a.scrollClick('input[type="checkbox"][wire\\:model="enabled"]');
      await a.submitWireForm('save');
      await a.waitForText('Payment QR settings saved.');
      fx.meta.secondWallet = `${T} Maya Wallet`;
      save();
    }
  });

  it('SETUP-B4-02 renters send the fixture requests', async () => {
    const X = fx.listings;
    const want = [
      ['dec1', RN, () => R.requestRental(X.ldec.id, 10, 2)],
      ['dec2', RN, () => R.requestRental(X.ldec.id, 13, 2)],
      ['dec3', RN, () => R.requestRental(X.ldec.id, 16, 2)],
      ['agr', RN, () => R.requestRental(X.lagr.id, 10, 2)],
      ['a40', RN, () => R.requestRental(X.l40.id, 10, 2)],
      ['adj', RN, () => requestHourly(X.ladj.id, 6, '09:00', '10:00')],
      ['ovl', RN, () => requestHourly(X.ladj.id, 7, '09:00', '11:00')],
      ['wl', R2, () => R.requestRental(X.lwl.id, 20, 2)],
      ['wl2', R2, () => R.requestRental(X.lwl2.id, 25, 2)],
    ];
    for (let i = 1; i <= 6; i++) want.push([`p${i}`, RN, () => R.requestRental(X[`lp${i}`].id, 8 + i, 2)]);
    for (const who of [RN, R2]) {
      const todo = want.filter(([k, w]) => w === who && !fx.requests[k]);
      if (!todo.length) continue;
      await as(who, 'renter');
      for (const [key, , make] of todo) { fx.requests[key] = await make(); save(); }
    }
  });

  it('SETUP-B4-03 owner sends the requests for agreement (pay fixtures are accepted by both)', async () => {
    if (fx.meta.agreementsSent) return;
    await as(O1, 'owner');
    for (const key of ['agr', 'a40', 'adj', 'ovl', 'wl', 'wl2']) await R.sendForAgreement(fx.requests[key]);
    for (let i = 1; i <= 6; i++) {
      await R.sendForAgreement(fx.requests[`p${i}`]);
      await R.acceptAgreement('owner', fx.requests[`p${i}`]);
    }
    fx.meta.agreementsSent = true;
    save();
  });

  it('SETUP-B4-04 renter accepts the pay fixtures (they become Payment Pending) and joins two waitlists', async () => {
    await as(RN, 'renter');
    for (let i = 1; i <= 6; i++) {
      if (fx.rentals[`p${i}`]) continue;
      await R.acceptAgreement('renter', fx.requests[`p${i}`]);
      fx.rentals[`p${i}`] = await R.rentalIdFor(fx.listings[`lp${i}`].name);
      save();
    }
    // Waitlist entries on the dates R2's requests hold.
    for (const [key, listing, startIn, delivery] of [['wl', 'lwl', 20, false], ['wl2', 'lwl2', 25, true]]) {
      if (fx.meta[`waitlist_${key}`]) continue;
      await browser.url(`/listings/${fx.listings[listing].id}`);
      await a.scrollClick('button[aria-controls="rental-request-modal"]');
      await (await $('#start_date')).waitForDisplayed({ timeout: 15000 });
      await a.setField('#start_date', a.daysFromNow(startIn));
      await browser.pause(700);
      await a.setField('#end_date', a.daysFromNow(startIn + 1));
      await browser.pause(700);
      if (delivery) { await a.scrollClick('input[type="radio"][wire\\:model\\.live="fulfillment_method"][value="delivery"]'); await browser.pause(700); }
      await a.clickWire('joinWaitlist');
      await a.waitForUrl(/\/renter\/cart/);
      fx.meta[`waitlist_${key}`] = { startIn, days: 2, delivery };
      save();
    }
  });
});
