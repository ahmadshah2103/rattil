// Where the words stand on our own pages, written with the font. The app has to run: npm run dev
const { writeFileSync } = require('node:fs');
let playwright; try { playwright = require('playwright'); } catch { throw new Error('npm install --no-save playwright'); }
(async () => {
  const browser = await playwright.chromium.launch(), jobs = Array.from({ length: 151 }, (_, k) => k * 4 + 1), all = {};
  await Promise.all(Array.from({ length: 4 }, async () => {
    const p = await browser.newPage({ viewport: { width: 560, height: 3840 } });
    await p.goto(`${process.env.APP ?? 'http://localhost:5173'}/scripts/pages/index.html`); await p.waitForFunction(() => window.draw);
    for (let from; (from = jobs.shift());) for (const x of await p.evaluate((f) => window.draw('1441', f, 4), from)) all[x.page] = x;
  }));
  writeFileSync(`${process.env.PLATES}/work/measured.json`, JSON.stringify(all)); await browser.close();
})();
