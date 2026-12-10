/* agent-noentry — scan engine (original). Pure functions; no network; no DOM. */
(function (g) {
  'use strict';
  var S = g.AgentNoentry = g.AgentNoentry || {};
  var U = S.util;

  var LIMITS = { maxFiles: 50000, maxTextBytes: 512 * 1024, maxTotalBytes: 200 * 1024 * 1024 };
  var SKIP_DIRS = ['node_modules', '.git', 'dist', 'build', '.next', '.nuxt', 'target', 'vendor', 'venv', '.venv', '__pycache__', '.cache', '.terraform', 'coverage', '.gradle', '.idea', 'Pods'];
  var LOWER_DIRS = ['test', 'tests', '__tests__', 'spec', 'specs', 'fixtures', 'fixture', 'testdata', 'docs', 'doc', 'examples', 'example', 'samples', 'sample', 'mocks', '__mocks__'];
  var CONFIG_EXT = ['env', 'ini', 'cfg', 'conf', 'toml', 'yaml', 'yml', 'json', 'properties', 'tfvars', 'xml', 'plist', 'rc'];
  var BROAD_MARKERS = ['.ssh', '.aws', 'Documents', 'Downloads', 'Desktop', 'AppData', 'Library', 'Pictures', 'Music', '.config', 'OneDrive'];
  var CANARY = '.env.agent-noentry-test';
  var KNOWN_CONFIGS = ['.claude/settings.json', '.claude/settings.local.json', '.grok/config.toml', '.grok/sandbox.toml', '.codex/config.toml'];

  /* ---------- helpers ---------- */
  function entropy(s) {
    if (!s) return 0;
    var counts = {}, i, n = s.length, e = 0;
    for (i = 0; i < n; i++) counts[s[i]] = (counts[s[i]] || 0) + 1;
    for (var k in counts) { var p = counts[k] / n; e -= p * Math.log2(p); }
    return e;
  }
  var PLACEHOLDER_WORDS = ['example', 'sample', 'dummy', 'placeholder', 'changeme', 'change_me', 'change-me', 'your', 'xxxx', 'fake', 'redacted', 'insert', 'replace', 'todo', 'notreal', 'not_real', 'not-a-real'];
  function isPlaceholder(v) {
    if (!v) return true;
    var l = v.toLowerCase();
    for (var i = 0; i < PLACEHOLDER_WORDS.length; i++) if (l.indexOf(PLACEHOLDER_WORDS[i]) >= 0) return true;
    if (/^[<{\[(]/.test(v) || /[>}\])]$/.test(v)) return true;          // <token>, {token}
    if (v.indexOf('$') === 0 || l.indexOf('process.env') >= 0 || l.indexOf('os.environ') >= 0 || l.indexOf('getenv') >= 0) return true;
    if (/^(.)\1+$/.test(v)) return true;                                // aaaaaaaa, ********
    if (/^\*+$/.test(v) || /^[x.\-_*]+$/i.test(v)) return true;
    return false;
  }
  function segments(p) { return p.split('/'); }
  function inLowerDir(p) {
    var s = segments(p.toLowerCase());
    for (var i = 0; i < s.length - 1; i++) if (LOWER_DIRS.indexOf(s[i]) >= 0) return true;
    return false;
  }
  function isConfigLike(p) {
    var b = U.base(p).toLowerCase();
    if (U.isEnvName(b) || b === '.npmrc' || b === '.pypirc' || b === '.envrc' || b === '.dev.vars') return true;
    return CONFIG_EXT.indexOf(U.ext(p)) >= 0;
  }
  function downgrade(c) { return c === 'high' ? 'medium' : c === 'medium' ? 'low' : c; }
  function levelOf(c) { return c === 'high' ? 'red' : c === 'medium' ? 'yellow' : c === 'low' ? 'gray' : 'green'; }
  function tailOf(v) { return v && v.length >= 12 ? v.slice(-4) : ''; }
  function looksBinary(t) { return t.indexOf('\u0000') >= 0; }

  /* Mask: only ever shows up to the last 2 or 4 characters (never the full value). */
  function mask(tail, mode) {
    var dots = '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022';
    if (!tail || mode === 'all') return dots;
    if (mode === 'last2') return dots + tail.slice(-2);
    if (mode === 'last4') return dots.slice(0, 4) + tail.slice(-4);
    return dots;
  }

  /* ---------- .gitignore (subset of gitignore(5), written from the git docs) ---------- */
  function globToRe(glob) {
    var re = '', i = 0;
    while (i < glob.length) {
      var c = glob[i];
      if (c === '*') {
        if (glob[i + 1] === '*') {
          if (glob[i + 2] === '/') { re += '(?:.*/)?'; i += 3; continue; }
          re += '.*'; i += 2; continue;
        }
        re += '[^/]*'; i++; continue;
      }
      if (c === '?') { re += '[^/]'; i++; continue; }
      if (c === '[') {
        var j = glob.indexOf(']', i + 1);
        if (j > i) { var cls = glob.slice(i + 1, j).replace(/^!/, '^').replace(/\\/g, '\\\\'); re += '[' + cls + ']'; i = j + 1; continue; }
      }
      re += c.replace(/[.+^$()|{}\\]/g, '\\$&'); i++;
    }
    return re;
  }
  function parseGitignore(text, dir) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      if (!line || line[0] === '#') return;
      line = line.replace(/\s+$/, '');
      if (!line) return;
      var neg = false;
      if (line[0] === '!') { neg = true; line = line.slice(1); }
      var dirOnly = false;
      if (line.slice(-1) === '/') { dirOnly = true; line = line.slice(0, -1); }
      var anchored = line.indexOf('/') >= 0;
      if (line[0] === '/') line = line.slice(1);
      var body = globToRe(line);
      var prefix = dir ? dir.replace(/[.+^$()|{}\[\]\\*?]/g, '\\$&') + '/' : '';
      var re = anchored ? '^' + prefix + body + '(?:/.*)?$' : '^' + prefix + '(?:.*/)?' + body + '(?:/.*)?$';
      out.push({ neg: neg, dirOnly: dirOnly, re: new RegExp(re) });
    });
    return out;
  }
  function isIgnored(path, rules) {
    var ignored = false;
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.dirOnly) {
        // dir-only pattern: the path must be inside a matching directory
        var parts = path.split('/'), acc = '', hit = false;
        for (var k = 0; k < parts.length - 1; k++) { acc = acc ? acc + '/' + parts[k] : parts[k]; if (r.re.test(acc)) { hit = true; break; } }
        if (hit) ignored = !r.neg;
      } else if (r.re.test(path)) ignored = !r.neg;
    }
    return ignored;
  }

  /* ---------- .git/index (format from https://git-scm.com/docs/index-format) ---------- */
  function readVarint(b, pos) {
    // git "offset" varint: MSB continuation, +1 per continuation byte
    var c = b[pos++], val = c & 127;
    while (c & 128) { val += 1; c = b[pos++]; val = (val * 128) + (c & 127); }
    return { val: val, pos: pos };
  }
  function parseGitIndexWith(b, hashLen) {
    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (b.length < 12 || b[0] !== 0x44 || b[1] !== 0x49 || b[2] !== 0x52 || b[3] !== 0x43) throw new Error('not a git index');
    var version = dv.getUint32(4), count = dv.getUint32(8);
    if (version < 2 || version > 4) throw new Error('unsupported index version ' + version);
    var pos = 12, paths = [], prev = '';
    var dec = new TextDecoder('utf-8');
    for (var n = 0; n < count; n++) {
      var start = pos;
      pos += 40 + hashLen; // stat data (40) + object name
      if (pos + 2 > b.length) throw new Error('truncated');
      var flags = dv.getUint16(pos); pos += 2;
      if ((flags & 0x4000) && version >= 3) pos += 2;
      var name;
      if (version === 4) {
        var v = readVarint(b, pos); pos = v.pos;
        var end = b.indexOf(0, pos); if (end < 0) throw new Error('truncated');
        name = prev.slice(0, Math.max(0, prev.length - v.val)) + dec.decode(b.subarray(pos, end));
        pos = end + 1;
      } else {
        var e2 = b.indexOf(0, pos); if (e2 < 0) throw new Error('truncated');
        name = dec.decode(b.subarray(pos, e2));
        var entryLen = (e2 - start) + 1;
        pos = start + Math.ceil(entryLen / 8) * 8;
        if (entryLen % 8 === 0) pos = start + entryLen; // already aligned (at least one NUL)
      }
      if (!name || /[\u0000-\u001f]/.test(name)) throw new Error('bad name');
      paths.push(name); prev = name;
    }
    return { version: version, paths: paths };
  }
  function parseGitIndex(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    try { return parseGitIndexWith(b, 20); } catch (e) {
      try { return parseGitIndexWith(b, 32); } catch (e2) { return { version: 0, paths: [], error: String(e.message || e) }; }
    }
  }
  /* Writer — used by tests and the built-in demo only. */
  function buildGitIndex(paths, version) {
    version = version || 2;
    var enc = new TextEncoder(), chunks = [], prev = '';
    function u32(v) { var a = new Uint8Array(4); new DataView(a.buffer).setUint32(0, v); return a; }
    function u16(v) { var a = new Uint8Array(2); new DataView(a.buffer).setUint16(0, v); return a; }
    function varint(v) {
      var tmp = [v & 127]; v = Math.floor(v / 128);
      while (v) { v -= 1; tmp.unshift(128 | (v & 127)); v = Math.floor(v / 128); }
      return new Uint8Array(tmp);
    }
    chunks.push(new Uint8Array([0x44, 0x49, 0x52, 0x43]), u32(version), u32(paths.length));
    paths.slice().sort().forEach(function (p) {
      var nameBytes = enc.encode(p);
      var stat = new Uint8Array(40); new DataView(stat.buffer).setUint32(24, 0x81a4);
      var parts = [stat, new Uint8Array(20), u16(Math.min(nameBytes.length, 0xfff))];
      if (version === 4) {
        var common = 0; while (common < prev.length && common < p.length && prev[common] === p[common]) common++;
        parts.push(varint(prev.length - common), enc.encode(p.slice(common)), new Uint8Array([0]));
      } else {
        var len = 62 + nameBytes.length; var pad = 8 - (len % 8); if (pad === 0) pad = 8;
        parts.push(nameBytes, new Uint8Array(pad));
      }
      parts.forEach(function (x) { chunks.push(x); }); prev = p;
    });
    chunks.push(new Uint8Array(20)); // checksum placeholder
    var total = chunks.reduce(function (a, c) { return a + c.length; }, 0), out = new Uint8Array(total), o = 0;
    chunks.forEach(function (c) { out.set(c, o); o += c.length; });
    return out;
  }

  /* ---------- env variable names (names only; values are dropped immediately) ---------- */
  function envNames(text) {
    var names = [];
    String(text || '').split(/\r?\n/).forEach(function (l) {
      var m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.\-]*)\s*=/.exec(l);
      if (m && names.indexOf(m[1]) < 0) names.push(m[1]);
    });
    return names;
  }

  /* ---------- broad folder ---------- */
  function broadCheck(entries) {
    var top = {}, reasons = [];
    entries.forEach(function (e) { var s = e.path.split('/'); top[s[0]] = true; });
    var hits = BROAD_MARKERS.filter(function (m) { return top[m]; });
    if (hits.length >= 2) reasons.push({ code: 'home', items: hits });
    if (entries.length >= LIMITS.maxFiles) reasons.push({ code: 'many', items: [String(entries.length)] });
    return { broad: reasons.length > 0, reasons: reasons };
  }

  /* ---------- the scan ---------- */
  /* entries: [{ path: 'a/b/.env', size: 123, getText: async () => string|null, getBytes?: async () => Uint8Array }]
   * meta:    { skippedDirs: {name: count}, gitIndex?: Uint8Array, gitignores?: [{dir, text}] } */
  async function scan(entries, meta, onProgress) {
    meta = meta || {};
    var findings = [], seen = {}, totalRead = 0;
    var stats = { files: entries.length, read: 0, large: 0, binary: 0, unread: 0, skippedDirs: meta.skippedDirs || {}, truncated: !!meta.truncated };
    var envFiles = [];
    var giRules = [];
    (meta.gitignores || []).forEach(function (gi) { giRules = giRules.concat(parseGitignore(gi.text, gi.dir)); });
    var tracked = {};
    var gitIndexInfo = null;
    if (meta.gitIndex) { gitIndexInfo = parseGitIndex(meta.gitIndex); gitIndexInfo.paths.forEach(function (p) { tracked[p] = true; }); }

    function add(f) {
      var key = f.ruleId + '|' + f.path + '|' + (f.line || 0);
      if (seen[key]) return; seen[key] = true;
      f.key = f.ruleId + '|' + f.path;
      f.level = levelOf(f.confidence);
      f.tracked = !!tracked[f.path];
      f.gitignored = giRules.length ? isIgnored(f.path, giRules) : false;
      findings.push(f);
    }

    var existing = [];
    for (var i = 0; i < entries.length; i++) {
      if (meta.cancel && meta.cancel.v) { stats.truncated = true; stats.cancelled = true; break; }
      var e = entries[i], p = e.path;
      if (onProgress && i % 200 === 0) { onProgress(i, entries.length); await new Promise(function (r) { setTimeout(r, 0); }); }
      if (KNOWN_CONFIGS.indexOf(p) >= 0) existing.push(p);
      var text = null, triedText = false;
      async function getText() {
        if (triedText) return text; triedText = true;
        if (!e.getText) { stats.unread++; return null; }
        if (e.size != null && e.size > LIMITS.maxTextBytes) { stats.large++; return null; }
        if (totalRead > LIMITS.maxTotalBytes) { stats.unread++; return null; }
        try { text = await e.getText(); } catch (err) { text = null; stats.unread++; return null; }
        if (text == null) return null;
        totalRead += text.length;
        if (looksBinary(text.slice(0, 8192))) { stats.binary++; text = null; return null; }
        stats.read++;
        return text;
      }
      // path rules
      var pathHit = null;
      for (var r = 0; r < S.PATH_RULES.length; r++) {
        var rule = S.PATH_RULES[r];
        if (!rule.match(p)) continue;
        var conf = rule.confidence;
        if (rule.content) {
          var t = await getText();
          var ok = t != null && S.CONTENT_TESTS[rule.content.test](t);
          var res = ok ? rule.content.ifFound : rule.content.ifNotFound;
          if (!ok && t != null && rule.content.lowIf && S.CONTENT_TESTS[rule.content.lowIf](t)) res = 'low';
          if (res === 'skip') continue;
          conf = res;
        }
        if (rule.kind !== 'sample' && inLowerDir(p)) conf = downgrade(conf);
        pathHit = { ruleId: rule.id, kind: rule.kind, confidence: conf, path: p, source: 'path', protect: rule.protect };
        add(pathHit);
        if (rule.kind === 'env' || rule.kind === 'sample') envFiles.push({ path: p, sample: rule.kind === 'sample' });
        break;
      }
      // content rules (skip known binary-ish extensions quickly)
      if (/\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tgz|7z|woff2?|ttf|otf|mp[34]|mov|wasm|exe|dll|so|dylib|class|jar|sqlite3?|db|p12|pfx|jks|kdbx)$/i.test(p)) continue;
      if (/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|go\.sum)$/.test(p)) continue;
      if (/\.min\.(js|css)$/i.test(p)) continue;
      var txt = await getText();
      if (txt == null) continue;
      if (pathHit && (pathHit.kind === 'env' || pathHit.kind === 'sample')) {
        var ef = envFiles[envFiles.length - 1]; if (ef && ef.path === p) ef.names = envNames(txt);
      }
      var configLike = isConfigLike(p);
      var lines = null;
      for (var c = 0; c < S.CONTENT_RULES.length; c++) {
        var cr = S.CONTENT_RULES[c];
        if (cr.where === 'config' && !configLike) continue;
        cr.re.lastIndex = 0;
        var m, hits = 0;
        while ((m = cr.re.exec(txt)) && hits < 20) {
          hits++;
          var val = cr.valueGroup ? m[cr.valueGroup] : m[0];
          if (isPlaceholder(val)) continue;
          if (cr.entropyMin && entropy(val) < cr.entropyMin) continue;
          var lineNo = txt.slice(0, m.index).split('\n').length;
          if (cr.id === 'assign.secret.name' && findings.some(function (f) { return f.path === p && f.line === lineNo && f.source === 'content'; })) continue;
          var confc = cr.confidence;
          if (inLowerDir(p)) confc = downgrade(confc);
          lines = lineNo;
          add({ ruleId: cr.id, kind: cr.kind, confidence: confc, path: p, source: 'content', line: lines,
                tail: tailOf(val), length: val.length, protect: configLike || !!pathHit });
          val = null;
        }
      }
      txt = null; text = null;
    }
    if (onProgress) onProgress(entries.length, entries.length);
    var broad = broadCheck(entries);
    return {
      findings: findings, stats: stats, broad: broad, existing: existing,
      envFiles: envFiles, gitIndex: gitIndexInfo ? { version: gitIndexInfo.version, count: gitIndexInfo.paths.length, error: gitIndexInfo.error || null } : null,
      hasGitignore: giRules.length > 0
    };
  }

  /* Summaries per file (UI groups by path). The worst level wins. */
  var ORDER = { red: 0, yellow: 1, gray: 2, green: 3 };
  function groupByFile(findings, ignores) {
    var map = {}, list = [];
    findings.forEach(function (f) {
      var g2 = map[f.path];
      if (!g2) { g2 = map[f.path] = { path: f.path, items: [], level: 'green', tracked: false, gitignored: false }; list.push(g2); }
      g2.items.push(f);
      if (f.tracked) g2.tracked = true;
      if (f.gitignored) g2.gitignored = true;
    });
    list.forEach(function (g3) {
      var live = g3.items.filter(function (f) { return !(ignores && ignores[f.key]); });
      g3.ignored = live.length === 0;
      var lv = 'green';
      (live.length ? live : g3.items).forEach(function (f) { if (ORDER[f.level] < ORDER[lv]) lv = f.level; });
      // a secret file that is tracked by git is always red
      if (g3.tracked && !g3.ignored && g3.items.some(function (f) { return f.source === 'path' && f.protect; })) lv = 'red';
      g3.level = lv;
      g3.kind = g3.items[0].kind;
    });
    list.sort(function (a, b) { return (a.ignored - b.ignored) || (ORDER[a.level] - ORDER[b.level]) || (a.path < b.path ? -1 : 1); });
    return list;
  }

  S.LIMITS = LIMITS; S.SKIP_DIRS = SKIP_DIRS; S.CANARY = CANARY; S.KNOWN_CONFIGS = KNOWN_CONFIGS;
  S.entropy = entropy; S.isPlaceholder = isPlaceholder; S.mask = mask; S.tailOf = tailOf;
  S.parseGitignore = parseGitignore; S.isIgnored = isIgnored;
  S.parseGitIndex = parseGitIndex; S.buildGitIndex = buildGitIndex; S.readVarint = readVarint;
  S.envNames = envNames; S.broadCheck = broadCheck; S.scan = scan; S.groupByFile = groupByFile; S.levelOf = levelOf;
})(typeof globalThis !== 'undefined' ? globalThis : this);
