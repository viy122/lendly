// Rental steps driven through the UI, for sites where test data cannot be seeded directly
// (the hosted site). Each helper expects the right member to be logged in.
const a = require('./actions.cjs');

// Renter: submits a rental request from the listing page. Returns the new request id.
// startTime (HH:MM, Philippine time) overrides the form's default start time.
async function requestRental(listingId, startIn, days, { delivery = false, startTime } = {}) {
  await browser.url(`/listings/${listingId}`);
  await a.scrollClick('button[aria-controls="rental-request-modal"]');
  await (await $('#start_date')).waitForDisplayed({ timeout: 15000 });
  await a.setField('#start_date', a.daysFromNow(startIn));
  await browser.pause(800);
  await a.setField('#end_date', a.daysFromNow(startIn + days - 1));
  await browser.pause(800);
  if (startTime) {
    await a.setField('#start-time', startTime);
    await browser.pause(800);
  }
  if (delivery) {
    await a.scrollClick('input[type="radio"][wire\\:model\\.live="fulfillment_method"][value="delivery"]');
    await browser.pause(800);
  }
  await a.scrollClick('#accept_terms');
  await browser.pause(800);
  await a.submitWireForm('submit');
  // The click is occasionally lost while the form re-renders after the date change: if the page has
  // neither moved on nor shown an error after 15 s, send once more.
  try {
    await a.waitForUrl(/\/renter\/rental-requests/, 15000);
  } catch {
    const errors = await browser.execute(() => Array.from(document.querySelectorAll('ul.text-rose-600, [role="alert"]')).map((e) => e.innerText.trim()).filter(Boolean));
    if (errors.length) throw new Error(`request refused: ${errors.join(' | ')}`);
    await a.submitWireForm('submit');
    await a.waitForUrl(/\/renter\/rental-requests/, 20000);
  }
  await a.waitForText('Rental request sent');
  // The newest request has the highest id among the renter's cancellable requests.
  return browser.waitUntil(() => browser.execute(() => {
    const ids = Array.from(document.querySelectorAll('[wire\\:click^="startCancelling("]'))
      .map((el) => Number((el.getAttribute('wire:click').match(/\((\d+)\)/) || [])[1])).filter(Boolean);
    return ids.length ? Math.max(...ids) : false;
  }), { timeout: 15000, timeoutMsg: 'new request id not found' });
}

// Owner: "Send for agreement" on a pending request; lands on the agreement page.
async function sendForAgreement(requestId) {
  // The list is paginated: look through the pending requests page by page.
  const target = `[wire\\:click="startApproving(${requestId})"]`;
  for (let page = 1; page <= 10; page++) {
    await browser.url(`/owner/rental-requests?filter=requested&page=${page}`);
    await browser.pause(1200);
    if (await $(target).isExisting()) break;
    const more = await browser.execute(() => document.querySelectorAll('[wire\\:click^="startApproving("]').length);
    if (!more) break;
  }
  await a.clickWire(`startApproving(${requestId})`);
  await a.clickWire(`approve(${requestId})`);
  await a.waitForUrl(new RegExp(`/owner/rental-requests/${requestId}/agreement`));
}

// Owner or renter: accepts the saved agreement terms.
async function acceptAgreement(iface, requestId) {
  await browser.url(`/${iface}/rental-requests/${requestId}/agreement`);
  await a.scrollClick('form[wire\\:submit="acceptTerms"] input[type="checkbox"]');
  await a.submitWireForm('acceptTerms');
  await browser.pause(2000);
  await a.assertNoServerError();
}

// Renter: finds the booking created for an item. Returns the rental id.
async function rentalIdFor(itemName) {
  await browser.url('/renter/rentals');
  // A booking's card is the largest ancestor of its link that holds no other booking's link.
  return browser.waitUntil(() => browser.execute((name) => {
    const sel = 'a[href*="/renter/rentals/"]';
    const idOf = (el) => (el.getAttribute('href').match(/rentals\/(\d+)/) || [])[1];
    const card = (el) => {
      let node = el;
      while (node.parentElement && Array.from(node.parentElement.querySelectorAll(sel)).every((l) => idOf(l) === idOf(el))) node = node.parentElement;
      return node;
    };
    const link = Array.from(document.querySelectorAll(sel)).find((el) => card(el).innerText.includes(name));
    const m = link && link.getAttribute('href').match(/rentals\/(\d+)/);
    return m ? Number(m[1]) : false;
  }, itemName), { timeout: 20000, timeoutMsg: `no booking found for "${itemName}"` });
}

// Owner or renter: the booking created from a request, read from the agreement page's
// "View booking" link (works when one listing has several bookings).
async function rentalIdForRequest(iface, requestId) {
  await browser.url(`/${iface}/rental-requests/${requestId}/agreement`);
  return browser.waitUntil(() => browser.execute((i) => {
    const link = document.querySelector(`a[href*="/${i}/rentals/"]`);
    const m = link && link.getAttribute('href').match(/rentals\/(\d+)/);
    return m ? Number(m[1]) : false;
  }, iface), { timeout: 20000, timeoutMsg: `no booking link for request ${requestId}` });
}

// Owner: confirms the return and saves a no-damage after-condition; the booking completes.
async function ownerComplete(rentalId) {
  await browser.url(`/owner/rentals/${rentalId}`);
  if (await $('[wire\\:click="confirmReturn"]').isExisting()) {
    await a.clickWire('confirmReturn');
    // The booking turns Returned, which removes the return panel.
    await browser.waitUntil(async () => !(await $('[wire\\:click="confirmReturn"]').isExisting()), { timeout: 20000, timeoutMsg: 'the return was not confirmed' });
  }
  if (await $('form[wire\\:submit="recordAfterCondition"]').isExisting()) {
    await a.setField('#after_notes', 'QA: returned in good condition.');
    await browser.pause(500);
    await a.submitWireForm('recordAfterCondition');
    await a.waitForText('Condition after rental');
  }
}

// Renter: pays through the owner's wallet QR and submits proof.
async function submitPayment(rentalId, reference) {
  await browser.url(`/renter/rentals/${rentalId}`);
  await a.type('#payment-reference', reference);
  await a.upload('#payment-proof');
  await browser.pause(2500);
  await a.submitWireForm('submitPaymentProof');
  await a.waitForText('Payment proof submitted');
}

// Owner: confirms the funds arrived in the wallet.
async function confirmPayment(rentalId) {
  await browser.url(`/owner/rentals/${rentalId}`);
  await a.scrollClick('input[type="checkbox"][wire\\:model="owner_funds_received"]');
  await a.confirmDialogAction('confirmPaymentReceipt(');
  await a.waitForText('Payment confirmed.');
}

// Owner: records the before-condition and confirms the handover.
async function ownerHandover(rentalId) {
  await browser.url(`/owner/rentals/${rentalId}`);
  await a.type('#before_notes', 'QA: checked before handover, no damage.');
  await a.upload('#before_photos');
  await browser.pause(2500);
  await a.submitWireForm('recordBeforeCondition');
  await a.waitForText('QA: checked before handover');
  await a.clickWire('confirmPickup');
  await browser.pause(2000);
  await a.assertNoServerError();
}

// Renter: confirms receiving the item; the rental becomes Active.
async function renterPickup(rentalId) {
  await browser.url(`/renter/rentals/${rentalId}`);
  await a.clickWire('confirmPickup');
  // Once active, the page offers the return step.
  await (await $('[wire\\:click="confirmReturn"]')).waitForExist({ timeout: 20000 });
}

// Owner: makes sure a GCash e-wallet with a working payment QR is saved (FR-72). Adds one when
// none exists; re-uploads the QR when the saved image no longer loads (e.g. after a redeploy).
async function setupWallet(accountName) {
  await browser.url('/owner/payments');
  await a.waitForText('Saved Payment QR');
  if ((await a.pageText()).includes('No e-wallets saved yet')) {
    await a.clickWire('toggleWalletForm');
    await (await $('#owner-payment-provider')).waitForDisplayed({ timeout: 15000 });
    await a.setField('#owner-payment-provider', 'gcash');
    await a.type('#owner-payment-account-name', accountName);
    await a.type('#owner-payment-instructions', 'QA: scan the GCash QR and pay the full amount.');
  } else {
    const qrLoads = await browser.execute(async () => {
      const img = document.querySelector('img[src*="/owner/payments/qr/"]');
      if (!img) return false;
      try { return (await fetch(img.getAttribute('src'))).ok; } catch { return false; }
    });
    if (qrLoads) return false;
    await a.scrollClick('[wire\\:click^="edit("]');
    await (await $('#owner-payment-qr')).waitForExist({ timeout: 15000 });
  }
  await a.upload('#owner-payment-qr');
  await browser.pause(2500);
  const enabled = await $('input[type="checkbox"][wire\\:model="enabled"]');
  if (!(await enabled.isSelected())) await a.scrollClick('input[type="checkbox"][wire\\:model="enabled"]');
  await a.submitWireForm('save');
  await a.waitForText('Payment QR settings saved.');
  return true;
}

module.exports = { setupWallet, requestRental, sendForAgreement, acceptAgreement, rentalIdFor, rentalIdForRequest, submitPayment, confirmPayment, ownerHandover, renterPickup, ownerComplete };
