#!/usr/bin/env node
// Builds dist/agent-noentry.html (single file) and dist/guide-ja.html. Computes CSP hashes for the inline script/style.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const pkg = JSON.parse(read('package.json'));
const order = ['src/i18n.js', 'src/rules.js', 'src/engine.js', 'src/outputs.js', 'src/demo.js', 'src/ui.js'];
let js = order.map((f) => '/* ' + f + ' */\n' + read(f)).join('\n');
js = js.replace("S.VERSION = '0.1.0'", "S.VERSION = '" + pkg.version + "'");
const css = read('src/style.css');
const sha = (s) => "'sha256-" + crypto.createHash('sha256').update(s, 'utf8').digest('base64') + "'";
const csp = ["default-src 'none'", 'script-src ' + sha(js), 'style-src ' + sha(css), 'img-src data:', "connect-src 'none'", "base-uri 'none'", "form-action 'none'", "worker-src 'none'", "object-src 'none'"].join('; ');
let html = read('src/template.html');
if (/__JS__[\s\S]*__JS__/.test(html)) throw new Error('template');
html = html.replace('__CSP__', csp).replace('__CSS__', () => css).replace('__JS__', () => js);
// Guard: no external URLs loaded by the page itself
if (/<(script|link|img|iframe)[^>]+(src|href)=["']https?:/i.test(html)) throw new Error('external resource found');
const out = path.join(root, 'dist'); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'agent-noentry.html'), html);
// guide
const md = require('./md.js');
const guideMd = read('docs/guide-ja.md');
const gcss = read('src/guide.css');
const gcsp = ["default-src 'none'", 'style-src ' + sha(gcss), 'img-src data:', "connect-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
const image = (rel) => { const f = path.join(root, 'docs', rel); if (!fs.existsSync(f)) return null; const ext = path.extname(f).slice(1).toLowerCase(); const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png'; return 'data:' + mime + ';base64,' + fs.readFileSync(f).toString('base64'); };
const bar = '<input type="radio" name="mode" id="m-long" class="sr" checked><input type="radio" name="mode" id="m-short" class="sr"><nav class="modebar" aria-label="表示の切り替え"><span>表示:</span><label for="m-long">詳しい版</label><label for="m-short">簡潔版（手順だけ）</label></nav>';
const ghtml = '<!doctype html>\n<html lang="ja"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + gcsp + '"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><title>agent-noentry 手引書</title><style>' + gcss + '</style></head><body>' + bar + '<main>' + md.render(guideMd, { image }) + '</main></body></html>\n';
fs.writeFileSync(path.join(out, 'guide-ja.html'), ghtml);
console.log('built dist/agent-noentry.html', html.length, 'bytes; dist/guide-ja.html', ghtml.length, 'bytes');
