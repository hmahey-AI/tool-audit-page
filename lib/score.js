const STOP = new Set('a an the for to of and or in on with your my is it how do i best online'.split(' '));
const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !STOP.has(w));
const stem = w => w.replace(/(ing|ers?|ors?|s|ed)$/, '').replace(/(at|e|t|y|i)$/, '');
export const share = (need, have) => { const h = new Set(words(have).map(stem)), n = words(need); return n.length ? n.filter(w => h.has(stem(w))).length / n.length : 0; };
export const TOOLISH = /\b(checker?|calculators?|converters?|generators?|test(er)?|analy[sz]er|validator|scanner|finder|lookup|estimator|simulator|tool|maker|builder|counter|grader|screener|planner|tracker)\b/i;
export const VERB = /\b(check|test|calculate|convert|analy[sz]e|scan|generate|run|find|look ?up|upload|validate|verify|create|build|estimate|compare|search|go|start|submit|get|translate|transcribe|compress|download)\b/i;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const q = s => '“' + String(s).slice(0, 60) + '”';

export function gateOf(f, query, only) {
  const t = (f.label + ' ' + f.name).toLowerCase();
  if (/api.?key|access.?token|secret|credential/.test(t)) return 'an API key';
  if (f.kind === 'password' || /password/.test(t)) return 'a password';
  if (/card.?number|cvv|cvc/.test(t)) return 'a payment card';
  if (f.kind === 'email' || /\be-?mail\b/.test(t)) return only && /e-?mail (address )?(verif|valid|check|find|look)/i.test(query) ? '' : 'an email address';
  if (f.kind === 'tel' || /\bphone\b/.test(t)) return 'a phone number';
  if (/\b(first|last|full|your) ?name\b|\bcompany\b|\bjob ?title\b/.test(t)) return 'personal details';
  return '';
}

export function audit(m, query, after) {
  const fold = Math.max(m.vh || 768, 600), vw = m.vw || 1366;
  const real = m.fields.filter(f => !['checkbox', 'radio'].includes(f.kind)).sort((a, b) => a.top - b.top);
  const h1s = m.heads.filter(h => h.level === 1), h1 = h1s[0] ? h1s[0].text : '';
  // The tool: the first field, plus others in its form or close below it.
  const first = real[0];
  const tool = first ? real.filter(f => first.form >= 0 ? f.form === first.form : f.form === -1 && f.top - first.top < 700) : [];
  const last = tool.length ? Math.max(...tool.map(f => f.top + f.h)) : 0;
  const near = tool.length ? m.buttons.filter(b => b.top >= first.top - 80 && b.top <= last + 400) : [];
  const act = near.find(b => !b.link && VERB.test(b.text)) || (near.filter(b => !b.link).length === 1 ? near.find(b => !b.link) : undefined);
  const gates = [...new Set(tool.map(f => gateOf(f, query, tool.length === 1)).filter(Boolean))];
  const hard = gates.filter(g => /API|password|card/.test(g));
  const useful = tool.filter(f => !gateOf(f, query, tool.length === 1));
  const frame = !tool.length && m.frames.find(f => f.top < fold * 1.5 && f.w > 280 && f.h > 150);
  const live = useful.length > 0 && !gates.length && !m.waits.length && m.metrics > 0 && !(act && VERB.test(act.text) && !/start|get/i.test(act.text));
  let when = after, guessed = false;
  if (!when || when === 'unsure') { guessed = true; when = m.waits.length ? 'email' : live ? 'inline' : m.results && tool.length && !gates.length ? 'likely' : 'unknown'; }
  const top = tool.length ? first.top : frame ? frame.top : null, onScreen = top !== null && top < fold - 40;
  const R = [], add = (name, max, got, seen, fix, why) => R.push({ name, max, got: Math.max(0, Math.min(max, Math.round(got))), seen, fix, why });

  const match = query ? share(query, h1 + ' ' + m.title) : TOOLISH.test(h1 + ' ' + m.title) ? 1 : 0.4;
  const a = onScreen ? (frame ? 9 : 12 * (useful.length / tool.length)) : tool.length || frame ? 4 : 0;
  const b = !tool.length && !frame ? 0 : hard.length ? 0 : gates.length ? 5 : 10;
  add('Page type matches the search', 30, a + b + 8 * match,
    !tool.length ? (frame ? 'The tool is in an embedded frame, so its fields weren’t measured.' : 'The page has no input field, so people can’t use a tool here.')
      : gates.length ? `The first form asks for ${gates.join(' and ')}. That reads as a lead form.` : `The first form asks only for what the tool needs${onScreen ? ', on the first screen' : ''}.`,
    !tool.length ? 'Put a working input on the first screen, directly under the H1.' : gates.length ? `Ask for ${gates.join(' and ')} after the first result, not before it. Open with the one thing the tool needs to start.` : match < 0.7 ? 'Use the words people search for in the H1 and title.' : 'Move the tool up to the first screen.',
    'People, and any system reading the layout, judge the page by its first block.');

  const wide = tool.length ? Math.max(...tool.map(f => f.w)) / vw : frame ? frame.w / vw : 0;
  add('Prominent working tool', 20, (onScreen ? 8 : top !== null && top < fold * 2 ? 4 : 0) + (wide >= 0.3 ? 6 : wide >= 0.15 ? 4 : wide > 0 ? 2 : 0) + (act && VERB.test(act.text) ? 6 : live ? 6 : act ? 3 : 0),
    top === null ? 'There’s no tool on the page.' : `The tool starts ${top}px down on a ${m.vh}px screen${act ? `, with the button ${q(act.text)}` : live ? ' and updates without a button' : ' and has no clear button'}.`,
    top === null ? 'Build the tool into the page. A button that links to an app doesn’t count.' : !onScreen ? 'Move the tool above the first scroll and shorten what sits over it.' : wide < 0.3 ? 'Make the main input wider, so it’s the largest thing people can act on.' : 'Name the button after the action, such as “Check domain”.',
    'Size and position tell people what the page is for before they read it.');

  const res = { inline: 15, part: 10, likely: 9, unknown: 5, email: 3, signup: 2, none: 0 }[when];
  add('Result on the page', 15, !tool.length && !frame ? 0 : res,
    !tool.length && !frame ? 'There’s no tool to give a result.' : { inline: 'The result appears on the page.', part: 'Part of the result appears before anything is asked.', likely: 'The page has a results area. The audit didn’t run the tool to confirm it.', unknown: 'The audit couldn’t tell where the result appears.', email: m.waits.length ? `The page says ${q(m.waits[0])}.` : 'The result is sent by email.', signup: 'People must create an account to see the result.', none: 'There is no result.' }[when] + (guessed && when !== 'likely' && when !== 'unknown' ? ' This is an estimate from the page.' : ''),
    when === 'unknown' || when === 'likely' ? 'Run your tool once, then choose what happens under “After people click” and audit again.' : when === 'part' ? 'Show the whole basic answer first. Ask for an email only for extras.' : 'Show a useful answer on the same page, straight after the click. Offer the full report by email afterwards.',
    'The job is finished only when the answer is in front of the person.');

  const n = tool.length;
  add('Few steps before value', 10, !n ? (frame ? 6 : 0) : 10 - Math.min(4, n - 1) * (gates.length ? 1 : 0.5) - (gates.includes('an email address') ? 2 : 0) - (hard.length ? 4 : 0) - (gates.some(g => /phone|personal/.test(g)) ? 2 : 0) - (when === 'signup' ? 4 : 0),
    !n ? 'There’s no tool to start.' : `${n} field${n > 1 ? 's' : ''} before a result${gates.length ? `, including ${gates.join(' and ')}` : ''}.`,
    gates.length ? 'Cut the first step to one field that people can fill in from memory.' : 'Prefill sensible defaults, so people can get an answer with one change.',
    'Every extra field gives people a reason to leave before they see any value.');

  const d = m.status + Math.floor(m.metrics / 2);
  add('Readable results data', 10, d >= 6 ? 10 : d >= 3 ? 7 : d >= 1 ? 4 : 0,
    `Found ${m.metrics} number${m.metrics === 1 ? '' : 's'} and ${m.status} status label${m.status === 1 ? '' : 's'}, such as Good or Fail.`,
    'Show each result as a name, a number and a plain status, such as “SPF · Pass”. Label sample data as a sample.',
    'A number means little until the page says whether it’s good.');

  add('Familiar parts', 10, (m.faq || m.faqHead ? 4 : 0) + (m.tables || m.lists || m.heads.some(h => /how (it|this|to|the|does)/i.test(h.text)) ? 3 : 0) + (m.schema.some(s => /WebApplication|SoftwareApplication|FAQPage|HowTo/.test(s)) ? 3 : 0),
    [m.faq || m.faqHead ? 'questions and answers' : '', m.tables ? 'a table' : '', m.lists ? 'numbered steps' : '', m.schema.some(s => /WebApplication|SoftwareApplication/.test(s)) ? 'app schema' : ''].filter(Boolean).join(', ').replace(/^(.*)$/, 'Found $1.') || 'No FAQ, table, steps or app schema found.',
    !(m.faq || m.faqHead) ? 'Add short questions and answers under the tool.' : !(m.tables || m.lists) ? 'Add a small table or numbered steps that explain how to read the result.' : 'Add WebApplication schema that matches what the page really does.',
    'Common parts are quick to recognise and explain the result.');

  let jump = m.heads.length && m.heads[0].level > 1; m.heads.forEach((h, i) => { if (i && h.level - m.heads[i - 1].level > 1) jump = true; });
  const slug = m.url.replace(/^https?:\/\/[^/]+/, ''), noun = s => (String(s).match(TOOLISH) || [''])[0].toLowerCase().replace(/s$/, '');
  const nouns = [...new Set([noun(h1), noun(m.title), noun(slug.replace(/[-/]/g, ' '))].filter(Boolean))];
  add('Headings and names', 5, (h1s.length === 1 ? 2 : 0) + (jump ? 0 : 1) + (share(h1, m.title) >= 0.4 ? 1 : 0) + (nouns.length === 1 ? 1 : 0),
    [h1s.length === 1 ? 'One H1' : `${h1s.length} H1s`, jump ? 'heading levels out of order' : 'heading levels in order', nouns.length > 1 ? `the tool is called ${nouns.map(q).join(' and ')}` : ''].filter(Boolean).join(', ') + '.',
    h1s.length !== 1 ? 'Use exactly one H1 that names the tool.' : nouns.length > 1 ? 'Pick one name for the tool and use it in the URL, title and H1.' : 'Put headings in order: H1, H2, then H3. Use body text for taglines.',
    'Consistent names confirm people are in the right place.');

  const score = R.reduce((s, r) => s + r.got, 0), wrong = R[0].got < 15;
  const verdict = wrong && score >= 80 ? 'partly' : score >= 80 ? 'yes' : score >= 50 ? 'partly' : 'no';
  const fixes = R.map((r, i) => ({ ...r, i, lost: r.max - r.got })).filter(r => r.lost > 0).sort((x, y) => (y.i < 4) - (x.i < 4) || y.lost - x.lost);
  return { score, verdict, wrong, rows: R, fixes, h1, gates, tool, when, act, live, frame, top, onScreen, wide, match, nouns, readable: d };
}

export function kindOf(r) {
  const u = String(r.url || '').toLowerCase(), t = String(r.title || '');
  if (/youtube\.com|vimeo\.com|tiktok\.com/.test(u)) return 'video';
  if (/reddit\.com|quora\.com|facebook\.com|linkedin\.com|stackexchange|stackoverflow/.test(u)) return 'discussion';
  if (/\/(blog|blogs|articles?|guides?|news|learn|resources|help|docs)\//.test(u) || /^\d+\s|\b(best|top)\b.*\b(tools?|\d+)\b|\bhow to\b|\bguide\b|\b20\d\d\b|\bwhat is\b/i.test(t)) return 'article';
  if (TOOLISH.test(t) || /\b(test|check)\b/i.test(t) || /\/(tools?|calculators?|checkers?|converters?|generators?)(\/|$|-)/.test(u) || /-(test|checker|calculator|converter|generator)\/?$/.test(u)) return 'tool';
  return 'page';
}
export function ranking(results, pageUrl) {
  const parts = u => { try { const x = new URL(u); return { host: x.hostname.replace(/^www\./, '').toLowerCase(), path: x.pathname.replace(/\/+$/, '').toLowerCase() }; } catch { return { host: '', path: '' }; } };
  const me = parts(pageUrl), list = results.filter(r => r && r.url).map((r, i) => ({ pos: +r.pos || i + 1, title: String(r.title || ''), url: String(r.url), kind: kindOf(r), ...parts(r.url) }));
  const exact = list.find(r => r.host === me.host && r.path === me.path), other = list.find(r => r.host === me.host && r.path !== me.path);
  const one = list.filter(r => r.pos <= 10), tools = one.filter(r => r.kind === 'tool').length, articles = one.filter(r => r.kind === 'article').length;
  return { pos: exact ? exact.pos : null, other: other ? { pos: other.pos, url: other.url } : null, checked: list.length ? Math.max(...list.map(r => r.pos)) : 0, tools, articles, one: one.length, top: one.slice(0, 5), page1: one };
}
export function rankAdvice(k) {
  const a = [];
  if (k.pos === null) a.push({ fix: 'Check that Google has indexed the page.', why: 'Use URL Inspection in Google Search Console. A page that isn’t indexed can’t rank, whatever its layout.' });
  if (k.other) a.push({ fix: 'Decide which of your pages should rank for this search.', why: `Google shows ${k.other.url} at ${k.other.pos}. Link from it to the tool, or merge the two.` });
  if (k.one >= 5 && k.articles > k.tools) a.push({ fix: 'Check the search phrase before you rebuild.', why: `${k.articles} of the ${k.one} results on page one are articles and ${k.tools} ${k.tools === 1 ? 'is a tool' : 'are tools'}. Try a phrase where tools rank, or add a short guide under your tool.` });
  if (k.pos !== null && k.pos <= 3) a.push({ fix: 'Protect what works.', why: 'You’re already near the top. Change one thing at a time and watch your position.' });
  else if (k.pos !== null && k.pos <= 10) a.push({ fix: 'Make your title win the click.', why: 'You’re on page one. Say what the tool does and that the answer is instant, if it is.' });
  else if (k.pos !== null) a.push({ fix: 'Fix the layout, then link to the tool.', why: 'You’re past page one. Add links from your related articles once the page works well.' });
  return a;
}
