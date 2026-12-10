// Batch 1 test data, created through the live site's UI with the hosted owner (renter1) and renter
// (renter2) accounts. Every name carries this run's code plus a group token, so each test can search
// for exactly its own items. Re-running skips what fixtures.json already records.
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
fx.prefix = fx.prefix || `QB${Date.now().toString(36).slice(-4).toUpperCase()}`;
fx.listings = fx.listings || {};
fx.meta = fx.meta || {};
const save = () => fs.writeFileSync(FILE, JSON.stringify(fx, null, 2));
const T = fx.prefix;
const owner = { email: process.env.E2E_OWNER_EMAIL, password: process.env.E2E_OWNER_PASSWORD };
const renter = { email: process.env.E2E_RENTER_EMAIL, password: process.env.E2E_RENTER_PASSWORD };
const NASUGBU = [14.0717, 120.6326];

// Group tokens: a search for `${T}XXX` finds exactly that group.
function plan(cat) {
  const [c1, s1, c2, s2] = [cat.root1, cat.sub1, cat.root2, cat.sub2];
  const base = { deposit: 500, brand: 'QA', model: 'Fixture', coords: NASUGBU };
  const P = {};
  // Trio (UI-123, 124, 126, 131, 132, 133): created in this order, prices shuffled against creation time.
  P.tri1 = { name: `${T}TRI Alpha`, price: 600, condition: 'good', description: `QA trio item one. ${T}DSC appears only here.` };
  P.tri2 = { name: `${T}TRI Bravo`, price: 900, condition: 'like_new', brand: `${T}BRD` };
  P.tri3 = { name: `${T}TRI Charlie`, price: 300, condition: 'fair' };
  // Prices, brands, categories and cities (UI-125, 127, 128, 129).
  P.prc1 = { name: `${T}PRC Low`, price: 299.99, brand: 'Lens', categoryId: c1, subcategoryId: s1, location: 'Nasugbu, Batangas' };
  P.prc2 = { name: `${T}PRC Exact`, price: 300, brand: 'Lens Pro', categoryId: c2, subcategoryId: s2, location: 'Lipa City, Batangas', coords: [13.9411, 121.1631] };
  P.prc3 = { name: `${T}PRC High`, price: 300.01, brand: 'QA', categoryId: c1, subcategoryId: s1, location: 'Nasugbu, Batangas' };
  // Day / hour inventory (UI-134, 135).
  P.hrsDay = { name: `${T}HRS Day Only`, price: 500 };
  P.hrsHour = { name: `${T}HRS Hour Only`, price: 500, hourly: 70, dailyOff: true };
  P.hrsDualA = { name: `${T}HRS Dual A`, price: 100, hourly: 90 };
  P.hrsDualB = { name: `${T}HRS Dual B`, price: 900, hourly: 40 };
  // Pagination (UI-136, 137): 13 items, created oldest (01) to newest (13).
  for (let i = 1; i <= 13; i++) P[`pag${String(i).padStart(2, '0')}`] = { name: `${T}PAG${String(i).padStart(2, '0')} Card`, price: 150 + i };
  // Map (UI-141, 143, 144, 147): two categories share the MAP token; OTH is in the first category only.
  P.map1 = { name: `${T}MAP Near`, price: 250, categoryId: c1, subcategoryId: s1, coords: NASUGBU };
  P.map2 = { name: `${T}MAP Far`, price: 250, categoryId: c2, subcategoryId: s2, coords: [16.4023, 120.5960], location: 'Baguio City, Benguet' };
  P.map3 = { name: `${T}OTH Same Category`, price: 250, categoryId: c1, subcategoryId: s1, coords: [14.0900, 120.6500] };
  // Zero coordinates and the 5 km boundary (UI-145): 1 degree of latitude is about 111.2 km.
  P.zro1 = { name: `${T}ZRO Center`, price: 200, coords: [0, 0], location: 'Null Island test point' };
  P.zro2 = { name: `${T}ZRO Inside`, price: 200, coords: [0.044, 0], location: 'Null Island test point' };
  P.zro3 = { name: `${T}ZRO Outside`, price: 200, coords: [0.046, 0], location: 'Null Island test point' };
  // Identical coordinates (UI-146).
  P.eqd1 = { name: `${T}EQD First`, price: 200, coords: [14.3, 120.9] };
  P.eqd2 = { name: `${T}EQD Second`, price: 200, coords: [14.3, 120.9] };
  // Three photos (UI-140) and the calendar holds (UI-139, IT-26).
  const pics = path.join(ARTIFACTS, 'photos');
  P.gal = { name: `${T}GAL Three Photos`, price: 220, photos: [solidPng(pics, 'red.png', [200, 40, 40]), solidPng(pics, 'green.png', [40, 160, 70]), solidPng(pics, 'blue.png', [40, 80, 200])] };
  P.cal = { name: `${T}CAL Calendar Item`, price: 230 };
  for (const k of Object.keys(P)) P[k] = { ...base, ...P[k] };
  return P;
}

describe('Batch 1 test data (setup)', function () {
  this.timeout(3600000);

  it('SETUP-B1-01 owner sets up the wallet and picks two categories', async () => {
    await freshSession();
    await loginAs(owner.email, 'owner', owner.password);
    await browser.url('/profile');
    fx.meta.ownerName = await browser.execute(() => document.querySelector('#name')?.value);
    await R.setupWallet(fx.meta.ownerName);
    if (!fx.meta.categories) {
      await browser.url('/owner/listings/create');
      await L.waitStep(1);
      const roots = await browser.execute(() => Array.from(document.querySelectorAll('#category_id option'))
        .filter((o) => o.value && o.value !== '0' && o.value !== 'other').map((o) => o.value));
      const found = [];
      for (const root of roots) {
        await a.setField('#category_id', root);
        await browser.pause(1500);
        const sub = await browser.execute(() => Array.from(document.querySelectorAll('#subcategory_id option')).map((o) => o.value).find((v) => v && v !== '0' && v !== 'other'));
        if (sub) found.push([root, sub]);
        if (found.length === 2) break;
      }
      if (found.length < 2) throw new Error('need two categories that have subcategories');
      fx.meta.categories = { root1: found[0][0], sub1: found[0][1], root2: found[1][0], sub2: found[1][1] };
    }
    save();
  });

  it('SETUP-B1-02 owner publishes the batch 1 listings', async () => {
    const P = plan(fx.meta.categories);
    for (const [key, d] of Object.entries(P)) {
      if (fx.listings[key]) continue;
      const id = await L.createListing(d);
      fx.listings[key] = { id, name: d.name, price: d.price, hourly: d.hourly || null, coords: d.coords };
      save();
    }
  });

  it('SETUP-B1-03 visitors open the trio pages different numbers of times (views for UI-132)', async () => {
    if (fx.meta.viewsSeeded) return;
    await freshSession();
    for (const [key, times] of [['tri1', 5], ['tri3', 3], ['tri2', 1]]) {
      for (let i = 0; i < times; i++) {
        await browser.url(`/listings/${fx.listings[key].id}`);
        await browser.pause(600);
      }
    }
    fx.meta.viewsSeeded = true;
    save();
  });

  it('SETUP-B1-04 renter books the calendar item twice: one paid, one awaiting payment (IT-26)', async () => {
    if (fx.meta.calPaid && fx.meta.calPending) return;
    const cal = fx.listings.cal;
    // Paid booking: days 20-21 from today.
    if (!fx.meta.calPaid) {
      await freshSession();
      await loginAs(renter.email, 'renter', renter.password);
      const req = await R.requestRental(cal.id, 20, 2);
      await freshSession();
      await loginAs(owner.email, 'owner', owner.password);
      await R.sendForAgreement(req);
      await R.acceptAgreement('owner', req);
      await freshSession();
      await loginAs(renter.email, 'renter', renter.password);
      await R.acceptAgreement('renter', req);
      const rental = await R.rentalIdFor(cal.name);
      await R.submitPayment(rental, `${T}-CALPAID`);
      await freshSession();
      await loginAs(owner.email, 'owner', owner.password);
      await R.confirmPayment(rental);
      fx.meta.calPaid = { request: req, rental, startIn: 20, days: 2 };
      save();
    }
    // Payment-pending hold: days 25-26 from today.
    await freshSession();
    await loginAs(renter.email, 'renter', renter.password);
    const req2 = await R.requestRental(cal.id, 25, 2);
    await freshSession();
    await loginAs(owner.email, 'owner', owner.password);
    await R.sendForAgreement(req2);
    await R.acceptAgreement('owner', req2);
    await freshSession();
    await loginAs(renter.email, 'renter', renter.password);
    await R.acceptAgreement('renter', req2);
    fx.meta.calPending = { request: req2, startIn: 25, days: 2 };
    save();
  });
});
