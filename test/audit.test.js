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
