// Browser UI tests (UI-01 to UI-20): form validation, keyboard behaviour and live UI updates, checked
// in the real browser. None of them saves data except UI-07 (one new account left at email
// verification), and on the hosted site they use the run's fixtures from 00-setup.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { fixtures, freshSession, loginAs } = require('../support/session.cjs');
const L = require('../support/listing-form.cjs');

const ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, '..', 'artifacts');
const fx = fixtures();
const TAG = (fx.prefix || 'QA').toLowerCase();
// A Gmail address that is not registered: the forms reject these submissions before any account
// or email is created. Gmail ignores dots and +tags, so the address must be unique on its own.
const UNUSED_GMAIL = `lendlyqaunused${TAG}${Date.now().toString(36)}@gmail.com`;

const validity = (sel) => browser.execute((s) => {
  const el = document.querySelector(s);
  return { valueMissing: el.validity.valueMissing, typeMismatch: el.validity.typeMismatch, patternMismatch: el.validity.patternMismatch,
    rangeOverflow: el.validity.rangeOverflow, valid: el.validity.valid, focused: document.activeElement === el };
}, sel);
// The <x-input-error> list rendered right after a field, inside the field's wrapper.
const fieldError = (sel) => browser.execute((s) => {
  let node = document.querySelector(s);
  for (let i = 0; i < 4 && node; i++, node = node.parentElement) {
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
const attr = (sel, name) => browser.execute((s, n) => document.querySelector(s)?.getAttribute(n), sel, name);
const pickerShown = () => browser.execute(() => {
  const t = document.querySelector('#interface-picker-title');
  return !!(t && t.offsetParent !== null);
});

function fixtureFile(name, make) {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const file = path.join(ARTIFACTS, name);
  if (!fs.existsSync(file)) fs.writeFileSync(file, make());
  return file;
}
// A second, different PNG (2x1 pixels) so two selections are two distinct files.
const pngB = () => fixtureFile('fixture-b.png', () => Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEJAAAZBQH/8Hs6VQAAAABJRU5ErkJggg==', 'base64'));
const txtFile = () => fixtureFile('proof.txt', () => 'QA: this is not an image or a PDF.\n');
// A valid PDF just over 5 MB (5.1 MiB): a one-page document padded with a PDF comment block.
const bigPdf = () => fixtureFile('proof-5_1MiB.pdf', () => {
  const head = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n';
  const tail = 'trailer<</Root 1 0 R>>\n%%EOF\n';
  const size = Math.round(5.1 * 1024 * 1024);
  const pad = '%' + 'x'.repeat(98) + '\n';
  return head + pad.repeat(Math.ceil((size - head.length - tail.length) / pad.length)) + tail;
});

async function guestPage(url) {
  await freshSession();
  await browser.url(url);
  await a.assertNoServerError();
}

describe('Browser UI tests', () => {
  describe('Login form', () => {
    it('UI-01 blank password with a valid email is blocked by the browser (FR-03, NFR-10)', async () => {
      await guestPage('/login');
      await a.type('#email', 'member@gmail.com');
      await a.submitWireForm('login');
      await browser.pause(800);
      const v = await validity('#password');
      assert.ok(v.valueMissing, 'password not reported as valueMissing');
      assert.ok(v.focused, 'password did not receive focus');
      assert.ok(/\/login/.test(await browser.getUrl()), 'left the login page');
      assert.ok(!(await pickerShown()), 'the Owner/Renter picker opened');
    });

    it('UI-02 malformed email with a filled password is blocked by the browser (FR-03, NFR-10)', async () => {
      await guestPage('/login');
      await a.type('#email', 'member.example.com');
      await a.type('#password', 'Dummy-pass1');
      await a.submitWireForm('login');
      await browser.pause(800);
      const v = await validity('#email');
      assert.ok(v.typeMismatch, 'email not reported as typeMismatch');
      assert.ok(v.focused, 'email did not receive focus');
      assert.ok(/\/login/.test(await browser.getUrl()), 'left the login page');
      assert.ok(!(await pickerShown()), 'the Owner/Renter picker opened');
    });

    it('UI-03 the login password can be revealed and re-masked by keyboard (FR-90)', async () => {
      await guestPage('/login');
      await a.type('#password', 'Dummy-pass1');
      const toggle = 'button[aria-controls="password"]';
      assert.equal(await attr('#password', 'type'), 'password', 'password not masked at start');
      assert.equal(await attr(toggle, 'aria-pressed'), 'false');
      await (await $('#password')).click();
      await browser.keys('Tab');
      assert.ok(await browser.execute((s) => document.activeElement === document.querySelector(s), toggle), 'Tab did not reach the Show password button');
      const states = [];
      for (let i = 0; i < 2; i++) {
        await browser.keys(' ');
        await browser.pause(400);
        states.push([await attr('#password', 'type'), await attr(toggle, 'aria-label'), await attr(toggle, 'aria-pressed')]);
      }
      assert.deepEqual(states, [['text', 'Hide password', 'true'], ['password', 'Show password', 'false']]);
      assert.equal(await (await $('#password')).getValue(), 'Dummy-pass1', 'the typed value was lost');
      assert.ok(/\/login/.test(await browser.getUrl()), 'left the login page');
    });
  });

  describe('Registration form', () => {
    async function fillRegistration({ name = 'QA Browser Test', email = UNUSED_GMAIL, password, confirm }) {
      if (name) await a.type('#name', name);
      await a.type('#email', email);
      if (password !== undefined) await a.type('#password', password);
      if (confirm !== undefined) await a.type('#password_confirmation', confirm);
    }

    it('UI-04 full name is required (FR-01, NFR-10)', async () => {
      await guestPage('/register');
      await fillRegistration({ name: '', password: 'Aa1!bCde', confirm: 'Aa1!bCde' });
      await a.submitWireForm('register');
      await browser.pause(800);
      const v = await validity('#name');
      assert.ok(v.valueMissing && v.focused, 'full name not blocked as missing and focused');
      assert.ok(/\/register/.test(await browser.getUrl()), 'left the registration form');
    });

    it('UI-05 password confirmation is required (FR-01, FR-56, NFR-10)', async () => {
      await guestPage('/register');
      await fillRegistration({ password: 'Aa1!bCde' });
      await a.submitWireForm('register');
      await browser.pause(800);
      const v = await validity('#password_confirmation');
      assert.ok(v.valueMissing && v.focused, 'confirm password not blocked as missing and focused');
      assert.equal(await (await $('#name')).getValue(), 'QA Browser Test');
      assert.equal(await (await $('#email')).getValue(), UNUSED_GMAIL);
      assert.ok(/\/register/.test(await browser.getUrl()), 'left the registration form');
    });

    it('UI-06 seven characters with all character types are rejected (FR-56, NFR-10)', async () => {
      await guestPage('/register');
      await fillRegistration({ password: 'Aa1!bCd', confirm: 'Aa1!bCd' });
      await a.submitWireForm('register');
      const error = await waitFieldError('#password');
      assert.ok(/8 characters/i.test(error), `unexpected password error: ${error}`);
      assert.ok(/\/register/.test(await browser.getUrl()), 'registration advanced');
    });

    it('UI-07 exactly eight characters are accepted at the registration boundary (FR-01, FR-02, FR-56)', async function () {
      const email = process.env.E2E_UI07_EMAIL;
      assert.ok(email, 'E2E_UI07_EMAIL (an unused Gmail the tester can open) is not set');
      await browser.pause(15000); // stay under the 5-per-minute signup limit after UI-06
      await guestPage('/register');
      await fillRegistration({ email, password: 'Aa1!bCde', confirm: 'Aa1!bCde' });
      await a.submitWireForm('register');
      await a.waitForUrl(/\/verify-email/, 30000);
      assert.equal(await fieldError('#password').catch(() => ''), '');
      await a.waitForTextI('verif');
    });

    it('UI-08 an eight-character password without a digit is rejected (FR-56, NFR-10)', async () => {
      await guestPage('/register');
      await fillRegistration({ password: 'Aa!bCdef', confirm: 'Aa!bCdef' });
      await a.submitWireForm('register');
      const error = await waitFieldError('#password');
      assert.ok(/number/i.test(error), `unexpected password error: ${error}`);
      assert.ok(/\/register/.test(await browser.getUrl()), 'registration advanced');
    });

    it('UI-09 the password checklist updates while typing and after clearing (FR-56, NFR-28)', async () => {
      await guestPage('/register');
      const bar = '[role="progressbar"][aria-labelledby="password_requirements_label"]';
      const lengthItem = () => browser.execute(() => document.querySelector('#password_requirements li').innerText.replace(/\s+/g, ' ').trim());
      const label = () => browser.execute(() => document.querySelector('#password_requirements_label').nextElementSibling.innerText.trim());
      await (await $('#password')).click();
      await browser.keys('Aa1!bCd'.split(''));
      await browser.pause(500);
      assert.ok(/Required/.test(await lengthItem()), `length item at 7 characters: ${await lengthItem()}`);
      await browser.keys('e');
      await browser.pause(500);
      assert.ok(/Met/.test(await lengthItem()), `length item at 8 characters: ${await lengthItem()}`);
      assert.equal(await label(), 'Strong');
      assert.equal(await attr(bar, 'aria-valuenow'), '5');
      for (let i = 0; i < 8; i++) await browser.keys('Backspace');
      await browser.pause(500);
      assert.equal(await (await $('#password')).getValue(), '');
      assert.equal(await label(), 'Enter a password');
      assert.equal(await attr(bar, 'aria-valuenow'), '0');
    });
  });

  describe('Marketplace search and filters', () => {
    const keyword = 'input[type="search"][wire\\:model\\.live\\.debounce\\.400ms="keyword"]';
    const location = 'input[aria-label="Filter by city or area"]';
    const maxPrice = 'input[wire\\:model\\.live\\.debounce\\.400ms="maxPrice"]';
    const settle = () => browser.pause(2500);

    it('UI-10 Clear filters restores the controls and the default results (FR-09, NFR-09)', async () => {
      const newest = Object.values(fx.listings).sort((x, y) => y.id - x.id)[0];
      await loginAs(fx.users.renter.email, 'renter');
      await browser.url('/listings');
      await a.type(keyword, `zz-no-match-${TAG}`);
      await a.type(location, 'Nowhere Town');
      await a.scrollClick('button[aria-controls="listing-filters"]');
      await a.type(maxPrice, '1');
      await a.setField('select[aria-label="Sort listings"]', 'cheapest');
      await settle();
      assert.ok(!(await a.pageText()).includes(newest.name), 'the fixture listing still shows under non-matching filters');
      await a.scrollClick('button[wire\\:click="resetFilters"]');
      await settle();
      assert.equal(await (await $(keyword)).getValue(), '');
      assert.equal(await (await $(location)).getValue(), '');
      assert.equal(await (await $(maxPrice)).getValue(), '');
      assert.equal(await (await $('select[aria-label="Sort listings"]')).getValue(), 'recent');
      await a.waitForText(newest.name);
    });
    // UI-11 (hourly price filter) was removed from the test-case list by the team on December 4, 2026.
  });

  describe('Listing form', () => {
    it('UI-12 maximum rental days rejects 366 and allows 365 (FR-05, NFR-10)', async () => {
      await loginAs(fx.users.owner.email, 'owner');
      await browser.url('/owner/listings/create');
      await L.fillDetails({ name: `${fx.prefix} UI Boundary Check` });
      await L.next();
      await L.fillPhotos();
      await L.next();
      await L.waitStep(3);
      await a.type('#max_rental_duration_days', '366');
      assert.ok((await validity('#max_rental_duration_days')).rangeOverflow, '366 not reported as rangeOverflow');
      await a.type('#max_rental_duration_days', '365');
      assert.ok(!(await validity('#max_rental_duration_days')).rangeOverflow, '365 reported as rangeOverflow');
    });

    it('UI-13 an availability end date before the start date is rejected (FR-05, NFR-10)', async () => {
      await loginAs(fx.users.owner.email, 'owner');
      await browser.url('/owner/listings/create');
      await L.fillDetails({ name: `${fx.prefix} UI Date Order Check` });
      await L.next();
      await L.fillPhotos();
      await L.next();
      await L.fillPricing({ price: 300, deposit: 500, from: a.daysFromNow(3), until: a.daysFromNow(2) });
      await L.next();
      const error = await waitFieldError('#available_until');
      assert.ok(error, 'no date-order error');
      assert.ok((await a.pageText()).toLowerCase().includes('step 3 of 5'), 'the wizard moved past the pricing step');
      assert.ok(!(await a.pageText()).includes('Listing published.'));
    });

    it('UI-14 successive photo selections keep their previews and can be removed one by one (FR-06, NFR-09)', async () => {
      await loginAs(fx.users.owner.email, 'owner');
      await browser.url('/owner/listings/create');
      await L.fillDetails({ name: `${fx.prefix} UI Photo Check` });
      await L.next();
      await L.waitStep(2);
      const previews = () => browser.execute(() => document.querySelectorAll('[wire\\:click^="removePendingPhoto"]').length);
      const count = () => browser.execute(() => (document.body.innerText.match(/(\d+) \/ 20 photos selected/) || [])[1]);
      await a.upload('#listing-photos');
      await browser.waitUntil(async () => (await previews()) === 1, { timeout: 30000, timeoutMsg: 'first preview missing' });
      await a.upload('#listing-photos', pngB());
      await browser.waitUntil(async () => (await previews()) === 2, { timeout: 30000, timeoutMsg: 'the second selection replaced the first' });
      assert.equal(await count(), '2');
      await a.scrollClick('[wire\\:click="removePendingPhoto(0)"]');
      await browser.waitUntil(async () => (await previews()) === 1, { timeout: 20000, timeoutMsg: 'the photo was not removed' });
      assert.equal(await count(), '1');
    });
  });

  describe('Rental request form', () => {
    it('UI-15 unaccepted cost and terms block the request (FR-11, NFR-10)', async () => {
      await loginAs(fx.users.renter.email, 'renter');
      await browser.url('/renter/rental-requests');
      const before = await browser.execute(() => document.querySelectorAll('[wire\\:click^="startCancelling("]').length);
      await browser.url(`/listings/${fx.listings.tent.id}`);
      await a.scrollClick('button[aria-controls="rental-request-modal"]');
      await (await $('#start_date')).waitForDisplayed({ timeout: 15000 });
      await a.setField('#start_date', a.daysFromNow(45));
      await browser.pause(800);
      await a.setField('#end_date', a.daysFromNow(46));
      await browser.pause(800);
      assert.ok(!(await (await $('#accept_terms')).isSelected()));
      await a.submitWireForm('submit');
      const error = await waitFieldError('#accept_terms');
      assert.ok(error, 'no error by the terms checkbox');
      assert.ok(!(await a.pageText()).includes('Rental request sent'));
      await browser.url('/renter/rental-requests');
      await browser.pause(1500);
      const after = await browser.execute(() => document.querySelectorAll('[wire\\:click^="startCancelling("]').length);
      assert.equal(after, before, 'a new request was created');
    });
  });

  describe('Payment proof form', () => {
    const open = async () => {
      await loginAs(fx.users.renter.email, 'renter');
      await browser.url(`/renter/rentals/${fx.rentals.proof}`);
      await (await $('#payment-reference')).waitForExist({ timeout: 20000 });
    };
    const stillPending = async () => {
      await browser.url(`/renter/rentals/${fx.rentals.proof}`);
      await (await $('#payment-reference')).waitForExist({ timeout: 20000 });
      assert.ok(!(await a.pageText()).includes('Payment proof submitted'), 'a proof was submitted');
    };

    it('UI-16 a blank reference with a valid proof file is rejected (FR-41, NFR-10, NFR-26)', async () => {
      await open();
      await a.upload('#payment-proof');
      await browser.pause(2500);
      await a.submitWireForm('submitPaymentProof');
      const error = await waitFieldError('#payment-reference');
      assert.ok(/required/i.test(error), `unexpected reference error: ${error}`);
      await stillPending();
    });

    it('UI-17 a proof with an unsupported file type is rejected (FR-41, NFR-10, NFR-26)', async () => {
      await open();
      await a.type('#payment-reference', `${fx.prefix}-UI17`);
      await a.upload('#payment-proof', txtFile());
      await browser.pause(2500);
      await a.submitWireForm('submitPaymentProof');
      const error = await waitFieldError('#payment-proof');
      assert.ok(/type|jpg|png|pdf/i.test(error), `unexpected proof error: ${error}`);
      await stillPending();
    });

    it('UI-18 a valid PDF above the 5 MB limit is rejected (FR-41, NFR-10, NFR-26)', async () => {
      await open();
      await a.type('#payment-reference', `${fx.prefix}-UI18`);
      await a.upload('#payment-proof', bigPdf());
      await browser.pause(6000);
      await a.submitWireForm('submitPaymentProof');
      const error = await waitFieldError('#payment-proof', 40000);
      assert.ok(/5120|kilobytes|greater|large|size|MB/i.test(error), `unexpected proof error: ${error}`);
      await stillPending();
    });
  });

  describe('Password reset form', () => {
    async function fillReset(code) {
      await guestPage('/reset-password');
      await a.type('#email', 'member@gmail.com');
      await a.type('#code', code);
      await a.type('#password', 'Aa1!bCde');
      await a.type('#password_confirmation', 'Aa1!bCde');
      await a.submitWireForm('resetPassword');
      await browser.pause(800);
    }

    it('UI-19 five digits are blocked on the reset form (FR-04, NFR-10)', async () => {
      await fillReset('12345');
      const v = await validity('#code');
      assert.ok(!v.valid && v.focused, 'a five-digit code was not blocked');
      assert.ok(/\/reset-password/.test(await browser.getUrl()), 'left the reset form');
    });

    it('UI-20 six characters containing a letter are blocked on the reset form (FR-04, NFR-10)', async () => {
      await fillReset('12A456');
      const v = await validity('#code');
      assert.ok(v.patternMismatch && v.focused, 'the letter was not reported as patternMismatch');
      assert.ok(/\/reset-password/.test(await browser.getUrl()), 'left the reset form');
      assert.ok(!/\/login|dashboard/.test(await browser.getUrl()));
    });
  });
});
