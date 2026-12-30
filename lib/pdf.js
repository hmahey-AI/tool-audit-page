// The PDF report.
import { createWriteStream } from 'node:fs';
import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
export const BRAND = { tool: 'Tool Page Audit', author: 'Harshit Singh Mahey', site: 'hmahey-ai.github.io' };
const C = { navy: '#0F1E46', blue: '#1D3FD1', ice: '#E6ECFA', line: '#B9C3DE', mute: '#46527A', yellow: '#FFD84D', sun: '#FFF3C2' };
const font = w => createRequire(import.meta.url).resolve(`@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-${w}-normal.woff`);

export function writePdf(file, d) {
  const M = 48, W = 595.28 - M * 2, END = 841.89 - 62;
  const doc = new PDFDocument({ size: 'A4', margins: { top: M, left: M, right: M, bottom: 0 }, bufferPages: true, info: { Title: `${BRAND.tool}: ${d.name}`, Author: BRAND.author, Creator: `${BRAND.tool}, ${BRAND.site}` } });
  doc.registerFont('r', font(400)); doc.registerFont('b', font(700));
  doc.font('r'); const glyphs = doc._font.font;
  const t = s => [...String(s).replace(/₹/g, 'Rs ')].filter(c => glyphs.hasGlyphForCodePoint(c.codePointAt(0))).join('').replace(/\s+/g, ' ').trim();
  let y = 0;
  const set = (f, size, color) => doc.font(f).fontSize(size).fillColor(color);
  const tall = (s, f, size, w, gap = 2) => { doc.font(f).fontSize(size); return doc.heightOfString(t(s), { width: w, lineGap: gap }); };
  const put = (s, x, yy, f, size, color, w, more = {}) => { set(f, size, color); doc.text(t(s), x, yy, { width: w, lineGap: 2, ...more }); };
  const room = h => { if (y + h > END) { doc.addPage(); y = M; } };
  const head = (s, need = 70) => { room(need + 40); y += 22; put(s, M, y, 'b', 17, C.navy, W); y += 29; };

  // Cover band
  doc.rect(0, 0, 595.28, 176).fill(C.navy);
  put(BRAND.tool, M, 36, 'b', 13, C.yellow, 200);
  put(`By ${BRAND.author}`, M + 200, 36, 'b', 11, '#fff', W - 200, { align: 'right' });
  put(BRAND.site, M + 200, 52, 'r', 11, '#C9D5FA', W - 200, { align: 'right', link: `https://${BRAND.site}` });
  let size = 26; while (size > 15 && tall(d.name, 'b', size, W, 0) > 66) size--;
  put(d.name, M, 78, 'b', size, '#fff', W, { height: 68, ellipsis: true, lineGap: 0 });
  put(d.page, M, 150, 'r', 10.5, '#C9D5FA', W, { link: d.page, height: 14, ellipsis: true });
  y = 192;
  put(`Search: ${d.query}   |   Country: ${d.country}   |   ${d.date}${d.source ? `   |   Data: ${d.source}` : ''}`, M, y, 'r', 10, C.mute, W); y += tall(`Search: ${d.query}   |   Country: ${d.country}   |   ${d.date}   |   Data: ${d.source}`, 'r', 10, W) + 12;

  // Headline numbers
  const cards = [['Google position', d.rank ? d.rank.pos ? String(d.rank.pos) : `Not in the top ${d.rank.checked}` : 'Not checked'],
    ['In Google’s index', d.indexed === null ? 'Not checked' : d.indexed ? 'Yes' : 'No result'], ['Layout score', `${d.score}/100`]];
  const cw = (W - 20) / 3;
  cards.forEach(([a, b], i) => { const x = M + i * (cw + 10); doc.roundedRect(x, y, cw, 66, 9).fill(C.ice); put(a, x + 13, y + 11, 'r', 10, C.mute, cw - 26); let z = 21; while (z > 11 && doc.font('b').fontSize(z).widthOfString(t(b)) > cw - 26) z--; put(b, x + 13, y + 31, 'b', z, C.navy, cw - 24, { lineBreak: false }); });
  y += 80;
  const dh = tall(d.diagnosis, 'b', 13, W - 32, 3) + 44;
  doc.roundedRect(M, y, W, dh, 9).fill(C.yellow); put('Diagnosis', M + 16, y + 12, 'r', 10, C.navy, W - 32); put(d.diagnosis, M + 16, y + 28, 'b', 13, C.navy, W - 32, { lineGap: 3 }); y += dh;

  head('Audit: seven checks', 100);
  for (const r of d.rows) {
    const h = Math.max(30, tall(r.seen, 'r', 10, 262) + 14); room(h);
    put(r.name, M, y + 7, 'b', 10.5, C.navy, 150); put(`${r.got}/${r.max}`, M + 160, y + 7, 'b', 10.5, r.got === r.max ? C.blue : C.navy, 45);
    put(r.seen, M + W - 262 - 14, y + 7, 'r', 10, C.navy, 276); y += h; doc.moveTo(M, y).lineTo(M + W, y).lineWidth(0.7).stroke(C.line);
  }
  y += 8; put(`Total ${d.score}/100. ${d.verdict}.`, M, y, 'b', 11, C.navy, W); y += 16;

  head('Fixes, in the order to do them', 100);
  if (!d.fixes.length) { put('Nothing to fix. Every check passed.', M, y, 'r', 11, C.navy, W); y += 18; }
  d.fixes.forEach((f, i) => {
    const iw = W - 60, th = tall(f.title, 'b', 12.5, iw - 90), nh = tall('Now: ' + f.now, 'r', 10.5, iw), hs = f.todo.map(s => tall(s, 'r', 10.5, iw - 14)), h = 12 + th + 5 + nh + 6 + hs.reduce((a, b) => a + b + 4, 0) + 10;
    room(h + 8); doc.roundedRect(M, y, W, h, 9).fill(f.group === 'Ranking' ? C.sun : C.ice);
    doc.circle(M + 25, y + 21, 11).fill(C.navy); put(String(i + 1), M + 14, y + 14.5, 'b', 10.5, '#fff', 22, { align: 'center' });
    let x = M + 46, yy = y + 12; put(f.title, x, yy, 'b', 12.5, C.navy, iw - 90); put(f.points ? `${f.points} points` : 'Ranking', M + W - 100, yy + 1, 'b', 10, C.blue, 88, { align: 'right' });
    yy += th + 5; put('Now: ' + f.now, x, yy, 'r', 10.5, C.mute, iw); yy += nh + 6;
    f.todo.forEach((s, k) => { doc.circle(x + 3, yy + 6.5, 2).fill(C.blue); put(s, x + 14, yy, 'r', 10.5, C.navy, iw - 14); yy += hs[k] + 4; }); y += h + 8;
  });

  if (d.rank?.page1?.length) {
    head('Who ranks on page one', 100);
    for (const r of d.rank.page1) { const mine = r.pos === d.rank.pos, h = tall(r.title, 'b', 10, W - 110) + 27; room(h); if (mine) doc.rect(M - 6, y, W + 12, h).fill(C.sun);
      put(String(r.pos), M, y + 6, 'b', 10.5, C.blue, 22); put(r.title, M + 26, y + 6, 'b', 10, C.navy, W - 110); put(r.kind.charAt(0).toUpperCase() + r.kind.slice(1), M + W - 74, y + 6, 'r', 10, C.mute, 74, { align: 'right' });
      put(r.url, M + 26, y + h - 17, 'r', 8.5, C.mute, W - 110, { height: 11, ellipsis: true, link: r.url }); y += h; doc.moveTo(M, y).lineTo(M + W, y).lineWidth(0.7).stroke(C.line); }
  }
  if (d.schema) { const lines = d.schema.split('\n'); head('Schema code to add', lines.length * 13 + 40); put('Paste this inside a <script type="application/ld+json"> tag.', M, y, 'r', 10.5, C.navy, W); y += 20;
    const h = lines.length * 13 + 18; doc.roundedRect(M, y, W, h, 9).fill(C.ice); doc.font('Courier').fontSize(9).fillColor(C.navy); lines.forEach((l, i) => doc.text(l.replace(/[^\x20-\x7e]/g, ''), M + 14, y + 10 + i * 13, { width: W - 28, lineBreak: false })); y += h; }

  room(66); y += 18; put('How this was measured', M, y, 'b', 10.5, C.navy, W); y += 16;
  put(`Every figure comes from ${d.source || 'the page itself'} on ${d.date}: ${d.rank?.typed ? 'your own' : 'one'} Google search and one page load at 1366 x 768. The score reviews layout with fixed rules. It isn’t a ranking forecast.`, M, y, 'r', 9.5, C.mute, W);

  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) { doc.switchToPage(i); const fy = 841.89 - 36; doc.moveTo(M, fy - 9).lineTo(M + W, fy - 9).lineWidth(0.7).stroke(C.line);
    put(`${BRAND.tool} by ${BRAND.author}  |  ${BRAND.site}`, M, fy, 'r', 9, C.mute, W - 80, { link: `https://${BRAND.site}`, lineBreak: false }); put(`${i + 1} of ${count}`, M + W - 80, fy, 'r', 9, C.mute, 80, { align: 'right', lineBreak: false }); }
  return new Promise((ok, no) => { const out = createWriteStream(file); out.on('finish', ok); out.on('error', no); doc.pipe(out); doc.end(); });
}
