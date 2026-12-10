// A second, headless Chrome with its own session, for steps another user does "at the same time"
// (for example the owner changing a price while the renter's request form is open in the main browser).
const os = require('os');
const path = require('path');
const { remote } = require('webdriverio');

const BASE = process.env.E2E_BASE_URL || 'https://lendly.live';

async function open() {
  const b = await remote({
    logLevel: 'error',
    capabilities: {
      browserName: 'chrome',
      'goog:chromeOptions': { args: ['--headless=new', '--window-size=1400,1000', `--user-data-dir=${path.join(os.tmpdir(), `lendly-wdio-second-${Date.now()}`)}`] },
      'wdio:chromedriverOptions': { binary: require('chromedriver').path },
    },
  });
  const until = (fn, msg, timeout = 30000) => b.waitUntil(fn, { timeout, timeoutMsg: msg });
  const click = (sel) => b.execute((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); el.click(); }, sel);
  const set = (sel, v) => b.execute((s, val) => {
    const el = document.querySelector(s); el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }, sel, v);
  const text = () => b.execute(() => document.body.innerText);

  return {
    b,
    async login(email, password, iface = 'owner') {
      await b.url(`${BASE}/login`);
      await until(() => b.execute(() => !!document.querySelector('#email')), 'login form missing');
      await set('#email', email);
      await set('#password', password);
      await click('form[wire\\:submit="login"] button[type="submit"]');
      await until(() => b.execute(() => !!document.querySelector(`[wire\\:click^="chooseInterface"]`)), 'interface picker missing');
      await click(`[wire\\:click="chooseInterface('${iface}')"]`);
      await until(async () => (await b.getUrl()).includes(`/${iface}/dashboard`), 'dashboard not reached');
    },
    // Owner: change a listing's daily price through the edit wizard and save it.
    async setDailyPrice(listingId, price) {
      // The edit wizard opens on step 1 and later steps cannot be jumped to, so set the price and
      // continue through every step to Save Changes.
      await b.url(`${BASE}/owner/listings/${listingId}/edit`);
      await until(() => b.execute(() => !!document.querySelector('#price_per_day')), 'edit wizard missing');
      await set('#price_per_day', String(price));
      await b.pause(1200);
      for (let i = 0; i < 7; i++) {
        if (/Listing updated/i.test(await text())) break;
        await click('form[wire\\:submit="submitStep"] button[type="submit"]');
        await b.pause(2500);
      }
      await until(async () => /Listing updated/i.test(await text()), 'price not saved', 30000);
    },
    // Owner: resume a paused listing from My Listings.
    async resume(listingId) {
      await b.url(`${BASE}/owner/listings`);
      await until(() => b.execute(() => !!document.querySelector('input[type="search"]')), 'listings page missing');
      for (let page = 0; page < 10; page++) {
        const found = await b.execute((id) => !!document.querySelector(`[wire\\:click="reactivate(${id})"], [wire\\:click="deactivate(${id})"]`), listingId);
        if (found) break;
        const next = await b.execute(() => { const n = Array.from(document.querySelectorAll('button[wire\\:click*="nextPage"]')).find((e) => e.offsetParent); n?.click(); return !!n; });
        if (!next) break;
        await b.pause(1500);
      }
      if (await b.execute((id) => !!document.querySelector(`[wire\\:click="reactivate(${id})"]`), listingId)) {
        await click(`[wire\\:click="reactivate(${listingId})"]`);
        await b.pause(2000);
      }
    },
    // Owner: pause a listing from My Listings.
    async pause(listingId) {
      await b.url(`${BASE}/owner/listings`);
      await until(() => b.execute(() => !!document.querySelector('input[type="search"]')), 'listings page missing');
      await b.execute(() => { window.confirm = () => true; });
      for (let page = 0; page < 10; page++) {
        const found = await b.execute((id) => !!document.querySelector(`[wire\\:click="deactivate(${id})"]`), listingId);
        if (found) break;
        const next = await b.execute(() => { const n = Array.from(document.querySelectorAll('button[wire\\:click*="nextPage"]')).find((e) => e.offsetParent); n?.click(); return !!n; });
        if (!next) break;
        await b.pause(1500);
      }
      await click(`[wire\\:click="deactivate(${listingId})"]`);
      await b.pause(2000);
    },
    close: () => b.deleteSession(),
  };
}

module.exports = { open };
