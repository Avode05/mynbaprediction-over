// Dati condivisi dai siti: quote e partite ESPN, conservate nel browser. La grafica risponde a ui.progress, ui.ready e ui.lines.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = (v, d = 1) => v == null ? '–' : v.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = v => v == null ? '–' : `${Math.round(v * 100)}%`;
const signed = (v, d = 0) => v == null ? '–' : `${v > 0 ? '+' : ''}${num(v, d)}`;
const when = (d, opts) => new Date(d).toLocaleString('it-IT', opts);
const photo = (id, w) => `https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${esc(id)}.png&w=${w}&h=${Math.round(w * .73)}`;

const NBA = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events';

let history = {}, defense = null, games = new Map(), rows = [], events = [], problems = [];
let cloudAdvice = null; // consigli e risultati salvati nel cloud (data/advice.json)
let ready = false, missing = [], seasonYear = 0, recent = [];

// ---------- dati salvati in questo browser ----------
const store = { favs: [], picks: [], presets: {}, ...JSON.parse(localStorage.getItem('sopralinea') ?? '{}') };
const persist = () => localStorage.setItem('sopralinea', JSON.stringify(store));

const db = new Promise((resolve, reject) => {
  const req = indexedDB.open('sopralinea', 2);
  req.onupgradeneeded = e => {
    if (e.oldVersion < 1) { req.result.createObjectStore('games', { keyPath: 'id' }); req.result.createObjectStore('days'); }
    req.result.createObjectStore('lines', { keyPath: 'id' });
  };
  req.onblocked = () => { ui.progress('Chiudi le altre schede di Sopralinea per continuare'); };
  req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); resolve(req.result); };
  req.onerror = () => reject(req.error);
});
const dbRun = async (name, mode, fn) => {
  const tx = (await db).transaction(name, mode), req = fn(tx.objectStore(name));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
};

// ---------- rete ----------
async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return res.json();
}
async function pool(items, worker, size = 6) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await worker(queue.shift()); }));
}
// Il calendario NBA segue l'ora di New York.
function etDay(offset) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  return new Date(Date.parse(today) + offset * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
}
const board = day => getJson(`${NBA}/scoreboard?dates=${day}`);

const progress = (text, done, total) => ui.progress(text, total ? done / total : null);

// Partite già pronte sul sito (cartella data/, aggiornata da GitHub Actions). Si scaricano solo i mesi con partite che qui mancano.
async function syncCloud() {
  const res = await fetch('data/index.json', { cache: 'no-cache' });
  if (!res.ok) return null;
  const index = await res.json(), have = new Set((await dbRun('games', 'readonly', s => s.getAll())).filter(g => g.lines[0]?.shots).map(g => g.id));
  const months = Object.keys(index.months).filter(m => index.months[m].some(id => !have.has(id)));
  let n = 0;
  await pool(months, async month => {
    const { games, lines } = await getJson(`data/${month}.json?n=${index.months[month].length}`);
    await dbRun('games', 'readwrite', s => games.map(g => s.put(g)).at(-1));
    await dbRun('lines', 'readwrite', s => lines.map(l => s.put(l)).at(-1));
    progress('Carico le partite', ++n, months.length);
  }, 3);
  if (index.days.length) await dbRun('days', 'readwrite', s => index.days.map(d => s.put(1, d)).at(-1));
  return index;
}

// Scarica una sola volta ogni partita finita della stagione; poi solo le nuove.
async function syncSeason() {
  const cloud = await syncCloud().catch(() => null);
  let league;
  try { league = (await getJson(`${NBA}/scoreboard`)).leagues[0]; }
  catch (err) {
    // ESPN non risponde: si usano le partite già salvate.
    const last = (await dbRun('games', 'readonly', s => s.getAll())).map(g => g.date).sort().at(-1);
    if (!last) throw err;
    const year = new Date(last).getFullYear() + (new Date(last).getMonth() > 6);
    league = { calendar: [], season: cloud?.season ?? { year, startDate: `${year - 1}-10-01` } };
  }
  const today = etDay(0);
  const days = league.calendar.map(d => d.slice(0, 10).replaceAll('-', '')).filter(d => d <= today);
  const doneDays = new Set(await dbRun('days', 'readonly', s => s.getAllKeys()));
  // Le partite salvate prima della mappa di tiro non hanno la posizione dei tiri: si riscaricano una volta.
  const saved = await dbRun('games', 'readonly', s => s.getAll());
  const have = new Set(saved.map(g => g.id));
  const todo = !league.calendar.length ? [] : saved.filter(g => g.hasPlays && g.lines.length && !g.lines[0].shots && new Date(g.date) >= new Date(league.season.startDate)).map(g => ({ id: g.id }));
  let failed = 0, n = 0;
  const openDays = days.filter(d => !doneDays.has(d));
  await pool(openDays, async day => {
    try {
      const events = (await board(day)).events.filter(e => e.season.type !== 1);
      todo.push(...events.filter(e => e.status.type.completed && !have.has(e.id)).map(e => ({ id: e.id, day })));
      if (events.every(e => e.status.type.state === 'post')) doneDays.add(day);
    } catch { failed++; }
    progress('Leggo il calendario', ++n, openDays.length);
  });
  n = 0;
  await pool(todo, async ({ id, day }) => {
    try {
      const game = parseGame(await getJson(`${NBA}/summary?event=${id}`));
      if (!game.lines.length) throw new Error('tabellino vuoto');
      await dbRun('games', 'readwrite', s => s.put(game));
    } catch { failed++; doneDays.delete(day); }
    progress(`Scarico le partite, ${++n} di ${todo.length}`, n, todo.length);
  });
  for (const day of openDays) if (doneDays.has(day)) await dbRun('days', 'readwrite', s => s.put(1, day));
  const start = new Date(league.season.startDate);
  const all = (await dbRun('games', 'readonly', s => s.getAll())).filter(g => new Date(g.date) >= start);
  games = new Map(all.map(g => [g.id, g]));
  recent = all.sort((a, b) => (a.date < b.date ? 1 : -1));
  seasonYear = league.season.year;
  history = buildHistory(all);
  defense = buildDefense(all);
  return failed;
}

// Linee con cui si sono chiuse le partite già giocate. In sottofondo: la pagina è già usabile.
async function syncLines() {
  const have = new Set(await dbRun('lines', 'readonly', s => s.getAllKeys()));
  const todo = recent.filter(g => !have.has(g.id));
  await pool(todo, async ({ id }) => {
    try {
      const [quotes, odds] = await Promise.all([getQuotes(id), getGameOdds(id)]);
      await dbRun('lines', 'readwrite', s => s.put(closingLines(id, quotes, odds)));
    } catch (err) {
      // 404 = mai pubblicate: si segna, per non richiederle ogni volta.
      if (err.status === 404) await dbRun('lines', 'readwrite', s => s.put(closingLines(id, {}, null)));
    }
  }, 4);
  attachLines(history, new Map((await dbRun('lines', 'readonly', s => s.getAll())).map(l => [l.id, l])));
  ui.lines();
}

const getGameOdds = async id => (await getJson(`${CORE}/${id}/competitions/${id}/odds`)).items.find(o => o.provider?.id === '100') ?? null;

// Difese come erano prima di una certa partita, sulle ultime N; senza finestra vale l'intera stagione.
const defenseCache = new Map();
function defenseAt(date, window) {
  if (!window) return defense;
  const key = `${date}|${window}`;
  if (!defenseCache.has(key)) defenseCache.set(key, buildDefense(recent.filter(g => g.date < date), window));
  return defenseCache.get(key);
}

async function getQuotes(id) {
  const items = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const json = await getJson(`${CORE}/${id}/competitions/${id}/odds/100/propBets?limit=1000&page=${page}`);
    items.push(...json.items);
    pages = json.pageCount;
  }
  return parseQuotes(items);
}

const histFor = (id, market) => (history[id] ?? []).filter(l => !PRO_MARKETS[market].plays || l.hasPlays);

function makeRow(player, event, market, quote, today) {
  const hist = histFor(player.id, market), values = hist.map(PRO_MARKETS[market].value);
  const { line, odds } = quote;
  const vs = hist.filter(l => l.oppId === player.opp.id), season = overRate(hist, market, line);
  const m = matchup(defense, player.pos, market, player.opp.id), proj = project(hist, market, defense, player.pos, player.opp.id);
  return {
    ...quote, key: `${player.id}|${market}`, player, market, gameId: event.id, start: event.date, hist, values, m, proj,
    name: player.name, l5: overRate(hist.slice(0, 5), market, line), l10: overRate(hist.slice(0, 10), market, line),
    l15: overRate(hist.slice(0, 15), market, line), l20: overRate(hist.slice(0, 20), market, line), l30: overRate(hist.slice(0, 30), market, line), season, h2h: overRate(vs, market, line), h2hN: vs.length,
    ctx: { market, pos: player.pos, zone: player.zone, oppId: player.opp.id }, today,
    grade: m?.score ?? null, projection: proj?.value ?? null,
    margin: odds && hist.length >= 10 && season != null ? season - 1 / odds : null,
  };
}

async function loadGame(event) {
  const teams = event.competitions[0].competitors;
  const [quotes, odds, ...rosters] = await Promise.all([getQuotes(event.id), getGameOdds(event.id).catch(() => null), ...teams.map(t => getJson(`${NBA}/teams/${t.team.id}/roster`))]);
  let skipped = 0;
  const players = new Map();
  const today = p => ({ total: odds?.overUnder ?? null, spread: odds?.spread == null ? null : p.home ? odds.spread : -odds.spread });
  const lists = rosters.map((r, i) => r.athletes.map(a => ({
    id: a.id, name: a.displayName, pos: posGroup(a.position?.abbreviation ?? 'G'), injury: a.injuries?.[0]?.status ?? '',
    team: teams[i].team.abbreviation, color: `#${teams[i].team.color ?? '444444'}`, logo: teams[i].team.logo, opp: teams[1 - i].team, home: teams[i].homeAway === 'home',
  })));
  lists.forEach(list => list.forEach(p => players.set(p.id, { ...p, zone: dominantZone(history[p.id] ?? []), mates: list.filter(m => m.id !== p.id) })));
  for (const [id, byMarket] of Object.entries(quotes)) {
    const player = players.get(id);
    if (!player) { skipped++; continue; }
    const lastGame = history[id]?.[0];
    if (lastGame && restDays(lastGame.date, event.date) === 0) lastGame.b2b1 = true;
    for (const market of Object.keys(PRO_MARKETS)) {
      if (byMarket[market]) rows.push(makeRow(player, event, market, byMarket[market], today(player)));
      else if (PRO_MARKETS[market].quoted === false) {
        const avg = mean(histFor(id, market).slice(0, 10).map(PRO_MARKETS[market].value));
        if (avg != null) rows.push(makeRow(player, event, market, { line: Math.floor(avg) + 0.5, odds: null, alts: [] }, today(player)));
      }
    }
  }
  return skipped;
}

async function load() {
  const saved = fetch('data/advice.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  try {
    const failed = await syncSeason();
    if (failed) problems.push(`Partite o giorni non scaricati: ${failed}. Ricarica la pagina per riprovare.`);
    events = (await Promise.all([board(etDay(0)), board(etDay(1))])).flatMap(b => b.events).filter(e => e.status.type.state === 'pre');
    let n = 0;
    await pool(events, async e => {
      try { await loadGame(e); }
      catch (err) { if (err.status === 404) missing.push(e.shortName); else problems.push(`${e.shortName} non caricata (${err.message}).`); }
      progress(`Carico le quote di oggi`, ++n, events.length);
    }, 3);
  } catch (err) {
    problems.push(`Non riesco a caricare i dati (${err.message}). Controlla la connessione e ricarica la pagina.`);
  }
  cloudAdvice = await saved;
  ready = true;
  ui.ready();
  if (games.size) syncLines().catch(() => {}); // facoltative: senza, manca solo il filtro sulla linea di chiusura
}
