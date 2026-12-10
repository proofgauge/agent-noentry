/* agent-noentry — detection rules (original).
 * Every rule lists provenance: official docs or standards that describe the file or token format.
 * Rules are written from those format descriptions only. No third-party rule set was used. */
(function (g) {
  'use strict';
  var S = g.AgentNoentry = g.AgentNoentry || {};

  // Words that mark a sample/template file (safe to show to an agent: names only).
  var SAMPLE_WORDS = ['example', 'sample', 'template', 'dist', 'defaults', 'default', 'tmpl', 'tpl', 'schema'];

  function lower(s) { return String(s || '').toLowerCase(); }
  function base(p) { var i = p.lastIndexOf('/'); return i < 0 ? p : p.slice(i + 1); }
  function ext(p) { var b = base(p); var i = b.lastIndexOf('.'); return i <= 0 ? '' : lower(b.slice(i + 1)); }
  function endsWithPath(p, tail) { p = lower(p); tail = lower(tail); return p === tail || p.slice(-(tail.length + 1)) === '/' + tail; }
  function hasSampleWord(name) {
    var parts = lower(name).split(/[._\-]/);
    for (var i = 0; i < parts.length; i++) if (SAMPLE_WORDS.indexOf(parts[i]) >= 0) return true;
    return false;
  }
  function isEnvName(name) {
    var n = lower(name);
    if (n === '.env') return true;
    if (n.indexOf('.env.') === 0) return true;          // .env.local, .env.production ...
    if (n.length > 4 && n.slice(-4) === '.env') return true; // prod.env, app.env
    return false;
  }

  /* Path rules: decided by file name / location. "content" (optional) refines the level by peeking
   * at the text. kinds: env, key, token, credential, connection, data, sample */
  function isRailsKey(p) { var b = lower(base(p)); return b === 'master.key' || (/\.key$/.test(b) && lower(p).indexOf('config/credentials/') >= 0); }
  var PATH_RULES = [
    {
      id: 'file.env', kind: 'env', confidence: 'high', protect: true,
      match: function (p) { var b = base(p); return isEnvName(b) && !hasSampleWord(b); },
      provenance: [
        'https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/',
        'https://nextjs.org/docs/app/guides/environment-variables'
      ]
    },
    {
      id: 'file.env.sample', kind: 'sample', confidence: 'none', protect: false,
      match: function (p) { var b = base(p); return isEnvName(b) && hasSampleWord(b); },
      provenance: ['https://nextjs.org/docs/app/guides/environment-variables']
    },
    {
      id: 'file.envrc', kind: 'env', confidence: 'medium', protect: true,
      match: function (p) { return lower(base(p)) === '.envrc'; },
      provenance: ['https://direnv.net/']
    },
    {
      id: 'file.devvars', kind: 'env', confidence: 'high', protect: true,
      match: function (p) { return lower(base(p)) === '.dev.vars'; },
      provenance: ['https://developers.cloudflare.com/workers/configuration/secrets/']
    },
    {
      id: 'file.azure.localsettings', kind: 'credential', confidence: 'medium', protect: true,
      match: function (p) { return lower(base(p)) === 'local.settings.json'; },
      provenance: ['https://learn.microsoft.com/en-us/azure/azure-functions/functions-develop-local']
    },
    {
      id: 'file.pem', kind: 'key', confidence: 'medium', protect: true,
      content: { test: 'privateKeyBlock', ifFound: 'high', ifNotFound: 'medium', lowIf: 'certificateOnly' },
      match: function (p) { return (ext(p) === 'pem' || ext(p) === 'key') && !isRailsKey(p); },
      provenance: ['https://www.rfc-editor.org/rfc/rfc7468']
    },
    {
      id: 'file.pkcs12', kind: 'key', confidence: 'high', protect: true,
      match: function (p) { var e = ext(p); return e === 'p12' || e === 'pfx'; },
      provenance: ['https://www.rfc-editor.org/rfc/rfc7292']
    },
    {
      id: 'file.java.keystore', kind: 'key', confidence: 'medium', protect: true,
      match: function (p) { var e = ext(p); return e === 'jks' || e === 'keystore'; },
      provenance: ['https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html']
    },
    {
      id: 'file.ssh.private', kind: 'key', confidence: 'high', protect: true,
      match: function (p) { var b = lower(base(p)); return b === 'id_rsa' || b === 'id_ecdsa' || b === 'id_ed25519' || b === 'id_dsa' || b === 'id_ecdsa_sk' || b === 'id_ed25519_sk'; },
      provenance: ['https://man.openbsd.org/ssh-keygen']
    },
    {
      id: 'file.aws.credentials', kind: 'credential', confidence: 'high', protect: true,
      match: function (p) { return endsWithPath(p, '.aws/credentials'); },
      provenance: ['https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-files.html']
    },
    {
      id: 'file.gcloud.adc', kind: 'credential', confidence: 'high', protect: true,
      match: function (p) { return lower(base(p)) === 'application_default_credentials.json'; },
      provenance: ['https://cloud.google.com/docs/authentication/application-default-credentials']
    },
    {
      id: 'file.gcp.serviceaccount', kind: 'credential', confidence: 'high', protect: true,
      content: { test: 'serviceAccountJson', ifFound: 'high', ifNotFound: 'skip' },
      match: function (p) { return ext(p) === 'json' && !hasSampleWord(base(p)); },
      provenance: ['https://cloud.google.com/iam/docs/keys-create-delete']
    },
    {
      id: 'file.kubeconfig', kind: 'credential', confidence: 'medium', protect: true,
      match: function (p) { return endsWithPath(p, '.kube/config') || lower(base(p)) === 'kubeconfig'; },
      provenance: ['https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/']
    },
    {
      id: 'file.docker.config', kind: 'credential', confidence: 'medium', protect: true,
      content: { test: 'dockerAuths', ifFound: 'high', ifNotFound: 'skip' },
      match: function (p) { return endsWithPath(p, '.docker/config.json'); },
      provenance: ['https://docs.docker.com/reference/cli/docker/login/']
    },
    {
      id: 'file.npmrc', kind: 'token', confidence: 'high', protect: true,
      content: { test: 'npmAuthToken', ifFound: 'high', ifNotFound: 'skip' },
      match: function (p) { return lower(base(p)) === '.npmrc'; },
      provenance: ['https://docs.npmjs.com/cli/v10/configuring-npm/npmrc']
    },
    {
      id: 'file.pypirc', kind: 'credential', confidence: 'medium', protect: true,
      content: { test: 'iniPassword', ifFound: 'high', ifNotFound: 'skip' },
      match: function (p) { return lower(base(p)) === '.pypirc'; },
      provenance: ['https://packaging.python.org/en/latest/specifications/pypirc/']
    },
    {
      id: 'file.netrc', kind: 'credential', confidence: 'high', protect: true,
      match: function (p) { var b = lower(base(p)); return b === '.netrc' || b === '_netrc'; },
      provenance: ['https://everything.curl.dev/usingcurl/netrc.html']
    },
    {
      id: 'file.pgpass', kind: 'credential', confidence: 'high', protect: true,
      match: function (p) { return lower(base(p)) === '.pgpass'; },
      provenance: ['https://www.postgresql.org/docs/current/libpq-pgpass.html']
    },
    {
      id: 'file.git.credentials', kind: 'credential', confidence: 'high', protect: true,
      match: function (p) { return lower(base(p)) === '.git-credentials'; },
      provenance: ['https://git-scm.com/docs/git-credential-store']
    },
    {
      id: 'file.terraform.state', kind: 'credential', confidence: 'medium', protect: true,
      match: function (p) { var b = lower(base(p)); return /\.tfstate(\.backup)?$/.test(b); },
      provenance: ['https://developer.hashicorp.com/terraform/language/state/sensitive-data']
    },
    {
      id: 'file.terraform.tfvars', kind: 'credential', confidence: 'medium', protect: true,
      match: function (p) { var b = lower(base(p)); return b === 'terraform.tfvars' || /\.auto\.tfvars$/.test(b); },
      provenance: ['https://developer.hashicorp.com/terraform/language/values/variables']
    },
    {
      id: 'file.htpasswd', kind: 'credential', confidence: 'high', protect: true,
      match: function (p) { return lower(base(p)) === '.htpasswd'; },
      provenance: ['https://httpd.apache.org/docs/2.4/programs/htpasswd.html']
    },
    {
      id: 'file.keepass', kind: 'credential', confidence: 'high', protect: true,
      match: function (p) { return ext(p) === 'kdbx'; },
      provenance: ['https://keepass.info/help/kb/kdbx.html']
    },
    {
      id: 'file.rails.masterkey', kind: 'key', confidence: 'high', protect: true,
      match: function (p) { return isRailsKey(p); },
      provenance: ['https://guides.rubyonrails.org/security.html']
    },
    {
      id: 'file.sqlite', kind: 'data', confidence: 'low', protect: false,
      match: function (p) { var e = ext(p); return e === 'sqlite' || e === 'sqlite3' || e === 'db'; },
      provenance: ['https://www.sqlite.org/fileformat.html']
    }
  ];

  /* Content rules: decided by a documented token / key format inside a text file.
   * "where": 'any' = any text file, 'config' = config-like files only. */
  var CONTENT_RULES = [
    {
      id: 'token.aws.accesskeyid', kind: 'token', confidence: 'high', where: 'any',
      re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
      provenance: ['https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_identifiers.html']
    },
    {
      id: 'token.github', kind: 'token', confidence: 'high', where: 'any',
      re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{22,255})\b/g,
      provenance: ['https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-authentication-to-github']
    },
    {
      id: 'key.private.block', kind: 'key', confidence: 'high', where: 'any',
      re: /-----BEGIN (?:(?:RSA|EC|DSA|OPENSSH|ENCRYPTED) )?PRIVATE KEY-----\s*[\r\n]+[A-Za-z0-9+\/=]{16,}/g,
      provenance: ['https://www.rfc-editor.org/rfc/rfc7468', 'https://man.openbsd.org/ssh-keygen']
    },
    {
      id: 'token.stripe.live', kind: 'token', confidence: 'high', where: 'any',
      re: /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b/g,
      provenance: ['https://docs.stripe.com/keys']
    },
    {
      id: 'token.stripe.test', kind: 'token', confidence: 'medium', where: 'any',
      re: /\b(?:sk|rk)_test_[A-Za-z0-9]{16,}\b/g,
      provenance: ['https://docs.stripe.com/keys']
    },
    {
      id: 'token.slack', kind: 'token', confidence: 'high', where: 'any',
      re: /\b(?:xox[bpae]-[A-Za-z0-9-]{10,}|xapp-[A-Za-z0-9-]{10,})\b/g,
      provenance: ['https://docs.slack.dev/authentication/tokens']
    },
    {
      id: 'token.google.apikey', kind: 'token', confidence: 'medium', where: 'any',
      re: /\bAIza[0-9A-Za-z_\-]{35}\b/g,
      provenance: ['https://cloud.google.com/docs/authentication/api-keys']
    },
    {
      id: 'token.jwt', kind: 'token', confidence: 'medium', where: 'any',
      re: /\beyJ[A-Za-z0-9_\-]{8,}\.eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{16,}\b/g,
      provenance: ['https://www.rfc-editor.org/rfc/rfc7519']
    },
    {
      id: 'connection.userinfo.password', kind: 'connection', confidence: 'high', where: 'any',
      // scheme://user:password@host   (RFC 3986 deprecates passwords in userinfo)
      re: /\b[a-z][a-z0-9+.\-]{1,20}:\/\/[^\s:@\/'"]{1,64}:([^\s@\/'"]{3,128})@[^\s\/'"]{2,}/gi,
      valueGroup: 1,
      provenance: ['https://www.rfc-editor.org/rfc/rfc3986#section-3.2.1']
    },
    {
      id: 'assign.secret.name', kind: 'token', confidence: 'medium', where: 'config',
      // NAME = value, where NAME suggests a secret. Value must look random (entropy check in engine).
      re: /^[ \t]*(?:export[ \t]+)?["']?([A-Za-z0-9_.\-]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD|PWD|CREDENTIAL|PRIVATE)[A-Za-z0-9_.\-]*)["']?[ \t]*[:=][ \t]*["']?([^\s"'#,]{16,})/gim,
      valueGroup: 2, entropyMin: 3.3,
      provenance: ['https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html']
    }
  ];

  /* Small content tests used by path rules. */
  var CONTENT_TESTS = {
    privateKeyBlock: function (t) { return /-----BEGIN (?:(?:RSA|EC|DSA|OPENSSH|ENCRYPTED) )?PRIVATE KEY-----/.test(t); },
    serviceAccountJson: function (t) { return /"type"\s*:\s*"service_account"/.test(t) && /"private_key"\s*:/.test(t); },
    dockerAuths: function (t) { return /"auths"\s*:/.test(t) && /"auth"\s*:\s*"[A-Za-z0-9+\/=]{8,}"/.test(t); },
    npmAuthToken: function (t) { return /_authToken\s*=\s*(?!\$\{)[^\s]{8,}/.test(t) || /_password\s*=\s*[^\s]{4,}/.test(t); },
    certificateOnly: function (t) { return /-----BEGIN CERTIFICATE-----/.test(t) && !CONTENT_TESTS.privateKeyBlock(t); },
    iniPassword: function (t) { return /^\s*password\s*[:=]\s*\S{4,}/im.test(t); }
  };

  S.SAMPLE_WORDS = SAMPLE_WORDS;
  S.PATH_RULES = PATH_RULES;
  S.CONTENT_RULES = CONTENT_RULES;
  S.CONTENT_TESTS = CONTENT_TESTS;
  S.util = { base: base, ext: ext, lower: lower, endsWithPath: endsWithPath, hasSampleWord: hasSampleWord, isEnvName: isEnvName };
})(typeof globalThis !== 'undefined' ? globalThis : this);
