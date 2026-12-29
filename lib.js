// Logica pura, senza rete né DOM. Script classico (non modulo) così index.html si apre anche con un doppio clic.

// Chiave = id del tipo di prop ESPN; stats = colonne del game log da sommare.
const THREES = 'threePointFieldGoalsMade-threePointFieldGoalsAttempted';
const MARKETS = {
  1: { label: 'Punti', stats: ['points'] },
  3: { label: 'Rimbalzi', stats: ['totalRebounds'] },
  2: { label: 'Assist', stats: ['assists'] },
  4: { label: 'Triple', stats: [THREES] },
  5: { label: 'Recuperi', stats: ['steals'] },
  6: { label: 'Stoppate', stats: ['blocks'] },
  90: { label: 'P+R+A', stats: ['points', 'totalRebounds', 'assists'] },
  88: { label: 'P+R', stats: ['points', 'totalRebounds'] },
  87: { label: 'P+A', stats: ['points', 'assists'] },
  89: { label: 'R+A', stats: ['totalRebounds', 'assists'] },
};

function decimalOdds(american) {
  const n = /^even$/i.test(american) ? 100 : Number(american);
  return n > 0 ? 1 + n / 100 : 1 + 100 / -n;
}

// ESPN elenca due quote per linea senza etichetta: la prima è l'Over (coincide con il mercato "N+").
// Con una sola quota non si può sapere quale lato sia, quindi la linea viene scartata.
function parseOvers(items) {
  const groups = new Map();
  for (const it of items) {
    const athleteId = it.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1];
    const line = it.current?.target?.value;
    const american = it.odds?.american?.value;
    if (!athleteId || !MARKETS[it.type?.id] || line == null || !american) continue;
    const key = `${athleteId}|${it.type.id}|${line}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ athleteId, market: it.type.id, line, odds: decimalOdds(american) });
  }
  return [...groups.values()].filter(g => g.length === 2 && Number.isFinite(g[0].odds)).map(g => g[0]);
}

// Partite della stagione, dalla più recente; esclude preseason e All-Star.
function parseGamelog(json) {
  const games = [];
  for (const season of json.seasonTypes ?? []) {
    if (/preseason/i.test(season.displayName)) continue;
    for (const { eventId, stats } of (season.categories ?? []).flatMap(c => c.events ?? [])) {
      const ev = json.events?.[eventId];
      if (!ev || ev.team?.isAllStar) continue;
      games.push({
        date: ev.gameDate,
        opp: ev.opponent.abbreviation,
        oppId: ev.opponent.id,
        home: ev.atVs !== '@',
        // "3-7" (segnati-tentati) diventa 3
        stats: Object.fromEntries(json.names.map((n, i) => [n, parseInt(stats[i], 10) || 0])),
      });
    }
  }
  return games.sort((a, b) => new Date(b.date) - new Date(a.date));
}

const statValue = (game, market) => MARKETS[market].stats.reduce((sum, s) => sum + game.stats[s], 0);

// Quota di partite sopra la linea; i pareggi esatti (push) non contano. null se non ci sono partite.
function hitRate(games, market, line) {
  const played = games.map(g => statValue(g, market)).filter(v => v !== line);
  return played.length ? played.filter(v => v > line).length / played.length : null;
}

const average = (games, market) =>
  games.length ? games.reduce((sum, g) => sum + statValue(g, market), 0) / games.length : null;

const MIN_GAMES = 10; // sotto questa soglia il margine sarebbe solo rumore

function summarize({ market, line, odds }, games) {
  const season = hitRate(games, market, line);
  const breakEven = 1 / odds;
  return {
    avg10: average(games.slice(0, 10), market),
    l5: hitRate(games.slice(0, 5), market, line),
    l10: hitRate(games.slice(0, 10), market, line),
    l20: hitRate(games.slice(0, 20), market, line),
    season,
    breakEven,
    margin: games.length >= MIN_GAMES && season != null ? season - breakEven : null,
  };
}

// Quando questa prop va Over, quanto spesso ci vanno le altre dello stesso giocatore?
function correlations(prop, others, games) {
  const overGames = games.filter(g => statValue(g, prop.market) > prop.line);
  return others
    .filter(o => o.market !== prop.market)
    .map(o => ({
      market: o.market,
      line: o.line,
      n: overGames.length,
      when: hitRate(overGames, o.market, o.line),
      base: hitRate(games, o.market, o.line),
    }));
}

// { teamId: { rank, avg } }, rank 1 = concede meno punti
function defenseRanks(standings) {
  return Object.fromEntries(
    standings.children
      .flatMap(c => c.standings.entries)
      .map(e => ({ id: e.team.id, avg: e.stats.find(s => s.name === 'avgPointsAgainst')?.value }))
      .filter(t => t.avg != null)
      .sort((a, b) => a.avg - b.avg)
      .map((t, i) => [t.id, { rank: i + 1, avg: t.avg }]),
  );
}

if (typeof module !== 'undefined') {
  module.exports = { decimalOdds, parseOvers, parseGamelog, statValue, hitRate, summarize, correlations, defenseRanks };
}
