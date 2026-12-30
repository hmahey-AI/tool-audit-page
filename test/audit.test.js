import test from 'node:test';
import assert from 'node:assert/strict';
import { audit, ranking, rankAdvice, kindOf } from '../lib/score.js';
const base = { url: 'https://a.com/tools/spf-checker', title: 'Free SPF Checker', vw: 1366, vh: 768, fields: [], buttons: [], heads: [{ level: 1, text: 'Free SPF Checker', top: 90 }], frames: [], results: 0, status: 0, metrics: 0, tables: 0, lists: 0, faq: 0, faqHead: false, schema: [], waits: [] };
const field = (label, kind = 'text') => ({ kind, label, name: '', form: 0, top: 200, w: 600, h: 50 });
test('an instant tool beats a gated one, and a page with no tool scores lowest', () => {
  const good = audit({ ...base, fields: [field('Domain')], buttons: [{ text: 'Check SPF', link: false, top: 260 }] }, 'free spf checker', 'inline');
  const gated = audit({ ...base, fields: [field('Email', 'email'), field('API key')], buttons: [{ text: 'Get report', link: false, top: 260 }] }, 'free spf checker', 'email');
  const none = audit(base, 'free spf checker', 'unsure');
  assert.ok(good.score > gated.score && gated.score > none.score);
  assert.equal(good.score, good.rows.reduce((s, r) => s + r.got, 0));
  assert.deepEqual(gated.gates, ['an email address', 'an API key']);
});
test('an email verifier may ask for an email', () => assert.deepEqual(audit({ ...base, fields: [field('Email', 'email')] }, 'email verifier', 'inline').gates, []));
test('finds the exact page, ignoring www and the last slash', () => {
  const k = ranking([{ pos: 1, title: 'x', url: 'https://b.com/' }, { pos: 4, title: 'y', url: 'https://www.a.com/tools/spf-checker/' }], base.url);
  assert.equal(k.pos, 4); assert.equal(k.other, null);
});
test('reports another page of the same site', () => {
  const k = ranking([{ pos: 7, title: 'SPF guide', url: 'https://a.com/blog/spf' }], base.url);
  assert.equal(k.pos, null); assert.equal(k.other.pos, 7); assert.match(rankAdvice(k)[0].fix, /indexed/);
});
test('tells tools from articles', () => { assert.equal(kindOf({ title: '9 Best SPF Tools (2026)', url: 'https://x.com/a' }), 'article'); assert.equal(kindOf({ title: 'SPF Checker', url: 'https://x.com/spf' }), 'tool'); });

import { readFacts, readSerp, checksum, inputs, countryCode } from '../lib/input.js';
import { report } from '../lib/fixes.js';
import { writePdf } from '../lib/pdf.js';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
const facts = () => { const f = { ...base, v: 2, robots: '', canonical: '' }; return { ...f, sum: checksum(f) }; };
test('refuses page facts that were changed while being saved', () => {
  assert.equal(readFacts([facts()]).url, base.url);
  assert.throws(() => readFacts([{ ...facts(), metrics: 9 }]), /changed or cut short/);
  assert.throws(() => readFacts({ nope: 1 }), /No page measurements/);
});
test('reads Apify pages in order, DataForSEO and plain lists', () => {
  const r = u => ({ title: u, url: 'https://' + u });
  const apify = [{ searchQuery: { term: 'q', page: 2 }, organicResults: [r('b.com')] }, { 'searchQuery.term': 'site:a.com', organicResults: [r('a.com')] }, { searchQuery: { term: 'q', page: 1 }, organicResults: [r('c.com')] }];
  assert.deepEqual(readSerp(apify).map(x => [x.pos, x.title]), [[1, 'c.com'], [2, 'b.com']]);
  assert.deepEqual(readSerp(apify, true).map(x => x.title), ['a.com']);
  assert.equal(readSerp({ tasks: [{ result: [{ items: [{ type: 'paid', url: 'https://x.com' }, { type: 'organic', rank_group: 1, title: 'd', url: 'https://d.com' }] }] }] })[0].pos, 1);
  assert.deepEqual(readSerp([]), []);
});
test('prints inputs for both services', () => { const i = inputs(base.url, 'free spf checker', 'India', 'en'); assert.equal(i.apify.search.input.countryCode, 'in'); assert.equal(i.dataforseo.search.body[0].location_name, 'India'); assert.equal(countryCode('UK'), 'gb'); assert.doesNotThrow(() => new Function(i.dataforseo.page.body[0].custom_js)); assert.doesNotThrow(() => new Function(i.apify.page.input.pageFunction)); });
test('fixes are specific, and technical blocks come first', () => {
  const m = { ...base, robots: 'noindex', fields: [field('Email', 'email'), field('Domain')], buttons: [{ text: 'Get report', link: false, top: 260 }] };
  const a = report(m, audit(m, 'free spf checker', 'email'), 'free spf checker', null, null);
  assert.match(a.fixes[0].title, /noindex/); assert.ok(a.fixes.some(f => f.todo.some(t => /Keep “Domain” as the only first step/.test(t)))); assert.match(a.diagnosis, /noindex/);
});
test('writes a PDF with the author and site', async () => {
  const m = facts(), r = audit(m, 'free spf checker', 'inline'), a = report(m, r, 'free spf checker', null, null), f = tmpdir() + '/tool-audit-test.pdf';
  await writePdf(f, { ...a, page: m.url, query: 'q', country: 'India', date: 'today', source: '', rank: null, indexed: null, score: r.score, verdict: 'x', rows: r.rows });
  const s = readFileSync(f, 'latin1'); rmSync(f); assert.match(s, /^%PDF/); assert.match(s, /hmahey-ai\.github\.io/);
});

import { buildPrompt } from '../lib/fixes.js';
test('the build prompt holds every fix, and is empty when nothing is wrong', () => {
  const m = { ...base, fields: [field('Email', 'email')] }, a = report(m, audit(m, 'free spf checker', 'email'), 'free spf checker', null, null), p = buildPrompt(m.url, 'free spf checker', a);
  assert.ok(a.fixes.length && a.fixes.every(f => p.includes(f.title) && f.todo.every(t => p.includes(t.replace('at the end of this report', 'below'))))); assert.match(p, /Wait for my OK/); assert.equal(buildPrompt(m.url, 'q', { fixes: [] }), '');
});
