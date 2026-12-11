'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { S, fakes, scanFiles } = require('./helpers.js');
const F = fakes(23);

let hasPy = true; try { execFileSync('python3', ['-c', 'import tomllib']); } catch (e) { hasPy = false; }
function tomlParse(text) {
  const out = execFileSync('python3', ['-c', 'import sys,tomllib,json; print(json.dumps(tomllib.loads(sys.stdin.read())))'], { input: text });
  return JSON.parse(out.toString());
}
async function demo() { const d = S.demoProject(); return S.scan(d.entries, d.meta); }
const AGENTS = ['grok', 'claude', 'codex'], OSES = ['mac', 'linux', 'windows'], LEVELS = ['easy', 'strong'];

test('every agent/os/level combination produces parseable files', { skip: !hasPy && 'python3 tomllib not available' }, async () => {
  const r = await demo(); const pr = S.buildProtect(r, {});
  for (const a of AGENTS) for (const o of OSES) for (const l of LEVELS) for (const lang of ['ja', 'en']) {
    const out = S.filesFor(a, pr, l, o, lang, r);
    assert.ok(out.files.length > 0);
    for (const f of out.files) {
      if (f.format === 'json') assert.doesNotThrow(() => JSON.parse(f.text), a + o + l + f.path);
      else assert.doesNotThrow(() => tomlParse(f.text), a + o + l + f.path);
    }
  }
});

test('Claude settings: deny rules cover found files; strong adds sandbox', async () => {
  const r = await demo(); const pr = S.buildProtect(r, {});
  const easy = JSON.parse(S.claudeSettings(pr, 'easy'));
  assert.ok(easy.permissions.deny.includes('Read(./.env)'));
  assert.ok(easy.permissions.deny.includes('Read(./config/.env.production)'));
  assert.ok(easy.permissions.deny.includes('Read(./certs/server.key)'));
  assert.ok(!easy.permissions.deny.some((x) => x.includes('.env.example')), 'sample file must stay readable');
  assert.equal(easy.sandbox, undefined);
  const strong = JSON.parse(S.claudeSettings(pr, 'strong'));
  assert.equal(strong.sandbox.enabled, true); assert.equal(strong.sandbox.allowUnsandboxedCommands, false);
  assert.ok(Array.isArray(strong.sandbox.filesystem.denyRead) && strong.sandbox.filesystem.denyRead.length > 0);
});

test('Grok config: deny rules, sandbox profile without braces, unverified key commented', { skip: !hasPy && 'python3 tomllib not available' }, async () => {
  const r = await demo(); const pr = S.buildProtect(r, {});
  const cfg = tomlParse(S.grokConfig(pr, 'strong'));
  assert.ok(cfg.permission.deny.includes('Read(**/.env)'));
  assert.ok(cfg.permission.deny.includes('Read(config/.env.production)') || cfg.permission.deny.some((x) => x.includes('config/.env.production')));
  assert.equal(cfg.sandbox, undefined, 'project config only takes [permission]; strict starts with --sandbox agent-noentry');
  assert.equal(cfg.shell_environment_policy, undefined);
  assert.deepEqual(Object.keys(cfg), ['permission']);
  const us = tomlParse(S.grokUser('ja', 'strong')); assert.equal(us.shell_environment_policy.inherit, 'core');
  assert.equal(tomlParse(S.grokUser('ja', 'easy')).shell_environment_policy, undefined);
  const sb = S.grokSandbox(pr);
  assert.ok(!/[{}]/.test(sb.replace(/^#.*$/gm, '')), 'Grok sandbox paths must not use braces');
  const sbo = tomlParse(sb); assert.equal(sbo.profiles['agent-noentry'].extends, 'workspace');
  const user = S.grokUser('ja');
  const parsed = tomlParse(user);
  assert.equal(parsed.telemetry.trace_upload, false);
  assert.equal(parsed.harness, undefined, 'undocumented key must be commented out');
  assert.ok(user.includes('公式資料に無い'));
  assert.ok(/^#\s*disable_codebase_upload/m.test(user));
});

test('Codex config: profile with workspace deny globs and safe depth', { skip: !hasPy && 'python3 tomllib not available' }, async () => {
  const r = await demo(); const pr = S.buildProtect(r, {});
  const c = tomlParse(S.codexConfig(pr, 'en'));
  const prof = c.permissions['agent-noentry'];
  assert.equal(prof.extends, ':workspace');
  assert.ok(prof.filesystem.glob_scan_max_depth >= 4);
  const roots = prof.filesystem[':workspace_roots'];
  assert.equal(roots['**/.env'], 'deny');
  assert.equal(c.default_permissions, undefined, 'default_permissions stays commented so it is opt-in');
});

test('Windows: Claude and Grok are downgraded to easy, Codex is not', async () => {
  const r = await demo(); const pr = S.buildProtect(r, {});
  assert.deepEqual([S.filesFor('claude', pr, 'strong', 'windows', 'ja', r).level, S.filesFor('grok', pr, 'strong', 'windows', 'ja', r).level], ['easy', 'easy']);
  assert.equal(S.filesFor('claude', pr, 'strong', 'windows', 'ja', r).downgraded, true);
  assert.equal(S.filesFor('grok', pr, 'strong', 'mac', 'ja', r).level, 'strong');
});

test('user-level files are paste-only; project files are writable', async () => {
  const r = await demo(); const pr = S.buildProtect(r, {});
  for (const a of AGENTS) for (const f of S.filesFor(a, pr, 'strong', 'linux', 'ja', r).files) {
    assert.equal(f.writable, f.scope === 'project', f.path);
    if (f.scope === 'user') assert.ok(f.path.startsWith('~/'));
  }
});

test('only combinations confirmed on a real machine are marked verified (with version and date)', () => {
  assert.deepEqual(Object.keys(S.VERIFIED).sort(), ['codex|linux|easy', 'codex|linux|strong', 'grok|linux|strong']);
  for (const k of Object.keys(S.VERIFIED)) assert.match(S.VERIFIED[k], /(codex-cli|grok) \d+\.\d+\.\d+, 2026-\d\d-\d\d/);
  for (const a of AGENTS) for (const o of OSES) for (const l of LEVELS) assert.equal(S.isVerified(a, o, l), (a === 'codex' && o === 'linux') || (a === 'grok' && o === 'linux' && l === 'strong'), a + o + l);
});

test('Codex glob scan depth covers deep folders (real-tool check showed deeper files are not covered)', async () => {
  const r = await demo(); const pr = S.buildProtect(r, {});
  assert.ok(tomlParse(S.codexConfig(pr, 'en')).permissions['agent-noentry'].filesystem.glob_scan_max_depth >= 8);
});

test('Grok steps check folder trust and that rules loaded (grok inspect)', () => {
  const v = S.verifySteps('grok', 'linux', 'easy');
  assert.ok(v.steps.some((s) => s.expect === 'trust'));
  assert.ok(v.steps.some((s) => s.cmd === 'grok inspect' && s.expect === 'loaded'));
  assert.ok(!v.steps.some((s) => s.cmd === '/doctor'));
});

test('verification steps use the throwaway canary file, and it is denied', async () => {
  const r = await demo(); const pr = S.buildProtect(r, {});
  assert.ok(pr.envNames.includes(S.CANARY));
  for (const a of AGENTS) {
    const v = S.verifySteps(a, 'linux', 'easy');
    assert.ok(v.steps.length >= 3);
    assert.ok(v.steps.some((s) => (s.cmd || '').includes(S.CANARY)));
    assert.ok(v.steps.some((s) => s.expect === 'denied'));
  }
});

test('no secret value appears in any output or report', async () => {
  const files = { '.env': 'STRIPE=' + F.stripeLive + '\nGH=' + F.gh + '\nDB=postgres://u:' + F.pw + '@h/x\n', 'config/app.yml': 'api_secret: ' + F.secret + '\n' };
  const r = await scanFiles(files); const pr = S.buildProtect(r, {});
  let all = S.report(r, {}, 'ja') + S.report(r, {}, 'en') + S.envExample(r);
  for (const a of AGENTS) for (const o of OSES) for (const l of LEVELS) all += S.filesFor(a, pr, l, o, 'ja', r).files.map((f) => f.text).join('\n');
  for (const v of [F.stripeLive, F.gh, F.pw, F.secret]) { assert.ok(!all.includes(v), 'value leaked'); assert.ok(!all.includes(v.slice(0, 10)), 'value prefix leaked'); }
  const d = S.demoProject(); const dr = await S.scan(d.entries, d.meta);
  const dfiles = S._demoFiles();
  let dall = S.report(dr, {}, 'ja') + S.envExample(dr);
  for (const a of AGENTS) dall += S.filesFor(a, S.buildProtect(dr, {}), 'strong', 'linux', 'ja', dr).files.map((f) => f.text).join('\n');
  for (const line of dfiles['.env'].split('\n')) { const v = line.split('=').slice(1).join('='); if (v.length > 8) assert.ok(!dall.includes(v)); }
});

test('env example lists names only', async () => {
  const r = await scanFiles({ '.env': 'API_TOKEN=' + F.secret + '\nPORT=3000\n' });
  const ex = S.envExample(r);
  assert.ok(ex.includes('API_TOKEN=')); assert.ok(!ex.includes(F.secret)); assert.ok(!ex.includes('3000'));
});

test('report: markdown table with paths and rule ids, no values', async () => {
  const d = S.demoProject(); const r = await S.scan(d.entries, d.meta);
  const md = S.report(r, {}, 'en');
  assert.ok(md.includes('| ')); assert.ok(md.includes('.env')); assert.ok(md.includes('file.env'));
});
