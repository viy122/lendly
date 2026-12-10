// Batch 6 test data on the live site, created through the UI: completed bookings for ratings, public
// profiles and item reviews. Members: O1 = Marco Reyes (renter1), RN = Isabella Cruz (renter2),
// JOS = Joshua Garcia (renter3), CAM = Camille Mendoza (renter4), AND = Andre Cachola (renter5).
// Re-running skips what fixtures.json already records.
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
fx.prefix = fx.prefix || `QF${Date.now().toString(36).slice(-4).toUpperCase()}`;
for (const k of ['listings', 'requests', 'rentals', 'stage', 'meta', 'reviews']) fx[k] = fx[k] || {};
const save = () => fs.writeFileSync(FILE, JSON.stringify(fx, null, 2));
const T = fx.prefix;
const acct = (k) => ({ key: k, email: process.env[`E2E_${k}_EMAIL`], password: process.env[`E2E_${k}_PASSWORD`] });
const M = { O1: acct('OWNER'), RN: acct('RENTER'), JOS: acct('RENTER2'), CAM: acct('SPARE'), AND: acct('ANDRE') };
const NASUGBU = [14.0717, 120.6326];
let current = null;
const as = async (who, iface) => {
  if (current === `${who.key}:${iface}`) return;
  await freshSession();
  await loginAs(who.email, iface, who.password);
  current = `${who.key}:${iface}`;
};

// Listings: key -> [owner, name, details].
const LISTINGS = {
  rate: ['O1', 'Rating Item', { price: 200 }],
  camrent: ['O1', 'Rented By Camille', { price: 200 }],
  cam: ['CAM', 'Camille Item', { price: 180 }],
  jos258: ['JOS', 'Joshua Single', { price: 170 }],
  jos255: ['JOS', 'Joshua Pair', { price: 160 }],
  arev: ['AND', 'Andre Review Item', { price: 150 }],
  ahour: ['AND', 'Hourly Only', { price: 300, hourly: 45, dailyOff: true, maxDays: 1 }],
  apause: ['AND', 'Paused Shelf', { price: 130 }],
};
for (let i = 1; i <= 11; i++) LISTINGS[`s${String(i).padStart(2, '0')}`] = ['AND', `Shelf A${String(i).padStart(2, '0')}`, { price: 120 + i }];

// Bookings: key -> [listing, renter, startIn, target].
const BOOKINGS = {};
for (let i = 1; i <= 8; i++) BOOKINGS[`r${i}`] = ['rate', 'RN', 7 + i, i === 8 ? 'active' : 'completed'];
BOOKINGS.cr = ['camrent', 'CAM', 8, 'completed'];
BOOKINGS.c1 = ['cam', 'RN', 8, 'completed'];
BOOKINGS.c2 = ['cam', 'RN', 9, 'completed'];
BOOKINGS.j1 = ['jos258', 'RN', 8, 'completed'];
BOOKINGS.j2 = ['jos255', 'RN', 8, 'completed'];
BOOKINGS.j3 = ['jos255', 'RN', 9, 'completed'];
for (let i = 1; i <= 13; i++) BOOKINGS[`a${i}`] = ['arev', 'RN', 7 + i, 'completed'];
const ownerOf = (k) => LISTINGS[BOOKINGS[k][0]][0];
const ORDER = ['requested', 'agreed', 'pending', 'paid', 'handover', 'active', 'completed'];
const at = (k, s) => ORDER.indexOf(fx.stage[k] || '') >= ORDER.indexOf(s);
const set = (k, s) => { fx.stage[k] = s; save(); };
// Runs `step` for every booking still short of `stage`, logged in once per member.
async function each(stage, actorOf, iface, step, filter = () => true) {
  const todo = Object.keys(BOOKINGS).filter((k) => filter(k) && !at(k, stage));
  for (const who of [...new Set(todo.map(actorOf))]) {
    await as(M[who], iface);
    for (const k of todo.filter((x) => actorOf(x) === who)) { await step(k); set(k, stage); }
  }
}

describe('Batch 6 test data (setup)', function () {
  this.timeout(10800000);

  it('SETUP-B6-01 owners publish the listings and set up wallets', async () => {
    for (const who of ['O1', 'CAM', 'JOS', 'AND']) {
      const todo = Object.entries(LISTINGS).filter(([k, [o]]) => o === who && !fx.listings[k]);
      if (!todo.length && fx.meta[`wallet_${who}`]) continue;
      await as(M[who], 'owner');
      if (!fx.meta[`wallet_${who}`]) { await R.setupWallet(`${T} ${who} GCash`); fx.meta[`wallet_${who}`] = true; save(); }
      for (const [k, [, name, d]] of todo) {
        const id = await L.createListing({ brand: 'QA', model: 'Fixture', coords: NASUGBU, deposit: 100, until: a.daysFromNow(60), name: `${T} ${name}`, ...d });
        fx.listings[k] = { id, name: `${T} ${name}` };
        save();
      }
    }
  });

  it('SETUP-B6-02 renters send the booking requests', async () => {
    await each('requested', (k) => BOOKINGS[k][1], 'renter', async (k) => {
      fx.requests[k] = await R.requestRental(fx.listings[BOOKINGS[k][0]].id, BOOKINGS[k][2], 1);
    });
  });

  it('SETUP-B6-03 owners send and accept the agreements', async () => {
    await each('agreed', ownerOf, 'owner', async (k) => {
      await R.sendForAgreement(fx.requests[k]);
      await R.acceptAgreement('owner', fx.requests[k]);
    });
  });

  it('SETUP-B6-04 renters accept the agreements and submit payment proof', async () => {
    await each('pending', (k) => BOOKINGS[k][1], 'renter', async (k) => {
      if (!fx.rentals[k]) {
        await R.acceptAgreement('renter', fx.requests[k]);
        fx.rentals[k] = await R.rentalIdForRequest('renter', fx.requests[k]);
        save();
      }
      await R.submitPayment(fx.rentals[k], `${T}-B6-${k}`.toUpperCase());
    });
  });

  it('SETUP-B6-05 owners confirm the payments and hand the items over', async () => {
    await each('paid', ownerOf, 'owner', (k) => R.confirmPayment(fx.rentals[k]));
    await each('handover', ownerOf, 'owner', (k) => R.ownerHandover(fx.rentals[k]));
  });

  it('SETUP-B6-06 renters confirm pickup', async () => {
    await each('active', (k) => BOOKINGS[k][1], 'renter', (k) => R.renterPickup(fx.rentals[k]));
  });

  it('SETUP-B6-07 owners close the returns (all but r8, which stays active)', async () => {
    await each('completed', ownerOf, 'owner', (k) => R.ownerComplete(fx.rentals[k]), (k) => BOOKINGS[k][3] === 'completed');
  });

  it('SETUP-B6-08 Andre pauses one listing', async () => {
    if (fx.meta.paused) return;
    await as(M.AND, 'owner');
    const id = fx.listings.apause.id;
    await browser.url('/owner/listings');
    for (let page = 0; page < 10 && !(await $(`[wire\\:click="deactivate(${id})"]`).isExisting()); page++) {
      const next = await browser.execute(() => { const n = Array.from(document.querySelectorAll('button[wire\\:click*="nextPage"]')).find((e) => e.offsetParent); n?.click(); return !!n; });
      if (!next) break;
      await browser.pause(1500);
    }
    await a.clickWire(`deactivate(${id})`);
    await browser.pause(2000);
    fx.meta.paused = true;
    save();
  });

  // Reviews in a fixed order: profile ordering depends on when each was written.
  it('SETUP-B6-09 seeded reviews for the profile and item-review checks', async () => {
    const rate = async (iface, k, field, rating, comment) => {
      const id = `${k}:${field}`;
      if (fx.reviews[id]) return;
      await browser.url(`/${iface}/rentals/${fx.rentals[k]}`);
      await (await $(`#${field}_rating`)).waitForExist({ timeout: 20000 });
      await a.setField(`#${field}_rating`, String(rating));
      if (comment) await a.setField(`#${field}_comment`, comment);
      await browser.pause(400);
      const method = { owner: 'submitOwnerReview', listing: 'submitListingReview', renter: 'submitRenterReview' }[field];
      await a.submitWireForm(method);
      await browser.waitUntil(async () => !(await $(`#${field}_rating`).isExisting()), { timeout: 20000, timeoutMsg: `${id} review not saved` });
      fx.reviews[id] = { rating, comment: comment || null, at: a.daysFromNow(0), utc: new Date().toISOString().slice(0, 10) };
      save();
    };
    // Camille (B): owner 5 (oldest), owner 2, item review by Isabella; Camille's own review of Marco.
    await as(M.RN, 'renter');
    await rate('renter', 'c1', 'owner', 5, `${T} B five older`);
    await rate('renter', 'c2', 'owner', 2, `${T} B two newer`);
    await rate('renter', 'c1', 'listing', 4, `${T} B item review`);
    await as(M.CAM, 'renter');
    await rate('renter', 'cr', 'owner', 5, `${T} B authored`);
    // Newest for Camille: Marco rates her as a renter, 1 star, no comment.
    await as(M.O1, 'owner');
    await rate('owner', 'cr', 'renter', 1, '');
    // Andre (A): ten owner reviews by Isabella, the oldest a rating-only 1 star; a5 carries an
    // unbroken 1,000-character word. Item reviews on all 13 bookings.
    await as(M.RN, 'renter');
    for (let i = 1; i <= 10; i++) {
      const comment = i === 1 ? '' : i === 5 ? 'W'.repeat(1000) : `${T} A five ${i}`;
      await rate('renter', `a${i}`, 'owner', i === 1 ? 1 : 5, comment);
    }
    for (let i = 1; i <= 13; i++) await rate('renter', `a${i}`, 'listing', 4, `${T} A item ${i}`);
  });
});
