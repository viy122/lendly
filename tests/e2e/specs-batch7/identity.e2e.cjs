// Batch 7 (identity part) and IT-17, on the live site, with the tester's disposable Gmail
// (E2E_UI07_EMAIL). SETUP-ID-01 signs it up; the tester then opens the verification email. The
// remaining tests need that verified, not-yet-ID-reviewed member. Invalid-photo cases use generated
// images; UI-70 uses the tester's own ID photos (supplied for this test), and the submission is
// rejected afterwards, which deletes the review photos. The account is closed at the end, which frees the address again.
// Not automated on live: UI-71 (needs 11 pending applications from 11 accounts).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const a = require('../support/actions.cjs');
const { freshSession, loginAs, asAdmin } = require('../support/session.cjs');
const { solidPng, sizedPng, sizedGif } = require('../support/png.cjs');

const ARTIFACTS = process.env.E2E_ARTIFACTS;
const DIR = path.join(ARTIFACTS, 'photos');
const GMAIL = process.env.E2E_UI07_EMAIL;
const NEW_GMAIL = process.env.E2E_IT17_EMAIL;
const PASSWORD = 'Aa1!bCde';
const NAME = 'QA Identity Test';
let changed = false; // set once IT-17 moves the account to NEW_GMAIL

const fieldError = (sel) => browser.execute((s) => {
  let node = document.querySelector(s);
  for (let i = 0; i < 6 && node; i++, node = node.parentElement) {
    const ul = node.querySelector('ul.text-rose-600');
    if (ul && ul.innerText.trim()) return ul.innerText.trim();
  }
  return '';
}, sel);
const waitFieldError = async (sel, timeout = 30000) => {
  let t = '';
  await browser.waitUntil(async () => !!(t = await fieldError(sel)), { timeout, timeoutMsg: `no error shown for ${sel}` });
  return t;
};
const member = async () => { await freshSession(); await loginAs(GMAIL, 'renter', PASSWORD); };

// Opens the ID form, consents, picks a document type and attaches the given photos.
async function idForm({ front, back, selfie }) {
  await browser.url('/identity/verify');
  const consent = await $('#identity-consent');
  await consent.waitForExist({ timeout: 20000 });
  if (!(await consent.isSelected())) await browser.execute(() => document.querySelector('#identity-consent').click());
  await browser.pause(1200);
  await browser.execute(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  const type = await browser.execute(() => Array.from(document.querySelectorAll('#identity-document-type option')).map((o) => o.value).find(Boolean));
  await a.setField('#identity-document-type', type);
  for (const [field, file] of Object.entries({ front, back, selfie })) {
    if (file) { await a.upload(`#identity-${field}`, file); await browser.pause(3000); }
  }
  await a.submitWireForm('submit');
  await browser.pause(4000);
}
const FRONT = () => solidPng(DIR, 'id-front-400x260.png', [200, 210, 230], 400, 260);
const SELFIE = () => solidPng(DIR, 'id-selfie-300x300.png', [230, 200, 190], 300, 300);
const pending = async () => (await a.pageText()).includes('Your ID and selfie have been submitted.');

describe('Batch 7: identity review', function () {
  this.timeout(900000);

  it('SETUP-ID-01 the disposable Gmail signs up (the tester then verifies it)', async () => {
    await freshSession();
    await browser.url('/register');
    await (await $('#name')).waitForExist({ timeout: 20000 });
    await a.type('#name', NAME);
    await a.type('#email', GMAIL);
    await a.type('#password', PASSWORD);
    await a.type('#password_confirmation', PASSWORD);
    await a.submitWireForm('register');
    await a.waitForUrl(/\/verify-email/, 30000);
  });

  it('UI-65 ID front image rejects width below 200 pixels (FR-58, FR-61, NFR-10)', async () => {
    await member();
    await idForm({ front: solidPng(DIR, 'id-front-199x300.png', [200, 210, 230], 199, 300), selfie: SELFIE() });
    assert.match(await waitFieldError('#identity-front'), /dimension/i);
    assert.ok(!(await pending()), 'the submission entered review');
  });

  it('UI-66 ID selfie rejects height below 200 pixels (FR-58, FR-61, NFR-10)', async () => {
    await idForm({ front: FRONT(), selfie: solidPng(DIR, 'id-selfie-300x199.png', [230, 200, 190], 300, 199) });
    assert.match(await waitFieldError('#identity-selfie'), /dimension/i);
    assert.ok(!(await pending()));
  });

  it('UI-67 Optional ID back image rejects dimensions over 6,000 pixels (FR-58, FR-61, NFR-10)', async () => {
    await idForm({ front: FRONT(), back: solidPng(DIR, 'id-back-6001x200.png', [180, 190, 200], 6001, 200), selfie: SELFIE() });
    assert.match(await waitFieldError('#identity-back'), /dimension/i);
    assert.ok(!(await pending()));
  });

  it('UI-68 ID photo rejects unsupported GIF format (FR-58, FR-61, NFR-10)', async () => {
    await idForm({ front: sizedGif(DIR, 300, 300), selfie: SELFIE() });
    assert.match(await waitFieldError('#identity-front'), /jpg|jpeg|png|webp|type/i);
    assert.ok(!(await pending()));
  });

  it('UI-69 ID front image rejects a file above 8 MiB (FR-58, FR-61, NFR-10)', async () => {
    await idForm({ front: sizedPng(DIR, 'id-front-8mib.png', 8 * 1024 * 1024 + 4096, 400, 260), selfie: SELFIE() });
    assert.match(await waitFieldError('#identity-front'), /8192|kilobytes|greater|large/i);
    assert.ok(!(await pending()));
  });

  it('UI-70 Pending ID review replaces the document form (FR-58, FR-61, NFR-10)', async () => {
    await member();
    if (!(await (async () => { await browser.url('/identity/verify'); await browser.pause(1500); return pending(); })())) {
      // The face check needs a real portrait: the tester's own photos (paths in .env.hosted).
      // Screenshots showing them are redacted in the report.
      await idForm({ front: process.env.E2E_ID_FRONT, back: process.env.E2E_ID_BACK, selfie: process.env.E2E_ID_SELFIE });
      await browser.pause(6000);
      const errors = await browser.execute(() => Array.from(document.querySelectorAll('ul.text-rose-600, [role="alert"]')).map((e) => e.innerText.trim()).filter(Boolean).join(' | '));
      if (errors) console.log(`UI-70 submission errors: ${errors}`);
      assert.ok(await pending(), `the valid submission was not accepted: ${errors}`);
    }
    await browser.refresh();
    await browser.pause(1500);
    assert.ok(await pending(), `no pending state: ${(await a.pageText()).match(/Face comparison[^.]*\./)?.[0] || ''}`);
    assert.ok(!(await $('form[wire\\:submit="submit"]').isExisting()), 'the document form is still offered');
  });

  async function openSubmission() {
    await freshSession();
    await asAdmin();
    await browser.url('/admin/identity-submissions');
    await a.setField('input[type="search"]', NAME);
    await browser.pause(2500);
    const sel = await browser.execute((n) => Array.from(document.querySelectorAll('[wire\\:click^="selectSubmission("]')).find((b) => b.innerText.includes(n) && /Pending/.test(b.innerText))?.getAttribute('wire:click'), NAME);
    assert.ok(sel, 'the pending submission is not in the queue');
    await a.clickWire(sel);
    await (await $('#identity-review-notes')).waitForExist({ timeout: 20000 });
  }
  // The review is split into tabs (Document, Issuer, Face match, Decision).
  async function reviewTab(label) {
    await browser.execute((l) => Array.from(document.querySelectorAll('button, [role="tab"]')).find((b) => b.textContent.trim().endsWith(l) && b.offsetParent)?.click(), label);
    await browser.pause(800);
  }
  // Checks a review checkbox even while its tab is hidden.
  const check = (model) => browser.execute((m) => { const c = document.querySelector(`input[type="checkbox"][wire\\:model="${m}"]`); if (c && !c.checked) c.click(); }, model);

  it('UI-73 ID review notes cap keyboard input at 1,000 characters (FR-60, FR-86, NFR-10)', async () => {
    await openSubmission();
    await reviewTab('Decision');
    const el = await $('#identity-review-notes');
    await el.scrollIntoView({ block: 'center' });
    await el.setValue('n'.repeat(1001));
    assert.equal((await el.getValue()).length, 1000);
  });

  it('UI-72 Approving an ID requires completed review checks (FR-60, FR-86, NFR-10)', async () => {
    await openSubmission();
    // Every check except "face reviewed".
    for (const m of ['detailsMatch', 'documentChecked']) await check(m);
    const issuer = await browser.execute(() => Array.from(document.querySelectorAll('#identity-issuer-check option')).map((o) => o.value).filter(Boolean)[0]);
    if (issuer) await a.setField('#identity-issuer-check', issuer);
    await reviewTab('Decision');
    await a.setField('#identity-review-notes', 'QA: approval attempt with one check left open.');
    await a.clickWire("review('approved')");
    await browser.pause(2500);
    const errors = await browser.execute(() => Array.from(document.querySelectorAll('ul.text-rose-600, [role="alert"]')).map((e) => e.innerText.trim()).filter(Boolean).join(' | '));
    assert.ok(/face|accepted|must|required|confirm/i.test(errors), `no flag for the missing check: ${errors}`);
    await browser.refresh();
    await openSubmission();
    assert.ok(/Pending/.test(await a.pageText()), 'the application is no longer pending');
  });

  it('SETUP-ID-02 the QA ID submission is rejected (cleanup)', async () => {
    await openSubmission();
    await reviewTab('Decision');
    await a.setField('#identity-review-notes', 'QA test submission with generated images; rejected after the checks.');
    await a.clickWire("review('rejected')");
    await browser.pause(3000);
  });

  it('IT-17 Profile change to a different Gmail clears email verification (FR-38, NFR-10)', async () => {
    assert.ok(NEW_GMAIL, 'E2E_IT17_EMAIL is not set');
    await member();
    await browser.url('/profile');
    await (await $('#email')).waitForExist({ timeout: 20000 });
    await a.type('#email', NEW_GMAIL);
    await a.submitWireForm('updateProfileInformation');
    await browser.pause(3000);
    const errors = await browser.execute(() => Array.from(document.querySelectorAll('ul.text-rose-600, [role="alert"], [role="status"]')).map((e) => e.innerText.trim()).filter(Boolean).join(' | '));
    console.log(`IT-17 after save: ${errors}`);
    assert.ok(!(await fieldError('#email')), `the email change was refused: ${await fieldError('#email')}`);
    changed = true;
    await browser.url('/renter/dashboard');
    await a.waitForUrl(/\/verify-email/, 30000);
    await browser.url('/profile');
    await (await $('#email')).waitForExist({ timeout: 20000 });
    assert.equal(await (await $('#email')).getValue(), NEW_GMAIL.toLowerCase());
  });

  it('SETUP-ID-03 the disposable account is closed', async () => {
    // After IT-17 the account signs in with NEW_GMAIL and is unverified (no interface picker).
    await freshSession();
    await browser.url('/login');
    await a.type('#email', NEW_GMAIL || GMAIL);
    await a.type('#password', PASSWORD);
    await a.submitWireForm('login');
    await browser.pause(4000);
    if ((await $$('[wire\\:click^="chooseInterface"]')).length) await a.clickWire("chooseInterface('renter')");
    await browser.pause(2000);
    await browser.url('/profile');
    await a.scrollClick('button[aria-controls="confirm-user-deletion"]');
    await a.type('#delete_account_password', PASSWORD);
    await a.submitWireForm('deleteUser');
    await a.waitForUrl(/^https?:\/\/[^/]+\/?$/);
  });
});
