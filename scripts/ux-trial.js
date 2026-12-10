'use strict';
// UX trial helper: drives two personas through the built page and saves screenshots for review.
const { chromium } = require('@playwright/test');
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const URL = require('url').pathToFileURL(path.join(root, 'dist/agent-noentry.html')).href;
const out = path.join(root, 'docs/ux_trial/shots'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  // Persona A: beginner, Windows laptop, Japanese, large text, narrow window
  let c = await b.newContext({ viewport: { width: 420, height: 860 }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36' });
  let p = await c.newPage(); await p.goto(URL);
  await p.click('#b-size');
  await p.screenshot({ path: path.join(out, 'a1-start.png'), fullPage: true });
  console.log('A os checked:', await p.locator('#os-windows').isChecked());
  await p.click('#b-start');
  await p.screenshot({ path: path.join(out, 'a2-folder.png'), fullPage: true });
  await p.click('#b-demo2'); await p.waitForSelector('#results');
  await p.screenshot({ path: path.join(out, 'a3-results.png'), fullPage: true });
  await p.click('#b-next');
  await p.screenshot({ path: path.join(out, 'a4-settings.png'), fullPage: true });
  console.log('A step4 text:', (await p.locator('main').innerText()).slice(0, 700).replace(/\n+/g, ' / '));
  await p.click('#b-next');
  await p.screenshot({ path: path.join(out, 'a5-verify.png'), fullPage: true });
  console.log('A step5 first cmd:', await p.locator('.cmdline code').first().innerText());
  await c.close();
  // Persona B: senior developer, keyboard only, English
  c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await c.newPage(); await p.goto(URL);
  await p.click('#b-lang');
  const order = [];
  for (let i = 0; i < 16; i++) { await p.keyboard.press('Tab'); order.push(await p.evaluate(() => { const e = document.activeElement; return (e.id || e.tagName) + ':' + (e.textContent || e.value || '').trim().slice(0, 20); })); }
  console.log('B tab order:', order.join(' | '));
  await p.focus('#b-demo'); await p.keyboard.press('Enter'); await p.waitForSelector('#results');
  console.log('B focus after scan:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
  const row = p.locator('.row').first();
  console.log('B row tabindex:', await row.getAttribute('tabindex'));
  await row.focus(); await p.keyboard.press('Shift+F10');
  console.log('B menu visible:', await p.locator('#menu').isVisible(), 'focused:', await p.evaluate(() => document.activeElement.className));
  await p.keyboard.press('Escape');
  console.log('B focus back on row:', await p.evaluate(() => document.activeElement.className));
  await p.click('#b-next');
  console.log('B step4 en:', (await p.locator('main').innerText()).slice(0, 400).replace(/\n+/g, ' / '));
  await p.screenshot({ path: path.join(out, 'b4-settings-en.png'), fullPage: false });
  await p.click('#b-next');
  await p.screenshot({ path: path.join(out, 'b5-verify-en.png'), fullPage: false });
  console.log('B step5 en:', (await p.locator('main').innerText()).slice(0, 500).replace(/\n+/g, ' / '));
  await b.close();
})();
