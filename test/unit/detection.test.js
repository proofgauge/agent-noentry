'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { S, fakes, scanFiles, ids } = require('./helpers.js');
const F = fakes(11);

test('path rules: common secret files are found', async () => {
  const files = { '.env': 'A=1\n', 'app/.env.production': 'A=1\n', '.envrc': 'export A=1\n', '.dev.vars': 'A=1\n',
    'id_ed25519': F.pkHead + '\n' + F.b64() + '\n' + F.pkFoot + '\n', '.aws/credentials': '[default]\n', '.npmrc': '//registry.npmjs.org/:_authToken=' + F.secret + '\n', '.netrc': 'machine x\n',
    '.pgpass': 'h:5432:d:u:p\n', '.git-credentials': 'https://u:p@h\n', 'infra/terraform.tfstate': '{}', 'terraform.tfvars': 'a = 1\n',
    'store.p12': 'x', 'app.keystore': 'x', 'config/master.key': 'x', 'db.sqlite3': 'x', 'vault.kdbx': 'x', '.htpasswd': 'u:x\n' };
  const r = await scanFiles(files);
  const got = new Set(r.findings.filter((f) => f.source === 'path').map((f) => f.ruleId));
  for (const id of ['file.env', 'file.envrc', 'file.devvars', 'file.ssh.private', 'file.aws.credentials', 'file.npmrc', 'file.netrc', 'file.pgpass',
    'file.git.credentials', 'file.terraform.state', 'file.terraform.tfvars', 'file.pkcs12', 'file.java.keystore', 'file.rails.masterkey', 'file.sqlite', 'file.keepass', 'file.htpasswd']) {
    assert.ok(got.has(id), 'missing ' + id);
  }
  assert.ok(r.findings.some((f) => f.path === 'app/.env.production' && f.ruleId === 'file.env'));
});

test('sample env files are marked as samples and never protected', async () => {
  const r = await scanFiles({ '.env.example': 'A=\n', '.env.sample': 'A=\n', '.env.template': 'A=\n', 'env.dist': 'A=\n' });
  for (const f of r.findings.filter((x) => x.path.startsWith('.env.'))) { assert.equal(f.protect, false, f.path); assert.equal(f.level, 'green', f.path); }
  const pr = S.buildProtect(r, {});
  assert.deepEqual(pr.exact, []);
});

test('content rules: known token formats are found', async () => {
  const body = ['aws=' + F.aws, 'gh=' + F.gh, 'pat=' + F.ghpat, 'live=' + F.stripeLive, 'test=' + F.stripeTest, 'slack=' + F.slack, 'g=' + F.google,
    'url=postgres://u:' + F.pw + '@db.example.net/x'].join('\n') + '\n';
  const r = await scanFiles({ 'src/a.js': body });
  const got = new Set(ids(r));
  for (const id of ['token.aws.accesskeyid', 'token.github', 'token.stripe.live', 'token.stripe.test', 'token.slack', 'token.google.apikey', 'connection.userinfo.password']) assert.ok(got.has(id), 'missing ' + id);
  const live = r.findings.find((f) => f.ruleId === 'token.stripe.live'); assert.equal(live.level, 'red');
  const tst = r.findings.find((f) => f.ruleId === 'token.stripe.test'); assert.equal(tst.level, 'yellow');
  assert.equal(r.findings.filter((f) => f.ruleId === 'token.github').length, 2);
});

test('private key block is found in any file and pem content test works', async () => {
  const key = F.pkHead + '\n' + F.b64() + '\n' + F.pkFoot + '\n';
  const r = await scanFiles({ 'notes.txt': key, 'certs/site.pem': key, 'certs/public.pem': '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n' });
  assert.ok(ids(r, 'notes.txt').includes('key.private.block'));
  assert.ok(ids(r, 'certs/site.pem').includes('file.pem'));
  const pub = r.findings.find((f) => f.path === 'certs/public.pem'); assert.equal(pub.level, 'gray', 'a certificate-only pem is low');
  assert.equal(r.findings.find((f) => f.path === 'certs/site.pem' && f.ruleId === 'file.pem').level, 'red');
});

test('generic name=value rule: config files only, entropy and placeholders respected', async () => {
  const r = await scanFiles({ 'config/app.yml': 'api_secret: ' + F.secret + '\nsession_token: changeme\npassword: your-password-here\n', 'src/x.js': 'const api_secret = "' + F.secret + '";\n' });
  const cfg = r.findings.filter((f) => f.path === 'config/app.yml' && f.ruleId === 'assign.secret.name');
  assert.equal(cfg.length, 1); assert.equal(cfg[0].line, 1);
  assert.ok(!ids(r, 'src/x.js').includes('assign.secret.name'), 'generic rule is limited to config-like files');
  const low = await scanFiles({ 'a.env.json': '{"secret_key": "aaaaaaaaaaaaaaaaaaaa"}' });
  assert.equal(low.findings.filter((f) => f.ruleId === 'assign.secret.name').length, 0, 'low entropy is skipped');
});

test('same line is reported once (specific rule wins over generic)', async () => {
  const r = await scanFiles({ 'settings.ini': 'stripe_secret_key = ' + F.stripeLive + '\n' });
  const onLine = r.findings.filter((f) => f.path === 'settings.ini' && f.line === 1);
  assert.deepEqual(onLine.map((f) => f.ruleId), ['token.stripe.live']);
});

test('documentation example values and placeholders are ignored', async () => {
  const r = await scanFiles({ 'docs/aws.md': 'key ' + ['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('') + '\n', 'README.md': 'TOKEN=' + ['gh', 'p_'].join('') + 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\n' });
  assert.equal(r.findings.length, 0, JSON.stringify(r.findings.map((f) => f.ruleId)));
});

test('findings in test/docs folders are lowered one level', async () => {
  const r = await scanFiles({ 'test/fixtures/a.txt': 'k=' + F.gh + '\n', 'src/a.txt': 'k=' + F.gh + '\n' });
  assert.equal(r.findings.find((f) => f.path === 'src/a.txt').level, 'red');
  assert.equal(r.findings.find((f) => f.path === 'test/fixtures/a.txt').level, 'yellow');
});

test('findings never contain the value; only a short tail for long values', async () => {
  const r = await scanFiles({ '.env': 'STRIPE=' + F.stripeLive + '\nSHORTPW=ab12\n', 'config/db.yml': 'url: postgres://u:' + F.pw + '@h/x\n' });
  const dump = JSON.stringify(r);
  for (const v of [F.stripeLive, F.pw]) assert.ok(!dump.includes(v), 'value leaked into scan result');
  for (const f of r.findings) if (f.tail) assert.ok(f.tail.length <= 4);
});

test('masking: all / last2 / last4 never show more than 4 characters', () => {
  assert.equal(S.mask('Ab9z', 'all'), '\u2022'.repeat(8));
  assert.ok(S.mask('Ab9z', 'last2').endsWith('9z') && !S.mask('Ab9z', 'last2').includes('Ab'));
  assert.ok(S.mask('Ab9z', 'last4').endsWith('Ab9z'));
  assert.equal(S.mask('', 'last4'), '\u2022'.repeat(8));
  assert.equal(S.tailOf('short'), '');
  assert.equal(S.tailOf('abcdefghijkl'), 'ijkl');
});

test('groupByFile: worst level wins, tracked secret file is red, mark-OK removes from protection', async () => {
  const r = await scanFiles({ 'config/.env.production': 'A=1\n', '.env': 'A=' + F.gh + '\n', 'db.sqlite': 'x' }, { gitIndex: S.buildGitIndex(['config/.env.production'], 2) });
  const groups = S.groupByFile(r.findings, {});
  assert.equal(groups[0].level, 'red');
  const prod = groups.find((g) => g.path === 'config/.env.production'); assert.equal(prod.level, 'red'); assert.equal(prod.tracked, true);
  const key = r.findings.find((f) => f.path === '.env' && f.source === 'path').key;
  const ign = {}; r.findings.filter((f) => f.path === '.env').forEach((f) => { ign[f.key] = true; });
  const g2 = S.groupByFile(r.findings, ign).find((g) => g.path === '.env'); assert.equal(g2.ignored, true);
  assert.ok(!S.buildProtect(r, ign).exact.includes('.env')); assert.ok(key);
});

test('broad folder warning (home folder)', async () => {
  const r = await scanFiles({ '.ssh/config': 'x', '.bashrc': 'x', 'Documents/a.txt': 'x', 'Downloads/b.txt': 'x', 'Library/c': 'x' });
  assert.equal(r.broad.broad, true);
  const r2 = await scanFiles({ 'src/a.js': 'x', 'package.json': '{}' });
  assert.equal(r2.broad.broad, false);
});

test('cancel stops the scan and marks the result', async () => {
  const files = {}; for (let i = 0; i < 50; i++) files['f' + i + '.txt'] = 'x';
  const r = await scanFiles(files, { cancel: { v: true } });
  assert.equal(r.stats.cancelled, true);
});

test('demo project: expected levels', async () => {
  const d = S.demoProject();
  const r = await S.scan(d.entries, d.meta);
  const g = Object.fromEntries(S.groupByFile(r.findings, {}).map((x) => [x.path, x.level]));
  assert.equal(g['.env'], 'red'); assert.equal(g['certs/server.key'], 'red'); assert.equal(g['config/.env.production'], 'red');
  assert.equal(g['service-account.json'], 'red'); assert.equal(g['data/app.sqlite'], 'gray'); assert.equal(g['.env.example'], 'green');
  assert.ok(!('docs/setup.md' in g), 'AWS documentation example key must not be reported');
});
