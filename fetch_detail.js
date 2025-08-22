const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

puppeteer.use(StealthPlugin());

const LIST_FILE = process.env.LIST_FILE || 'list_otomobil-bmw-3-serisi-320d-m-sport_0.json';
const LIMIT = parseInt(process.env.LIMIT || '5', 10);
const MINIMAL = process.env.MINIMAL === '1';

function sleep(ms) { return new Promise(res => setTimeout(res, ms)); }

async function openBrowserWithCookies() {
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

  return { browser, page };
}

async function scrapeDetail(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  // Cloudflare beklemesi için kısa bekleme
  await sleep(1500);

  // Başlık
  let title = await page.evaluate(() => {
    const h1 = document.querySelector('h1');
    return h1 ? h1.textContent.trim() : null;
  });

  // Fiyat
  let price = await page.evaluate(() => {
    const priceSel = document.querySelector('[itemprop="price"], .classifiedInfo h3, .price');
    return priceSel ? priceSel.textContent.replace(/\s+/g,' ').trim() : null;
  });
  // Fiyat sadeleştirme: sadece tutar + para birimi
  if (price) {
    const m = price.match(/([0-9][0-9\.,\s]*)\s*(TL|USD|EUR|₺|\$|€)/i);
    if (m) {
      const amount = (m[1] || '').replace(/\s+/g,' ').trim();
      const currency = (m[2] || '').toUpperCase();
      price = `${amount} ${currency}`.replace(' ₺',' TL');
    } else if (price.includes(' Fiyat')) {
      price = price.split(' Fiyat')[0].trim();
    }
  }

  // Görseller
  let images = await page.evaluate(() => {
    const imgNodes = Array.from(document.querySelectorAll('img'));
    const out = [];
    const seen = new Set();
    for (const img of imgNodes) {
      const big = img.getAttribute('data-src') || img.getAttribute('src');
      if (!big) continue;
      if (seen.has(big)) continue; seen.add(big);
      out.push({ url: big });
    }
    return out;
  });
  // Sadece http/https olan görseller kalsın
  images = images.filter(i => /^https?:\/\//i.test(i.url));

  // Açıklama
  let description = await page.evaluate(() => {
    const el = document.querySelector('#classifiedDescription, .classifiedDescription');
    if (!el) return { html: null, text: null };
    return { html: el.innerHTML.trim(), text: el.textContent.replace(/\s+/g,' ').trim() };
  });

  // Temel özellikler
  let properties = await page.evaluate(() => {
    const out = {};
    const ul = document.querySelector('.classifiedInfoList');
    if (!ul) return out;
    const lis = Array.from(ul.querySelectorAll('li'));
    for (const li of lis) {
      const k = li.querySelector('strong');
      const v = li.querySelector('span');
      const key = k ? k.textContent.replace(/\s+/g,' ').trim() : null;
      const val = v ? v.textContent.replace(/\s+/g,' ').trim() : null;
      if (key) out[key] = val;
    }
    return out;
  });

  // Tüm özellik grupları
  let allProperties = await page.evaluate(() => {
    const container = document.querySelector('#classifiedProperties, .allProperties, .classifiedProperties');
    const groups = {};
    if (!container) return groups;
    const headers = Array.from(container.querySelectorAll('h3'));
    for (const h of headers) {
      const title = h.textContent.replace(/\s+/g,' ').trim();
      const ul = h.nextElementSibling && h.nextElementSibling.tagName === 'UL' ? h.nextElementSibling : null;
      if (!ul) continue;
      const items = Array.from(ul.querySelectorAll('li')).map(li => {
        const text = li.textContent.replace(/\s+/g,' ').trim();
        const selected = li.classList.contains('selected') || li.classList.contains('selectedProperty');
        return { text, selected };
      });
      groups[title] = items;
    }
    return groups;
  });

  // Değer etkileyen özellikler (classifiedProperties div div[2])
  let valueAffectingProperties = await page.evaluate(() => {
    const container = document.querySelector('#classifiedProperties');
    if (!container) return null;
    
    // Farklı seçicileri dene
    let targetDiv = null;
    
    // 1. Yöntem: div[2] (index 1)
    const allDivs = Array.from(container.querySelectorAll('div'));
    if (allDivs.length > 1) {
      targetDiv = allDivs[1];
    }
    
    // 2. Yöntem: Belirli class'ları ara
    if (!targetDiv) {
      const classDivs = container.querySelectorAll('div[class*="property"], div[class*="feature"], div[class*="spec"]');
      if (classDivs.length > 0) {
        targetDiv = classDivs[0];
      }
    }
    
    // 3. Yöntem: İçinde li olan div'leri ara
    if (!targetDiv) {
      const liDivs = Array.from(container.querySelectorAll('div')).filter(div => div.querySelector('li'));
      if (liDivs.length > 0) {
        targetDiv = liDivs[0];
      }
    }
    
    if (!targetDiv) return null;
    
    const properties = {};
    const items = Array.from(targetDiv.querySelectorAll('li, .property-item, [class*="property"], span, div'));
    
    for (const item of items) {
      const text = item.textContent.replace(/\s+/g,' ').trim();
      if (text && text.length > 2) {
        // Özellik adı ve değerini ayır
        const parts = text.split(':').map(p => p.trim());
        if (parts.length >= 2) {
          properties[parts[0]] = parts[1];
        } else if (text.includes('=')) {
          const equalParts = text.split('=').map(p => p.trim());
          if (equalParts.length >= 2) {
            properties[equalParts[0]] = equalParts[1];
          }
        } else {
          properties[`property_${Object.keys(properties).length + 1}`] = text;
        }
      }
    }
    
    // Kısaltma analizi (D, B, LB) - sadece sayıları
    let paintAnalysis = null;
    
    // properties objesinden kısaltma analizi yap - sadece saf kısaltma (D, B, LB)
    for (const [key, value] of Object.entries(properties)) {
      if (typeof value === 'string') {
        // Sadece saf kısaltma içeren property'yi bul (D, B, LB ile başlayan)
        const codes = value.split(/\s+/).filter(code => code.length > 0);
        const hasOnlyCodes = codes.every(code => code === 'D' || code === 'B' || code === 'LB');
        
        if (hasOnlyCodes && codes.length > 0) {
          const codeCounts = {
            'D': codes.filter(code => code === 'D').length,
            'B': codes.filter(code => code === 'B').length,
            'LB': codes.filter(code => code === 'LB').length
          };
          
          paintAnalysis = {
            codes: codeCounts,
            totalParts: codes.length,
            rawText: value
          };
          
          break; // Sadece ilk saf kısaltma bulunan property'yi işle
        }
      }
    }
    
    return {
      rawProperties: properties,
      paintAnalysis: paintAnalysis
    };
  });

  // Adres (breadcrumb benzeri linklerden)
  let address = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('.classifiedInfo a, nav.breadcrumb a, .location a'));
    const names = links.map(a => (a.textContent||'').trim()).filter(Boolean);
    return { parts: names };
  });

  // Satıcı adı
  let seller = await page.evaluate(() => {
    const h5 = document.querySelector('.userName h5, h5');
    return h5 ? h5.textContent.replace(/\s+/g,' ').trim() : null;
  });

  return { url, title, price, images, description, properties, allProperties, valueAffectingProperties, address, seller };
}

async function run() {
  const listPath = path.join(process.cwd(), LIST_FILE);
  const arr = JSON.parse(fs.readFileSync(listPath, 'utf8'));
  const targets = arr.filter(x => x && x.url).slice(0, LIMIT);

  const { browser, page } = await openBrowserWithCookies();
  const results = [];
  for (const it of targets) {
    try {
      const det = await scrapeDetail(page, it.url);
      results.push(MINIMAL ? { url: det.url, price: det.price, properties: det.properties, valueAffectingProperties: det.valueAffectingProperties } : det);
    } catch (e) {
      results.push({ url: it.url, error: String(e) });
    }
  }
  await browser.close();

  const out = path.join(process.cwd(), `details_${path.basename(LIST_FILE, '.json')}_first_${LIMIT}.json`);
  fs.writeFileSync(out, JSON.stringify(results, null, 2), 'utf8');
  console.log(`Saved ${results.length} details to ${out}`);
}

run().catch(err => { console.error(err); process.exit(1); });


