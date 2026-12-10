// Batch 6 of the expanded test cases: ratings and reviews, public member profiles, public item
// reviews, messages and notifications, on the live site. Data comes from 00-setup (same run).
// Not automated on live (they need database-seeded timestamps or suspended/deleted reviewers):
// UI-238, UI-247, UI-267.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, loginAs } = require('../support/session.cjs');
const R = require('../support/rental-flow.cjs');

const ARTIFACTS = process.env.E2E_ARTIFACTS;
const FILE = path.join(ARTIFACTS, 'fixtures.json');
let fx;
let T;
let X;
// Root hooks also run around 00-setup (same worker), so the data is (re)loaded before each test.
beforeEach(function () {
  if (/^SETUP/.test(this.currentTest.title)) return;
  fx = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  T = fx.prefix;
  X = fx.listings;
});
const save = () => fs.writeFileSync(FILE, JSON.stringify(fx, null, 2));
const acct = (k) => ({ key: k, email: process.env[`E2E_${k}_EMAIL`], password: process.env[`E2E_${k}_PASSWORD`] });
const M = { O1: acct('OWNER'), RN: acct('RENTER'), JOS: acct('RENTER2'), CAM: acct('SPARE'), AND: acct('ANDRE') };
// Public profile ids of the hosted test members.
const UID = { O1: 120, RN: 121, JOS: 122, CAM: 123, AND: 124 };
let current = null;
const as = async (who, iface) => {
  if (current === `${who.key}:${iface}`) return;
  await freshSession();
  await loginAs(who.email, iface, who.password);
  current = `${who.key}:${iface}`;
};
const guest = async () => { await freshSession(); current = null; };
const rental = (k) => fx.rentals[k];
const hasText = async (t) => (await a.pageText()).includes(t);
const fieldError = (sel) => browser.execute((s) => {
  let node = document.querySelector(s);
  for (let i = 0; i < 5 && node; i++, node = node.parentElement) {
    const ul = node.querySelector('ul.text-rose-600');
    if (ul && ul.innerText.trim()) return ul.innerText.trim();
  }
  return '';
}, sel);
const waitFieldError = async (sel) => {
  let t = '';
  await browser.waitUntil(async () => !!(t = await fieldError(sel)), { timeout: 20000, timeoutMsg: `no error shown for ${sel}` });
  return t;
};

// ---- Review forms: field is owner / listing (renter page) or renter (owner page). ----
const FORM = { owner: ['renter', 'submitOwnerReview', 'Rate the owner'], listing: ['renter', 'submitListingReview', 'Rate the item'], renter: ['owner', 'submitRenterReview', 'Rate the renter'] };
async function openForm(field, k) {
  await browser.url(`/${FORM[field][0]}/rentals/${rental(k)}`);
  await a.waitForText(FORM[field][2]);
}
const options = (field) => browser.execute((f) => {
  const s = document.querySelector(`#${f}_rating`);
  return { values: Array.from(s.options).map((o) => o.value), selected: s.value };
}, field);
async function submitReview(field, rating, comment) {
  await a.setField(`#${field}_rating`, String(rating));
  await a.setField(`#${field}_comment`, comment);
  await browser.pause(400);
  await a.submitWireForm(FORM[field][1]);
  await browser.pause(2500);
}
// Text of the panel titled e.g. "Rate the owner".
const panelText = (title) => browser.execute((t) => {
  const h = Array.from(document.querySelectorAll('h2, h3, p')).find((e) => e.textContent.trim() === t);
  let node = h;
  while (node && !/You rated|Rating/.test(node.innerText.replace(t, ''))) node = node.parentElement;
  return node ? node.innerText : '';
}, title);
// Remember review submissions so the profile checks know what to expect.
const record = (id, rating, comment) => { fx.reviews[id] = { rating, comment: comment || null, at: a.daysFromNow(0) }; save(); };

function optionCase(id, field, who, title) {
  it(`${id} Rating options run from 5 to 1 for the ${title} (${field === 'listing' ? 'FR-83, NFR-10' : 'FR-23, FR-45, NFR-10'})`, async () => {
    await as(M[who], FORM[field][0]);
    await openForm(field, 'r1');
    const o = await options(field);
    assert.deepEqual(o.values, ['5', '4', '3', '2', '1']);
    assert.equal(o.selected, '5');
  });
}
function oneStarCase(id, field, who, title) {
  it(`${id} ${title} can receive one star without a comment`, async () => {
    await as(M[who], FORM[field][0]);
    await openForm(field, 'r1');
    await submitReview(field, 1, '');
    record(`r1:${field}`, 1, '');
    await browser.refresh();
    const text = await panelText(FORM[field][2]);
    assert.match(text, /You rated 1\/5 stars\s*$/, `panel: ${text}`);
  });
}
function shortCommentCase(id, field, who, letter) {
  it(`${id} A one-character ${field} comment is accepted`, async () => {
    await as(M[who], FORM[field][0]);
    await openForm(field, 'r2');
    await submitReview(field, 3, letter);
    record(`r2:${field}`, 3, letter);
    await browser.refresh();
    const text = await panelText(FORM[field][2]);
    assert.ok(text.includes('You rated 3/5 stars') && text.includes(`"${letter}"`), `panel: ${text}`);
  });
}
function longCommentCase(id, field, who) {
  it(`${id} The ${field} comment accepts exactly 1,000 characters`, async () => {
    const comment = `${'x'.repeat(990)}END-${id}`.slice(-1000);
    assert.equal(comment.length, 1000);
    await as(M[who], FORM[field][0]);
    await openForm(field, 'r3');
    await submitReview(field, 4, comment);
    record(`r3:${field}`, 4, comment);
    await browser.refresh();
    const text = await panelText(FORM[field][2]);
    assert.ok(text.includes('You rated 4/5 stars') && text.includes(comment), 'the full comment is not shown');
  });
}
function tooLongCase(id, field, who) {
  it(`${id} The ${field} comment rejects 1,001 characters`, async () => {
    await as(M[who], FORM[field][0]);
    await openForm(field, 'r4');
    await submitReview(field, 4, 'y'.repeat(1001));
    assert.match(await waitFieldError(`#${field}_comment`), /1000|1,000/);
    await browser.refresh();
    assert.ok(await $(`#${field}_rating`).isExisting(), 'the 1,001-character review was published');
    const ok = `${'y'.repeat(990)}END-${id}`.slice(-1000);
    await submitReview(field, 4, ok);
    record(`r4:${field}`, 4, ok);
    await browser.refresh();
    assert.ok((await panelText(FORM[field][2])).includes(ok), 'the corrected comment was not accepted');
  });
}

describe('Batch 6: ratings and reviews', function () {
  this.timeout(600000);

  optionCase('UI-220', 'owner', 'RN', 'owner');
  oneStarCase('UI-221', 'owner', 'RN', 'Owner (FR-23, FR-45, NFR-10)');
  optionCase('UI-230', 'listing', 'RN', 'item');
  oneStarCase('UI-231', 'listing', 'RN', 'Item (FR-83, NFR-10)');
  shortCommentCase('UI-222', 'owner', 'RN', 'a');
  shortCommentCase('UI-232', 'listing', 'RN', 'b');
  longCommentCase('UI-223', 'owner', 'RN');
  longCommentCase('UI-233', 'listing', 'RN');
  tooLongCase('UI-224', 'owner', 'RN');
  tooLongCase('UI-234', 'listing', 'RN');

  optionCase('UI-225', 'renter', 'O1', 'renter');
  oneStarCase('UI-226', 'renter', 'O1', 'Renter (FR-23, FR-45, NFR-10)');
  shortCommentCase('UI-227', 'renter', 'O1', 'c');
  longCommentCase('UI-228', 'renter', 'O1');
  tooLongCase('UI-229', 'renter', 'O1');

  it('UI-235 Review form is unavailable during an active rental (FR-23, FR-45, FR-83, NFR-10)', async () => {
    await as(M.O1, 'owner');
    await browser.url(`/owner/rentals/${rental('r8')}`);
    await a.waitForText(X.rate.name);
    assert.ok(!(await $('#renter_rating').isExisting()) && !(await hasText('Rate the renter')), 'owner sees a rating form');
    await as(M.RN, 'renter');
    await browser.url(`/renter/rentals/${rental('r8')}`);
    await a.waitForText(X.rate.name);
    for (const sel of ['#owner_rating', '#listing_rating']) assert.ok(!(await $(sel).isExisting()), `renter sees ${sel}`);
  });

  it('UI-236 Submitted owner review replaces its form after reload (FR-23, FR-45, FR-83, NFR-10)', async () => {
    await as(M.RN, 'renter');
    await openForm('owner', 'r5');
    await submitReview('owner', 4, `${T} UI-236 owner`);
    record('r5:owner', 4, `${T} UI-236 owner`);
    await browser.refresh();
    await a.waitForText('You rated 4/5 stars');
    assert.ok(!(await $('#owner_rating').isExisting()), 'the owner form is still shown');
    assert.ok(await $('#listing_rating').isExisting(), 'the item form is gone');
    await submitReview('listing', 5, `${T} UI-236 item`);
    record('r5:listing', 5, `${T} UI-236 item`);
    await browser.refresh();
    assert.ok(!(await $('#listing_rating').isExisting()), 'the item review was not accepted');
  });

  it('IT-72 Listing and owner ratings on one booking are independent (FR-23, FR-45, FR-83, NFR-10)', async () => {
    const item = `${T} IT-72 item one-star`;
    const owner = `${T} IT-72 owner five-star`;
    await as(M.RN, 'renter');
    await openForm('listing', 'r6');
    await submitReview('listing', 1, item);
    await submitReview('owner', 5, owner);
    record('r6:listing', 1, item);
    record('r6:owner', 5, owner);
    await guest();
    await browser.url(`/listings/${X.rate.id}`);
    const reviews = await browser.execute(() => document.querySelector('#item-reviews')?.innerText || '');
    assert.ok(reviews.includes(item), 'the item review is missing');
    assert.ok(!reviews.includes(owner), 'the owner comment shows among item reviews');
    await browser.url(`/users/${UID.O1}`);
    const card = await cardWith(owner);
    assert.ok(card && card.includes('5 / 5') && card.includes('As an owner'), `owner card: ${card}`);
    assert.ok(!(await hasText(item)), 'the item comment shows on the owner profile');
  });

  it('IT-73 Renter and owner can each give one review on the same booking (FR-23, FR-45, FR-83, NFR-10)', async () => {
    const toOwner = `${T} IT-73 to owner`;
    const toRenter = `${T} IT-73 to renter`;
    await as(M.RN, 'renter');
    await openForm('owner', 'r7');
    await submitReview('owner', 4, toOwner);
    record('r7:owner', 4, toOwner);
    await as(M.O1, 'owner');
    await openForm('renter', 'r7');
    await submitReview('renter', 4, toRenter);
    record('r7:renter', 4, toRenter);
    await guest();
    await browser.url(`/users/${UID.O1}`);
    assert.ok((await cardWith(toOwner) || '').includes('As an owner'), 'Marco did not receive the owner review');
    await browser.url(`/users/${UID.RN}`);
    assert.ok((await cardWith(toRenter) || '').includes('As a renter'), 'Isabella did not receive the renter review');
  });
});

// ---- Public profile helpers ----
const cards = () => browser.execute(() => Array.from(document.querySelectorAll('[wire\\:key^="received-review-"]')).map((c) => ({ key: c.getAttribute('wire:key'), text: c.innerText, label: c.querySelector('[role="img"]')?.getAttribute('aria-label') })));
const cardWith = async (t) => (await cards()).find((c) => c.text.includes(t))?.text;
const heading = () => browser.execute(() => document.querySelector('#received-reviews')?.textContent.trim());
const summary = (label) => browser.execute((l) => {
  const h = Array.from(document.querySelectorAll('h4')).find((e) => e.textContent.trim() === l);
  return h ? h.parentElement.innerText.replace(l, '').trim() : null;
}, label);
// Pagination buttons inside a section (the pager is rendered twice; use the visible one).
const pager = (section, method) => browser.execute((s, m) => {
  const btn = Array.from(document.querySelectorAll(`${s} [wire\\:click^="${m}"]`)).find((b) => b.offsetParent);
  if (btn) btn.click();
  return !!btn;
}, section, method);
const REVIEWS = 'section[aria-labelledby="received-reviews"]';
const LISTINGS = 'section[aria-labelledby="member-listings"]';
const tileCount = () => browser.execute((s) => document.querySelectorAll(`${s} .listing-grid > *`).length, LISTINGS);
const reviewPagerShown = () => browser.execute((s) => !!document.querySelector(`${s} [wire\\:click^="nextPage"], ${s} [wire\\:click^="previousPage"], ${s} nav`), REVIEWS);

describe('Batch 6: public member profile', function () {
  this.timeout(600000);

  it('UI-243 No received reviews presents an empty state (FR-10, FR-45)', async () => {
    await guest();
    await browser.url(`/users/${UID.JOS}`);
    await a.waitForText('Joshua Garcia');
    assert.equal(await summary('As an owner'), 'No ratings yet');
    assert.equal(await summary('As a renter'), 'No ratings yet');
    assert.equal(await heading(), 'Received reviews (0)');
    await a.waitForText('No reviews yet');
  });

  it('UI-237 Newest received review precedes an older higher rating (FR-10, FR-45)', async () => {
    // Camille: owner 5 (oldest), owner 2, then renter 1 (newest).
    await guest();
    await browser.url(`/listings/${X.cam.id}`);
    await a.scrollClick(`a[href$="/users/${UID.CAM}"]`);
    await a.waitForUrl(new RegExp(`/users/${UID.CAM}$`));
    await a.waitForText('Camille Mendoza');
    const list = await cards();
    const one = list.findIndex((c) => c.text.includes('1 / 5'));
    const five = list.findIndex((c) => c.text.includes('5 / 5'));
    assert.ok(one >= 0 && five >= 0 && one < five, `order: ${list.map((c) => c.text.match(/\d \/ 5/)?.[0]).join(', ')}`);
  });

  it('UI-241 Owner and renter reputations are calculated separately (FR-10, FR-45)', async () => {
    await browser.url(`/users/${UID.CAM}`);
    assert.equal(await summary('As an owner'), '3.5 out of 5 · 2 reviews');
    assert.equal(await summary('As a renter'), '1.0 out of 5 · 1 review');
  });

  it('UI-245 Rating-only cards label the absence of a comment (FR-10, FR-45)', async () => {
    await browser.url(`/users/${UID.CAM}`);
    const card = (await cards()).find((c) => c.text.includes('1 / 5'));
    assert.ok(card, 'no 1-star card');
    assert.ok(card.text.includes('Rating only'), 'no Rating only label');
    assert.equal(card.label, '1 out of 5 stars');
  });

  it('UI-244 Only received member reviews from completed rentals are shown (FR-10, FR-45)', async () => {
    // Camille also wrote a review of Marco and her item has an item review; neither may count.
    await browser.url(`/users/${UID.CAM}`);
    assert.equal(await heading(), 'Received reviews (3)');
    assert.equal((await cards()).length, 3);
    assert.ok(!(await hasText(`${T} B authored`)), 'her authored review is listed');
    assert.ok(!(await hasText(`${T} B item review`)), 'an item review is listed');
  });

  it('UI-239 Exactly 10 reviews fit without pagination (FR-10, FR-45)', async () => {
    await guest();
    await browser.url(`/users/${UID.AND}`);
    await a.waitForText('Andre Cachola');
    assert.equal(await heading(), 'Received reviews (10)');
    assert.equal((await cards()).length, 10);
    assert.ok(!(await reviewPagerShown()), 'the reviews section has pagination');
  });

  it('UI-248 Public review date is displayed in Philippine time (FR-10, FR-45)', async () => {
    // Adapted: live reviews cannot be back-dated, so the newest seeded review's card must show the
    // Philippine date it was written on (recorded by the setup), not its UTC date.
    const r = fx.reviews['a10:owner'];
    const shown = new Date(`${r.at}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
    await browser.url(`/users/${UID.AND}`);
    const card = await cardWith(r.comment);
    assert.ok(card && card.includes(shown), `card date is not ${shown} (UTC date was ${r.utc}): ${card}`);
  });

  it('UI-246 Visible reviewer name opens the reviewer\'s public profile (FR-10, FR-45)', async () => {
    await browser.url(`/users/${UID.AND}`);
    // Every card here is by Isabella; click the first reviewer link.
    const link = (await $$(`${REVIEWS} a[href$="/users/${UID.RN}"]`))[0];
    await link.scrollIntoView({ block: 'center' });
    await link.click();
    await a.waitForUrl(new RegExp(`/users/${UID.RN}$`));
    await a.waitForText('Isabella Cruz');
  });

  it('UI-249 Public profile omits private account details (FR-10, FR-45)', async () => {
    await as(M.AND, 'owner');
    await browser.url('/profile');
    await browser.pause(2000);
    const priv = await browser.execute(() => Array.from(document.querySelectorAll('input, textarea'))
      .filter((e) => /phone|address|email/i.test(`${e.id} ${e.name} ${e.getAttribute('wire:model') || ''}`) && e.value && e.value.trim().length > 3)
      .map((e) => e.value.trim()));
    priv.push(M.AND.email);
    await guest();
    await browser.url(`/users/${UID.AND}`);
    await a.waitForText('Andre Cachola');
    const html = await browser.execute(() => document.documentElement.outerHTML);
    for (const v of new Set(priv)) assert.ok(!html.includes(v), 'a private detail appears on the public profile');
  });

  it('UI-250 A missing reputation is shown per role (FR-10, FR-45)', async () => {
    await browser.url(`/users/${UID.AND}`);
    assert.match(await summary('As an owner'), /out of 5 · \d+ reviews?/);
    assert.equal(await summary('As a renter'), 'No ratings yet');
  });

  it('UI-253 A long public review stays within the mobile review column (FR-45, NFR-15, NFR-28)', async () => {
    // A 390 px wide same-origin frame of the profile (desktop Chrome windows cannot be that narrow).
    await browser.url('/');
    const r = await browser.execute(async (url) => {
      const f = document.createElement('iframe');
      f.style.cssText = 'width:390px;height:844px;border:0;position:fixed;top:0;left:0;z-index:99999;background:#fff';
      f.src = url;
      document.body.appendChild(f);
      await new Promise((res) => { f.onload = res; });
      await new Promise((res) => setTimeout(res, 2500));
      const d = f.contentDocument;
      const card = Array.from(d.querySelectorAll('[wire\\:key^="received-review-"]')).find((c) => c.innerText.includes('WWWWWWWWWW'));
      const section = d.querySelector('section[aria-labelledby="received-reviews"]');
      if (card) card.scrollIntoView();
      return card && {
        cardRight: card.getBoundingClientRect().right, sectionRight: section.getBoundingClientRect().right,
        textOverflow: card.querySelector('p.whitespace-pre-line')?.scrollWidth - card.querySelector('p.whitespace-pre-line')?.clientWidth,
        pageOverflow: d.documentElement.scrollWidth - d.documentElement.clientWidth,
      };
    }, `/users/${UID.AND}`);
    assert.ok(r, 'the long review card was not found');
    assert.ok(r.cardRight <= r.sectionRight + 1, `card overflows its section (${r.cardRight} > ${r.sectionRight})`);
    assert.ok(r.textOverflow <= 1, 'the long word overflows its card');
    assert.ok(r.pageOverflow <= 1, `the page scrolls horizontally by ${r.pageOverflow}px`);
  });

  it('UI-240 The 11th review opens a second page (FR-10, FR-45)', async () => {
    if (!fx.reviews['a11:owner']) {
      await as(M.RN, 'renter');
      await openForm('owner', 'a11');
      await submitReview('owner', 5, `${T} A five 11`);
      record('a11:owner', 5, `${T} A five 11`);
    }
    await guest();
    await browser.url(`/users/${UID.AND}`);
    assert.equal(await heading(), 'Received reviews (11)');
    const first = (await cards()).map((c) => c.key);
    assert.equal(first.length, 10);
    assert.ok(await pager(REVIEWS, 'nextPage'), 'no Next in Received reviews');
    await browser.waitUntil(async () => (await cards()).length === 1, { timeout: 15000, timeoutMsg: 'page 2 does not show one review' });
    const oldest = (await cards())[0];
    assert.ok(oldest.text.includes('1 / 5') && oldest.text.includes('Rating only'), 'page 2 is not the oldest review');
    assert.equal(await heading(), 'Received reviews (11)');
    assert.ok(await pager(REVIEWS, 'previousPage'), 'no Previous');
    await browser.waitUntil(async () => (await cards()).length === 10, { timeout: 15000 });
    assert.deepEqual((await cards()).map((c) => c.key), first);
  });

  it('UI-242 Averages include reviews on later pages (FR-10, FR-45)', async () => {
    await browser.url(`/users/${UID.AND}`);
    assert.equal(await summary('As an owner'), '4.6 out of 5 · 11 reviews');
    await pager(REVIEWS, 'nextPage');
    await browser.waitUntil(async () => (await cards()).length === 1, { timeout: 15000 });
    assert.equal(await summary('As an owner'), '4.6 out of 5 · 11 reviews');
  });

  it('UI-254 Reload restores the active public review page (FR-45, FR-10)', async () => {
    await browser.url(`/users/${UID.AND}`);
    await pager(REVIEWS, 'nextPage');
    await browser.waitUntil(async () => (await cards()).length === 1, { timeout: 15000 });
    await browser.pause(800);
    await browser.refresh();
    await browser.pause(2000);
    const list = await cards();
    assert.equal(list.length, 1, `reload shows ${list.length} reviews`);
    assert.ok(list[0].text.includes('Rating only'), 'not the oldest review');
  });

  it('UI-251 Listings pagination is independent of review pagination (FR-10, FR-45)', async () => {
    // Andre: 11 shelf listings, the hourly-only listing and the review item = 13 open listings.
    await browser.url(`/users/${UID.AND}`);
    await a.waitForText('13 items');
    const firstReviews = (await cards()).map((c) => c.key);
    assert.ok(await pager(LISTINGS, 'nextPage'), 'no Next in Listings');
    await browser.waitUntil(async () => (await tileCount()) === 1, { timeout: 15000, timeoutMsg: 'listings page 2 does not hold one item' });
    assert.deepEqual((await cards()).map((c) => c.key), firstReviews, 'reviews moved with the listings pager');
    assert.ok(await pager(REVIEWS, 'nextPage'), 'no Next in Received reviews');
    await browser.waitUntil(async () => (await cards()).length === 1, { timeout: 15000 });
    assert.equal(await tileCount(), 1, 'the listings page was reset');
  });

  it('UI-252 Profile listings include the hourly-only listing and exclude paused rows (FR-10, FR-45)', async () => {
    const names = [];
    await browser.url(`/users/${UID.AND}`);
    await a.waitForText('13 items');
    for (let p = 0; p < 2; p++) {
      names.push(...await browser.execute((s) => Array.from(document.querySelectorAll(`${s} .listing-grid > *`)).map((t) => t.innerText), LISTINGS));
      if (p === 0) { await pager(LISTINGS, 'nextPage'); await browser.waitUntil(async () => (await tileCount()) === 1, { timeout: 15000 }); }
    }
    const hourly = names.find((t) => t.includes(X.ahour.name));
    assert.ok(hourly && /₱45\s*\/\s*hour/.test(hourly), `hourly tile: ${hourly}`);
    assert.ok(names.some((t) => t.includes(X.s01.name)), 'a daily listing is missing');
    assert.ok(!names.some((t) => t.includes(X.apause.name)), 'the paused listing is shown');
  });
});

describe('Batch 6: public item reviews', function () {
  this.timeout(600000);
  const itemReviews = () => browser.execute(() => {
    const s = document.querySelector('#item-reviews');
    return { text: s?.innerText || '', count: s ? s.querySelectorAll('article').length : 0, pager: !!s?.querySelector('nav, [wire\\:click*="Page"]') };
  });

  it('UI-255 Item reviews show most recent entries first regardless of stars (FR-10, FR-83)', async () => {
    await as(M.RN, 'renter');
    for (const [k, rating, c] of [['j2', 5, `${T} J pair five`], ['j3', 1, `${T} J pair one`]]) {
      if (fx.reviews[`${k}:listing`]) continue;
      await openForm('listing', k);
      await submitReview('listing', rating, c);
      record(`${k}:listing`, rating, c);
    }
    await guest();
    await browser.url(`/listings/${X.jos255.id}#item-reviews`);
    const r = await itemReviews();
    assert.ok(r.text.indexOf(`${T} J pair one`) < r.text.indexOf(`${T} J pair five`), 'the 1-star review is not first');
    assert.ok(/3\.0\s*from 2 reviews/.test(r.text), `summary: ${r.text.slice(0, 80)}`);
  });

  it('UI-256 Item review list renders more than one profile page worth of reviews (FR-10, FR-83)', async () => {
    await browser.url(`/listings/${X.arev.id}#item-reviews`);
    const r = await itemReviews();
    assert.equal(r.count, 13);
    assert.ok(!r.pager, 'the item reviews section is paginated');
  });

  it('UI-257 Unrated item shows the review empty state independently of owner rating (FR-10, FR-83)', async () => {
    await browser.url(`/listings/${X.s01.id}`);
    assert.ok((await itemReviews()).text.includes('No reviews yet'));
    assert.ok(/4\.6\s*owner rating/.test(await a.pageText()), 'the owner rating is not shown');
  });

  it('UI-258 Item average omits reviews about the owner (FR-10, FR-83)', async () => {
    await as(M.RN, 'renter');
    if (!fx.reviews['j1:listing']) {
      await openForm('listing', 'j1');
      await submitReview('listing', 2, `${T} J single two`);
      record('j1:listing', 2, `${T} J single two`);
    }
    if (!fx.reviews['j1:owner']) {
      await openForm('owner', 'j1');
      await submitReview('owner', 5, `${T} J single owner five`);
      record('j1:owner', 5, `${T} J single owner five`);
    }
    await guest();
    await browser.url(`/listings/${X.jos258.id}`);
    const r = await itemReviews();
    assert.ok(/2\.0\s*from 1 review\b/.test(r.text), `summary: ${r.text.slice(0, 80)}`);
    assert.ok(!r.text.includes('J single owner five'), 'the owner review is listed as an item review');
    assert.ok(/5\.0\s*owner rating/.test(await a.pageText()), 'the owner panel does not show 5.0');
  });
});

// ---- Messages ----
const bubbles = () => browser.execute(() => Array.from(document.querySelectorAll('[wire\\:key^="message-"] p.whitespace-pre-wrap')).map((p) => p.textContent));
async function send(body) {
  const before = (await bubbles()).length;
  await a.setField('#chat-message-body', body);
  await browser.pause(300);
  await a.submitWireForm('send');
  await browser.waitUntil(async () => (await bubbles()).length > before, { timeout: 20000, timeoutMsg: `message not sent: ${body.slice(0, 20)}` });
}
const threadNames = () => browser.execute(() => Array.from(document.querySelectorAll('a[wire\\:key^="contact-"]')).map((t) => t.innerText));

describe('Batch 6: messages and inbox', function () {
  this.timeout(600000);

  it('UI-266 Whitespace-only message produces no chat bubble (FR-31, FR-32, FR-33)', async () => {
    await as(M.RN, 'renter');
    await browser.url(`/rental-requests/${fx.requests.r1}/chat`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    const before = (await bubbles()).length;
    await (await $('#chat-message-body')).setValue('     ');
    await a.submitWireForm('send');
    assert.ok(await waitFieldError('#chat-message-body'), 'no message validation');
    await browser.refresh();
    await browser.pause(1500);
    assert.equal((await bubbles()).length, before);
  });

  it('UI-272 The rental request chat message length caps at 2,000 characters (FR-31, FR-33, NFR-10)', async () => {
    await browser.url(`/rental-requests/${fx.requests.r1}/chat`);
    const el = await $('#chat-message-body');
    await el.waitForExist({ timeout: 20000 });
    await el.setValue('q'.repeat(2001));
    assert.equal((await el.getValue()).length, 2000);
    const before = (await bubbles()).length;
    await a.submitWireForm('send');
    await browser.waitUntil(async () => (await bubbles()).length > before, { timeout: 20000 });
    await browser.refresh();
    await browser.pause(1500);
    assert.ok((await bubbles()).includes('q'.repeat(2000)), 'the 2,000-character bubble is missing');
  });

  it('UI-271 The listing inquiry message length caps at 2,000 characters (FR-31, FR-33, NFR-10)', async () => {
    // The inquiry form uses the same #chat-message-body field as other threads.
    await browser.url(`/listings/${X.s02.id}/message`);
    const el = await $('#chat-message-body');
    await el.waitForExist({ timeout: 20000 });
    await el.setValue('i'.repeat(2001));
    assert.equal((await el.getValue()).length, 2000);
    await a.submitWireForm('send');
    await browser.waitUntil(async () => (await bubbles()).includes('i'.repeat(2000)), { timeout: 20000 });
    const url = await browser.getUrl();
    await browser.url(url);
    await browser.pause(1500);
    assert.ok((await bubbles()).includes('i'.repeat(2000)), 'the 2,000-character bubble is missing after reopening');
  });

  it('UI-268 Messages in an opened thread read oldest to newest (FR-31, FR-32, FR-33)', async () => {
    await browser.url(`/listings/${X.jos258.id}/message`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    const tags = ['first', 'second', 'third'].map((w) => `${T} UI-268 ${w}`);
    for (const t of tags) { await send(t); await browser.pause(1200); }
    await browser.refresh();
    await browser.pause(1500);
    const list = await bubbles();
    const idx = tags.map((t) => list.indexOf(t));
    assert.ok(idx.every((i) => i >= 0) && idx[0] < idx[1] && idx[1] < idx[2] && idx[2] === list.length - 1, `order ${idx}`);
  });

  it('IT-79 One-character message is delivered (FR-31, FR-32, FR-33)', async () => {
    await browser.url(`/listings/${X.jos258.id}/message`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    await send('7');
    await as(M.JOS, 'owner');
    await browser.url('/messages');
    await a.scrollClick('a[wire\\:key^="contact-' + UID.RN + '"]');
    await browser.waitUntil(async () => (await bubbles()).slice(-1)[0] === '7', { timeout: 20000, timeoutMsg: 'the recipient does not see "7"' });
  });

  it('UI-269 Inbox oldest-first and latest-first reorder by the last message (FR-31, FR-32, FR-33)', async () => {
    await as(M.RN, 'renter');
    await browser.url(`/listings/${X.cam.id}/message`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    await send(`${T} UI-269 older thread`);
    await browser.pause(2000);
    await browser.url(`/listings/${X.jos258.id}/message`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    await send(`${T} UI-269 newer thread`);
    await browser.url('/messages');
    await browser.pause(1500);
    const order = async () => { const n = await threadNames(); return [n.findIndex((t) => t.includes('Camille')), n.findIndex((t) => t.includes('Joshua'))]; };
    let [cam, jos] = await order();
    assert.ok(jos < cam, 'latest-first does not put Joshua (newer) first');
    await a.clickWire('toggleThreadSort');
    await browser.pause(1500);
    [cam, jos] = await order();
    assert.ok(cam < jos, 'oldest-first does not put Camille (older) first');
    await a.clickWire('toggleThreadSort');
    await browser.pause(1500);
    [cam, jos] = await order();
    assert.ok(jos < cam, 'latest-first was not restored');
  });

  it('UI-270 Inbox search trims spaces and ignores name capitalization (FR-31, FR-32, FR-33)', async () => {
    // Adapted: the counterpart is Isabella Cruz; Marco's listing titles do not contain her name.
    // Camille first writes to Marco so his inbox has a second thread.
    await as(M.CAM, 'renter');
    await browser.url(`/rental-requests/${fx.requests.cr}/chat`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    await send(`${T} UI-270 from Camille`);
    await as(M.O1, 'owner');
    await browser.url('/messages');
    await browser.pause(1500);
    assert.ok((await threadNames()).some((t) => t.includes('Camille')), 'Camille thread missing before search');
    await a.setField('#conversation-search', '  iSaBeL  ');
    await browser.pause(2000);
    const names = await threadNames();
    assert.ok(names.length >= 1 && names.every((t) => t.includes('Isabella')), `threads: ${names.map((t) => t.split('\n')[0])}`);
  });

  it('IT-80 Listing conversation stays out of the inbox until it has a message (FR-31, FR-32, FR-33)', async () => {
    await as(M.JOS, 'renter');
    await browser.url(`/listings/${X.s03.id}/message`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    await browser.url('/messages');
    await browser.pause(1500);
    const names = await threadNames();
    assert.ok(!names.some((t) => t.includes(X.s03.name) || t.includes('Andre')), 'the empty conversation is listed');
  });

  it('IT-81 Opening a thread clears its unread badge (FR-31, FR-32, FR-33)', async () => {
    await as(M.CAM, 'owner');
    await browser.url(`/rental-requests/${fx.requests.c1}/chat`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    await send(`${T} IT-81 unread for Isabella`);
    await as(M.RN, 'renter');
    await browser.url('/messages');
    await a.setField('#conversation-filter', 'unread');
    await browser.pause(2000);
    assert.ok((await threadNames()).some((t) => t.includes('Camille')), 'Camille thread is not unread');
    await a.scrollClick(`a[wire\\:key="contact-${UID.CAM}"]`);
    await browser.waitUntil(async () => (await bubbles()).some((b) => b.includes('IT-81 unread')), { timeout: 20000 });
    await browser.url('/messages');
    await a.setField('#conversation-filter', 'unread');
    await browser.pause(2000);
    assert.ok(!(await threadNames()).some((t) => t.includes('Camille')), 'the opened thread still matches Unread');
    await a.setField('#conversation-filter', 'all');
    await browser.pause(2000);
    assert.ok((await threadNames()).some((t) => t.includes('Camille')), 'the thread is missing under All');
  });

  it('IT-82 Renter and Owner inboxes keep interface-specific threads (FR-31, FR-32, FR-33)', async () => {
    // Camille owns "Camille Item" (Isabella's thread) and rents Marco's "Rented By Camille".
    await as(M.CAM, 'owner');
    await browser.url('/messages');
    await browser.pause(1500);
    let names = await threadNames();
    assert.ok(names.some((t) => t.includes('Isabella')) && !names.some((t) => t.includes('Marco')), `owner threads: ${names.map((t) => t.split('\n')[0])}`);
    await as(M.CAM, 'renter');
    await browser.url('/messages');
    await browser.pause(1500);
    names = await threadNames();
    assert.ok(names.some((t) => t.includes('Marco')) && !names.some((t) => t.includes('Isabella')), `renter threads: ${names.map((t) => t.split('\n')[0])}`);
  });
});

// ---- Notifications (Andre's owner workspace) ----
const notes = () => browser.execute(() => Array.from(document.querySelectorAll('li[wire\\:key^="notification-"]')).map((li) => ({ key: li.getAttribute('wire:key'), text: li.innerText, unread: li.innerText.includes('Unread') })));
async function filterNotes(category, search) {
  await browser.url('/notifications');
  await (await $('select[wire\\:model\\.live="typeFilter"]')).waitForExist({ timeout: 20000 });
  await a.setField('select[wire\\:model\\.live="typeFilter"]', category);
  await browser.pause(1500);
  await a.setField('input[type="search"][placeholder="Search notifications..."]', search);
  await browser.pause(2500);
}
// The page's "Mark all read" (the bell has a second, hidden one).
async function markAllRead() {
  await browser.execute(() => Array.from(document.querySelectorAll('[wire\\:click="markAllAsRead"]')).find((b) => b.offsetParent)?.click());
  await browser.pause(2000);
}
// Isabella requests Andre's shelf listings; each request notifies Andre's owner workspace.
async function shelfRequests(list) {
  await as(M.RN, 'renter');
  for (const [k, day] of list) {
    const id = `${k}@${day}`;
    if (fx.meta[`req_${id}`]) continue;
    await R.requestRental(X[k].id, day, 1);
    fx.meta[`req_${id}`] = true;
    fx.meta.reqOrder = [...(fx.meta.reqOrder || []), id];
    save();
  }
}
// Listing names of the first and last shelf requests sent (in sending order).
const firstReq = () => X[fx.meta.reqOrder[0].split('@')[0]].name;
const lastReq = () => X[fx.meta.reqOrder.slice(-1)[0].split('@')[0]].name;
const FIRST9 = ['s01', 's02', 's03', 's04', 's05', 's06', 's07', 's08', 's09'].map((k) => [k, 30]);
const NEXT7 = [['s10', 30], ['s11', 30], ['s01', 33], ['s02', 33], ['s03', 33], ['s04', 33], ['s05', 33]];

describe('Batch 6: notifications', function () {
  this.timeout(900000);

  it('UI-274 Bell displays eight newest notifications while counting all unread (FR-87)', async () => {
    if (!fx.meta.marked274) {
      await as(M.AND, 'owner');
      await browser.url('/notifications');
      await markAllRead();
      await browser.pause(2000);
      fx.meta.marked274 = true;
      save();
    }
    await shelfRequests(FIRST9);
    await as(M.AND, 'owner');
    await browser.url('/owner/dashboard');
    await a.scrollClick('button[aria-label="Open notifications"]');
    await browser.pause(2500);
    const bell = await browser.execute(() => {
      const btn = document.querySelector('button[aria-label="Open notifications"]');
      const root = btn.parentElement;
      return { badge: btn.querySelector('.page-header__count')?.textContent.trim(), entries: root.querySelectorAll('a[wire\\:click^="markAsRead("]').length };
    });
    assert.equal(bell.badge, '9');
    assert.equal(bell.entries, 8);
  });

  it('UI-275 Full notification list paginates starting at 16 records (FR-87)', async () => {
    await shelfRequests(NEXT7);
    await as(M.AND, 'owner');
    await filterNotes('requests', `${T} Shelf`);
    const page1 = await notes();
    assert.equal(page1.length, 15);
    assert.ok(await browser.execute(() => { const b = Array.from(document.querySelectorAll('[wire\\:click^="nextPage"]')).find((e) => e.offsetParent); b?.click(); return !!b; }), 'no Next');
    await browser.waitUntil(async () => (await notes()).length === 1, { timeout: 15000, timeoutMsg: 'page 2 does not hold one entry' });
    assert.ok((await notes())[0].text.includes(firstReq()), 'page 2 is not the oldest request');
  });

  it('UI-276 Notification text search and category filter intersect (FR-87)', async () => {
    await as(M.AND, 'owner');
    const key = X.s06.name;
    await filterNotes('all', key);
    const all = await notes();
    assert.ok(all.length >= 2, `the keyword matches ${all.length} notification(s) across categories`);
    await filterNotes('requests', key);
    const both = await notes();
    assert.equal(both.length, 1);
    assert.ok(/wants to rent/.test(both[0].text), both[0].text);
  });

  it('UI-277 Notification sort toggles oldest and newest (FR-87)', async () => {
    await as(M.AND, 'owner');
    await filterNotes('requests', `${T} Shelf`);
    const newest = (await notes())[0];
    assert.ok(newest.text.includes(lastReq()), 'newest is not the last request');
    await a.clickWire('toggleRecordSort');
    await browser.pause(2000);
    assert.ok((await notes())[0].text.includes(firstReq()), 'oldest mode does not start with the first request');
    await a.clickWire('toggleRecordSort');
    await browser.pause(2000);
    assert.equal((await notes())[0].key, newest.key);
  });

  it('IT-83 Opening one notification marks only that entry read (FR-87)', async () => {
    await as(M.AND, 'owner');
    await filterNotes('requests', `${T} Shelf`);
    const [first, second] = (await notes()).filter((n) => n.unread);
    assert.ok(first && second, 'two unread notifications expected');
    const id = first.key.replace('notification-', '');
    await a.scrollClick(`li[wire\\:key="${first.key}"] [wire\\:click="markAsRead('${id}')"]`);
    await browser.pause(2500);
    await filterNotes('requests', `${T} Shelf`);
    const after = await notes();
    assert.equal(after.find((n) => n.key === first.key)?.unread, false, 'the clicked entry is still unread');
    assert.equal(after.find((n) => n.key === second.key)?.unread, true, 'the other entry lost Unread');
  });

  it('IT-84 Mark all read affects only the active interface (FR-87)', async () => {
    // A fresh inquiry gives Camille an unread owner-side notification.
    await as(M.RN, 'renter');
    await browser.url(`/listings/${X.cam.id}/message`);
    await (await $('#chat-message-body')).waitForExist({ timeout: 20000 });
    await send(`${T} IT-84 owner-side notice`);
    await as(M.CAM, 'renter');
    await browser.url('/notifications');
    await browser.pause(1500);
    await markAllRead();
    await browser.pause(2000);
    await browser.refresh();
    await browser.pause(1500);
    assert.ok(!(await notes()).some((n) => n.unread), 'renter notifications still unread');
    await as(M.CAM, 'owner');
    await browser.url('/notifications');
    await browser.pause(1500);
    assert.ok((await notes()).some((n) => n.unread && n.text.includes('Isabella')), 'the owner-side notification lost Unread');
  });
});
