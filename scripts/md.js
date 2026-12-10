'use strict';
// Tiny Markdown subset renderer for the bundled guide (headings with {#id}, paragraphs, lists, tables, code, quotes).
const BT = '\x60';
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function inline(s) {
  const parts = s.split(BT);
  return parts.map((p, i) => {
    if (i % 2 === 1) return '<code>' + esc(p) + '</code>';
    let t = esc(p);
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, a, u) => /^(https?:|#|\.\/|[a-z0-9_-]+\.(html|md)(#|$))/i.test(u) ? '<a href="' + u + '">' + a + '</a>' : a);
    return t;
  }).join('');
}
function render(src, opts) {
  opts = opts || {};
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  let out = [], i = 0;
  while (i < lines.length) {
    let l = lines[i];
    if (l.startsWith(BT + BT + BT)) {
      const buf = []; i++;
      while (i < lines.length && !lines[i].startsWith(BT + BT + BT)) buf.push(lines[i++]);
      i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
    }
    const hm = /^(#{1,4})\s+(.*?)(?:\s+\{#([\w-]+)\})?\s*$/.exec(l);
    if (hm) { const n = hm[1].length; out.push('<h' + n + (hm[3] ? ' id="' + hm[3] + '"' : '') + '>' + inline(hm[2]) + '</h' + n + '>'); i++; continue; }
    if (/^---+\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^:::\s*detail\s*$/.test(l)) { out.push('<div class="detail">'); i++; continue; }
    if (/^:::\s*$/.test(l)) { out.push('</div>'); i++; continue; }
    const im = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(l);
    if (im) { const srcUrl = opts.image ? opts.image(im[2]) : null; if (srcUrl) out.push('<figure><img src="' + srcUrl + '" alt="' + esc(im[1]) + '"><figcaption>' + esc(im[1]) + '</figcaption></figure>'); i++; continue; }
    if (/^\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());
      let html = '<table><thead><tr>' + cells(rows[0]).map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>';
      rows.slice(2).forEach((r) => { html += '<tr>' + cells(r).map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>'; });
      out.push(html + '</tbody></table>'); continue;
    }
    if (/^>\s?/.test(l)) {
      const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push('<blockquote><p>' + buf.map(inline).join('<br>') + '</p></blockquote>'); continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l); const tag = ordered ? 'ol' : 'ul'; const items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        let it = lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, '');
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) it += ' ' + lines[i++].trim();
        items.push('<li>' + inline(it) + '</li>');
      }
      out.push('<' + tag + '>' + items.join('') + '</' + tag + '>'); continue;
    }
    if (!l.trim()) { i++; continue; }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\||>|---|:::|!\[|\s*([-*]|\d+\.)\s)/.test(lines[i]) && !lines[i].startsWith(BT + BT + BT)) buf.push(lines[i++]);
    out.push('<p>' + buf.map(inline).join('<br>') + '</p>');
  }
  return out.join('\n');
}
module.exports = { render, esc, inline };
