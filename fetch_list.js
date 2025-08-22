const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

puppeteer.use(StealthPlugin());

const CATEGORY_URI = process.env.CATEGORY_URI || 'otomobil-bmw-3-serisi-320d-m-sport';
const PAGING_OFFSET = parseInt(process.env.PAGING_OFFSET || '0', 10);

async function run() {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox','--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });

  const cookieString = process.env.SAHIBINDEN_COOKIES || '';
  if (cookieString) {
    const cookies = cookieString.split(';').map(c => {
      const [name, ...rest] = c.trim().split('=');
      return { name, value: rest.join('='), domain: '.sahibinden.com', path: '/' };
    }).filter(c => c.name && c.value);
    if (cookies.length) {
      await page.setCookie(...cookies);
    }
  }

  const url = `https://www.sahibinden.com/${CATEGORY_URI}?pagingOffset=${PAGING_OFFSET}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  // Filtreleme: İlan satırlarını yakala
  try {
    await page.waitForSelector('tr.searchResultsItem', { timeout: 20000 });
  } catch (_) {
    await page.waitForTimeout(5000);
  }

  const items = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('tr.searchResultsItem'));
    return rows.map(row => {
      const titleAnchor = row.querySelector('a.classifiedTitle');
      const imageEl = row.querySelector('img');
      const location = row.querySelector('.searchResultsLocationValue');
      const date = row.querySelector('.searchResultsDateValue');
      const price = row.querySelector('.searchResultsPriceValue');
      const km = row.querySelector('.searchResultsAttributeValue');
      return {
        title: titleAnchor ? titleAnchor.textContent.trim() : null,
        url: titleAnchor ? ('https://www.sahibinden.com' + titleAnchor.getAttribute('href')) : null,
        image: imageEl ? (imageEl.getAttribute('data-src') || imageEl.getAttribute('src')) : null,
        location: location ? location.textContent.trim() : null,
        date: date ? date.textContent.trim() : null,
        price: price ? price.textContent.replace(/\s+/g,' ').trim() : null,
        km: km ? km.textContent.replace(/\s+/g,' ').trim() : null
      };
    }).filter(x => x.title && x.url);
  });

  const out = path.join(process.cwd(), `list_${CATEGORY_URI.replace(/\//g,'_')}_${PAGING_OFFSET}.json`);
  fs.writeFileSync(out, JSON.stringify(items, null, 2), 'utf8');
  console.log(`Saved ${items.length} items to ${out}`);

  await browser.close();
}

run().catch(err => { console.error(err); process.exit(1); });


