// Batch 5 test data on the live site, created through the UI. Owner O1 = hosted renter1 (Owner
// workspace), renter R = hosted renter2. Every booking is taken as far as its tests need:
// paid, handed over, packed or active. Re-running skips what fixtures.json already records.
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, loginAs } = require('../support/session.cjs');
const L = require('../support/listing-form.cjs');
const R = require('../support/rental-flow.cjs');

const ARTIFACTS = process.env.E2E_ARTIFACTS;
const FILE = path.join(ARTIFACTS, 'fixtures.json');
fs.mkdirSync(ARTIFACTS, { recursive: true });
const fx = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
fx.prefix = fx.prefix || `QE${Date.now().toString(36).slice(-4).toUpperCase()}`;
fx.listings = fx.listings || {};
fx.requests = fx.requests || {};
fx.rentals = fx.rentals || {};
fx.stage = fx.stage || {};
const save = () => fs.writeFileSync(FILE, JSON.stringify(fx, null, 2));
const T = fx.prefix;
const acct = (k) => ({ email: process.env[`E2E_${k}_EMAIL`], password: process.env[`E2E_${k}_PASSWORD`] });
const O1 = acct('OWNER');
const RN = acct('RENTER');
const NASUGBU = [14.0717, 120.6326];
const as = async (who, iface) => { await freshSession(); await loginAs(who.email, iface, who.password); };

// target: how far each booking goes. paid = payment confirmed; before = paid + before-condition record;
// handover = owner handed over (renter has not); packed = owner marked it packed; active = both confirmed.
const BOOKINGS = {
  s1: { name: 'Schedule Paid', startIn: 10, days: 3, target: 'paid' },
  // Replacement for s1, which run 1 of UI-205 cancelled (the browser auto-accepted its confirm).
  s4: { name: 'Cancel Dismiss', startIn: 13, days: 2, target: 'paid' },
  s2: { name: 'Renter Receipt', startIn: 11, days: 2, target: 'before' },
  s3: { name: 'Owner Handover', startIn: 11, days: 2, target: 'handover' },
  c1: { name: 'Close Window', startIn: 12, days: 2, target: 'packed' },
  r1: { name: 'Inspect Invalid', startIn: 8, days: 3, target: 'active' },
  r2: { name: 'Zero Damage', startIn: 8, days: 3, target: 'active', deposit: 300 },
  r3: { name: 'After Notes', startIn: 8, days: 3, target: 'active' },
  r4: { name: 'Damage Type', startIn: 8, days: 3, target: 'active' },
  r5: { name: 'Damage Text', startIn: 8, days: 3, target: 'active' },
  r6: { name: 'Owner Closes', startIn: 8, days: 3, target: 'active' },
};
const PENDING = { q1: 10, q2: 14 }; // two plain requests on the "Pending Cancel" listing
const ORDER = ['listed', 'requested', 'agreed', 'pending', 'paid', 'before', 'handover', 'packed', 'active'];
const at = (k, stage) => ORDER.indexOf(fx.stage[k] || '') >= ORDER.indexOf(stage);
const set = (k, stage) => { fx.stage[k] = stage; save(); };

describe('Batch 5 test data (setup)', function () {
  this.timeout(7200000);

  it('SETUP-B5-01 owner publishes the batch 5 listings', async () => {
    const plan = Object.entries(BOOKINGS).map(([k, b]) => [k, { name: `${T} ${b.name}`, price: 200, deposit: b.deposit || 100 }]);
    plan.push(['q', { name: `${T} Pending Cancel`, price: 190, deposit: 100 }]);
    const todo = plan.filter(([k]) => !fx.listings[k]);
    if (!todo.length) return;
    await as(O1, 'owner');
    for (const [k, d] of todo) {
      const id = await L.createListing({ brand: 'QA', model: 'Fixture', coords: NASUGBU, until: a.daysFromNow(60), ...d });
      fx.listings[k] = { id, name: d.name };
      save();
    }
  });

  it('SETUP-B5-02 renter sends the requests', async () => {
    const todo = Object.keys(BOOKINGS).filter((k) => !fx.requests[k]);
    const pend = Object.keys(PENDING).filter((k) => !fx.requests[k]);
    if (!todo.length && !pend.length) return;
    await as(RN, 'renter');
    for (const k of todo) {
      fx.requests[k] = await R.requestRental(fx.listings[k].id, BOOKINGS[k].startIn, BOOKINGS[k].days);
      // The day s1 was requested: its rental period is reckoned from here if tests run on a later day.
      if (k === 's1') fx.s1Base = a.daysFromNow(0);
      set(k, 'requested');
    }
    for (const k of pend) {
      fx.requests[k] = await R.requestRental(fx.listings.q.id, PENDING[k], 2);
      save();
    }
  });

  it('SETUP-B5-03 owner sends and accepts the agreements', async () => {
    const todo = Object.keys(BOOKINGS).filter((k) => !at(k, 'agreed'));
    if (!todo.length) return;
    await as(O1, 'owner');
    for (const k of todo) {
      await R.sendForAgreement(fx.requests[k]);
      await R.acceptAgreement('owner', fx.requests[k]);
      set(k, 'agreed');
    }
  });

  it('SETUP-B5-04 renter accepts the agreements and submits payment proof', async () => {
    const todo = Object.keys(BOOKINGS).filter((k) => !at(k, 'pending'));
    if (!todo.length) return;
    await as(RN, 'renter');
    for (const k of todo) {
      if (!fx.rentals[k]) {
        await R.acceptAgreement('renter', fx.requests[k]);
        fx.rentals[k] = await R.rentalIdFor(fx.listings[k].name);
        save();
      }
      await R.submitPayment(fx.rentals[k], `${T}-PAY-${k}`.toUpperCase());
      set(k, 'pending');
    }
  });

  it('SETUP-B5-05 owner confirms the payments and prepares each booking', async () => {
    const todo = Object.keys(BOOKINGS).filter((k) => !at(k, BOOKINGS[k].target === 'active' ? 'handover' : BOOKINGS[k].target));
    if (!todo.length) return;
    await as(O1, 'owner');
    for (const k of todo) {
      const id = fx.rentals[k];
      if (!at(k, 'paid')) { await R.confirmPayment(id); set(k, 'paid'); }
      const target = BOOKINGS[k].target;
      if (target === 'before') {
        await browser.url(`/owner/rentals/${id}`);
        await a.type('#before_notes', 'QA: checked before handover, no damage.');
        await a.submitWireForm('recordBeforeCondition');
        await a.waitForText('QA: checked before handover');
        set(k, 'before');
      } else if (target === 'handover' || target === 'active') {
        await R.ownerHandover(id);
        set(k, 'handover');
      } else if (target === 'packed') {
        await browser.url(`/owner/rentals/${id}`);
        await a.clickWire("advanceFulfillment('packed')");
        await a.waitForText('Preparation: Packed');
        set(k, 'packed');
      }
    }
  });

  it('SETUP-B5-06 renter confirms pickup on the bookings that must be active', async () => {
    const todo = Object.keys(BOOKINGS).filter((k) => BOOKINGS[k].target === 'active' && !at(k, 'active'));
    if (!todo.length) return;
    await as(RN, 'renter');
    for (const k of todo) {
      await R.renterPickup(fx.rentals[k]);
      set(k, 'active');
    }
  });
});
