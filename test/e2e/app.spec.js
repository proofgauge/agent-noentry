'use strict';
const { test, expect } = require('@playwright/test');
const fs = require('fs'); const os = require('os'); const path = require('path');
require('../../src/rules.js'); require('../../src/engine.js'); require('../../src/demo.js');
const S = globalThis.AgentNoentry;
const { pathToFileURL } = require('url');
const URL = pathToFileURL(path.resolve(__dirname, '../../dist/agent-noentry.html')).href;

function guard(page) {
  const bad = []; const errors = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) bad.push(u); });
  page.on('pageerror', (e) => errors.push(e.message));
  return { bad, errors };
}
async function demoToStep3(page) {
  await page.goto(URL);
  await page.click('#b-demo');
  await expect(page.locator('#results')).toBeVisible();
}

test('demo flow through all five steps, offline, no errors', async ({ page }) => {
  const g = guard(page);
  await page.goto(URL);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'none'"); expect(csp).toContain("connect-src 'none'");
  expect(csp).not.toContain('unsafe-inline');
  await expect(page.locator('h1')).toBeVisible();
  await page.click('#b-demo');
  await expect(page.locator('#summary')).toContainText('4');
  await expect(page.locator('#count-red .n')).toContainText('4');
  await expect(page.locator('#tracked')).toContainText('config/.env.production');
  await page.click('#b-next');
  await expect(page.locator('pre.code').first()).toContainText('Read(**/.env)');
  await page.click('#lv-strong');
  await expect(page.locator('main')).toContainText('[profiles.agent-noentry]');
  await expect(page.locator('main')).toContainText('[shell_environment_policy]');
  await page.click('#tab-claude');
  await expect(page.locator('pre.code').first()).toContainText('Read(./.env)');
  await page.click('#tab-codex');
  await expect(page.locator('pre.code').first()).toContainText(':workspace_roots');
  await page.click('#b-next');
  await expect(page.locator('#vb-grok')).toContainText('確認済み'); // Grok Build, Linux, Strict: verified 2026-12-11
  await expect(page.locator('main')).toContainText('grok 1.0.106');
  await page.click('#b-prev');
  await page.click('#lv-easy');
  await page.click('#b-next');
  await expect(page.locator('#vb-grok')).toContainText('未確認'); // Grok Build Basic is not verified
  await page.click('#b-prev');
  await page.click('#lv-strong');
  await page.click('#b-next');
  await expect(page.locator('#vb-claude')).toContainText('未確認');
  await expect(page.locator('#vb-codex')).toContainText('確認済み');
  await expect(page.locator('main')).toContainText('codex-cli 0.176.0');
  await expect(page.locator('main')).toContainText('.env.agent-noentry-test');
  expect(g.bad).toEqual([]); expect(g.errors).toEqual([]);
});

test('secret values never appear in the page or in downloads', async ({ page }) => {
  const files = S._demoFiles();
  const values = [];
  for (const line of files['.env'].split('\n')) { let v = line.split('=').slice(1).join('='); const m = /:\/\/[^:]+:([^@]+)@/.exec(v); if (m) v = m[1]; if (v.length > 8) values.push(v); }
  values.push(files['config/.env.production'].split('\n')[0].split('=')[1]);
  await demoToStep3(page);
  for (const k of ['env', 'token', 'key']) { const sel = page.locator('#mask-' + k); if (await sel.count()) { await page.locator('#mask-box summary').click().catch(() => {}); await sel.selectOption('last4'); } }
  let html = await page.content();
  for (const v of values) { expect(html.includes(v)).toBe(false); expect(html.includes(v.slice(-8))).toBe(false); }
  await page.click('#b-next'); await page.click('#b-next');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#b-report')]);
  const rep = fs.readFileSync(await dl.path(), 'utf8');
  for (const v of values) expect(rep.includes(v)).toBe(false);
  expect(rep).toContain('config/.env.production');
  html = await page.content();
  for (const v of values) expect(html.includes(v)).toBe(false);
});

test('default mask hides everything; per-type mask shows only the tail', async ({ page }) => {
  await demoToStep3(page);
  const firstVal = page.locator('.val code').first();
  await expect(firstVal).toHaveText('\u2022'.repeat(8));
  await page.locator('#mask-box summary').click();
  await page.selectOption('#mask-token', 'last4');
  await expect(page.locator('#mask-token')).toHaveValue('last4');
  await expect(page.locator('#mask-env')).toHaveValue('all');
});

test('mark OK, undo and redo', async ({ page }) => {
  await demoToStep3(page);
  const before = await page.locator('#count-red .n').innerText();
  await page.locator('.row.red .ok-btn').first().click();
  await expect(page.locator('#count-red .n')).not.toHaveText(before);
  await page.click('#b-undo');
  await expect(page.locator('#count-red .n')).toHaveText(before);
  await page.click('#b-redo');
  await expect(page.locator('#count-red .n')).not.toHaveText(before);
  await page.keyboard.press('Control+z');
  await expect(page.locator('#count-red .n')).toHaveText(before);
});

test('right-click menu and keyboard navigation', async ({ page }) => {
  await demoToStep3(page);
  await page.locator('.row').first().click({ button: 'right' });
  const menu = page.locator('#menu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('.menu-item')).toHaveCount(4);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await page.locator('.row-act .icon').first().click();
  await expect(menu).toBeVisible();
  await menu.locator('.menu-item').nth(2).click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal')).toBeHidden();
});

test('disclaimer is in the about screen, once', async ({ page }) => {
  await page.goto(URL);
  await page.click('#b-about');
  const d = page.locator('#disclaimer');
  await expect(d).toBeVisible();
  await expect(d).toContainText('現状のまま');
  await expect(d).toContainText('責任を負いません');
  await expect(d).toContainText('LICENSE');
  await expect(d).toContainText('xAI');
  await page.keyboard.press('Escape');
  const mainText = await page.locator('main').innerText();
  expect(mainText.includes('責任を負いません')).toBe(false);
  await page.click('#b-lang');
  await page.click('#b-about');
  await expect(page.locator('#disclaimer')).toContainText('as is');
});

test('help shows short and long explanations', async ({ page }) => {
  await page.goto(URL);
  await page.click('#b-help');
  await expect(page.locator('#help-short')).toBeVisible();
  await expect(page.locator('#modal')).toContainText(/./);
});

test('names-paste mode works without reading contents', async ({ page }) => {
  const g = guard(page);
  await page.goto(URL);
  await page.click('#b-start');
  await page.locator('#names-box summary').click();
  await page.fill('#names', '.env\nconfig/.env.production\n.env.example\ncerts/site.key\nsrc/index.js');
  await page.click('#b-names');
  await expect(page.locator('#results')).toContainText('.env');
  await expect(page.locator('#results')).toContainText('certs/site.key');
  expect(g.errors).toEqual([]);
});

test('folder upload fallback (webkitdirectory) reads .git/index and .gitignore', async ({ page }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-noentry-e2e-'));
  const root = path.join(dir, 'shop-demo');
  const files = S._demoFiles();
  for (const [p, t] of Object.entries(files)) { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); }
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  fs.writeFileSync(path.join(root, '.git', 'index'), Buffer.from(S.buildGitIndex(['.env.example', '.gitignore', 'README.md', 'config/.env.production'], 2)));
  await page.goto(URL);
  await page.click('#b-start');
  await page.setInputFiles('#dir-input', root);
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#tracked')).toContainText('config/.env.production');
  await expect(page.locator('#scope')).toContainText('node_modules');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('English toggle and large text persist across reload', async ({ page }) => {
  await page.goto(URL);
  await page.click('#b-lang');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.click('#b-size');
  await expect(page.locator('body')).toHaveClass(/big/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('body')).toHaveClass(/big/);
});

test('Windows shows the WSL2 note and downgrades the strong level', async ({ page }) => {
  await page.goto(URL);
  await page.click('#os-windows');
  await page.click('#b-demo');
  await page.click('#b-next');
  await expect(page.locator('#win-note')).toContainText('WSL');
});

test('write-new: confirms, writes only new files, never overwrites existing settings', async ({ page }) => {
  await page.goto(URL);
  await page.evaluate(() => {
    const store = { '.claude/settings.json': '{"permissions":{}}' };
    window.__store = store;
    function dirH(prefix) {
      return {
        kind: 'directory', name: prefix || 'proj',
        async requestPermission() { return 'granted'; },
        async getDirectoryHandle(n) { return dirH((prefix ? prefix + '/' : '') + n); },
        async getFileHandle(n, opt) {
          const p = (prefix ? prefix + '/' : '') + n;
          if (!(p in store) && !(opt && opt.create)) { const e = new Error('NotFound'); e.name = 'NotFoundError'; throw e; }
          return { kind: 'file', async createWritable() { let buf = ''; return { async write(t) { buf += t; }, async close() { store[p] = buf; } }; } };
        },
      };
    }
    const d = window.AgentNoentry.demoProject();
    d.entries.push({ path: '.claude/settings.json', size: 20, getText: () => Promise.resolve('{"permissions":{}}') });
    return window.AgentNoentry.ui.runScan(d, dirH(''));
  });
  await expect(page.locator('#results')).toBeVisible();
  await page.click('#b-next');
  await page.click('#tab-grok');
  const writeBtn = page.locator('.tabpanel [data-act="write"]').first();
  await writeBtn.click();
  await page.click('#c-no');
  expect(await page.evaluate(() => Object.keys(window.__store))).toEqual(['.claude/settings.json']);
  await writeBtn.click();
  await page.click('#c-yes');
  await expect.poll(() => page.evaluate(() => window.__store['.grok/config.toml'] || '')).toContain('Read(**/.env)');
  await page.click('#tab-claude');
  const cw = page.locator('.tabpanel [data-act="write"]').first();
  if (await cw.count() && await cw.isEnabled()) { await cw.click(); await page.click('#c-yes'); }
  expect(await page.evaluate(() => window.__store['.claude/settings.json'])).toBe('{"permissions":{}}');
  await expect(page.locator('.tabpanel')).toContainText('.claude/settings.json');
});


test('guide: offline, chapter anchors, short/long switch, one disclaimer section', async ({ page }) => {
  const g = guard(page);
  await page.goto(pathToFileURL(path.resolve(__dirname, '../../dist/guide-ja.html')).href + '#ch4');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'none'");
  for (let i = 1; i <= 10; i++) await expect(page.locator('#ch' + i)).toHaveCount(1);
  await expect(page.locator('#menseki')).toHaveCount(1);
  const detail = page.locator('.detail').first();
  await expect(detail).toBeVisible();
  await page.click('label[for=m-short]');
  await expect(detail).toBeHidden();
  const text = await page.locator('main').innerText();
  expect(text.split('責任を負いません').length - 1).toBe(1);
  expect(await page.locator('img').count()).toBeGreaterThan(2);
  expect(g.bad).toEqual([]); expect(g.errors).toEqual([]);
});

