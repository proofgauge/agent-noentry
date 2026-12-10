'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { S } = require('./helpers.js');

test('gitignore: basic, anchored, dir-only, negation, nested dir', () => {
  const rules = S.parseGitignore('node_modules/\n.env\n/build\n*.key\n!keep.key\nsecret/**/x.txt\n', '');
  assert.ok(S.isIgnored('.env', rules)); assert.ok(S.isIgnored('a/b/.env', rules));
  assert.ok(S.isIgnored('node_modules/x/y.js', rules));
  assert.ok(S.isIgnored('build/out.js', rules)); assert.ok(!S.isIgnored('src/build/out.js', rules));
  assert.ok(S.isIgnored('certs/a.key', rules)); assert.ok(!S.isIgnored('keep.key', rules));
  assert.ok(S.isIgnored('secret/a/b/x.txt', rules));
  assert.ok(!S.isIgnored('.env.example', rules));
  const sub = S.parseGitignore('*.pem\n', 'svc');
  assert.ok(S.isIgnored('svc/a.pem', sub)); assert.ok(!S.isIgnored('a.pem', sub));
});

test('git index: writer round trip v2 and v4', () => {
  const paths = ['.env.example', 'README.md', 'config/.env.production', 'src/a/b/c.js', 'src/a/b/d.js'];
  for (const v of [2, 4]) {
    const r = S.parseGitIndex(S.buildGitIndex(paths, v));
    assert.equal(r.version, v); assert.deepEqual(r.paths, paths.slice().sort());
  }
});

let hasGit = true; try { execFileSync('git', ['--version']); } catch (e) { hasGit = false; }
test('git index: real git-written index files v2, v3, v4', { skip: !hasGit && 'git not installed' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-noentry-git-'));
  const g = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' });
  g('init', '-q');
  const names = ['README.md', 'config/.env.production', 'src/deep/folder/name/file.js', 'src/deep/folder/name/file2.js', 'unicode/\u65e5\u672c\u8a9e.txt'];
  for (const n of names) { fs.mkdirSync(path.join(dir, path.dirname(n)), { recursive: true }); fs.writeFileSync(path.join(dir, n), 'x\n'); }
  g('add', '.');
  fs.writeFileSync(path.join(dir, 'later.txt'), 'x\n'); g('add', '-N', 'later.txt'); // intent-to-add sets an extended flag (v3)
  const expected = names.concat(['later.txt']).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  for (const v of ['2', '3', '4']) {
    if (v === '2') { g('rm', '-q', '--cached', 'later.txt'); }
    else { try { g('add', '-N', 'later.txt'); } catch (e) {} }
    g('update-index', '--index-version', v);
    const r = S.parseGitIndex(new Uint8Array(fs.readFileSync(path.join(dir, '.git', 'index'))));
    const want = v === '2' ? expected.filter((x) => x !== 'later.txt') : expected;
    assert.equal(r.error, undefined, 'v' + v + ': ' + r.error);
    assert.ok(r.version >= 2, 'v' + v);
    assert.deepEqual(r.paths, want, 'v' + v);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('git index: corrupt or foreign input fails safely', () => {
  for (const bad of [new Uint8Array(0), new Uint8Array([1, 2, 3]), new TextEncoder().encode('DIRC\u0000\u0000\u0000\u0009'), S.buildGitIndex(['a', 'b'], 2).slice(0, 30)]) {
    const r = S.parseGitIndex(bad);
    assert.deepEqual(r.paths, []); assert.ok(r.error);
  }
});

test('varint reader (git offset encoding)', () => {
  assert.deepEqual(S.readVarint(new Uint8Array([5]), 0), { val: 5, pos: 1 });
  // 128 encodes as 0x80 0x00 in git's offset varint
  assert.deepEqual(S.readVarint(new Uint8Array([0x80, 0x00]), 0), { val: 128, pos: 2 });
});
