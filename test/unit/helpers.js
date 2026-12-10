'use strict';
// Loads the browser modules into Node (they attach to globalThis.AgentNoentry).
require('../../src/i18n.js'); require('../../src/rules.js'); require('../../src/engine.js'); require('../../src/outputs.js'); require('../../src/demo.js');
const S = globalThis.AgentNoentry;
// Deterministic fake-value generator: test tokens are assembled at run time so the repo holds no token literals.
function rng(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const AN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function chars(r, n, set) { let s = ''; for (let i = 0; i < n; i++) s += set[Math.floor(r() * set.length)]; return s; }
function fakes(seed) {
  const r = rng(seed || 7);
  return {
    aws: ['AK', 'IA'].join('') + chars(r, 16, UP),
    gh: ['gh', 'p_'].join('') + chars(r, 36, AN),
    ghpat: ['github', '_pat_'].join('') + chars(r, 22, AN) + '_' + chars(r, 59, AN),
    stripeLive: ['sk', '_live_'].join('') + chars(r, 24, AN),
    stripeTest: ['sk', '_test_'].join('') + chars(r, 24, AN),
    slack: ['xo', 'xb-'].join('') + chars(r, 11, '0123456789') + '-' + chars(r, 12, '0123456789') + '-' + chars(r, 24, AN),
    google: ['AI', 'za'].join('') + chars(r, 35, AN),
    secret: chars(r, 32, AN),
    pw: chars(r, 18, AN),
    pkHead: ['-----BEGIN', 'PRIVATE KEY-----'].join(' '),
    pkFoot: ['-----END', 'PRIVATE KEY-----'].join(' '),
    b64: () => chars(r, 64, AN + '+/'),
  };
}
function project(files, extra) {
  const entries = Object.keys(files).sort().map((p) => ({ path: p, size: files[p].length, getText: () => Promise.resolve(files[p]) }));
  return { entries, meta: Object.assign({ skippedDirs: {} }, extra || {}) };
}
async function scanFiles(files, extra) { const p = project(files, extra); return S.scan(p.entries, p.meta); }
function ids(res, path) { return res.findings.filter((f) => !path || f.path === path).map((f) => f.ruleId).sort(); }
module.exports = { S, fakes, project, scanFiles, ids, rng, chars };
