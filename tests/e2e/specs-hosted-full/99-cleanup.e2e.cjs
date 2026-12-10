// After the hosted run: pauses the listings this run created, so the QA items do not stay in the
// public marketplace. Bookings and history are kept as evidence. Not a test case (left out of the report).
const a = require('../support/actions.cjs');
const { fixtures, freshSession, loginAs } = require('../support/session.cjs');
const L = require('../support/listing-form.cjs');

describe('Hosted test data (cleanup)', () => {
  // UI-07 registers E2E_UI07_EMAIL. Closing that test account frees the Gmail address (the app
  // replaces a closed account's email), so the next run can register it again.
  it('SETUP-98 closes the account UI-07 registered', async () => {
    const email = process.env.E2E_UI07_EMAIL;
    if (!email) return;
    await freshSession();
    await loginAs(email, 'renter', 'Aa1!bCde').catch(() => {}); // unverified: lands on verify-email
    await browser.url('/profile');
    if (!(await $('button[aria-controls="confirm-user-deletion"]').isExisting())) return; // UI-07 did not register it
    await a.scrollClick('button[aria-controls="confirm-user-deletion"]');
    await a.type('#delete_account_password', 'Aa1!bCde');
    await a.submitWireForm('deleteUser');
    await a.waitForUrl(/^https?:\/\/[^/]+\/?$/);
  });

  it('SETUP-99 owner pauses this run\'s QA listings', async () => {
    const fx = fixtures();
    await freshSession();
    await loginAs(fx.users.owner.email, 'owner');
    await L.openMyListing(fx.prefix);
    // Pause every published item whose name carries this run's tag.
    for (let round = 0; round < 40; round++) {
      const id = await browser.execute((tag) => {
        const btn = Array.from(document.querySelectorAll('[wire\\:click^="deactivate("]'))
          .find((el) => (el.getAttribute('aria-label') || '').includes(tag));
        return btn ? Number(btn.getAttribute('wire:click').match(/\((\d+)\)/)[1]) : null;
      }, fx.prefix);
      if (!id) break;
      await a.clickWire(`deactivate(${id})`);
      await browser.pause(1500);
      await L.openMyListing(fx.prefix);
    }
  });
});
