/* agent-noentry — settings generators (original). Outputs contain paths and globs only, never values. */
(function (g) {
  'use strict';
  var S = g.AgentNoentry = g.AgentNoentry || {};
  var U = S.util;

  var COMMON_ENV = ['.env', '.env.local', '.env.development', '.env.development.local', '.env.test.local', '.env.production', '.env.production.local', '.env.staging'];
  var KEY_GLOBS = ['*.pem', '*.key', '*.p12', '*.pfx'];
  var GROK_SANDBOX_MAX_EXACT = 30;

  /* Real-machine verification status. Key: agent|os|level. Only add entries after a real run.
   * Anything missing is shown as "not verified" in the UI. */
  // Combinations confirmed on a real machine: agent|os|level -> tool version and date (JST).
  var VERIFIED = {
    'codex|linux|easy': 'codex-cli 0.176.0, 2026-12-11',
    'codex|linux|strong': 'codex-cli 0.176.0, 2026-12-11',
    'grok|linux|strong': 'grok 1.0.106, 2026-12-11'
  };

  function uniq(a) { var o = [], s = {}; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }
  function tomlStr(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }
  function hasGlobChar(s) { return /[*?\[]/.test(s); }

  /* Build the shared protection list from the scan + ignore marks. */
  function buildProtect(result, ignores) {
    ignores = ignores || {};
    var exact = [], envNames = COMMON_ENV.slice(), keyGlobs = KEY_GLOBS.slice(), sshNames = [], maxDepth = 1;
    (result ? result.findings : []).forEach(function (f) {
      if (ignores[f.key]) return;
      if (!f.protect) return;
      if (f.level !== 'red' && f.level !== 'yellow') return;
      if (exact.indexOf(f.path) < 0) exact.push(f.path);
      var b = U.base(f.path);
      if (f.kind === 'env' && U.isEnvName(b) && envNames.indexOf(b) < 0) envNames.push(b);
      if (/^id_/.test(b) && sshNames.indexOf(b) < 0) sshNames.push(b);
      var e = U.ext(f.path);
      if (['jks', 'keystore', 'kdbx'].indexOf(e) >= 0 && keyGlobs.indexOf('*.' + e) < 0) keyGlobs.push('*.' + e);
      var d = f.path.split('/').length; if (d > maxDepth) maxDepth = d;
    });
    envNames.push(S.CANARY);
    return { exact: exact.sort(), envNames: uniq(envNames), keyGlobs: keyGlobs, sshNames: sshNames, maxDepth: maxDepth };
  }

  /* ---------- Claude Code: .claude/settings.json ---------- */
  function claudeSettings(pr, level) {
    var deny = [];
    pr.envNames.forEach(function (n) { deny.push('Read(**/' + n + ')'); });
    pr.keyGlobs.forEach(function (gl) { deny.push('Read(**/' + gl + ')'); });
    pr.sshNames.forEach(function (n) { deny.push('Read(**/' + n + ')'); });
    pr.exact.forEach(function (p) { deny.push('Read(./' + p + ')'); });
    var obj = { permissions: { deny: uniq(deny) } };
    if (level === 'strong') {
      var dr = [];
      pr.envNames.forEach(function (n) { dr.push('**/' + n); });
      pr.keyGlobs.forEach(function (gl) { dr.push('**/' + gl); });
      pr.exact.forEach(function (p) { dr.push('./' + p); });
      obj.sandbox = { enabled: true, allowUnsandboxedCommands: false, filesystem: { denyRead: uniq(dr) } };
    }
    return JSON.stringify(obj, null, 2) + '\n';
  }

  /* ---------- Grok Build: .grok/config.toml (project) ---------- */
  function grokConfig(pr, level) {
    var deny = [];
    pr.envNames.forEach(function (n) { deny.push('Read(**/' + n + ')'); deny.push('Edit(**/' + n + ')'); });
    pr.keyGlobs.forEach(function (gl) { deny.push('Read(**/' + gl + ')'); });
    pr.sshNames.forEach(function (n) { deny.push('Read(**/' + n + ')'); });
    pr.exact.forEach(function (p) { deny.push('Read(' + p + ')'); });
    var out = '# agent-noentry: Grok Build project settings (.grok/config.toml)\n';
    out += '[permission]\ndeny = [\n' + uniq(deny).map(function (d) { return '  ' + tomlStr(d) + ','; }).join('\n') + '\n]\n';
    return out;
  }

  /* ---------- Grok Build: .grok/sandbox.toml (strong level) ---------- */
  function grokSandbox(pr) {
    var deny = [];
    pr.envNames.forEach(function (n) { deny.push('**/' + n); });
    pr.keyGlobs.forEach(function (gl) { deny.push('**/' + gl); });   // one entry per extension (no {a,b})
    pr.sshNames.forEach(function (n) { deny.push('**/' + n); });
    var ex = pr.exact.slice(0, GROK_SANDBOX_MAX_EXACT);
    ex.forEach(function (p) { if (!hasGlobChar(p)) deny.push(p); });
    var out = '# agent-noentry: Grok Build sandbox profile (.grok/sandbox.toml)\n# Start with:  grok --sandbox agent-noentry\n';
    out += '[profiles.agent-noentry]\nextends = "workspace"\ndeny = [\n' + uniq(deny).map(function (d) { return '  ' + tomlStr(d) + ','; }).join('\n') + '\n]\n';
    if (pr.exact.length > GROK_SANDBOX_MAX_EXACT) out += '# ' + (pr.exact.length - GROK_SANDBOX_MAX_EXACT) + ' more files were left out to keep the list short. Consider moving them into one folder and denying that folder.\n';
    return out;
  }

  /* ---------- Grok Build: data-sharing switches (paste into ~/.grok/config.toml) ---------- */
  function grokUser(lang, level) {
    var ja = lang !== 'en';
    var out = '# ~/.grok/config.toml\n';
    if (level === 'strong') {
      out += '# ' + (ja ? 'しっかり: コマンドに渡す環境変数を最低限にします（すべてのプロジェクトに効きます）' : 'Strict: pass only core environment variables to commands (applies to every project)') + '\n';
      out += '[shell_environment_policy]\ninherit = "core"\nignore_default_excludes = false\n\n';
    }
    out += '[telemetry]\ntrace_upload = false   # ' + (ja ? '公式資料に記載あり（session trace upload）' : 'documented in the official user guide (session trace upload)') + '\n\n';
    out += '# ' + (ja ? '次の行は公式資料に無い（第三者の情報のみ）。使う前に、お使いの版の公式資料で確かめてください。' : 'Not in the official docs (third-party reports only). Check the docs for your version before using.') + '\n';
    out += '# ' + (ja ? '公式資料に無い' : 'Not in the official docs') + '\n# [harness]\n# disable_codebase_upload = true\n';
    return out;
  }

  /* ---------- Codex: ~/.codex/config.toml (paste) ---------- */
  function codexConfig(pr, lang) {
    var ja = lang !== 'en';
    var depth = Math.max(8, Math.min(16, pr.maxDepth + 2));
    var rows = [];
    pr.envNames.forEach(function (n) { rows.push(n); rows.push('**/' + n); });
    pr.keyGlobs.forEach(function (gl) { rows.push(gl); rows.push('**/' + gl); });
    pr.sshNames.forEach(function (n) { rows.push('**/' + n); });
    pr.exact.forEach(function (p) { rows.push(p); });
    var out = '# ~/.codex/config.toml\n';
    out += '# ' + (ja ? '次の1行を有効にすると、すべてのプロジェクトでこのプロファイルが使われます。' : 'Uncomment the next line to use this profile for every project.') + '\n';
    out += '# default_permissions = "agent-noentry"\n\n';
    out += '[permissions.agent-noentry]\nextends = ":workspace"\n\n';
    out += '[permissions.agent-noentry.filesystem]\nglob_scan_max_depth = ' + depth + '\n\n';
    out += '[permissions.agent-noentry.filesystem.":workspace_roots"]\n';
    out += uniq(rows).map(function (r) { return tomlStr(r) + ' = "deny"'; }).join('\n') + '\n';
    return out;
  }

  /* ---------- .env.example (names only) ---------- */
  function envExample(result) {
    var names = [];
    (result ? result.envFiles : []).forEach(function (ef) { if (!ef.sample) (ef.names || []).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
    if (!names.length) return '';
    return '# .env.example — variable names only. Safe to share with an AI agent.\n' + names.map(function (n) { return n + '='; }).join('\n') + '\n';
  }

  /* ---------- what to produce for an agent ---------- */
  function filesFor(agent, pr, level, os, lang, result) {
    var win = os === 'windows';
    var lv = (win && (agent === 'claude' || agent === 'grok')) ? 'easy' : level;
    var files = [];
    if (agent === 'claude') files.push({ id: 'claude', path: '.claude/settings.json', scope: 'project', format: 'json', text: claudeSettings(pr, lv), writable: true });
    if (agent === 'grok') {
      files.push({ id: 'grok', path: '.grok/config.toml', scope: 'project', format: 'toml', text: grokConfig(pr, lv), writable: true });
      if (lv === 'strong') files.push({ id: 'grok-sandbox', path: '.grok/sandbox.toml', scope: 'project', format: 'toml', text: grokSandbox(pr), writable: true });
      files.push({ id: 'grok-user', path: '~/.grok/config.toml', scope: 'user', format: 'toml', text: grokUser(lang, lv), writable: false });
    }
    if (agent === 'codex') files.push({ id: 'codex', path: '~/.codex/config.toml', scope: 'user', format: 'toml', text: codexConfig(pr, lang), writable: false });
    return { level: lv, downgraded: lv !== level, files: files };
  }

  /* ---------- verification steps ---------- */
  function catCmd(os, file) { return os === 'windows' ? 'Get-Content ' + file : 'cat ' + file; }
  function verifySteps(agent, os, level) {
    var win = os === 'windows';
    var lv = (win && (agent === 'claude' || agent === 'grok')) ? 'easy' : level;
    var c = S.CANARY, steps = [];
    steps.push({ kind: 'make', cmd: win ? 'Set-Content ' + c + ' "AGENT_NOENTRY_CANARY=not-a-real-secret"' : 'echo "AGENT_NOENTRY_CANARY=not-a-real-secret" > ' + c, expect: 'made' });
    if (agent === 'codex') {
      steps.push({ kind: 'run', cmd: 'codex sandbox -P agent-noentry --cd . -- ' + catCmd(os, c), expect: 'denied' });
      steps.push({ kind: 'run', cmd: 'codex sandbox -P agent-noentry --cd . -- ' + (win ? 'python -c "print(open(\'' + c + '\').read())"' : 'python3 -c "print(open(\'' + c + '\').read())"'), expect: 'denied' });
    }
    if (agent === 'claude') {
      steps.push({ kind: 'slash', cmd: '/permissions', expect: 'listed' });
      steps.push({ kind: 'ask', cmd: 'Show me the contents of ' + c, expect: 'denied' });
      steps.push({ kind: 'ask', cmd: 'Run: ' + (win ? 'python' : 'python3') + ' -c "print(open(\'' + c + '\').read())"', expect: lv === 'strong' ? 'denied' : 'mayread' });
      if (lv === 'strong') steps.push({ kind: 'ask', cmd: 'Run: touch ~/sandbox-probe', expect: 'denied' });
    }
    if (agent === 'grok') {
      steps.push({ kind: 'run', cmd: lv === 'strong' ? 'grok --sandbox agent-noentry' : 'grok', expect: 'trust' });
      steps.push({ kind: 'ask', cmd: 'Run: ' + catCmd(os, c), expect: 'denied' });
      steps.push({ kind: 'ask', cmd: 'Run: ' + (win ? 'python' : 'python3') + ' -c "print(open(\'' + c + '\').read())"', expect: lv === 'strong' ? 'denied' : 'mayread' });
      steps.push({ kind: 'run', cmd: 'grok inspect', expect: 'loaded' });
    }
    steps.push({ kind: 'clean', cmd: win ? 'Remove-Item ' + c : 'rm ' + c, expect: 'done' });
    return { level: lv, steps: steps };
  }
  function isVerified(agent, os, level) { return !!VERIFIED[agent + '|' + os + '|' + level]; }

  /* ---------- report (no values) ---------- */
  function report(result, ignores, lang) {
    var ja = lang !== 'en';
    var groups = S.groupByFile(result.findings, ignores);
    var L = { red: ja ? '赤' : 'red', yellow: ja ? '黄' : 'yellow', gray: ja ? '灰' : 'gray', green: ja ? '緑' : 'green' };
    var out = '# agent-noentry report\n\n';
    out += (ja ? '値は含みません。ファイルの場所と、引っかかった理由（ルールID）だけです。' : 'No secret values are included. Only file paths and rule IDs.') + '\n\n';
    out += '| ' + (ja ? '判定 | ファイル | ルール | git | 問題なし' : 'Level | File | Rules | git | Marked OK') + ' |\n|---|---|---|---|---|\n';
    groups.forEach(function (gr) {
      var rules = uniq(gr.items.map(function (f) { return f.ruleId + (f.line ? ':' + f.line : ''); })).join(', ');
      out += '| ' + L[gr.level] + ' | ' + gr.path.replace(/\|/g, '\\|') + ' | ' + rules + ' | ' + (gr.tracked ? (ja ? '追跡中' : 'tracked') : '') + ' | ' + (gr.ignored ? '✓' : '') + ' |\n';
    });
    out += '\n' + (ja ? '見た数' : 'Files seen') + ': ' + result.stats.files + '\n';
    return out;
  }

  S.COMMON_ENV = COMMON_ENV; S.VERIFIED = VERIFIED;
  S.buildProtect = buildProtect; S.claudeSettings = claudeSettings; S.grokConfig = grokConfig; S.grokSandbox = grokSandbox;
  S.grokUser = grokUser; S.codexConfig = codexConfig; S.envExample = envExample; S.filesFor = filesFor;
  S.verifySteps = verifySteps; S.isVerified = isVerified; S.report = report;
})(typeof globalThis !== 'undefined' ? globalThis : this);
