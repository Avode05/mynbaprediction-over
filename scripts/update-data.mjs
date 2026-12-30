// Scarica le partite NBA nuove da ESPN e le salva in data/, un file per mese; poi calcola i consigli del giorno e ne segna i risultati. Lo lancia GitHub Actions; a mano: node scripts/update-data.mjs
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
const { parseGame, parseQuotes, closingLines, adviceLock, mergeAdvice, gradePick } = createRequire(import.meta.url)('../pro-lib.js');
const DIR = new URL('../data/', import.meta.url), NBA = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba', CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events';

async function getJson(url) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (res.ok) return await res.json();
      throw Object.assign(new Error(`HTTP ${res.status} ${url}`), { status: res.status });
    } catch (err) {
      if (err.status === 404 || i === 3) throw err;
      await new Promise(r => setTimeout(r, 2000 * 2 ** i));
    }
  }
}
async function pool(items, worker, size = 5) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await worker(queue.shift()); }));
}
const read = async (name, empty) => { try { return JSON.parse(await readFile(new URL(name, DIR), 'utf8')); } catch (err) { if (err.code === 'ENOENT') return empty; throw err; } };
async function closing(id) {
  try {
    const items = [];
    for (let page = 1, pages = 1; page <= pages; page++) {
      const json = await getJson(`${CORE}/${id}/competitions/${id}/odds/100/propBets?limit=1000&page=${page}`);
      items.push(...json.items); pages = json.pageCount;
    }
    const odds = (await getJson(`${CORE}/${id}/competitions/${id}/odds`)).items.find(o => o.provider?.id === '100') ?? null;
    return closingLines(id, parseQuotes(items), odds);
  } catch (err) { if (err.status === 404) return closingLines(id, {}, null); throw err; }
}

await mkdir(DIR, { recursive: true });
const league = (await getJson(`${NBA}/scoreboard`)).leagues[0], season = { year: league.season.year, startDate: league.season.startDate };
let index = await read('index.json', null);
if (index?.season.year !== season.year) { // stagione nuova: si riparte
  for (const f of await readdir(DIR)) if (f.endsWith('.json') && f !== 'advice.json') await unlink(new URL(f, DIR));
  index = { season, days: [], months: {} };
}
index.season = season;
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replaceAll('-', '');
const done = new Set(index.days), have = new Set(Object.values(index.months).flat()), todo = [];
let failed = 0;
await pool(league.calendar.map(d => d.slice(0, 10).replaceAll('-', '')).filter(d => d <= today && !done.has(d)), async day => {
  try {
    const events = (await getJson(`${NBA}/scoreboard?dates=${day}`)).events.filter(e => e.season.type !== 1);
    todo.push(...events.filter(e => e.status.type.completed && !have.has(e.id)).map(e => ({ id: e.id, day })));
    if (events.every(e => e.status.type.state === 'post')) done.add(day);
  } catch (err) { failed++; console.warn(err.message); }
});
const added = {};
await pool(todo, async ({ id, day }) => {
  try {
    const game = parseGame(await getJson(`${NBA}/summary?event=${id}`));
    if (!game.lines.length) throw new Error(`tabellino vuoto: ${id}`);
    const lines = await closing(id), file = (added[day.slice(0, 6)] ??= { games: [], lines: [] });
    file.lines.push(lines); file.games.push(game);
  } catch (err) { failed++; done.delete(day); console.warn(err.message); }
});
for (const [month, { games, lines }] of Object.entries(added)) {
  const old = await read(`${month}.json`, { games: [], lines: [] }), file = { games: [...old.games, ...games], lines: [...old.lines, ...lines] };
  await writeFile(new URL(`${month}.json`, DIR), JSON.stringify(file));
  index.months[month] = file.games.map(g => g.id);
}
index.days = [...done].sort();
await writeFile(new URL('index.json', DIR), JSON.stringify(index));
console.log(`Partite nuove: ${Object.values(added).reduce((t, a) => t + a.games.length, 0)}. Totale: ${Object.values(index.months).flat().length}. Non riuscite: ${failed}.`);
if (failed && !Object.keys(index.months).length) process.exit(1);

// ---------- consigli ----------
// Stesso codice dell'app (data.js), eseguito qui: consigli e schede usano gli stessi calcoli.
const app = vm.createContext({ console, localStorage: { getItem: () => null }, indexedDB: { open: () => ({}) }, document: {}, ui: {} });
for (const f of ['lib.js', 'pro-lib.js', 'data.js']) vm.runInContext(await readFile(new URL(`../${f}`, import.meta.url), 'utf8'), app, { filename: f });
app.getJson = getJson;
app.saved = (await Promise.all(Object.keys(index.months).map(m => read(`${m}.json`, { games: [] })))).flatMap(f => f.games);
vm.runInContext('recent = saved.sort((a, b) => (a.date < b.date ? 1 : -1)); history = buildHistory(saved); defense = buildDefense(saved);', app);

let advice = await read('advice.json', []);
const round = v => Math.round(v * 1000) / 1000;
for (const offset of [0, 1]) {
  const compact = app.etDay(offset), day = compact.replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
  try {
    const events = (await getJson(`${NBA}/scoreboard?dates=${compact}`)).events.filter(e => e.season.type !== 1 && !/POSTPONED|CANCELED/.test(e.status.type.name));
    const first = Math.min(...events.map(e => +new Date(e.date)));
    if (!events.length || Date.now() >= first) continue;
    vm.runInContext('rows = []', app);
    await pool(events, async e => { try { await app.loadGame(e); } catch (err) { if (err.status !== 404) throw err; } }, 3); // 404 = quote non ancora uscite
    if (!vm.runInContext('rows.length', app)) continue;
    const picks = vm.runInContext('aiAdvice(rows)', app).map(({ row: r, model, pr, hits, streak, mAvg, b2b }) => ({ playerId: r.player.id, name: r.name, gameId: r.gameId, market: r.market, line: r.line, odds: round(r.odds), pr: round(pr), model: round(model), hits, streak, mAvg: round(mAvg), b2b }));
    advice = mergeAdvice(advice, { day, first, lock: adviceLock(day), updated: Date.now(), picks }, Date.now());
  } catch (err) { console.warn(`Consigli del ${day} non aggiornati: ${err.message}`); }
}
const byId = new Map(app.saved.map(g => [g.id, g]));
for (const p of advice.flatMap(d => d.picks)) if (!p.result && byId.has(p.gameId)) Object.assign(p, gradePick(p, byId.get(p.gameId)));
await writeFile(new URL('advice.json', DIR), JSON.stringify(advice));
console.log(`Consigli: ${advice.map(d => `${d.day} ${d.picks.length}`).slice(0, 3).join(', ') || 'nessuno'}.`);
