/* agent-noentry — user interface (original). No network. No innerHTML with data. */
(function (g) {
  'use strict';
  var S = g.AgentNoentry;
  var doc = g.document;
  if (!doc) return;

  var LS_KEY = 'agent-noentry.v1';
  var AGENTS = [['grok', 'Grok Build'], ['claude', 'Claude Code'], ['codex', 'Codex']];
  var KINDS = ['env', 'key', 'token', 'credential', 'connection'];

  function detectOs() {
    var u = (g.navigator && (g.navigator.userAgent || '')) || '';
    if (/Windows/i.test(u)) return 'windows';
    if (/Mac/i.test(u)) return 'mac';
    return 'linux';
  }
  function load() { try { return JSON.parse(g.localStorage.getItem(LS_KEY) || '{}'); } catch (e) { return {}; } }
  var saved = load();
  var defaultMasks = {}; KINDS.forEach(function (k) { defaultMasks[k] = 'all'; });

  var ui = { // not undoable
    lang: saved.lang || ((g.navigator && /^ja/i.test(g.navigator.language || '')) ? 'ja' : (saved.lang || 'ja')),
    big: !!saved.big, detail: saved.detail || 'short',
    result: null, folderName: '', handle: null, canWrite: false, scanning: null, namesOpen: false, written: {}
  };
  var st = { // undoable
    step: 1,
    agents: saved.agents || { grok: true, claude: true, codex: true },
    os: saved.os || detectOs(),
    level: saved.level || 'easy',
    masks: Object.assign({}, defaultMasks, saved.masks || {}),
    ignores: {}, tab: null, verify: {}
  };
  var past = [], future = [];

  function T(k, vars) {
    var d = S.I18N[ui.lang] || S.I18N.ja, v = d[k];
    if (v == null) v = S.I18N.ja[k];
    if (typeof v === 'string' && vars) v = v.replace(/\{(\w+)\}/g, function (m, n) { return vars[n] != null ? String(vars[n]) : m; });
    return v;
  }
  function persist() {
    try {
      g.localStorage.setItem(LS_KEY, JSON.stringify({ lang: ui.lang, big: ui.big, detail: ui.detail, agents: st.agents, os: st.os, level: st.level, masks: st.masks }));
      if (ui.folderName) g.localStorage.setItem(LS_KEY + '.ignore.' + ui.folderName, JSON.stringify(st.ignores));
    } catch (e) { /* storage may be unavailable */ }
  }
  function snapshot() { return JSON.stringify(st); }
  function commit(fn) { past.push(snapshot()); if (past.length > 200) past.shift(); future = []; fn(); persist(); render(); }
  function undo() { if (!past.length) return; future.push(snapshot()); st = JSON.parse(past.pop()); persist(); render(); }
  function redo() { if (!future.length) return; past.push(snapshot()); st = JSON.parse(future.pop()); persist(); render(); }

  /* ---------- DOM helpers ---------- */
  function h(tag, props) {
    var el = doc.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'checked' || k === 'disabled' || k === 'value' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? doc.createTextNode(String(c)) : c);
  }
  function $(sel) { return doc.querySelector(sel); }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  function copyText(text) {
    function fallback() {
      var ta = h('textarea', { class: 'offscreen', 'aria-hidden': 'true' }); ta.value = text; doc.body.appendChild(ta); ta.select();
      var ok = false; try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      doc.body.removeChild(ta); toast(ok ? T('copied') : T('copyFail'));
    }
    if (g.navigator.clipboard && g.navigator.clipboard.writeText) g.navigator.clipboard.writeText(text).then(function () { toast(T('copied')); }, fallback);
    else fallback();
  }
  function download(name, text) {
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var a = h('a', { href: URL.createObjectURL(blob), download: name }); doc.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ---------- modal & confirm ---------- */
  var lastFocus = null;
  function openModal(title, body, buttons) {
    closeMenu();
    var m = $('#modal'); m.textContent = '';
    lastFocus = doc.activeElement;
    var box = h('div', { class: 'modal-box', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modal-title' },
      h('h2', { id: 'modal-title', text: title }), h('div', { class: 'modal-body' }, body),
      h('div', { class: 'modal-actions' }, buttons));
    m.appendChild(box); m.hidden = false;
    var f = box.querySelector('button.primary') || box.querySelector('button'); if (f) f.focus();
  }
  function closeModal() { var m = $('#modal'); m.hidden = true; m.textContent = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function confirmBox(msg) {
    return new Promise(function (res) {
      openModal('', msg.split('\n').map(function (l) { return h('p', { text: l }); }), [
        h('button', { class: 'btn', id: 'c-no', text: T('no'), onclick: function () { closeModal(); res(false); } }),
        h('button', { class: 'btn primary', id: 'c-yes', text: T('yes'), onclick: function () { closeModal(); res(true); } })
      ]);
      $('#modal-title').textContent = ui.lang === 'ja' ? '確認' : 'Confirm';
    });
  }
  function showHelp() {
    var hp = T('helpText')[st.step];
    function body() {
      return [
        h('div', { class: 'seg', role: 'group' },
          h('button', { class: 'btn small' + (ui.detail === 'short' ? ' on' : ''), 'aria-pressed': String(ui.detail === 'short'), id: 'help-short', text: T('short'), onclick: function () { ui.detail = 'short'; persist(); showHelp(); } }),
          h('button', { class: 'btn small' + (ui.detail === 'long' ? ' on' : ''), 'aria-pressed': String(ui.detail === 'long'), id: 'help-long', text: T('long'), onclick: function () { ui.detail = 'long'; persist(); showHelp(); } })),
        h('ul', { class: 'help-list' }, (ui.detail === 'long' ? hp.l : hp.s).map(function (x) { return h('li', { text: x }); }))
      ];
    }
    openModal('', body(), [h('button', { class: 'btn primary', text: T('close'), onclick: closeModal })]);
    $('#modal-title').textContent = (ui.lang === 'ja' ? 'この画面の読み方 — ' : 'How to read this screen — ') + T('steps')[st.step - 1];
  }
  function showAbout() {
    openModal(T('aboutTitle'), [
      h('p', { class: 'muted', text: 'agent-noentry ' + S.VERSION }),
      h('p', { text: T('aboutPrivacy') }),
      h('p', { text: T('aboutLicense') }),
      h('p', null, h('a', { href: 'guide-ja.html', target: '_blank', rel: 'noopener', text: T('aboutGuide') })),
      h('section', { class: 'disclaimer', id: 'disclaimer', 'aria-labelledby': 'disc-h' },
        h('h3', { id: 'disc-h', text: T('disclaimerTitle') }),
        T('disclaimer').map(function (p) { return h('p', { text: p }); }))
    ], [h('button', { class: 'btn primary', text: T('close'), onclick: closeModal })]);
  }

  /* ---------- context menu ---------- */
  var menuFor = null;
  function closeMenu() { var m = $('#menu'); if (m) { m.hidden = true; m.textContent = ''; } menuFor = null; }
  function openMenu(group, x, y, anchor) {
    var m = $('#menu'); m.textContent = ''; menuFor = group;
    var ignored = group.ignored;
    var items = [
      [T('menuCopy'), function () { copyText(group.path); }],
      [ignored ? T('menuUnok') : T('menuOk'), function () { toggleOk(group); }],
      [T('menuWhy'), function () { showWhy(group); }],
      [T('menuGuide'), function () { g.open('guide-ja.html#ch4', '_blank', 'noopener'); }]
    ];
    items.forEach(function (it, i) {
      m.appendChild(h('button', { role: 'menuitem', class: 'menu-item', 'data-i': String(i), text: it[0], onclick: function () { closeMenu(); it[1](); } }));
    });
    m.hidden = false;
    var w = 240, hgt = items.length * 44 + 8;
    var vx = Math.min(x, g.innerWidth - w - 8), vy = Math.min(y, g.innerHeight - hgt - 8);
    m.style.left = Math.max(8, vx) + 'px'; m.style.top = Math.max(8, vy) + 'px';
    var first = m.querySelector('button'); if (first) first.focus();
    m._anchor = anchor;
  }
  function toggleOk(group) {
    commit(function () {
      var on = !group.ignored;
      group.items.forEach(function (f) { if (on) st.ignores[f.key] = true; else delete st.ignores[f.key]; });
    });
    toast(group.ignored ? T('okUndo') : T('okMarked'));
  }
  function whyText(group) {
    var f = group.items[0];
    var lines = [T('why_' + group.kind)];
    if (group.tracked && group.items.some(function (x) { return x.protect; })) lines.push(T('fix_rotate'));
    else if (group.level === 'yellow' || group.level === 'gray') lines.push(T('fix_check'));
    else if (!group.items.some(function (x) { return x.protect; })) lines.push(T('fix_move'));
    else lines.push(T('fix_protect'));
    if (group.gitignored) lines.push(T('ignoredInfo'));
    return lines;
  }
  function showWhy(group) {
    var rules = {};
    group.items.forEach(function (f) { rules[f.ruleId] = true; });
    openModal(group.path, [
      whyText(group).map(function (t) { return h('p', { text: t }); }),
      h('ul', { class: 'rule-ids' }, Object.keys(rules).map(function (r) {
        var lab = S.RULE_LABELS[r] ? S.RULE_LABELS[r][ui.lang === 'en' ? 1 : 0] : r;
        return h('li', null, lab + ' ', h('code', { text: r }));
      }))
    ], [h('button', { class: 'btn primary', text: T('close'), onclick: closeModal })]);
  }

  /* ---------- folder reading ---------- */
  function parentDir(p) { var i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }
  async function walkHandle(dir) {
    var entries = [], skipped = {}, gitIndex = null, gitignores = [], truncated = false;
    async function walk(h2, prefix) {
      for await (var pair of h2.entries()) {
        var name = pair[0], child = pair[1];
        var path = prefix ? prefix + '/' + name : name;
        if (entries.length >= S.LIMITS.maxFiles) { truncated = true; return; }
        if (child.kind === 'directory') {
          if (name === '.git' && !prefix) {
            try { var ih = await child.getFileHandle('index'); var f = await ih.getFile(); gitIndex = new Uint8Array(await f.arrayBuffer()); } catch (e) { /* no index */ }
            skipped['.git'] = (skipped['.git'] || 0) + 1; continue;
          }
          if (S.SKIP_DIRS.indexOf(name) >= 0) { skipped[name] = (skipped[name] || 0) + 1; continue; }
          await walk(child, path);
        } else {
          (function (fh, p) {
            entries.push({ path: p, size: null, getText: async function () { var file = await fh.getFile(); if (file.size > S.LIMITS.maxTextBytes) { this.size = file.size; return null; } this.size = file.size; return file.text(); } });
          })(child, path);
          if (name === '.gitignore') { try { var gf = await child.getFile(); gitignores.push({ dir: prefix, text: await gf.text() }); } catch (e) { } }
        }
      }
    }
    await walk(dir, '');
    return { entries: entries, meta: { skippedDirs: skipped, gitIndex: gitIndex, gitignores: gitignores, truncated: truncated } };
  }
  async function fromFileList(files) {
    var entries = [], skipped = {}, gitIndex = null, gitignores = [], root = '';
    for (var i = 0; i < files.length; i++) {
      var f = files[i], rel = f.webkitRelativePath || f.name;
      var parts = rel.split('/'); if (!root) root = parts[0];
      parts.shift(); var p = parts.join('/');
      if (!p) continue;
      var segs = p.split('/');
      if (segs[0] === '.git') { if (p === '.git/index') gitIndex = new Uint8Array(await f.arrayBuffer()); skipped['.git'] = 1; continue; }
      var skipName = null;
      for (var k = 0; k < segs.length - 1; k++) if (S.SKIP_DIRS.indexOf(segs[k]) >= 0) { skipName = segs[k]; break; }
      if (skipName) { skipped[skipName] = (skipped[skipName] || 0) + 1; continue; }
      if (entries.length >= S.LIMITS.maxFiles) break;
      (function (file, path) { entries.push({ path: path, size: file.size, getText: function () { return file.text(); } }); })(f, p);
      if (segs[segs.length - 1] === '.gitignore') gitignores.push({ dir: parentDir(p), text: await f.text() });
    }
    return { name: root, entries: entries, meta: { skippedDirs: skipped, gitIndex: gitIndex, gitignores: gitignores } };
  }
  function fromNames(text) {
    var entries = [];
    String(text || '').split(/\r?\n/).forEach(function (l) {
      var p = l.trim().replace(/\\/g, '/').replace(/^\.\//, '');
      if (p && entries.length < S.LIMITS.maxFiles) entries.push({ path: p, size: null, getText: null });
    });
    return { name: 'list', entries: entries, meta: { skippedDirs: {} } };
  }

  async function runScan(project, handle) {
    ui.folderName = project.name || 'folder';
    ui.handle = handle || null; ui.canWrite = !!(handle && handle.getFileHandle);
    ui.written = {};
    var cancel = { v: false };
    project.meta.cancel = cancel;
    ui.scanning = { a: 0, b: project.entries.length, cancel: cancel };
    render();
    var res = await S.scan(project.entries, project.meta, function (a, b) {
      ui.scanning.a = a; ui.scanning.b = b;
      var pEl = $('#scan-progress'); if (pEl) { pEl.textContent = T('scanning', { a: a, b: b }); var bar = $('#scan-bar'); if (bar) { bar.max = b || 1; bar.value = a; } }
    });
    ui.scanning = null; ui.result = res;
    var ign = {}; try { ign = JSON.parse(g.localStorage.getItem(LS_KEY + '.ignore.' + ui.folderName) || '{}'); } catch (e) { ign = {}; }
    commit(function () { st.ignores = ign; st.step = 3; });
    var main = $('#main'); if (main) main.focus();
  }
  async function pickFolder() {
    if (g.showDirectoryPicker) {
      var handle;
      try { handle = await g.showDirectoryPicker({ mode: 'read' }); } catch (e) { return; }
      var proj = await walkHandle(handle); proj.name = handle.name;
      return runScan(proj, handle);
    }
    var inp = $('#dir-input'); if (inp) inp.click(); else toast(T('noFolderApi'));
  }
  function runDemo() { return runScan(S.demoProject(), null); }

  /* ---------- writing new files ---------- */
  async function writeNew(path, text) {
    if (!ui.handle) { toast(T('writeNoHandle')); return; }
    var ok = await confirmBox(T('writeQ', { path: path }));
    if (!ok) return;
    try {
      if (ui.handle.requestPermission) { var perm = await ui.handle.requestPermission({ mode: 'readwrite' }); if (perm !== 'granted') { toast(T('writeFail', { msg: perm })); return; } }
      var parts = path.split('/'), dir = ui.handle;
      for (var i = 0; i < parts.length - 1; i++) dir = await dir.getDirectoryHandle(parts[i], { create: true });
      var name = parts[parts.length - 1], exists = true;
      try { await dir.getFileHandle(name); } catch (e) { exists = false; }
      if (exists) { toast(T('writeExists', { path: path })); ui.written[path] = 'exists'; render(); return; }
      var fh = await dir.getFileHandle(name, { create: true });
      var w = await fh.createWritable(); await w.write(text); await w.close();
      ui.written[path] = 'written'; toast(T('writeDone', { path: path })); render();
    } catch (e) { toast(T('writeFail', { msg: (e && e.message) || String(e) })); }
  }

  /* ---------- header ---------- */
  function renderHeader() {
    doc.documentElement.lang = ui.lang;
    doc.body.classList.toggle('big', ui.big);
    $('#b-undo').textContent = T('undo'); $('#b-undo').title = T('undoTip'); $('#b-undo').disabled = !past.length;
    $('#b-redo').textContent = T('redo'); $('#b-redo').title = T('redoTip'); $('#b-redo').disabled = !future.length;
    $('#b-size').textContent = ui.big ? T('sizeOn') : T('size');
    $('#b-lang').textContent = T('lang');
    $('#b-help').textContent = ui.lang === 'ja' ? '？ この画面の読み方' : '? How to read this screen';
    $('#b-about').textContent = T('about');
    $('#tagline').textContent = T('appTag');
    $('.skip').textContent = T('skip');
    var ol = $('#steps'); ol.textContent = '';
    T('steps').forEach(function (name, i) {
      var n = i + 1;
      var li = h('li', { class: n === st.step ? 'cur' : n < st.step ? 'done' : '' , 'aria-current': n === st.step ? 'step' : null }, h('span', { class: 'num', text: String(n) }), ' ', name);
      ol.appendChild(li);
    });
  }

  /* ---------- steps ---------- */
  function navRow(canNext, nextLabel, onNext) {
    return h('div', { class: 'nav' },
      st.step > 1 ? h('button', { class: 'btn', id: 'b-prev', text: T('prev'), onclick: function () { commit(function () { st.step -= 1; }); } }) : h('span'),
      h('span', { class: 'muted', text: T('stepOf', { n: st.step }) }),
      onNext ? h('button', { class: 'btn primary', id: 'b-next', text: nextLabel || T('next'), disabled: !canNext, onclick: onNext }) : h('span'));
  }
  function anyAgent() { return AGENTS.some(function (a) { return st.agents[a[0]]; }); }

  function step1() {
    return [
      h('h1', { text: T('s1Title') }),
      h('p', { class: 'lead', text: T('s1Lead') }),
      h('fieldset', { class: 'card' }, h('legend', { text: T('s1Agents') }),
        AGENTS.map(function (a) {
          return h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'ag-' + a[0], checked: !!st.agents[a[0]], onchange: function (e) { var v = e.target.checked; commit(function () { st.agents[a[0]] = v; }); } }), ' ' + a[1]);
        }),
        h('p', { class: 'muted', text: T('s1AgentsHint') })),
      h('fieldset', { class: 'card' }, h('legend', { text: T('s1Os') }),
        [['mac', T('osMac')], ['linux', T('osLinux')], ['windows', T('osWin')]].map(function (o) {
          return h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'os', id: 'os-' + o[0], checked: st.os === o[0], onchange: function () { commit(function () { st.os = o[0]; }); } }), ' ' + o[1]);
        })),
      anyAgent() ? null : h('p', { class: 'warn', role: 'alert', text: T('needAgent') }),
      h('div', { class: 'big-actions' },
        h('button', { class: 'btn primary xl', id: 'b-start', disabled: !anyAgent(), text: T('s1Start'), onclick: function () { commit(function () { st.step = 2; }); } }),
        h('button', { class: 'btn xl', id: 'b-demo', disabled: !anyAgent(), text: T('s1Demo'), onclick: runDemo }))
    ];
  }

  function step2() {
    if (ui.scanning) {
      return [h('h1', { text: T('s2Title') }),
        h('div', { class: 'card', role: 'status' },
          h('p', { id: 'scan-progress', text: T('scanning', { a: ui.scanning.a, b: ui.scanning.b }) }),
          h('progress', { id: 'scan-bar', max: String(ui.scanning.b || 1), value: String(ui.scanning.a) }),
          h('p', null, h('button', { class: 'btn', id: 'b-cancel', text: T('cancel'), onclick: function () { ui.scanning.cancel.v = true; } })))];
    }
    var names = h('textarea', { id: 'names', rows: '6', 'aria-describedby': 'names-hint', placeholder: 'config/.env\ncerts/server.key' });
    return [
      h('h1', { text: T('s2Title') }),
      h('p', { class: 'lead', text: T('s2Lead') }),
      h('div', { class: 'big-actions' },
        h('button', { class: 'btn primary xl', id: 'b-pick', text: T('s2Pick'), onclick: pickFolder }),
        h('button', { class: 'btn xl', id: 'b-demo2', text: T('s2Demo'), onclick: runDemo })),
      h('p', { class: 'muted', text: T('s2Readonly') }),
      h('details', { class: 'card', id: 'names-box', open: ui.namesOpen || null, ontoggle: function (e) { ui.namesOpen = e.target.open; } },
        h('summary', { text: T('s2Names') }),
        h('p', { id: 'names-hint', class: 'muted', text: T('s2NamesHint') }), names,
        h('p', null, h('button', { class: 'btn', id: 'b-names', text: T('s2NamesGo'), onclick: function () { runScan(fromNames(names.value), null); } }))),
      navRow(false, null, null)
    ];
  }

  function levelWord(lv) { return lv === 'red' ? T('cRed') : lv === 'yellow' ? T('cYellow') : lv === 'gray' ? T('cGray') : T('cGreen'); }
  function levelIcon(lv) { return lv === 'red' ? '⛔' : lv === 'yellow' ? '⚠' : lv === 'gray' ? '·' : '✓'; }

  function step3() {
    var r = ui.result;
    if (!r) return [h('h1', { text: T('s3Title') }), navRow(false, null, null)];
    var groups = S.groupByFile(r.findings, st.ignores);
    var live = groups.filter(function (x) { return !x.ignored; });
    var counts = { red: 0, yellow: 0, gray: 0, green: 0 };
    live.forEach(function (x) { counts[x.level]++; });
    var protectN = counts.red + counts.yellow;
    var out = [h('h1', { text: T('s3Title') + (ui.folderName ? ' — ' + ui.folderName : '') })];
    if (r.broad.broad) {
      out.push(h('div', { class: 'alert red', role: 'alert', id: 'broad' }, h('strong', { text: T('broadTitle') }),
        r.broad.reasons.map(function (re) { return h('p', { text: T(re.code === 'home' ? 'broadHome' : 'broadMany', { items: re.items.join(', ') }) }); })));
    }
    out.push(h('p', { class: 'summary', id: 'summary', text: protectN ? T('sumFound', { n: protectN }) : T('sumNone') }));
    out.push(h('div', { class: 'counts' }, ['red', 'yellow', 'gray', 'green'].map(function (lv) {
      return h('div', { class: 'count ' + lv, id: 'count-' + lv }, h('span', { class: 'n', text: String(counts[lv]) }), h('span', { class: 'w', text: levelIcon(lv) + ' ' + levelWord(lv) }));
    })));
    var trackedFiles = live.filter(function (x) { return x.tracked && x.items.some(function (f) { return f.protect; }) && x.level !== 'green'; });
    if (trackedFiles.length) out.push(h('div', { class: 'alert red', id: 'tracked' }, h('strong', { text: T('trackedTitle') }), h('p', { text: T('trackedBody') }), h('ul', null, trackedFiles.map(function (x) { return h('li', null, h('code', { text: x.path })); }))));

    // masking controls
    out.push(h('details', { class: 'card mask-box', id: 'mask-box' }, h('summary', { text: T('maskTitle') }),
      h('div', { class: 'mask-grid' }, KINDS.map(function (k) {
        return h('label', null, T('kind_' + k) + ' ',
          h('select', { id: 'mask-' + k, onchange: function (e) { var v = e.target.value; commit(function () { st.masks[k] = v; }); } },
            [['all', T('maskAll')], ['last2', T('maskL2')], ['last4', T('maskL4')]].map(function (o) { return h('option', { value: o[0], selected: st.masks[k] === o[0], text: o[1] }); })));
      }))));

    var list = h('ul', { class: 'results', id: 'results' });
    groups.forEach(function (gr) {
      var contentHits = gr.items.filter(function (f) { return f.source === 'content'; });
      var labels = []; gr.items.forEach(function (f) { var l = S.RULE_LABELS[f.ruleId]; var s = l ? l[ui.lang === 'en' ? 1 : 0] : f.ruleId; if (labels.indexOf(s) < 0) labels.push(s); });
      var row = h('li', { class: 'row ' + gr.level + (gr.ignored ? ' ignored' : ''), tabindex: '0', 'data-path': gr.path, 'aria-label': levelWord(gr.level) + ' ' + gr.path },
        h('span', { class: 'badge ' + gr.level, text: levelIcon(gr.level) + ' ' + (gr.ignored ? T('okMarked') : levelWord(gr.level)) }),
        h('div', { class: 'row-main' },
          h('code', { class: 'path', text: gr.path }),
          h('div', { class: 'labels', text: labels.join(' / ') }),
          contentHits.length ? h('div', { class: 'vals' }, T('inside', { n: contentHits.length }) + ': ',
            contentHits.slice().sort(function (a, b) { return a.line - b.line; }).slice(0, 4).map(function (f) { return h('span', { class: 'val' }, h('code', { text: S.mask(f.tail, st.masks[f.kind] || 'all') }), ' ', h('span', { class: 'muted', text: T('line', { n: f.line }) })); })) : null,
          h('div', { class: 'why', text: whyText(gr)[0] + ' ' + (whyText(gr)[1] || '') }),
          (gr.tracked || gr.gitignored) ? h('div', { class: 'flags' },
            gr.tracked ? h('span', { class: 'flag red', text: T('flagTracked') }) : null,
            gr.gitignored ? h('span', { class: 'flag', text: T('flagIgnored') }) : null) : null),
        h('div', { class: 'row-act' },
          gr.level === 'green' && !gr.ignored ? null : h('button', { class: 'btn small ok-btn', text: gr.ignored ? T('okUndo') : T('okBtn'), onclick: function () { toggleOk(gr); } }),
          h('button', { class: 'btn small icon', 'aria-label': T('more'), title: T('more'), text: '⋯', 'aria-haspopup': 'menu', onclick: function (e) { var b = e.currentTarget.getBoundingClientRect(); openMenu(gr, b.left, b.bottom + 4, e.currentTarget); } })));
      row.addEventListener('contextmenu', function (e) { e.preventDefault(); openMenu(gr, e.clientX, e.clientY, row); });
      row.addEventListener('keydown', function (e) { if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); var b = row.getBoundingClientRect(); openMenu(gr, b.left + 24, b.top + 24, row); } });
      list.appendChild(row);
    });
    out.push(list);
    var sk = Object.keys(r.stats.skippedDirs || {});
    out.push(h('p', { class: 'muted', id: 'scope' }, T('scope', { files: r.stats.files, read: r.stats.read, skipped: sk.length ? sk.join(', ') : T('scopeNone') })));
    if (r.stats.cancelled) out.push(h('p', { class: 'warn', text: T('cancelled') }));
    out.push(h('div', { class: 'row-tools' },
      h('button', { class: 'btn', id: 'b-clear', disabled: !Object.keys(st.ignores).length, text: T('clearOk'), onclick: async function () { if (await confirmBox(T('clearOkQ'))) commit(function () { st.ignores = {}; }); } }),
      h('button', { class: 'btn', id: 'b-rescan', text: T('rescan'), onclick: async function () { if (await confirmBox(T('rescanQ'))) { ui.result = null; commit(function () { st.step = 2; }); } } })));
    out.push(navRow(true, null, function () { commit(function () { st.step = 4; }); }));
    return out;
  }

  function fileCard(f) {
    var existing = ui.result && ui.result.existing.indexOf(f.path) >= 0;
    var status = f.scope === 'user' ? T('fUser') : existing || ui.written[f.path] === 'exists' ? T('fExists') : T('fNew');
    var canWrite = f.writable && f.scope === 'project' && !existing && ui.canWrite && ui.written[f.path] !== 'written' && ui.written[f.path] !== 'exists';
    var how = f.id === 'grok-user' ? T('howGrokUser') : f.id === 'codex' ? T('howCodex') : null;
    var fname = f.path.replace(/^~\//, '').replace(/\//g, '_');
    return h('div', { class: 'card file', 'data-file': f.id },
      h('div', { class: 'file-head' }, h('code', { class: 'fpath', text: f.path }), h('span', { class: 'scope ' + f.scope, text: f.scope === 'user' ? T('scopeUser') : T('scopeProject') })),
      f.id === 'grok-user' ? h('p', { class: 'muted', text: T('grokUserD') }) : null,
      h('p', { class: 'status', text: status }),
      how ? h('p', { class: 'muted', text: T('userFileHint', { how: how }) }) : null,
      h('pre', { class: 'code', tabindex: '0' }, h('code', { text: f.text })),
      h('div', { class: 'file-act' },
        h('button', { class: 'btn primary', 'data-act': 'copy', text: T('copy'), onclick: function () { copyText(f.text); } }),
        h('button', { class: 'btn', 'data-act': 'download', text: T('download'), onclick: function () { download(fname, f.text); } }),
        f.writable && f.scope === 'project' && ui.canWrite ? h('button', { class: 'btn', 'data-act': 'write', disabled: !canWrite, title: ui.canWrite ? '' : T('writeNoHandle'), text: T('write'), onclick: function () { writeNew(f.path, f.text); } }) : null));
  }

  function step4() {
    var r = ui.result;
    var pr = S.buildProtect(r, st.ignores);
    var agents = AGENTS.filter(function (a) { return st.agents[a[0]]; });
    if (!st.tab || !st.agents[st.tab]) st.tab = agents.length ? agents[0][0] : null;
    var out = [h('h1', { text: T('s4Title') }), h('p', { class: 'lead', text: T('s4Lead') })];
    out.push(h('fieldset', { class: 'levels' }, h('legend', { class: 'sr', text: T('lvLegend') }),
      [['easy', T('lvEasy'), T('lvEasyD')], ['strong', T('lvStrong'), T('lvStrongD')]].map(function (o) {
        return h('label', { class: 'level-card' + (st.level === o[0] ? ' on' : '') },
          h('input', { type: 'radio', name: 'level', id: 'lv-' + o[0], checked: st.level === o[0], onchange: function () { commit(function () { st.level = o[0]; }); } }),
          h('span', { class: 'lv-name', text: o[1] }), h('span', { class: 'lv-desc', text: o[2] }));
      })));
    if (st.os === 'windows' && (st.agents.claude || st.agents.grok)) out.push(h('div', { class: 'alert', id: 'win-note' }, h('p', { text: T('winNote') })));
    var tabs = h('div', { class: 'tabs', role: 'tablist' }, agents.map(function (a) {
      return h('button', { role: 'tab', id: 'tab-' + a[0], 'aria-selected': String(st.tab === a[0]), class: 'tab' + (st.tab === a[0] ? ' on' : ''), text: a[1], onclick: function () { commit(function () { st.tab = a[0]; }); } });
    }));
    out.push(tabs);
    if (st.tab) {
      var set = S.filesFor(st.tab, pr, st.level, st.os, ui.lang, r);
      var panel = h('div', { class: 'tabpanel', role: 'tabpanel', 'aria-labelledby': 'tab-' + st.tab });
      if (st.tab === 'grok' && st.agents.claude) panel.appendChild(h('p', { class: 'muted', text: T('sameFileNote') }));
      set.files.forEach(function (f) {
        if (f.id === 'grok-user') panel.appendChild(h('h3', { text: T('grokUserTitle') }));
        panel.appendChild(fileCard(f));
      });
      out.push(panel);
    }
    var ex = S.envExample(r);
    var hasSample = r && r.envFiles.some(function (e) { return e.sample; });
    if (ex) {
      out.push(h('details', { class: 'card', id: 'envex' }, h('summary', { text: T('envExTitle') }), h('p', { text: T('envExD') }),
        hasSample ? h('p', { class: 'muted', text: T('envExHave') }) : fileCard({ id: 'envex', path: '.env.example', scope: 'project', text: ex, writable: true })));
    }
    out.push(navRow(true, null, function () { commit(function () { st.step = 5; }); }));
    return out;
  }

  function step5() {
    var r = ui.result;
    var agents = AGENTS.filter(function (a) { return st.agents[a[0]]; });
    var osName = { mac: T('osMac'), linux: T('osLinux'), windows: T('osWin') }[st.os];
    var out = [h('h1', { text: T('s5Title') }), h('p', { class: 'lead' }, T('s5Lead', { c: S.CANARY }))];
    agents.forEach(function (a) {
      var v = S.verifySteps(a[0], st.os, st.level);
      var verified = S.isVerified(a[0], st.os, v.level);
      var lvName = v.level === 'strong' ? T('lvStrong') : T('lvEasy');
      var res = st.verify[a[0]] || 'todo';
      out.push(h('section', { class: 'card verify', 'data-agent': a[0] },
        h('div', { class: 'file-head' }, h('h2', { text: a[1] }),
          h('span', { class: 'vbadge ' + (verified ? 'yes' : 'no'), id: 'vb-' + a[0], text: verified ? T('verified') : T('notVerified') })),
        h('p', { class: 'muted', text: verified ? T('verifiedD', { info: S.VERIFIED[a[0] + '|' + st.os + '|' + v.level] }) : T('notVerifiedD', { agent: a[1], os: osName, level: lvName }) }),
        h('ol', { class: 'vsteps' }, v.steps.map(function (s2) {
          return h('li', null, h('div', { class: 'vk', text: T('k_' + s2.kind) }),
            h('div', { class: 'cmdline' }, h('code', { text: s2.cmd }), h('button', { class: 'btn small', text: T('copy'), onclick: function () { copyText(s2.cmd); } })),
            h('div', { class: 'vx', text: '→ ' + T('ex_' + s2.expect) }));
        })),
        h('fieldset', { class: 'res' }, h('legend', { text: T('resLabel') }),
          [['todo', T('resTodo')], ['ok', T('resOk')], ['ng', T('resNg')]].map(function (o) {
            return h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'res-' + a[0], id: 'res-' + a[0] + '-' + o[0], checked: res === o[0], onchange: function () { commit(function () { st.verify[a[0]] = o[0]; }); } }), ' ' + o[1]);
          })),
        res === 'ng' ? h('div', { class: 'alert' }, h('strong', { text: T('ngTitle') }), h('ul', null, ['ng1', 'ng2', 'ng3', 'ng4'].map(function (k) { return h('li', { text: T(k) }); }))) : null));
    });
    // to-do list
    var todo = [];
    if (r) {
      var groups = S.groupByFile(r.findings, st.ignores).filter(function (x) { return !x.ignored; });
      groups.forEach(function (gr) {
        if (gr.tracked && gr.items.some(function (f) { return f.protect; }) && gr.level !== 'green') todo.push(T('todoRotate', { p: gr.path }));
        if (!gr.items.some(function (f) { return f.protect; }) && gr.items.some(function (f) { return f.source === 'content'; }) && (gr.level === 'red' || gr.level === 'yellow')) todo.push(T('todoMove', { p: gr.path }));
      });
    }
    todo.push(T('todoExample')); todo.push(T('todoRecheck'));
    out.push(h('section', { class: 'card todo', id: 'todo' }, h('h2', { text: T('todoTitle') }), h('ul', null, todo.map(function (t) { return h('li', null, h('span', { class: 'box', 'aria-hidden': 'true', text: '☐' }), ' ' + t); }))));
    out.push(h('div', { class: 'row-tools' },
      h('button', { class: 'btn', id: 'b-report', disabled: !r, text: T('saveReport'), onclick: function () { download('agent-noentry-report.md', S.report(r, st.ignores, ui.lang)); } }),
      h('button', { class: 'btn', id: 'b-print', text: T('print'), onclick: function () { g.print(); } })));
    out.push(navRow(false, null, null));
    return out;
  }

  function render() {
    renderHeader();
    var main = $('#main'); main.textContent = '';
    if (st.step > 2 && !ui.result) st.step = 2;
    var c = st.step === 1 ? step1() : st.step === 2 ? step2() : st.step === 3 ? step3() : st.step === 4 ? step4() : step5();
    add(main, c);
  }

  /* ---------- wiring ---------- */
  function init() {
    $('#b-undo').addEventListener('click', undo);
    $('#b-redo').addEventListener('click', redo);
    $('#b-size').addEventListener('click', function () { ui.big = !ui.big; persist(); render(); });
    $('#b-lang').addEventListener('click', function () { ui.lang = ui.lang === 'ja' ? 'en' : 'ja'; persist(); render(); });
    $('#b-help').addEventListener('click', showHelp);
    $('#b-about').addEventListener('click', showAbout);
    var inp = $('#dir-input');
    inp.addEventListener('change', async function () { if (inp.files && inp.files.length) { var proj = await fromFileList(inp.files); inp.value = ''; runScan(proj, null); } });
    doc.addEventListener('click', function (e) { var m = $('#menu'); if (!m.hidden && !m.contains(e.target) && !(m._anchor && m._anchor.contains && m._anchor.contains(e.target))) closeMenu(); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (!$('#menu').hidden) { var a = $('#menu')._anchor; closeMenu(); if (a && a.focus) a.focus(); } else if (!$('#modal').hidden) closeModal(); return; }
      var m = $('#menu');
      if (!m.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault(); var items = Array.prototype.slice.call(m.querySelectorAll('button')); var i = items.indexOf(doc.activeElement);
        i = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length; items[i].focus(); return;
      }
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); }
    });
    g.addEventListener('beforeunload', function (e) { if (ui.result) { e.preventDefault(); e.returnValue = T('leaveQ'); return T('leaveQ'); } });
    render();
  }
  S.ui = { state: function () { return st; }, uiState: function () { return ui; }, runScan: runScan, fromNames: fromNames, fromFileList: fromFileList, render: render };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
