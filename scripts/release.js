#!/usr/bin/env node
// Packs release/agent-noentry-v<version>.zip: agent-noentry.html, guide-ja.html, README.md, LICENSE, SHA256SUMS.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'); const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const ver = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const stage = path.join(root, 'release', 'agent-noentry-v' + ver);
fs.rmSync(stage, { recursive: true, force: true }); fs.mkdirSync(stage, { recursive: true });
const files = [['dist/agent-noentry.html', 'agent-noentry.html'], ['dist/guide-ja.html', 'guide-ja.html'], ['README.md', 'README.md'], ['LICENSE', 'LICENSE']];
let sums = '';
for (const [src, dst] of files) {
  const buf = fs.readFileSync(path.join(root, src));
  fs.writeFileSync(path.join(stage, dst), buf);
  if (dst.endsWith('.html')) sums += crypto.createHash('sha256').update(buf).digest('hex') + '  ' + dst + '\n';
}
fs.writeFileSync(path.join(stage, 'SHA256SUMS'), sums);
// README images, so the README inside the zip shows them too
for (const img of ['docs/demo.gif', 'docs/screenshots/01-start.png', 'docs/screenshots/08-results-en.png', 'docs/screenshots/04-settings.png']) {
  const dst = path.join(stage, img); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(root, img), dst);
}
const zip = path.join(root, 'release', 'agent-noentry-v' + ver + '.zip'); fs.rmSync(zip, { force: true });
execFileSync('python3', ['-c', 'import sys,zipfile,os\nz=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED)\nfor d,_,fs_ in sorted(os.walk(sys.argv[2])):\n  for f in sorted(fs_):\n    full=os.path.join(d,f); z.write(full,"agent-noentry-v' + ver + '/"+os.path.relpath(full,sys.argv[2]))\nz.close()', zip, stage]);
fs.rmSync(stage, { recursive: true, force: true });
console.log(path.relative(root, zip), fs.statSync(zip).size, 'bytes');
console.log(sums.trim());
