#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline';
import { measureToolPage } from './lib/measure.js';
import { audit, ranking } from './lib/score.js';
import { googleResults } from './lib/google.js';
import { report, buildPrompt } from './lib/fixes.js';
import { writePdf, BRAND } from './lib/pdf.js';
import { load, readFacts, readSerp, siteQuery, inputs } from './lib/input.js';

try { process.loadEnvFile(); } catch { /* no .env file, which is fine */ }

const { values: o, positionals } = parseArgs({ allowPositionals: true, options: {
  after: { type: 'string', default: '' }, country: { type: 'string', default: 'United States' }, position: { type: 'string' },
  language: { type: 'string', default: 'en' }, out: { type: 'string', default: 'audit' }, json: { type: 'boolean', default: false }, inputs: { type: 'boolean', default: false },
  facts: { type: 'string' }, serp: { type: 'string' }, indexed: { type: 'string' }, source: { type: 'string' }, help: { type: 'boolean', short: 'h', default: false }
} });
const AFTER = ['inline', 'part', 'email', 'signup'];
const fail = m => { console.error(m); process.exit(1); };
if (o.help || (o.after && !AFTER.includes(o.after))) {
  console.log(`Easy way:  npm start
Direct:    node audit.mjs <url> "<search phrase>" [options]

  --after     Where the answer appears: ${AFTER.join(', ')}
  --country   Google country, such as "India" (default: United States)
  --position  Your Google position, if you checked it yourself. Use 0 if you weren't found
  --language  Google language code (default: en)
  --out       Name for the saved report and screenshot (default: audit)
  --json      Also save the raw measurements

With Claude (Apify or DataForSEO connected):
  --inputs    Print the exact Apify and DataForSEO inputs, then stop
  --facts     File with the page measurements
  --serp      File with the Google results
  --indexed   File with the results of the site: search
  --source    Apify or DataForSEO, shown in the report`);
  process.exit(o.help ? 0 : 1);
}

let [url, query = ''] = positionals;
if (!url) { // No link given: ask, one question at a time
  const rl = createInterface({ input: process.stdin, output: process.stdout }), lines = rl[Symbol.asyncIterator]();
  const ask = async q => { process.stdout.write(q); const { value } = await lines.next(); return (value || '').trim(); };
  console.log('\nTool page audit. Answer a few questions to get your PDF report.\n');
  url = await ask('Link to your tool page: ');
  query = await ask('What do people search for? ');
  o.country = await ask('Google country (United States): ') || o.country;
  for (let i = 0; i < 3 && !o.after; i++) o.after = AFTER[await ask('Where does the answer appear? Try your tool once if you\'re not sure.\n  1 On the page   2 Part on the page   3 By email   4 After sign-up\nNumber: ') - 1] || '';
  if (query && !process.env.DATAFORSEO_LOGIN) o.position = await ask('No DataForSEO login found, so search Google yourself.\nYour position, or 0 if you\'re not in the first 20: ');
  rl.close(); console.log('\nReading your page...\n');
}
try { url = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url).href; if (!/\.|localhost/.test(new URL(url).hostname)) throw 0; } catch { console.error('That link doesn\'t look right. Try one like https://yoursite.com/tools/spf-checker'); process.exit(1); }

if (!query) fail('Add the phrase people search for.');
if (o.inputs) { try { console.log(JSON.stringify(inputs(url, query, o.country, o.language), null, 2)); } catch (e) { fail(e.message); } process.exit(0); }
if (!o.after) fail('Say where the answer appears after people click: --after inline, part, email or signup.');

async function openBrowser() { // Your own Chrome or Edge first, so there's nothing extra to download
  const { chromium } = await import('playwright');
  const tries = [...(process.env.CHROMIUM_PATH ? [{ executablePath: process.env.CHROMIUM_PATH }] : []), { channel: 'chrome' }, { channel: 'msedge' }, {}];
  for (const t of tries) try { return await chromium.launch(t); } catch { /* try the next one */ }
  fail('No browser found. Install Google Chrome, or run: npx playwright install chromium');
}
async function measure() {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const res = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    if (res && res.status() >= 400) throw new Error(`The page answered ${res.status()}. It may block automated browsers.`);
    await page.waitForTimeout(2500);
    const facts = await page.evaluate(measureToolPage);
    await page.screenshot({ path: `${o.out}.png`, fullPage: true });
    return facts;
  } finally { await browser.close(); }
}

try {
  const facts = readFacts(o.facts ? load(o.facts) : await measure());
  let rank = null, indexed = null, note = '', source = o.source || '';
  const has = rows => rows.some(r => ranking([r], url).pos);
  if (o.serp) { const rows = readSerp(load(o.serp)); if (!rows.length) fail('The Google search came back empty, so there is nothing to report. Run it again.'); rank = ranking(rows, url); if (o.indexed) indexed = has(readSerp(load(o.indexed), true)); }
  else if (o.facts) fail('Add the Google results with --serp. Without them there is no position to report.');
  else if (/^\d+$/.test(o.position || '')) { rank = { pos: +o.position || null, other: null, checked: 20, tools: 0, articles: 0, one: 0, top: [], page1: [], typed: true }; source = 'Your own Google search'; }
  else {
    const rows = await googleResults(query, o);
    if (rows) { rank = ranking(rows, url); source = 'DataForSEO'; if (!rank.pos) indexed = has(await googleResults(siteQuery(url), { ...o, depth: 10 })); }
    else note = 'Not checked. Add your DataForSEO login to the .env file, or use --position.';
  }
  if (rank?.pos) indexed = true;

  const r = audit(facts, query, o.after), a = report(facts, r, query, rank, indexed);
  const now = new Date(), date = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const verdict = { yes: 'It works like a tool', partly: 'Something important is in the way', no: 'It doesn’t work like a tool yet' }[r.verdict];
  const data = { ...a, page: url, query, country: o.country, date, source, rank, indexed, note, score: r.score, verdict, rows: r.rows };
  const cell = s => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ');
  const md = [`# ${BRAND.tool}`, '', `${data.name}  `, `Page: ${url}  `, `Search: ${query} (${o.country})  `, `Date: ${date}`, '', '## Diagnosis', '', a.diagnosis, '', '## Google', ''];
  if (rank) { md.push(rank.pos ? `Position ${rank.pos}.` : `Not in the first ${rank.checked} results.`, indexed === null ? '' : `In Google’s index: ${indexed ? 'yes' : 'no result for this address'}.`, ''); rank.page1.forEach(t => md.push(`${t.pos}. ${cell(t.title)} (${t.kind}) ${t.url}`)); } else md.push(note);
  md.push('', `## Layout score: ${r.score}/100`, '', verdict + '.', '', '| Check | Score | What the page has |', '|---|---|---|', ...r.rows.map(x => `| ${x.name} | ${x.got}/${x.max} | ${cell(x.seen)} |`), '', '## Fixes, in order', '');
  a.fixes.forEach((f, i) => md.push(`${i + 1}. **${cell(f.title)}**${f.points ? ` (up to ${f.points} points)` : ''}`, `   - Now: ${cell(f.now)}`, ...f.todo.map(t => `   - Do: ${cell(t)}`)));
  if (a.schema) md.push('', '## Schema code', '', '```json', a.schema, '```');
  md.push('', `${BRAND.tool} by ${BRAND.author}, https://${BRAND.site}`, '');
  await writeFile(`${o.out}.md`, md.join('\n'));
  if (o.json) await writeFile(`${o.out}.json`, JSON.stringify({ facts, ...data }, null, 2));
  await writePdf(`${o.out}.pdf`, data);
  const build = buildPrompt(url, query, a);
  await writeFile('build-prompt.txt', build || 'Every check passed, so there is nothing to build.\n');
  console.log(md.join('\n') + `\nSaved ${o.out}.pdf, ${o.out}.md and build-prompt.txt`);
} catch (e) { fail('No report was made. ' + e.message); }
