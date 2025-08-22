const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

puppeteer.use(StealthPlugin());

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

  await page.goto('https://www.sahibinden.com/', { waitUntil: 'domcontentloaded' });
  // Bekle ve challenge çözülmüş mü bak
  try {
    await page.waitForSelector('a[href^="/kategori/"]', { timeout: 15000 });
  } catch (e) {
    // Alternatif bekleme: ana sayfa içeriklerinden biri
    await page.waitForTimeout(5000);
  }

  const categories = await page.evaluate(() => {
    const anchors = Array.from(document.querySelectorAll('a[href^="/kategori/"]'));
    const items = [];
    const seen = new Set();
    for (const a of anchors) {
      const href = a.getAttribute('href');
      const title = (a.textContent || '').trim();
      if (!href || !title) continue;
      if (seen.has(href)) continue;
      seen.add(href);
      items.push({ title, uri: href.replace('/kategori/', ''), url: `https://www.sahibinden.com${href}` });
    }
    return items;
  });

  const out = path.join(process.cwd(), 'categories.json');
  fs.writeFileSync(out, JSON.stringify(categories, null, 2), 'utf8');
  console.log(`Saved ${categories.length} categories to ${out}`);

  await browser.close();
}

run().catch(err => { console.error(err); process.exit(1); });


