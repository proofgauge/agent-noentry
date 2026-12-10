'use strict';
// Captures README/guide screenshots and the demo GIF frames from the built page (demo data only).
const { chromium } = require('@playwright/test');
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const URL = require('url').pathToFileURL(path.join(root, 'dist/agent-noentry.html')).href;
const outDir = path.join(root, 'docs/screenshots'); fs.mkdirSync(outDir, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  async function ctx(w, h) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, bypassCSP: true });
    const p = await c.newPage(); await p.goto(URL);
    await p.addStyleTag({ content: 'header.top{position:static}' });
    return p;
  }
  const shot = (p, n, full) => p.screenshot({ path: path.join(outDir, n + '.png'), fullPage: !!full });
  let p = await ctx(1000, 760);
  await shot(p, '01-start');
  await p.click('#b-start'); await shot(p, '02-folder');
  await p.click('#b-demo2'); await p.waitForSelector('#results'); await shot(p, '03-results', true);
  await p.locator('.row').first().click({ button: 'right', position: { x: 200, y: 20 } }); await p.waitForTimeout(150); await shot(p, '06-menu');
  await p.keyboard.press('Escape');
  await p.click('#b-next'); await shot(p, '04-settings');
  await p.click('#b-next'); await shot(p, '05-verify');
  await p.setViewportSize({ width: 1000, height: 1100 }); await p.click('#b-about'); await p.waitForTimeout(100);
  await p.locator('.modal-box').screenshot({ path: path.join(outDir, '07-about-disclaimer.png') });
  await p.context().close();
  p = await ctx(1000, 760);
  await p.click('#b-lang'); await p.click('#b-demo'); await p.waitForSelector('#results'); await shot(p, '08-results-en');
  await p.context().close();
  // GIF frames
  const fdir = path.join(root, 'test-results/gif'); fs.rmSync(fdir, { recursive: true, force: true }); fs.mkdirSync(fdir, { recursive: true });
  p = await ctx(960, 640);
  let n = 0; const frame = async (hold) => { for (let i = 0; i < hold; i++) await p.screenshot({ path: path.join(fdir, String(n++).padStart(4, '0') + '.png') }); };
  await frame(6);
  await p.hover('#b-demo'); await frame(2);
  await p.click('#b-demo'); await p.waitForSelector('#results'); await frame(8);
  await p.mouse.wheel(0, 360); await p.waitForTimeout(200); await frame(6);
  await p.locator('.row').first().click({ button: 'right', position: { x: 200, y: 20 } }); await frame(5);
  await p.keyboard.press('Escape');
  await p.click('#b-next'); await p.waitForTimeout(100); await frame(8);
  await p.click('#tab-claude'); await frame(5);
  await p.click('#b-next'); await p.waitForTimeout(100); await frame(8);
  await b.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '2', '-i', path.join(fdir, '%04d.png'), '-vf', 'fps=2,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96[p];[s1][p]paletteuse=dither=bayer', path.join(root, 'docs/demo.gif')]);
  // smaller JPEG copies for the bundled Japanese guide
  const gdir = path.join(root, 'docs/guide-img'); fs.mkdirSync(gdir, { recursive: true });
  for (const f of fs.readdirSync(outDir).filter((x) => x.endsWith('.png'))) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(outDir, f), '-vf', 'scale=760:-1:flags=lanczos', '-q:v', '6', path.join(gdir, f.replace(/\.png$/, '.jpg'))]);
  }
  console.log('screens + gif done', n, 'frames');
})();
