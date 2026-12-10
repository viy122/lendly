// Batch 3 of the expanded test cases: owner listing wizard validation, listing photos, custom
// categories and owner wallet settings, on the live site. Listings are created by the hosted owner
// (renter1); wallet checks use the spare hosted account (renter4) in its Owner workspace.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, loginAs } = require('../support/session.cjs');
const L = require('../support/listing-form.cjs');
const { solidPng, sizedPng, tinyGif } = require('../support/png.cjs');

const ARTIFACTS = process.env.E2E_ARTIFACTS;
const PICS = path.join(ARTIFACTS, 'photos');
const owner = { email: process.env.E2E_OWNER_EMAIL, password: process.env.E2E_OWNER_PASSWORD };
const spare = { email: process.env.E2E_SPARE_EMAIL, password: process.env.E2E_SPARE_PASSWORD };
const T = `QC${Date.now().toString(36).slice(-4).toUpperCase()}`;
const NASUGBU = [14.0717, 120.6326];
const B1 = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'artifacts-batch1', 'fixtures.json'), 'utf8')); } catch { return null; } })();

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
const anyError = () => browser.execute(() => Array.from(document.querySelectorAll('ul.text-rose-600')).map((u) => u.innerText.trim()).filter(Boolean).join(' | '));
const onStep = async (n) => (await a.pageText()).toLowerCase().includes(`step ${n} of 5`);
const validity = (sel) => browser.execute((s) => { const v = document.querySelector(s).validity; return { valid: v.valid, rangeUnderflow: v.rangeUnderflow, stepMismatch: v.stepMismatch }; }, sel);
const setLong = (sel, value) => a.setField(sel, value); // long values: set directly instead of typing each key
const typeKeys = async (sel, text) => { await (await $(sel)).click(); await browser.keys(text.split('')); };

const ITEM = { name: `${T} Wizard Check`, description: 'QA wizard validation item.' };
async function startListing(details = {}) {
  await browser.url('/owner/listings/create');
  await a.assertNoServerError();
  await L.fillDetails({ ...ITEM, ...details });
}
async function toStep3(details) {
  await startListing(details);
  await L.next();
  await L.fillPhotos();
  await L.next();
  await L.waitStep(3);
}
async function toStep4(pricing = {}) {
  await toStep3();
  await L.fillPricing({ price: 300, deposit: 0, ...pricing });
  await L.next();
  await L.waitStep(4);
}

describe('Batch 3 — Owner listing wizard', () => {
  before(async () => {
    await freshSession();
    await loginAs(owner.email, 'owner', owner.password);
  });

  it('UI-79 Listing requires nonblank text after trimming (FR-05, NFR-10)', async () => {
    await startListing({ name: '     ', description: '     ' });
    await L.next();
    assert.ok(await waitFieldError('#name'), 'no item name error');
    assert.ok(await fieldError('#description'), 'no description error');
    assert.ok(await onStep(1));
  });

  it('UI-80 Purchase year accepts 1970 and the current Philippine year (FR-05, NFR-10)', async () => {
    const year = Number(new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Manila', year: 'numeric' }));
    for (const y of [1970, year]) {
      await startListing();
      await a.type('#purchase_year', String(y));
      await L.next();
      await L.waitStep(2);
    }
  });

  it('UI-81 Purchase year rejects 1969 and next year (FR-05, NFR-10)', async () => {
    const year = Number(new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Manila', year: 'numeric' }));
    for (const y of [1969, year + 1]) {
      await startListing();
      await a.type('#purchase_year', String(y));
      await L.next();
      assert.ok(await waitFieldError('#purchase_year'), `no error for ${y}`);
      assert.ok(await onStep(1));
    }
  });

  it('UI-82 Purchase year rejects a fractional year (FR-05, NFR-10)', async () => {
    await startListing();
    await a.type('#purchase_year', '2020.5');
    await L.next();
    await browser.pause(1500);
    assert.ok(await onStep(1), 'the wizard advanced with 2020.5');
    assert.ok((await fieldError('#purchase_year')) || !(await validity('#purchase_year')).valid, 'no feedback for 2020.5');
  });

  it('UI-83 Original-price estimate rejects a negative cent and accepts zero (FR-05, NFR-10)', async () => {
    await startListing();
    await a.type('#estimated_original_price', '-0.01');
    await browser.pause(1200); // the field sends its value after a 300 ms pause in typing
    await L.next();
    await browser.pause(1500);
    assert.ok(await onStep(1), 'the wizard advanced with -0.01');
    assert.ok((await fieldError('#estimated_original_price')) || (await validity('#estimated_original_price')).rangeUnderflow);
    await a.type('#estimated_original_price', '0');
    await browser.pause(1200);
    await L.next();
    await L.waitStep(2);
  });

  it('UI-84 Maximum rental days accepts 1 and rejects 0 (FR-05, NFR-10)', async () => {
    await toStep3();
    await L.fillPricing({ price: 300, deposit: 0 });
    await a.type('#max_rental_duration_days', '0');
    assert.ok((await validity('#max_rental_duration_days')).rangeUnderflow, '0 is not rangeUnderflow');
    await a.type('#max_rental_duration_days', '1');
    assert.ok((await validity('#max_rental_duration_days')).valid, '1 is not valid');
    await L.next();
    await L.waitStep(4);
  });

  it('UI-85 Negative security deposit is rejected (FR-05, NFR-10)', async () => {
    await toStep3();
    await L.fillPricing({ price: 300, deposit: '-0.01' });
    await L.next();
    assert.ok(/0/.test(await waitFieldError('#security_deposit')));
    assert.ok(await onStep(3));
  });

  it('UI-86 Optional weekly rate must be positive when provided (FR-05, NFR-10)', async () => {
    await toStep3();
    await L.fillPricing({ price: 300, deposit: 0 });
    await a.type('#price_per_week', '0');
    await L.next();
    assert.ok(await waitFieldError('#price_per_week'));
    await a.setField('#price_per_week', '');
    await L.next();
    await L.waitStep(4);
  });

  it('UI-87 Hourly rate must be positive when provided (FR-05, NFR-10)', async () => {
    await toStep3();
    await L.fillPricing({ price: 300, deposit: 0 });
    await a.type('#price_per_hour', '0');
    await L.next();
    assert.ok(await waitFieldError('#price_per_hour'));
    await a.type('#price_per_hour', '0.01');
    await L.next();
    await L.waitStep(4);
  });

  it('UI-88 Closing time must be after opening time (FR-05, NFR-10)', async () => {
    await toStep3();
    await L.fillPricing({ price: 300, deposit: 0, hourly: 50 });
    await a.setField('#available-time-from', '09:00');
    await a.setField('#available-time-until', '09:00');
    await L.next();
    assert.ok(await waitFieldError('#available-time-until'));
    await a.setField('#available-time-until', '10:00');
    await L.next();
    await L.waitStep(4);
  });

  it('UI-89 Availability can start and end on the same future date (FR-05, NFR-10)', async () => {
    const day = a.daysFromNow(10);
    const id = await L.createListing({ name: `${T} One Day Window`, price: 300, deposit: 0, from: day, until: day, coords: NASUGBU });
    await browser.url(`/owner/listings/${id}/edit`);
    await L.goTo(3);
    assert.equal(await (await $('#available_from')).getValue(), day);
    assert.equal(await (await $('#available_until')).getValue(), day);
  });

  it('UI-90 Listing cannot finish with both fulfillment methods off (FR-05, NFR-10)', async () => {
    await toStep4();
    await L.fillLocation({ coords: NASUGBU });
    const box = (m) => `input[type="checkbox"][wire\\:model="${m}"]`;
    for (const m of ['pickup_available', 'delivery_available']) if (await (await $(box(m))).isSelected()) await a.scrollClick(box(m));
    await L.next();
    await a.waitForText('Select at least one option');
    assert.ok(await onStep(4));
    await a.scrollClick(box('delivery_available'));
    await L.next();
    await L.waitStep(5);
  });

  it('UI-91 Changing the category clears the previous subcategory (FR-05, NFR-10)', async () => {
    const cats = B1 && B1.meta.categories;
    assert.ok(cats, 'batch 1 category ids are needed');
    await browser.url('/owner/listings/create');
    await L.waitStep(1);
    await a.setField('#category_id', cats.root1);
    await browser.pause(1500);
    await a.setField('#subcategory_id', cats.sub1);
    await browser.pause(1000);
    await a.setField('#category_id', cats.root2);
    await browser.pause(2000);
    assert.equal(await (await $('#subcategory_id')).getValue(), '', 'the old subcategory is still selected');
    assert.ok(!(await browser.execute((v) => !!document.querySelector(`#subcategory_id option[value="${v}"]`), String(cats.sub1))), 'old option still listed');
  });

  it('UI-92 Back and Continue retain completed wizard fields (FR-05, NFR-10)', async () => {
    await startListing({ brand: 'Keep Brand', model: 'Keep Model' });
    await L.next();
    await L.fillPhotos();
    await L.goTo(1);
    assert.equal(await (await $('#name')).getValue(), ITEM.name);
    assert.equal(await (await $('#brand')).getValue(), 'Keep Brand');
    assert.equal(await (await $('#model')).getValue(), 'Keep Model');
    await L.next();
    await L.waitStep(2);
    assert.equal(await browser.execute(() => document.querySelectorAll('[wire\\:click^="removePendingPhoto"]').length), 1);
  });

  for (const [id, sel, len, ok, label] of [
    ['UI-93', '#name', 255, true, 'Item name accepts exactly 255 characters'], ['UI-94', '#name', 256, false, 'Item name rejects 256 characters'],
    ['UI-95', '#brand', 255, true, 'Brand accepts exactly 255 characters'], ['UI-96', '#brand', 256, false, 'Brand rejects 256 characters'],
    ['UI-97', '#model', 255, true, 'Model accepts exactly 255 characters'], ['UI-98', '#model', 256, false, 'Model rejects 256 characters'],
    ['UI-99', '#description', 5000, true, 'Description accepts exactly 5,000 characters'], ['UI-100', '#description', 5001, false, 'Description rejects 5,001 characters'],
  ]) {
    it(`${id} ${label} (FR-05, NFR-10)`, async () => {
      await startListing();
      await setLong(sel, 'W'.repeat(len));
      await L.next();
      if (ok) await L.waitStep(2);
      else {
        assert.ok(new RegExp(String(len - 1).replace(/(\d)(\d{3})$/, '$1,?$2')).test(await waitFieldError(sel)), `no ${len - 1}-character maximum`);
        assert.ok(await onStep(1));
      }
    });
  }

  for (const [id, sel, len, ok, label, req] of [
    ['UI-101', '#location', 255, true, 'Location accepts exactly 255 characters', 'FR-05, FR-47, NFR-10'], ['UI-102', '#location', 256, false, 'Location rejects 256 characters', 'FR-05, FR-47, NFR-10'],
    ['UI-103', '#rental_rules', 2000, true, 'Rental rules accepts exactly 2,000 characters', 'FR-05, FR-15, NFR-10'], ['UI-104', '#rental_rules', 2001, false, 'Rental rules rejects 2,001 characters', 'FR-05, FR-15, NFR-10'],
  ]) {
    it(`${id} ${label} (${req})`, async () => {
      await toStep4();
      await L.fillLocation({ coords: NASUGBU });
      await setLong(sel, 'R'.repeat(len));
      await L.next();
      if (ok) await L.waitStep(5);
      else {
        assert.ok(new RegExp(String(len - 1).replace(/(\d)(\d{3})$/, '$1,?$2')).test(await waitFieldError(sel)), `no ${len - 1}-character maximum`);
        assert.ok(await onStep(4));
      }
    });
  }

  it('UI-105 Owner listing records search allows at most 120 typed characters (FR-28, FR-86)', async () => {
    await browser.url('/owner/listings');
    const search = 'input[type="search"]';
    await (await $(search)).waitForExist({ timeout: 20000 });
    await typeKeys(search, 'z'.repeat(121));
    assert.equal((await (await $(search)).getValue()).length, 120);
  });

  it('IT-23 Daily rate accepts the smallest positive cent value (FR-05, NFR-10)', async () => {
    const id = await L.createListing({ name: `${T} One Cent`, price: 0.01, deposit: 0, coords: NASUGBU });
    await freshSession();
    await browser.url(`/listings/${id}`);
    await a.waitForText('₱0.01');
    await loginAs(owner.email, 'owner', owner.password);
  });

  it('IT-24 Daily rate accepts the DECIMAL(10,2) upper boundary (FR-05, NFR-10)', async () => {
    const id = await L.createListing({ name: `${T} Top Price`, price: 99999999.99, deposit: 0, coords: NASUGBU });
    await freshSession();
    await browser.url(`/listings/${id}`);
    await a.waitForText('₱99,999,999.99');
    await loginAs(owner.email, 'owner', owner.password);
  });
});

describe('Batch 3 — Listing photos', () => {
  const previews = () => browser.execute(() => document.querySelectorAll('[wire\\:click^="removePendingPhoto"]').length);
  before(async () => {
    await freshSession();
    await loginAs(owner.email, 'owner', owner.password);
  });

  it('UI-107 At least one listing photo is required on the photo step (FR-06, NFR-10)', async () => {
    await startListing();
    await L.next();
    await L.waitStep(2);
    await L.next();
    await a.waitForText('Add at least one photo');
    assert.ok(await onStep(2));
  });

  it('UI-108 Removing the final existing photo requires a replacement (FR-06, NFR-10)', async () => {
    assert.ok(B1, 'batch 1 fixtures are needed');
    await browser.url(`/owner/listings/${B1.listings.tri3.id}/edit`);
    await L.goTo(2);
    await a.autoConfirm();
    await a.scrollClick('[wire\\:click^="removeExistingImage("]');
    await browser.pause(1500);
    await L.next();
    await a.waitForText('Add at least one photo');
    assert.ok(await onStep(2));
    await a.upload('#listing-photos', solidPng(PICS, 'replacement.png', [200, 160, 40]));
    await browser.waitUntil(async () => (await previews()) === 1, { timeout: 30000 });
    await L.next();
    await L.waitStep(3);
    await browser.url('/owner/listings'); // leave without saving: the fixture keeps its photo
  });

  it('UI-109 Exactly 20 pending photos are accepted (FR-06, NFR-10)', async () => {
    await startListing();
    await L.next();
    await L.waitStep(2);
    for (let batch = 0; batch < 4; batch++) {
      const files = Array.from({ length: 5 }, (_, i) => solidPng(PICS, `p20-${batch * 5 + i + 1}.png`, [20 + batch * 50, 40 + i * 40, 120]));
      await a.upload('#listing-photos', files.join('\n'));
      await browser.waitUntil(async () => (await previews()) === (batch + 1) * 5, { timeout: 60000, timeoutMsg: `batch ${batch + 1} did not finish` });
    }
    assert.ok(/20 \/ 20 photos selected/.test(await a.pageText()));
    await L.next();
    await L.waitStep(3);
  });

  it('UI-110 The 21st photo is rejected while earlier photos remain (FR-06, NFR-10)', async () => {
    const files = Array.from({ length: 19 }, (_, i) => solidPng(PICS, `p19-${i + 1}.png`, [200 - i * 8, 60, 30 + i * 9]));
    const id = await L.createListing({ name: `${T} Nineteen Photos`, price: 300, deposit: 0, coords: NASUGBU, photos: files });
    await browser.url(`/owner/listings/${id}/edit`);
    await L.goTo(2);
    await a.upload('#listing-photos', solidPng(PICS, 'p20th.png', [10, 200, 200]));
    await browser.waitUntil(async () => /20 \/ 20 photos selected/.test(await a.pageText()), { timeout: 30000, timeoutMsg: 'did not reach 20 photos' });
    await a.upload('#listing-photos', solidPng(PICS, 'p21st.png', [200, 10, 200]));
    await a.waitForText('Keep up to 20 photos');
    assert.ok(/20 \/ 20 photos selected/.test(await a.pageText()), 'the accepted set changed');
    await browser.url('/owner/listings');
  });

  it('UI-111 Listing photo size just above 4 MiB is rejected (FR-06, NFR-10)', async () => {
    await startListing();
    await L.next();
    await L.waitStep(2);
    await a.upload('#listing-photos', sizedPng(PICS, 'plus1.png', 4194305));
    await browser.pause(6000);
    assert.ok(/4096|kilobytes|greater|large|size/i.test(await anyError()), `no size error: ${await anyError()}`);
    assert.equal(await previews(), 0);
  });

  it('UI-112 Listing photo at exactly 4 MiB is accepted (FR-06, NFR-10)', async () => {
    await startListing();
    await L.next();
    await L.waitStep(2);
    await a.upload('#listing-photos', sizedPng(PICS, 'exact.png', 4194304));
    await browser.waitUntil(async () => (await previews()) === 1, { timeout: 60000, timeoutMsg: 'the 4 MiB photo was not added' });
    assert.equal(await anyError(), '');
    await L.next();
    await L.waitStep(3);
  });

  it('UI-113 A non-image listing upload fails image validation (FR-06, NFR-10)', async () => {
    await startListing();
    await L.next();
    await L.waitStep(2);
    const txt = path.join(PICS, 'not-an-image.txt');
    fs.mkdirSync(PICS, { recursive: true });
    fs.writeFileSync(txt, 'QA: this is not an image.\n');
    await a.upload('#listing-photos', txt);
    await browser.pause(4000);
    assert.ok(/image/i.test(await anyError()), `no image error: ${await anyError()}`);
    assert.equal(await previews(), 0);
  });
});

describe('Batch 3 — Custom categories', () => {
  before(async () => {
    await freshSession();
    await loginAs(owner.email, 'owner', owner.password);
  });

  it('UI-114 Other category requires a custom name (FR-05, FR-63, NFR-10)', async () => {
    await startListing({ otherCategory: ' ' });
    await a.setField('#other_category', '');
    await L.next();
    await browser.pause(1500);
    assert.ok((await fieldError('#other_category')) || !(await browser.execute(() => document.querySelector('#other_category').validity.valid)), 'custom category not required');
    assert.ok(await onStep(1));
  });

  it('UI-115 Other subcategory requires a custom name (FR-05, FR-63, NFR-10)', async () => {
    const cats = B1 && B1.meta.categories;
    await startListing({ categoryId: cats.root1 });
    await a.setField('#subcategory_id', '0');
    await browser.pause(1500);
    await L.next();
    await browser.pause(1500);
    assert.ok((await fieldError('#other_subcategory')) || !(await browser.execute(() => document.querySelector('#other_subcategory').validity.valid)), 'custom subcategory not required');
    assert.ok(await onStep(1));
  });

  it('UI-116 Other category input caps ordinary typing at 100 characters (FR-05, FR-63, NFR-10)', async () => {
    await browser.url('/owner/listings/create');
    await L.waitStep(1);
    await a.setField('#category_id', '0');
    await browser.pause(1500);
    await typeKeys('#other_category', 'c'.repeat(101));
    assert.equal((await (await $('#other_category')).getValue()).length, 100);
  });

  it('UI-117 Other subcategory input caps ordinary typing at 100 characters (FR-05, FR-63, NFR-10)', async () => {
    const cats = B1 && B1.meta.categories;
    await browser.url('/owner/listings/create');
    await L.waitStep(1);
    await a.setField('#category_id', cats.root1);
    await browser.pause(1500);
    await a.setField('#subcategory_id', '0');
    await browser.pause(1500);
    await typeKeys('#other_subcategory', 's'.repeat(101));
    assert.equal((await (await $('#other_subcategory')).getValue()).length, 100);
  });
});

describe('Batch 3 — Owner wallet settings (spare account as owner)', () => {
  const walletName = `${T} Wallet`;
  const openForm = async () => {
    await browser.url('/owner/payments');
    await a.waitForText('Saved Payment QR');
    if (!(await $('#owner-payment-provider').isExisting())) await a.clickWire('toggleWalletForm');
    await (await $('#owner-payment-provider')).waitForDisplayed({ timeout: 15000 });
    await a.setField('#owner-payment-provider', 'maya');
  };
  const saved = () => a.pageText().then((t) => t.includes(walletName));

  before(async () => {
    await freshSession();
    await loginAs(spare.email, 'owner', spare.password);
  });

  it('UI-176 A new e-wallet cannot save without a QR image (FR-72, NFR-10)', async () => {
    await openForm();
    await a.type('#owner-payment-account-name', walletName);
    await a.submitWireForm('save');
    assert.ok(await waitFieldError('#owner-payment-qr'), 'no QR requirement error');
    await browser.url('/owner/payments');
    assert.ok(!(await saved()), 'the wallet was saved');
  });

  it('UI-177 Wallet rejects a PNG wider than 4,096 pixels (FR-72, NFR-10)', async () => {
    await openForm();
    await a.type('#owner-payment-account-name', walletName);
    await a.upload('#owner-payment-qr', solidPng(PICS, 'w4097.png', [10, 10, 10], 4097, 100));
    await browser.pause(3000);
    await a.submitWireForm('save');
    assert.ok(/dimension|4096|4,096|wide|width/i.test(await waitFieldError('#owner-payment-qr')));
    await browser.url('/owner/payments');
    assert.ok(!(await saved()));
  });

  it('UI-179 Wallet rejects an unsupported GIF (FR-72, NFR-10)', async () => {
    await openForm();
    await a.type('#owner-payment-account-name', walletName);
    await a.upload('#owner-payment-qr', tinyGif(PICS));
    await browser.pause(3000);
    await a.submitWireForm('save');
    assert.ok(/jpg|jpeg|png|type|image/i.test(await waitFieldError('#owner-payment-qr')));
    await browser.url('/owner/payments');
    assert.ok(!(await saved()));
  });

  it('UI-181 Wallet account name caps typing at 120 characters (FR-72, NFR-10)', async () => {
    await openForm();
    await typeKeys('#owner-payment-account-name', 'n'.repeat(121));
    assert.equal((await (await $('#owner-payment-account-name')).getValue()).length, 120);
  });

  it('UI-182 Wallet instructions caps typing at 1,000 characters (FR-72, NFR-10)', async () => {
    await openForm();
    await typeKeys('#owner-payment-instructions', 'i'.repeat(1001));
    assert.equal((await (await $('#owner-payment-instructions')).getValue()).length, 1000);
  });

  it('UI-178 Wallet accepts the 4,096-pixel width boundary (FR-72, NFR-10)', async () => {
    await openForm();
    await a.type('#owner-payment-account-name', walletName);
    await a.upload('#owner-payment-qr', solidPng(PICS, 'w4096.png', [20, 20, 20], 4096, 100));
    await browser.pause(3000);
    await a.submitWireForm('save');
    await a.waitForText('Payment QR settings saved.');
    await browser.url('/owner/payments');
    assert.ok(await saved(), 'wallet not listed');
    assert.ok(await browser.execute(() => !!document.querySelector('img[src*="/owner/payments/qr/"]')), 'no QR shown on the wallet');
  });

  it('UI-180 Edit wallet name without replacing its stored QR (FR-72, NFR-10)', async () => {
    await browser.url('/owner/payments');
    const id = await browser.execute((n) => {
      const btn = Array.from(document.querySelectorAll('[wire\\:click^="edit("]')).find((b) => (b.getAttribute('aria-label') || '').includes(n) || b.closest('li, article, div').innerText.includes(n));
      return btn ? btn.getAttribute('wire:click') : null;
    }, walletName);
    assert.ok(id, 'test wallet not found');
    await a.clickWire(id);
    await (await $('#owner-payment-account-name')).waitForDisplayed({ timeout: 15000 });
    await a.type('#owner-payment-account-name', `${walletName} Renamed`);
    await a.submitWireForm('save');
    await a.waitForText('Payment QR settings saved.');
    await browser.url('/owner/payments');
    await a.waitForText(`${walletName} Renamed`);
    assert.ok(await browser.execute(() => !!document.querySelector('img[src*="/owner/payments/qr/"]')), 'the stored QR is gone');
  });

  after(async () => {
    // Remove the test wallet so the spare account is left as it was.
    await browser.url('/owner/payments');
    await a.autoConfirm().catch(() => {});
    const remove = await browser.execute((n) => {
      const btn = Array.from(document.querySelectorAll('[wire\\:click^="removeQr("]')).find((b) => b.closest('li, article, div').innerText.includes(n));
      return btn ? btn.getAttribute('wire:click') : null;
    }, walletName);
    if (remove) { await a.clickWire(remove); await browser.pause(2500); }
  });
});
