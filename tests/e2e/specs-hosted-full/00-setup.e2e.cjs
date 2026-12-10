// Test data for running the Selenium suite against a hosted site, created through the UI with the
// hosted demo accounts (the local suite seeds the same scenarios straight into its throwaway
// database with fixtures/seed.php). Writes <artifacts>/fixtures.json in the same shape.
// Steps are named SETUP-nn; they are not test cases and are left out of the report.
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { ARTIFACTS, freshSession, loginAs } = require('../support/session.cjs');
const L = require('../support/listing-form.cjs');
const R = require('../support/rental-flow.cjs');

const env = (k) => {
  if (!process.env[k]) throw new Error(`Set ${k} in tests/e2e/.env.hosted`);
  return process.env[k];
};
const owner = { email: env('E2E_OWNER_EMAIL'), password: env('E2E_OWNER_PASSWORD') };
const renter = { email: env('E2E_RENTER_EMAIL'), password: env('E2E_RENTER_PASSWORD') };
const admin = { email: env('E2E_ADMIN_EMAIL'), password: env('E2E_ADMIN_PASSWORD') };
// Spare demo members for the wrong-password checks (no password needed; a lockout expires in 15 min).
const spare = (n) => ({ email: process.env[`E2E_SPARE${n}_EMAIL`] || `hosted.demo${60 + n}@tala.test` });

// A short tag keeps this run's items apart from earlier runs on the same site.
const TAG = `QA${Date.now().toString(36).slice(-4).toUpperCase()}`;
const item = (name) => `${TAG} ${name}`;

const fx = {
  prefix: TAG,
  admin,
  passwords: { [owner.email]: owner.password, [renter.email]: renter.password },
  users: {},
  listings: {},
  requests: {},
  rentals: {},
  dates: {
    drillStart: a.daysFromNow(5), drillEnd: a.daysFromNow(6),
    grillStart: a.daysFromNow(12), grillEnd: a.daysFromNow(13),
    drillExchange: `${a.daysFromNow(5)}T10:00`,
  },
};
const save = () => fs.writeFileSync(path.join(ARTIFACTS, 'fixtures.json'), JSON.stringify(fx, null, 2));

// Same items and prices as fixtures/seed.php, so the expected amounts match.
const LISTINGS = {
  tent: ['Camping Tent', 300], drone: ['Camera Drone', 1500], ladder: ['Aluminum Ladder', 250],
  projector: ['Projector', 400], speaker: ['Party Speaker', 350], sony: ['Mirrorless Camera', 500],
  bike: ['Mountain Bike', 600], kayak: ['Kayak', 700], guitar: ['Acoustic Guitar', 450],
  tripod: ['Camera Tripod', 150], suspicious: ['Suspicious Listing', 99], drill: ['Power Drill', 200],
  manila: ['City Scooter', 350, { location: 'Ermita, Manila' }], deliveryItem: ['Delivery Speaker', 320, { delivery: true }],
  grill: ['Portable Grill', 400],
  // Browser UI tests: a booking kept in Payment Pending for the payment-proof form checks (UI-16 to UI-18).
  proofLamp: ['Payment Proof Lamp', 250],
};

async function names(email) {
  await browser.url('/profile');
  return browser.execute(() => document.querySelector('#name')?.value);
}

describe('Hosted test data (setup)', function () {
  before(() => {
    fs.mkdirSync(ARTIFACTS, { recursive: true });
    a.ensureFixture();
  });

  it('SETUP-01 owner logs in and sets up the GCash wallet', async () => {
    await freshSession();
    await loginAs(owner.email, 'owner', owner.password);
    fx.users.owner = { email: owner.email, name: await names(owner.email) };
    await R.setupWallet(fx.users.owner.name);
    save();
  });

  it('SETUP-02 owner publishes the test listings', async () => {
    for (const [key, [name, price, extra]] of Object.entries(LISTINGS)) {
      if (fx.listings[key]) continue;
      const id = await L.createListing({ name: item(name), price, deposit: 1000, brand: 'QA', model: 'Fixture', ...(extra || {}) });
      fx.listings[key] = { id, name: item(name) };
      save();
    }
  });

  it('SETUP-03 renter sends the rental requests', async () => {
    await freshSession();
    await loginAs(renter.email, 'renter', renter.password);
    fx.users.renter = { email: renter.email, name: await names(renter.email) };
    // Only two member accounts exist on the hosted site: the renter also plays "renter 2"
    // wherever a second renter is not essential to the check.
    fx.users.renter2 = fx.users.renter;
    const plan = [
      ['reqDecline', 'projector', 5, 2], ['reqCancel', 'projector', 20, 2], ['reqAgree', 'speaker', 3, 2],
      // The bike starts at 12:00 AM tomorrow, so cancelling now is always inside the chargeable window
      // (the admin setting, 24 hours by default).
      ['pay', 'sony', 4, 2], ['cancelFee', 'bike', 1, 2, false, '00:00'], ['cancelFree', 'kayak', 10, 2], ['return', 'guitar', 1, 2],
      ['schedule', 'drill', 5, 2], ['delivery', 'deliveryItem', 8, 2, true], ['admin', 'grill', 12, 2],
      ['proof', 'proofLamp', 14, 2],
    ];
    for (const [key, listing, startIn, days, delivery, startTime] of plan) {
      if (fx.requests[key]) continue;
      fx.requests[key] = await R.requestRental(fx.listings[listing].id, startIn, days, { delivery: !!delivery, startTime });
      save();
    }
  });

  const BOOKED = { pay: 'sony', cancelFee: 'bike', cancelFree: 'kayak', return: 'guitar', schedule: 'drill', delivery: 'deliveryItem', admin: 'grill', proof: 'proofLamp' };
  // These bookings stay Payment Pending: 'pay' for the payment tests, 'proof' for UI-16 to UI-18.
  const UNPAID = ['pay', 'proof'];

  it('SETUP-04 owner sends the requests for agreement and accepts the terms', async () => {
    await freshSession();
    await loginAs(owner.email, 'owner', owner.password);
    await R.sendForAgreement(fx.requests.reqAgree);
    for (const key of Object.keys(BOOKED)) {
      await R.sendForAgreement(fx.requests[key]);
      await R.acceptAgreement('owner', fx.requests[key]);
    }
  });

  it('SETUP-05 renter accepts the agreements and pays the bookings', async () => {
    await freshSession();
    await loginAs(renter.email, 'renter', renter.password);
    for (const [key, listing] of Object.entries(BOOKED)) {
      await R.acceptAgreement('renter', fx.requests[key]);
      fx.rentals[key] = await R.rentalIdFor(fx.listings[listing].name);
      save();
    }
    for (const key of Object.keys(BOOKED)) {
      if (UNPAID.includes(key)) continue;
      await R.submitPayment(fx.rentals[key], `${TAG}-${key.toUpperCase()}`);
    }
  });

  it('SETUP-06 owner confirms the payments and hands over the guitar', async () => {
    await freshSession();
    await loginAs(owner.email, 'owner', owner.password);
    for (const key of Object.keys(BOOKED)) {
      if (!UNPAID.includes(key)) await R.confirmPayment(fx.rentals[key]);
    }
    await R.ownerHandover(fx.rentals.return);
  });

  it('SETUP-07 renter confirms receiving the guitar', async () => {
    await freshSession();
    await loginAs(renter.email, 'renter', renter.password);
    await R.renterPickup(fx.rentals.return);
    fx.users.lockout = spare(1);
    fx.users.lockout2 = spare(2);
    save();
  });
});
