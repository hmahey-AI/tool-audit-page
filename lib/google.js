// Google results from DataForSEO. Docs: https://docs.dataforseo.com/v3/serp/google/organic/overview/
export async function googleResults(query, { country = 'United States', language = 'en', depth = 20 } = {}) {
  const { DATAFORSEO_LOGIN: login, DATAFORSEO_PASSWORD: password } = process.env;
  if (!login || !password) return null;
  const base = process.env.DATAFORSEO_URL || 'https://api.dataforseo.com';
  const res = await fetch(base + '/v3/serp/google/organic/live/advanced', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${login}:${password}`).toString('base64'), 'Content-Type': 'application/json' },
    body: JSON.stringify([{ keyword: query, location_name: country, language_code: language, device: 'desktop', depth }]),
    signal: AbortSignal.timeout(60000)
  });
  if (!res.ok) throw new Error(`DataForSEO answered ${res.status}. Check your login, password and balance.`);
  const task = (await res.json()).tasks?.[0];
  if (!task?.result) throw new Error('DataForSEO: ' + (task?.status_message || 'no result'));
  return (task.result[0].items || []).filter(i => i.type === 'organic').map(i => ({ pos: i.rank_group, title: i.title, url: i.url }));
}
