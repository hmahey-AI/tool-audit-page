// Runs inside the page you audit. Works on any tool page. Measures layout only.
export function measureToolPage(width, height) {
  // Reads layout only. Does not read what you typed, and sends nothing.
  const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const box = e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  const shown = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 8 && r.height > 8 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05; };
  const chrome = e => !!e.closest('nav,footer,[role=navigation],[role=search],[role=dialog],dialog,[id*=cookie],[class*=cookie],[id*=consent],[class*=consent]');
  const label = e => clean((e.labels && e.labels[0] && e.labels[0].innerText) || e.getAttribute('aria-label') || e.placeholder || e.name || e.id, 80);
  const all = q => Array.from(document.querySelectorAll(q));
  const skip = ['hidden', 'submit', 'button', 'reset', 'image'];
  const fields = all('input,textarea,select,[contenteditable=true]')
    .filter(e => !chrome(e) && !skip.includes(e.type) && !(e.type === 'search' && e.closest('header')) && (shown(e) || (e.type === 'file' && e.parentElement && shown(e.parentElement))))
    .slice(0, 40).map(e => { const b = shown(e) ? box(e) : box(e.parentElement);
      return { kind: e.type || e.tagName.toLowerCase(), label: label(e), name: clean(e.name || e.id, 40), required: !!e.required, form: Math.max(-1, Array.from(document.forms).indexOf(e.form)), top: b.top, w: b.w, h: b.h }; });
  const buttons = all('button,input[type=submit],a[role=button],a[class*=btn],a[class*=button]')
    .filter(e => !chrome(e) && !e.closest('header') && shown(e)).slice(0, 30)
    .map(e => Object.assign({ text: clean(e.innerText || e.value, 60), link: e.tagName === 'A' }, box(e))).filter(b => b.text);
  const heads = all('h1,h2,h3,h4').filter(e => shown(e) && !chrome(e)).slice(0, 50).map(e => ({ level: +e.tagName[1], text: clean(e.innerText, 120), top: box(e).top }));
  const text = clean(document.body.innerText, 60000);
  const raw = all('p,span,h1,h2,h3,h4,li,div,label').filter(e => !e.children.length).map(e => clean(e.textContent, 300)).filter(Boolean).join('. ');
  const leaf = all('main *,body *').filter(e => !e.children.length && shown(e) && !chrome(e)).map(e => clean(e.innerText, 60)).filter(Boolean);
  const status = leaf.map(t => t.replace(/[^\p{L}\p{N} -]/gu, '').trim()).filter(t => /^((very|extremely|strong|strongly|mildly) )*(good|great|excellent|ok|okay|pass(ed)?|fail(ed)?|poor|bad|average|fair|at[- ]risk|warning|problematic|healthy|unhealthy|valid|invalid|found|not found|missing|high|medium|low|strong|weak|normal|safe|unsafe|secure|bullish|bearish|neutral|overbought|oversold|buy|sell|hold|underweight|overweight|easy|hard|difficult|active|inactive)$/i.test(t)).length;
  const metrics = leaf.filter(t => /^[~<>+-]?[$€£₹]?\d[\d,.]*\s?(%|ms|s|kb|mb|\/\s?\d+)?$/i.test(t) && /[%/]|\d{2}/.test(t)).length;
  const meta = n => clean((document.querySelector(`meta[name="${n}"]`) || {}).content, 120);
  const out = {
    v: 2, url: location.href.split('#')[0].split('?')[0], title: clean(document.title, 160),
    vw: width || innerWidth, vh: height || innerHeight, words: text.split(' ').length, fields, buttons, heads,
    frames: all('iframe').filter(e => shown(e) && !chrome(e)).map(e => Object.assign({ src: clean(e.src.split('?')[0], 100) }, box(e))).slice(0, 8),
    results: all('output,[aria-live],[role=status],[id*=result],[class*=result]').filter(e => !chrome(e)).length,
    status, metrics, tables: all('table').filter(shown).length, lists: all('ol').filter(e => shown(e) && !chrome(e)).length,
    faq: all('details').length || heads.filter(h => /\?$/.test(h.text)).length, faqHead: heads.some(h => /faq|frequently asked/i.test(h.text)),
    schema: all('script[type="application/ld+json"]').flatMap(s => (s.textContent.match(/"@type"\s*:\s*"[^"]+"/g) || []).map(t => t.split('"')[3])).filter((t, i, a) => a.indexOf(t) === i).slice(0, 20),
    waits: (raw.match(/[^.!?]{0,70}(verify your email|check your inbox|emailed to you|sent to your (email|inbox)|send (you )?(the|your) (report|results)|report is being prepared|verification email)[^.!?]{0,60}/ig) || []).slice(0, 4).map(s => clean(s, 170)),
    robots: meta('robots'), canonical: clean((document.querySelector('link[rel=canonical]') || {}).href, 300)
  };
  // A checksum, so the audit can tell if these facts were copied wrongly.
  const flat = x => Array.isArray(x) ? '[' + x.map(flat) + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => k + ':' + flat(x[k])) + '}' : String(x);
  let n = 7; for (const c of flat(out)) n = (n * 31 + c.codePointAt(0)) % 1000000007;
  out.sum = n;
  return out;
}
