/* agent-noentry — built-in demo project (all values are generated fakes, assembled at run time). */
(function (g) {
  'use strict';
  var S = g.AgentNoentry = g.AgentNoentry || {};

  function rng(seed) { var x = seed >>> 0; return function () { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
  function chars(r, n, set) { var s = ''; for (var i = 0; i < n; i++) s += set[Math.floor(r() * set.length)]; return s; }
  var AN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  var B64 = AN + '+/';

  function demoFiles() {
    var r = rng(20261211);
    var gh = ['gh', 'p_'].join('') + chars(r, 36, AN);
    var st = ['sk', '_li', 've_'].join('') + chars(r, 24, AN);
    var sess = chars(r, 32, AN);
    var dbpw = chars(r, 18, AN);
    var pkHead = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');
    var pkFoot = ['-----END', 'PRIVATE KEY-----'].join(' ');
    var pkBody = ''; for (var i = 0; i < 6; i++) pkBody += chars(r, 64, B64) + '\n';
    var saKey = pkHead + '\\n' + chars(r, 64, B64) + '\\n' + pkFoot + '\\n';
    var docsKey = ['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('');
    var files = {
      'README.md': '# Shop demo\n\nRun npm start. Copy .env.example to .env and fill it in.\n',
      'package.json': '{\n  "name": "shop-demo",\n  "scripts": { "start": "node src/server.js" }\n}\n',
      '.gitignore': 'node_modules/\n.env\n*.key\n',
      '.env': 'DATABASE_URL=postgres://shop:' + dbpw + '@db.internal:5432/shop\nSTRIPE_SECRET_KEY=' + st + '\nSESSION_SECRET=' + sess + '\nPORT=3000\n',
      '.env.example': 'DATABASE_URL=\nSTRIPE_SECRET_KEY=\nSESSION_SECRET=\nPORT=3000\n',
      'config/.env.production': 'GITHUB_TOKEN=' + gh + '\nLOG_LEVEL=info\n',
      'certs/server.key': pkHead + '\n' + pkBody + pkFoot + '\n',
      'service-account.json': '{\n  "type": "service_account",\n  "project_id": "shop-demo",\n  "private_key": "' + saKey + '",\n  "client_email": "bot@shop-demo.iam.gserviceaccount.com"\n}\n',
      'src/server.js': "const db = process.env.DATABASE_URL;\nconst stripeKey = process.env.STRIPE_SECRET_KEY;\nconsole.log('listening on ' + (process.env.PORT || 3000));\n",
      'docs/setup.md': '# Setup\n\nExample AWS key used in many docs: ' + docsKey + '\nPut your own key in .env, never here.\n',
      'data/app.sqlite': 'SQLite format 3\u0000',
      'node_modules/left-pad/index.js': 'module.exports = function () {};\n'
    };
    return files;
  }

  /* Returns { entries, meta } in the same shape the folder readers produce. */
  function demoProject() {
    var files = demoFiles(), entries = [], skipped = {};
    Object.keys(files).sort().forEach(function (p) {
      if (p.indexOf('node_modules/') === 0) { skipped.node_modules = (skipped.node_modules || 0) + 1; return; }
      var t = files[p];
      entries.push({ path: p, size: t.length, getText: (function (x) { return function () { return Promise.resolve(x); }; })(t) });
    });
    var tracked = ['.env.example', '.gitignore', 'README.md', 'config/.env.production', 'docs/setup.md', 'package.json', 'src/server.js'];
    return { name: 'shop-demo', entries: entries, meta: { skippedDirs: skipped, gitIndex: S.buildGitIndex(tracked, 2), gitignores: [{ dir: '', text: files['.gitignore'] }] } };
  }

  S.demoProject = demoProject; S._demoFiles = demoFiles;
})(typeof globalThis !== 'undefined' ? globalThis : this);
