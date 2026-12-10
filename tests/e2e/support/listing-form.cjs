// The owner listing form is a 5-step wizard: 1 Item Details → 2 Photos → 3 Pricing & Availability
// → 4 Location & Handover → 5 Review. Each Continue validates the step before moving on.
const a = require('./actions.cjs');

const NEXT = 'form[wire\\:submit="submitStep"] button[type="submit"]';

async function waitStep(n) {
  // The label is styled uppercase, so innerText reads "STEP 1 OF 5".
  await a.waitForTextI(`Step ${n} of 5`);
  await browser.pause(400);
}

// Clicks Continue / Review Listing / Publish (the form's submit button).
async function next() {
  await a.scrollClick(NEXT);
  await browser.pause(900);
}

// Opens a step: from the progress bar when it was already reached, otherwise by pressing Continue.
async function goTo(n) {
  const nav = await $(`button[aria-label^="Step ${n}:"]`);
  if (await nav.isExisting() && await nav.isEnabled()) {
    await nav.scrollIntoView({ block: 'center' });
    await nav.click();
  } else {
    for (let i = 0; i < 5 && !(await a.pageText()).toLowerCase().includes(`step ${n} of 5`); i++) await next();
  }
  await waitStep(n);
}

async function firstCategory() {
  return browser.execute(() => {
    const opt = Array.from(document.querySelectorAll('#category_id option')).find((o) => o.value && o.value !== '0' && o.value !== 'other');
    return opt && opt.value;
  });
}

async function fillDetails(d) {
  await waitStep(1);
  if (d.otherCategory) {
    await a.setField('#category_id', '0');
    await browser.pause(800);
    await a.type('#other_category', d.otherCategory);
  } else {
    await a.setField('#category_id', d.categoryId || (await firstCategory()));
    await browser.pause(1000);
    if (d.subcategoryId) {
      await browser.waitUntil(() => browser.execute((v) => !!document.querySelector(`#subcategory_id option[value="${v}"]`), String(d.subcategoryId)),
        { timeout: 15000, timeoutMsg: `subcategory ${d.subcategoryId} not offered` });
      await a.setField('#subcategory_id', String(d.subcategoryId));
      await browser.pause(800);
    }
  }
  await a.type('#name', d.name);
  if (d.brand) await a.type('#brand', d.brand);
  if (d.model) await a.type('#model', d.model);
  await a.type('#description', d.description || `QA item ${d.name}.`);
  const condition = await browser.execute(() => document.querySelector('#condition')?.value);
  if (d.condition) await a.setField('#condition', d.condition);
  else if (!condition) await a.setField('#condition', 'good');
  if (d.estimatedPrice) await a.type('#estimated_original_price', String(d.estimatedPrice));
}

// files: optional list of image paths, each chosen in its own selection (default: one fixture PNG).
async function fillPhotos(files) {
  await waitStep(2);
  const list = files && files.length ? files : [undefined];
  for (let i = 0; i < list.length; i++) {
    await a.upload('#listing-photos', list[i]);
    await browser.waitUntil(() => browser.execute(() => document.querySelectorAll('[wire\\:click^="removePendingPhoto"]').length), {
      timeout: 30000, timeoutMsg: `photo ${i + 1} preview missing`,
    });
    await browser.waitUntil(async () => (await browser.execute(() => document.querySelectorAll('[wire\\:click^="removePendingPhoto"]').length)) >= i + 1, { timeout: 30000 });
  }
}

async function fillPricing(d) {
  await waitStep(3);
  await a.type('#price_per_day', String(d.price));
  if (d.hourly) await a.type('#price_per_hour', String(d.hourly));
  if (d.hoursFrom) await a.setField('#available-time-from', d.hoursFrom);
  if (d.hoursUntil) await a.setField('#available-time-until', d.hoursUntil);
  if (d.dailyOff) {
    const box = 'input[type="checkbox"][wire\\:model="allows_daily_rentals"]';
    if (await (await $(box)).isSelected()) await a.scrollClick(box);
  }
  if (d.deposit !== undefined) await a.type('#security_deposit', String(d.deposit));
  await a.setField('#available_from', d.from || a.daysFromNow(0));
  await a.setField('#available_until', d.until || a.daysFromNow(60));
  await a.type('#max_rental_duration_days', String(d.maxDays || 7));
  await browser.pause(800);
}

async function fillLocation(d) {
  await waitStep(4);
  await a.type('#location', d.location || 'Nasugbu, Batangas');
  const map = await $('[x-ref="map"]');
  await map.scrollIntoView({ block: 'center' });
  await browser.pause(1200);
  if (d.coords) {
    // Exact pin: set the coordinates on the form the way the map pin does, without the address lookup.
    await browser.execute((lat, lng) => {
      const root = document.querySelector('[x-ref="map"]').closest('[wire\\:id]');
      const wire = window.Livewire.find(root.getAttribute('wire:id'));
      wire.set('latitude', lat, false);
      wire.set('longitude', lng, false);
    }, d.coords[0], d.coords[1]);
    await a.type('#location', d.location || 'Nasugbu, Batangas');
  } else {
    await map.click();
  }
  await browser.pause(1000);
  if (d.delivery) {
    const box = await $('input[type="checkbox"][wire\\:model="delivery_available"]');
    if (!(await box.isSelected())) await a.scrollClick('input[type="checkbox"][wire\\:model="delivery_available"]');
  }
  if (d.pickup === false) {
    const box = await $('input[type="checkbox"][wire\\:model="pickup_available"]');
    if (await box.isSelected()) await a.scrollClick('input[type="checkbox"][wire\\:model="pickup_available"]');
  }
  if (d.rules !== false) await a.type('#rental_rules', d.rules || 'Return clean.');
}

// Fills every step and publishes. Returns the new listing id (read from My Listings).
async function createListing(d) {
  await browser.url('/owner/listings/create');
  await a.assertNoServerError();
  await fillDetails(d);
  await next();
  await fillPhotos(d.photos);
  await next();
  await fillPricing(d);
  await next();
  await fillLocation(d);
  await next();
  await waitStep(5);
  await next();
  await a.waitForUrl(/\/owner\/listings(\?|$)/, 30000);
  await a.waitForText('Listing published.');
  return listingIdByName(d.name);
}

// Opens My Listings filtered to one item (the list is paginated, newest first).
async function openMyListing(name) {
  await browser.url('/owner/listings');
  const search = await $('input[type="search"]');
  await search.waitForExist({ timeout: 15000 });
  await search.setValue(name);
  await browser.pause(1800);
}

// Finds a listing's id in the owner's My Listings page by its name.
async function listingIdByName(name) {
  await openMyListing(name);
  const id = await browser.waitUntil(() => browser.execute((n) => {
    const link = Array.from(document.querySelectorAll('a[href*="/owner/listings/"][href$="/edit"]'))
      .find((el) => (el.closest('article, li, tr, [wire\\:key]') || el.parentElement).innerText.includes(n));
    const m = link && link.getAttribute('href').match(/listings\/(\d+)\/edit/);
    return m ? Number(m[1]) : false;
  }, name), { timeout: 20000, timeoutMsg: `listing "${name}" not found in My Listings` });
  return id;
}

module.exports = { NEXT, waitStep, next, goTo, firstCategory, fillDetails, fillPhotos, fillPricing, fillLocation, createListing, openMyListing, listingIdByName };
