#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';
import { measureToolPage } from './lib/measure.js';
import { audit, ranking, rankAdvice } from './lib/score.js';
import { googleResults } from './lib/google.js';

try { process.loadEnvFile(); } catch { /* no .env file, which is fine */ }

const { values: o, positionals } = parseArgs({ allowPositionals: true, options: {
  after: { type: 'string', default: 'unsure' }, country: { type: 'string', default: 'United States' }, position: { type: 'string' },
  language: { type: 'string', default: 'en' }, out: { type: 'string', default: 'audit' }, json: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h', default: false }
} });
const AFTER = ['unsure', 'inline', 'part', 'email', 'signup'];
if (o.help || !AFTER.includes(o.after)) {
  console.log(`Easy way:  npm start
Direct:    node audit.mjs <url> "<search phrase>" [options]

  --after     Where the answer appears: ${AFTER.join(', ')}
  --country   Google country, such as "India" (default: United States)
  --position  Your Google position, if you checked it yourself. Use 0 if you weren't found
  --language  Google language code (default: en)
  --out       Name for the saved report and screenshot (default: audit)
  --json      Also save the raw measurements`);
  process.exit(o.help ? 0 : 1);
}

let [url, query = ''] = positionals;
if (!url) { // No link given: ask, one question at a time
  const rl = createInterface({ input: process.stdin, output: process.stdout }), lines = rl[Symbol.asyncIterator]();
  const ask = async q => { process.stdout.write(q); const { value } = await lines.next(); return (value || '').trim(); };
  console.log('\nTool page audit. Press Enter to skip a question.\n');
  url = await ask('Link to your tool page: ');
  query = await ask('What do people search for? ');
  o.country = await ask('Google country (United States): ') || o.country;
  const pick = await ask('Where does the answer appear?\n  1 On the page   2 Part on the page   3 By email   4 After sign-up   5 Not sure\nNumber: ');
  o.after = ['inline', 'part', 'email', 'signup'][pick - 1] || 'unsure';
  if (query && !process.env.DATAFORSEO_LOGIN) o.position = await ask('No DataForSEO login found, so search Google yourself.\nYour position, or 0 if you\'re not in the first 20: ');
  rl.close(); console.log('\nReading your page...\n');
}
try { url = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url).href; if (!/\.|localhost/.test(new URL(url).hostname)) throw 0; } catch { console.error('That link doesn\'t look right. Try one like https://yoursite.com/tools/spf-checker'); process.exit(1); }

async function openBrowser() { // Your own Chrome or Edge first, so there's nothing extra to download
  const tries = [...(process.env.CHROMIUM_PATH ? [{ executablePath: process.env.CHROMIUM_PATH }] : []), { channel: 'chrome' }, { channel: 'msedge' }, {}];
  for (const t of tries) try { return await chromium.launch(t); } catch { /* try the next one */ }
  console.error('No browser found. Install Google Chrome, or run: npx playwright install chromium'); process.exit(1);
}
const browser = await openBrowser();
let facts;
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const res = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  if (res && res.status() >= 400) throw new Error(`The page answered ${res.status()}. It may block automated browsers.`);
  await page.waitForTimeout(2500);
  facts = await page.evaluate(measureToolPage);
  await page.screenshot({ path: `${o.out}.png`, fullPage: true });
} catch (e) { console.error('Could not read the page: ' + e.message); process.exitCode = 1; }
finally { await browser.close(); }

if (facts) {
  let rank = null, note = '';
  if (o.position !== undefined && o.position !== '' && Number.isInteger(+o.position)) rank = { pos: +o.position || null, other: null, checked: 20, tools: 0, articles: 0, one: 0, top: [], typed: true };
  else if (!query) note = 'No search phrase was given, so the Google position was not checked.';
  else try {
    const list = await googleResults(query, o);
    if (list) rank = ranking(list, facts.url); else note = 'Add your DataForSEO login to the .env file to check your Google position.';
  } catch (e) { note = 'Google position not checked. ' + e.message; }

  const r = audit(facts, query, o.after);
  const cell = s => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ');
  const verdict = { yes: 'It works like a tool', partly: 'Something important is in the way', no: 'It looks like a different kind of page' }[r.verdict];
  const lines = [`# Tool page audit`, '', `Page: ${facts.url}  `, `Search: ${query || 'not given'}  `, `Date: ${new Date().toISOString().slice(0, 10)}`, '', '## Google position', ''];
  if (rank) {
    lines.push(rank.pos ? `**Position ${rank.pos}** in ${o.country}.` : `**Not found** in the first ${rank.checked} results in ${o.country}.`, '', rank.typed ? 'Entered by you.' : `Page one: ${rank.tools} tools and ${rank.articles} articles out of ${rank.one} results.`, '');
    rank.top.forEach(t => lines.push(`${t.pos}. ${cell(t.title)} (${t.kind}) ${t.url}`));
  } else lines.push(note);
  lines.push('', `## Layout score: ${r.score}/100`, '', verdict + '.', '', '| Check | Score | What it found |', '|---|---|---|', ...r.rows.map(x => `| ${x.name} | ${x.got}/${x.max} | ${cell(x.seen)} |`), '', '## What to improve', '');
  [...(rank ? rankAdvice(rank) : []), ...r.fixes.slice(0, 5)].forEach((f, i) => lines.push(`${i + 1}. **${cell(f.fix)}** ${cell(f.why)}`));
  lines.push('', 'The layout score is a review of the page, not a ranking forecast.', '');
  await writeFile(`${o.out}.md`, lines.join('\n'));
  if (o.json) await writeFile(`${o.out}.json`, JSON.stringify({ facts, rank, score: r.score, rows: r.rows }, null, 2));
  console.log(lines.join('\n') + `\nSaved ${o.out}.md and ${o.out}.png`);
}
