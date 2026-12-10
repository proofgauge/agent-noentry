#!/usr/bin/env node
// Generates docs/rules.md from src/rules.js so the list and its sources never drift.
'use strict';
const fs = require('fs'), path = require('path');
require('../src/i18n.js'); require('../src/rules.js');
const S = globalThis.AgentNoentry;
const lv = { high: 'red (must protect)', medium: 'yellow (check)', low: 'gray (probably fine)', none: 'green (safe to read)' };
let md = '# Detection rules\n\nGenerated from src/rules.js. Every rule cites the official format documentation or standard it is based on. Values are never stored: only the rule id, file path, line number and (optionally) the last 4 characters of long values are kept, for on-screen masking.\n\n';
md += '## File rules (by name or path)\n\n| Rule id | What | Default level | Source |\n|---|---|---|---|\n';
for (const r of S.PATH_RULES) md += '| ' + r.id + ' | ' + S.RULE_LABELS[r.id][1] + ' | ' + lv[r.confidence] + (r.content ? ' (content check: ' + r.content.test + ')' : '') + ' | ' + r.provenance.map((u) => '<' + u + '>').join('<br>') + ' |\n';
md += '\n## Content rules (inside text files up to 512 KB)\n\n| Rule id | What | Default level | Source |\n|---|---|---|---|\n';
for (const r of S.CONTENT_RULES) md += '| ' + r.id + ' | ' + S.RULE_LABELS[r.id][1] + ' | ' + lv[r.confidence] + ' | ' + r.provenance.map((u) => '<' + u + '>').join('<br>') + ' |\n';
md += '\nFindings inside folders such as test/, docs/, examples/ are lowered one level. Values that look like placeholders (for example "example", "changeme", "xxxx") are skipped. Sample files such as .env.example are green unless they contain a real-looking value.\n';
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'rules.md'), md);
console.log('docs/rules.md', S.PATH_RULES.length + S.CONTENT_RULES.length, 'rules');
