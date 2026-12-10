require('../src/rules.js'); require('../src/engine.js'); require('../src/outputs.js'); require('../src/demo.js');
const S = globalThis.AgentNoentry;
(async () => {
  const d = S.demoProject();
  const r = await S.scan(d.entries, d.meta);
  for (const f of r.findings) console.log(f.level, f.ruleId, f.path, f.line||'', f.tracked?'TRACKED':'', f.gitignored?'IGN':'', f.protect?'P':'', S.mask(f.tail,'last4'));
  console.log(JSON.stringify(r.stats), r.gitIndex, r.envFiles.map(e=>e.path+':'+(e.names||[]).join(',')));
  const pr = S.buildProtect(r, {});
  console.log(pr);
  console.log(S.claudeSettings(pr,'strong'));
  console.log(S.grokConfig(pr,'strong')); console.log(S.grokSandbox(pr)); console.log(S.codexConfig(pr,'ja')); console.log(S.envExample(r));
})();
