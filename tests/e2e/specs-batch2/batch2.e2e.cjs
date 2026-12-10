// Batch 2 of the expanded test cases: registration and email verification, password recovery, and
// profile and password settings, on the live site. Successful signups use the tester's disposable Gmail
// (E2E_UI07_EMAIL) and close the account right after, which frees the address for the next signup.
const assert = require('assert');
const a = require('../support/actions.cjs');
const { freshSession, loginAs } = require('../support/session.cjs');

const GMAIL = process.env.E2E_UI07_EMAIL;
const [LOCAL] = (GMAIL || '').split('@');
const STRONG = 'Aa1!bCde';
const tester = { email: process.env.E2E_TESTER_EMAIL, password: process.env.E2E_TESTER_PASSWORD };
const spare = { email: process.env.E2E_SPARE_EMAIL, password: process.env.E2E_SPARE_PASSWORD };
const RUN = Date.now().toString(36);
const unknownEmail = (tag) => `qa-unknown-${RUN}-${tag}@example.com`;

const attr = (sel, name) => browser.execute((s, n) => document.querySelector(s)?.getAttribute(n), sel, name);
const validity = (sel) => browser.execute((s) => {
  const el = document.querySelector(s);
  return { valueMissing: el.validity.valueMissing, typeMismatch: el.validity.typeMismatch, patternMismatch: el.validity.patternMismatch, valid: el.validity.valid, focused: document.activeElement === el };
}, sel);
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
const url = () => browser.getUrl();

// The signup form allows 5 submissions per minute from one address, so submissions are spaced out.
let lastSignup = 0;
async function paceSignup() {
  const wait = lastSignup + 13000 - Date.now();
  if (wait > 0) await browser.pause(wait);
  lastSignup = Date.now();
}
async function signup({ name = 'QA Browser Test', phone, email = GMAIL, password = STRONG, confirm = password, submit = true } = {}) {
  await freshSession();
  await browser.url('/register');
  await (await $('#name')).waitForExist({ timeout: 20000 });
  if (name !== null) await a.type('#name', name);
  if (phone) await a.type('#phone', phone);
  if (email !== null) await a.type('#email', email);
  if (password !== null) await a.type('#password', password);
  if (confirm !== null) await a.type('#password_confirmation', confirm);
  if (submit) {
    await paceSignup();
    await a.submitWireForm('register');
    await browser.pause(1500);
  }
}
const atVerify = () => a.waitForUrl(/\/verify-email/, 30000);

// Closes the disposable account (frees the Gmail address for the next signup).
async function closeAccount(email, password) {
  await freshSession();
  await browser.url('/login');
  await a.type('#email', email);
  await a.type('#password', password);
  await a.submitWireForm('login');
  await a.scrollClick(`[wire\\:click="chooseInterface('renter')"]`);
  await browser.pause(2500);
  await browser.url('/profile');
  await a.scrollClick('button[aria-controls="confirm-user-deletion"]');
  await a.type('#delete_account_password', password);
  await a.submitWireForm('deleteUser');
  await a.waitForUrl(/^https?:\/\/[^/]+\/?$/);
}
async function saveProfile(fields) {
  await browser.url('/profile');
  await (await $('#name')).waitForExist({ timeout: 20000 });
  // An empty value is set directly so the page sees the field change (typing "" sends no input event).
  for (const [sel, value] of Object.entries(fields)) await (value === '' ? a.setField(sel, '') : a.type(sel, value));
  await a.submitWireForm('updateProfileInformation');
  await browser.pause(2500);
}
const profileValue = async (sel) => { await browser.url('/profile'); await (await $(sel)).waitForExist({ timeout: 20000 }); return (await $(sel)).getValue(); };
async function passwordDialog(current, next, confirm = next) {
  await browser.url('/profile');
  await a.scrollClick('button[aria-controls="profile-password-dialog"]');
  await a.type('#update_password_current_password', current);
  await a.type('#update_password_password', next);
  await a.type('#update_password_password_confirmation', confirm);
  await a.submitWireForm('updatePassword');
  await browser.pause(2500);
}

describe('Batch 2 — Registration and email verification (form checks)', () => {
  before(() => assert.ok(GMAIL && tester.email, 'E2E_UI07_EMAIL and E2E_TESTER_EMAIL must be set'));

  it('UI-24 Signup blocks a missing Gmail address (FR-01, FR-56, NFR-10)', async () => {
    await signup({ email: null, submit: false });
    await a.submitWireForm('register');
    await browser.pause(800);
    const v = await validity('#email');
    assert.ok(v.valueMissing, 'email not reported as valueMissing');
    assert.ok(/\/register/.test(await url()));
  });

  it('UI-25 Signup blocks a missing primary password (FR-01, FR-56, NFR-10)', async () => {
    await signup({ email: `${LOCAL}+ui25@gmail.com`, password: null, confirm: STRONG, submit: false });
    await a.submitWireForm('register');
    await browser.pause(800);
    assert.ok((await validity('#password')).valueMissing, 'password not reported as valueMissing');
    assert.equal(await (await $('#password_confirmation')).getValue(), STRONG, 'confirmation was not retained');
  });

  it('UI-27 Whitespace-only full name is rejected (FR-01, FR-56, NFR-10)', async () => {
    await signup({ name: '     ' });
    const msg = (await fieldError('#name')) || ((await validity('#name')).valueMissing ? 'valueMissing' : '');
    assert.ok(/required|valueMissing/i.test(msg), `name error: ${msg}`);
    assert.ok(/\/register/.test(await url()));
  });

  it('UI-29 Signup name rejects 256 characters (FR-01, FR-56, NFR-10)', async () => {
    await signup({ name: 'N'.repeat(256) });
    assert.ok(/255/.test(await waitFieldError('#name')), 'no 255-character maximum on the name');
    assert.ok(/\/register/.test(await url()));
  });

  it('UI-32 Signup phone rejects 31 characters (FR-01, FR-56, NFR-10)', async () => {
    await signup({ phone: '1'.repeat(31) });
    assert.ok(/30/.test(await waitFieldError('#phone')), 'no 30-character maximum on the phone');
    assert.ok(/\/register/.test(await url()));
  });

  it('UI-33 Signup rejects a 256-character Gmail input (FR-01, FR-56, NFR-10)', async () => {
    const tagLen = 256 - `${LOCAL}+@gmail.com`.length;
    const email = `${LOCAL}+${'t'.repeat(tagLen)}@gmail.com`;
    assert.equal(email.length, 256);
    await signup({ email });
    assert.ok(/255/.test(await waitFieldError('#email')), 'no 255-character maximum on the email');
    assert.ok(/\/register/.test(await url()));
  });

  it('UI-34 Signup rejects the exact Gmail already registered (FR-01, FR-56, NFR-10)', async () => {
    await signup({ email: tester.email });
    assert.ok(/already registered/i.test(await waitFieldError('#email')));
    assert.ok(!/verify-email/.test(await url()));
  });

  it('UI-35 Signup rejects a dotted and tagged alias of an existing Gmail (FR-01, FR-56, NFR-10)', async () => {
    const [local] = tester.email.split('@');
    const alias = `${local.slice(0, 6)}.${local.slice(6)}+qa@GMAIL.COM`.toUpperCase();
    await signup({ email: alias });
    assert.ok(/already registered/i.test(await waitFieldError('#email')));
  });

  it('UI-36 Signup requires a lowercase letter (FR-01, FR-56, NFR-10)', async () => {
    await signup({ email: `${LOCAL}+ui36@gmail.com`, password: 'AA1!BCDE' });
    assert.ok(/uppercase and one lowercase|upper.*lower|lowercase/i.test(await waitFieldError('#password')));
    assert.ok(/\/register/.test(await url()));
  });

  it('UI-37 Signup requires uppercase independently (FR-01, FR-56, NFR-10)', async () => {
    await signup({ email: `${LOCAL}+ui37@gmail.com`, password: 'aa1!bcde' });
    assert.ok(/uppercase/i.test(await waitFieldError('#password')));
  });

  it('UI-38 Signup requires a symbol independently (FR-01, FR-56, NFR-10)', async () => {
    await signup({ email: `${LOCAL}+ui38@gmail.com`, password: 'Aa1bCdef' });
    assert.ok(/symbol/i.test(await waitFieldError('#password')));
  });

  it('UI-40 Signup password controls allow typing beyond 72 characters (FR-01, FR-56, NFR-10)', async () => {
    await signup({ submit: false, password: `Aa1!${'x'.repeat(69)}` });
    for (const sel of ['#password', '#password_confirmation']) {
      assert.equal((await (await $(sel)).getValue()).length, 73, `${sel} does not hold 73 characters`);
      assert.equal(await attr(sel, 'maxlength'), null, `${sel} has a maxlength`);
    }
  });
});

describe('Batch 2 — Disposable account: verification and profile', () => {
  let password = STRONG;

  it('UI-30 Optional signup phone can stay blank (FR-01, FR-56, NFR-10)', async () => {
    await signup({ name: 'QA Disposable Member' });
    await atVerify();
    assert.equal(await fieldError('#phone').catch(() => ''), '');
  });

  it('UI-42 Verification resend is limited to once per minute (FR-02, NFR-10)', async () => {
    await browser.url('/verify-email');
    await browser.pause(61000); // the signup itself started the one-minute window
    const resend = 'button[wire\\:click="sendVerification"]';
    await a.scrollClick(resend);
    await a.waitForTextI('new verification link has been sent');
    await a.scrollClick(resend);
    await a.waitForTextI('Please wait');
    assert.ok(/Please wait \d+ seconds/.test(await a.pageText()), 'wait message has no seconds');
  });

  it('IT-15 Unverified member is stopped at the verification notice (FR-02, NFR-10)', async () => {
    await freshSession();
    await browser.url('/login');
    await a.type('#email', GMAIL);
    await a.type('#password', password);
    await a.submitWireForm('login');
    await a.scrollClick(`[wire\\:click="chooseInterface('renter')"]`);
    await atVerify();
    await browser.url('/renter/dashboard');
    await atVerify();
    await browser.url('/owner/dashboard');
    await atVerify();
  });

  it('UI-55 Profile rejects an email belonging to another member (FR-38, NFR-10)', async () => {
    await saveProfile({ '#email': tester.email });
    assert.ok(/already registered|taken/i.test(await waitFieldError('#email')));
    assert.equal((await profileValue('#email')).toLowerCase(), GMAIL.toLowerCase(), 'the email changed');
  });

  it('UI-56 Profile clears optional phone and address (FR-38, NFR-10)', async () => {
    await saveProfile({ '#phone': '09171234567', '#address': 'Nasugbu, Batangas' });
    assert.equal(await profileValue('#phone'), '09171234567', 'phone was not saved first');
    assert.equal(await profileValue('#address'), 'Nasugbu, Batangas', 'address was not saved first');
    await saveProfile({ '#phone': '', '#address': '' });
    assert.equal(await profileValue('#phone'), '');
    assert.equal(await profileValue('#address'), '');
    assert.equal(await profileValue('#name'), 'QA Disposable Member');
    assert.equal((await profileValue('#email')).toLowerCase(), GMAIL.toLowerCase());
  });

  it('UI-57 Current password must be correct to save a new password (FR-38, NFR-10)', async () => {
    await passwordDialog('Wrong-current-1!', 'Bb2@cDef');
    assert.ok(await waitFieldError('#update_password_current_password'), 'no current-password error');
    assert.ok(!/Password updated/i.test(await a.pageText()));
  });

  it('UI-58 Password change rejects seven characters even when categories are met (FR-38, NFR-10)', async () => {
    await passwordDialog(password, 'Aa1!bCd');
    assert.ok(/8 characters/i.test(await waitFieldError('#update_password_password')));
    assert.ok(await (await $('#update_password_password')).isDisplayed(), 'the dialog closed');
  });

  it('IT-16 Password update accepts exactly eight characters and the new credential works (FR-38, NFR-10)', async () => {
    const next = 'Bb2@cDef';
    await passwordDialog(password, next);
    await browser.waitUntil(async () => !(await $('#update_password_password').isDisplayed()), { timeout: 15000, timeoutMsg: 'password not updated' });
    password = next;
    await freshSession();
    await browser.url('/login');
    await a.type('#email', GMAIL);
    await a.type('#password', next);
    await a.submitWireForm('login');
    await (await $('#interface-picker-title')).waitForDisplayed({ timeout: 20000, timeoutMsg: 'the new password did not open the picker' });
    await a.scrollClick(`[wire\\:click="chooseInterface('renter')"]`);
    await browser.pause(2500);
  });

  it('UI-59 Profile full name accepts exactly 255 characters (FR-38, NFR-10)', async () => {
    const name = 'L'.repeat(255);
    await saveProfile({ '#name': name });
    assert.equal(await profileValue('#name'), name);
  });

  it('UI-60 Profile full name rejects 256 characters (FR-38, NFR-10)', async () => {
    const before = await profileValue('#name');
    await saveProfile({ '#name': 'M'.repeat(256) });
    assert.ok(/255/.test(await waitFieldError('#name')));
    assert.equal(await profileValue('#name'), before);
  });

  it('UI-61 Profile phone accepts exactly 30 characters (FR-38, NFR-10)', async () => {
    const phone = '9'.repeat(30);
    await saveProfile({ '#phone': phone });
    assert.equal(await profileValue('#phone'), phone);
  });

  it('UI-62 Profile phone rejects 31 characters (FR-38, NFR-10)', async () => {
    const before = await profileValue('#phone');
    await saveProfile({ '#phone': '8'.repeat(31) });
    assert.ok(/30/.test(await waitFieldError('#phone')));
    assert.equal(await profileValue('#phone'), before);
  });

  it('UI-63 Profile address accepts exactly 255 characters (FR-38, NFR-10)', async () => {
    const address = 'A'.repeat(255);
    await saveProfile({ '#address': address });
    assert.equal(await profileValue('#address'), address);
  });

  it('UI-64 Profile address rejects 256 characters (FR-38, NFR-10)', async () => {
    const before = await profileValue('#address');
    await saveProfile({ '#address': 'B'.repeat(256) });
    assert.ok(/255/.test(await waitFieldError('#address')));
    assert.equal(await profileValue('#address'), before);
  });

  after(async () => { await closeAccount(GMAIL, password).catch((e) => console.log(`B2 cleanup: ${e.message}`)); });
});

describe('Batch 2 — Successful signups (each account is closed right after)', () => {
  const ok = async (opts, check) => {
    await signup(opts);
    await atVerify();
    if (check) await check();
    await closeAccount(GMAIL, opts.password || STRONG);
  };

  it('UI-26 Signup name accepts one character (FR-01, FR-56, NFR-10)', async () => {
    await ok({ name: 'A' });
  });

  it('UI-28 Signup name accepts exactly 255 characters (FR-01, FR-56, NFR-10)', async () => {
    await ok({ name: 'K'.repeat(255) });
  });

  it('UI-31 Signup phone accepts exactly 30 characters (FR-01, FR-56, NFR-10)', async () => {
    await ok({ phone: '7'.repeat(30) });
  });

  it('UI-39 Signup accepts a strong 72-character ASCII password (FR-01, FR-56, NFR-10)', async () => {
    const long = `Aa1!${'y'.repeat(68)}`;
    assert.equal(long.length, 72);
    await ok({ password: long });
  });

  it('IT-14 Signup accepts a 255-character Gmail input before normalization (FR-01, FR-56, NFR-10)', async () => {
    const tagLen = 255 - `${LOCAL}+@gmail.com`.length;
    const email = `${LOCAL}+${'u'.repeat(tagLen)}@gmail.com`;
    assert.equal(email.length, 255);
    await ok({ email }, async () => {
      await browser.url('/profile');
      await (await $('#email')).waitForExist({ timeout: 20000 });
      assert.equal((await (await $('#email')).getValue()).toLowerCase(), GMAIL.toLowerCase(), 'profile does not show the canonical address');
    });
  });

  it('UI-41 Signup throttles a sixth submission within 60 seconds (FR-01, FR-56, NFR-10)', async () => {
    await browser.pause(61000); // start from a fresh one-minute window
    await freshSession();
    await browser.url('/register');
    await a.type('#name', 'QA Throttle');
    await a.type('#password', STRONG);
    await a.type('#password_confirmation', STRONG);
    const started = Date.now();
    for (let i = 1; i <= 5; i++) {
      await a.type('#email', `qa-throttle-${i}@example.com`);
      await a.submitWireForm('register');
      // Each attempt must reach the server: it answers with the Gmail-address error.
      const error = await waitFieldError('#email');
      console.log(`UI-41 attempt ${i} at +${Math.round((Date.now() - started) / 1000)}s: ${error}`);
      await browser.pause(800);
    }
    await a.type('#email', `${LOCAL}+ui41@gmail.com`);
    await a.submitWireForm('register');
    await browser.pause(4000);
    const sixth = /verify-email/.test(await url()) ? 'account created (verify-email page)' : await fieldError('#email');
    console.log(`UI-41 attempt 6 at +${Math.round((Date.now() - started) / 1000)}s: ${sixth}`);
    lastSignup = Date.now() + 60000;
    if (/verify-email/.test(await url())) await closeAccount(GMAIL, STRONG);
    assert.ok(/Too many signup attempts/i.test(sixth), `6th signup within a minute was not throttled: ${sixth}`);
  });
});

describe('Batch 2 — Password recovery', () => {
  it('UI-46 Forgot password trims an unknown email and shows generic feedback (FR-04, FR-56, NFR-10)', async () => {
    await freshSession();
    await browser.url('/forgot-password');
    const email = unknownEmail('ui46');
    await a.type('#email', `   ${email}   `);
    await a.submitWireForm('sendPasswordResetCode');
    await a.waitForUrl(/\/reset-password/);
    assert.equal(await (await $('#email')).getValue(), email);
    await a.waitForTextI('If an account exists');
  });

  it('UI-47 Malformed recovery email is stopped in the browser (FR-04, FR-56, NFR-10)', async () => {
    await browser.url('/forgot-password');
    await a.type('#email', 'no-at-sign.example.com');
    await a.submitWireForm('sendPasswordResetCode');
    await browser.pause(800);
    assert.ok((await validity('#email')).typeMismatch);
    assert.ok(/\/forgot-password/.test(await url()));
  });

  it('UI-48 Forgot password shows its 255-character boundary (FR-04, FR-56, NFR-10)', async () => {
    const make = (total) => {
      const domain = `@${'d'.repeat(60)}.example.com`;
      return `${RUN}${'q'.repeat(total - domain.length - RUN.length)}${domain}`;
    };
    const ok = make(255);
    const tooLong = make(256);
    assert.equal(ok.length, 255);
    assert.equal(tooLong.length, 256);
    await browser.url('/forgot-password');
    await a.type('#email', ok);
    await a.submitWireForm('sendPasswordResetCode');
    await a.waitForUrl(/\/reset-password/);
    await browser.url('/forgot-password');
    await a.type('#email', tooLong);
    await a.submitWireForm('sendPasswordResetCode');
    assert.ok(/255/.test(await waitFieldError('#email')));
  });

  it('UI-49 Reset code keeps the leading zero and stops at six characters (FR-04, FR-56, NFR-10)', async () => {
    await browser.url('/reset-password');
    await (await $('#code')).click();
    await browser.keys('0123456'.split(''));
    assert.equal(await (await $('#code')).getValue(), '012345');
    assert.ok(!(await validity('#code')).patternMismatch);
  });

  it('UI-50 Reset code is required before submission (FR-04, FR-56, NFR-10)', async () => {
    await browser.url('/reset-password');
    await a.type('#email', unknownEmail('ui50'));
    await a.type('#password', STRONG);
    await a.type('#password_confirmation', STRONG);
    await a.submitWireForm('resetPassword');
    await browser.pause(800);
    const v = await validity('#code');
    assert.ok(v.valueMissing && v.focused);
  });

  it('UI-51 Incorrect six-digit code displays invalid or expired feedback (FR-04, FR-56, NFR-10)', async () => {
    await browser.url('/reset-password');
    await a.type('#email', spare.email);
    await a.type('#code', '000000');
    await a.type('#password', 'Cc3#dEfg');
    await a.type('#password_confirmation', 'Cc3#dEfg');
    await a.submitWireForm('resetPassword');
    assert.ok(/invalid|expired/i.test(await waitFieldError('#code')));
    assert.ok(/\/reset-password/.test(await url()));
  });

  it('UI-52 Reset rejects mismatched new passwords (FR-04, FR-56, NFR-10)', async () => {
    await browser.url('/reset-password');
    await a.type('#email', unknownEmail('ui52'));
    await a.type('#code', '123456');
    await a.type('#password', STRONG);
    await a.type('#password_confirmation', 'Zz9!yXwv');
    await a.submitWireForm('resetPassword');
    assert.ok(/confirmation|match/i.test(await waitFieldError('#password')));
  });

  it('UI-53 Reset rejects a seven-character strong-format password (FR-04, FR-56, NFR-10)', async () => {
    await browser.url('/reset-password');
    await a.type('#email', unknownEmail('ui53'));
    await a.type('#code', '123456');
    await a.type('#password', 'Aa1!bCd');
    await a.type('#password_confirmation', 'Aa1!bCd');
    await a.submitWireForm('resetPassword');
    assert.ok(/8 characters/i.test(await waitFieldError('#password')));
  });

  it('UI-54 Repeated reset request within a minute is throttled (FR-04, FR-56, NFR-10)', async () => {
    const email = unknownEmail('ui54');
    await browser.url('/forgot-password');
    await a.type('#email', email);
    await a.submitWireForm('sendPasswordResetCode');
    await a.waitForUrl(/\/reset-password/);
    await a.scrollClick('a[href*="forgot-password"]');
    await a.waitForUrl(/\/forgot-password/);
    await a.type('#email', email);
    await a.submitWireForm('sendPasswordResetCode');
    assert.ok(/wait|minute/i.test(await waitFieldError('#email')));
    assert.ok(/\/forgot-password/.test(await url()));
  });
});

describe('Batch 2 — Gmail alias on a verified account', () => {
  it('IT-18 Updating to your own Gmail alias preserves verification (FR-38, NFR-10)', async () => {
    const [local] = tester.email.split('@');
    await freshSession();
    await loginAs(tester.email, 'renter', tester.password);
    await saveProfile({ '#email': `${local.slice(0, 6)}.${local.slice(6)}+qa@gmail.com` });
    assert.equal((await profileValue('#email')).toLowerCase(), tester.email.toLowerCase(), 'stored email is not canonical');
    await browser.url('/renter/dashboard');
    await browser.pause(2000);
    assert.ok(/\/renter\/dashboard/.test(await url()), 'verification was lost');
  });
});
