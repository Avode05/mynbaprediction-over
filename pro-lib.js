// Logica pura della versione Pro (niente rete né DOM). Usa decimalOdds da lib.js.
if (typeof module !== 'undefined') globalThis.decimalOdds = require('./lib.js').decimalOdds;

const sum = (...keys) => l => keys.reduce((t, k) => t + l[k], 0);
const tens = l => [l.pts, l.reb, l.ast, l.stl, l.blk].filter(v => v >= 10).length;

// quoted: false = nessun bookmaker nei dati ESPN, la linea la propone l'app.
const PRO_MARKETS = {
  pts: { label: 'Punti', value: sum('pts'), parts: 'pts' },
  reb: { label: 'Rimbalzi', value: sum('reb'), parts: 'reb' },
  ast: { label: 'Assist', value: sum('ast'), parts: 'ast' },
  tpm: { label: 'Triple', value: sum('tpm'), parts: 'tpm' },
  pra: { label: 'P+R+A', value: sum('pts', 'reb', 'ast'), parts: 'pts reb ast' },
  pr: { label: 'P+R', value: sum('pts', 'reb'), parts: 'pts reb' },
  pa: { label: 'P+A', value: sum('pts', 'ast'), parts: 'pts ast' },
  ra: { label: 'R+A', value: sum('reb', 'ast'), parts: 'reb ast' },
  q1p: { label: '1Q Punti', value: sum('q1p'), plays: true, parts: 'pts' },
  q1r: { label: '1Q Rimbalzi', value: sum('q1r'), plays: true, parts: 'reb' },
  q1a: { label: '1Q Assist', value: sum('q1a'), plays: true, parts: 'ast' },
  stl: { label: 'Recuperi', value: sum('stl'), parts: '', sheet: false },
  blk: { label: 'Stoppate', value: sum('blk'), parts: '', sheet: false },
  stocks: { label: 'Rec+Stop', value: sum('stl', 'blk'), parts: '', sheet: false },
  dd: { label: 'Doppia doppia', value: l => +(tens(l) >= 2), yesNo: true, parts: 'pts reb ast', sheet: false },
  td: { label: 'Tripla doppia', value: l => +(tens(l) >= 3), yesNo: true, parts: 'pts reb ast', sheet: false },
  ftm: { label: 'Liberi segnati', value: sum('ftm'), quoted: false, parts: 'fta' },
  fta: { label: 'Liberi tentati', value: sum('fta'), quoted: false, parts: 'fta' },
  fgm: { label: 'Tiri segnati', value: sum('fgm'), quoted: false, parts: 'pts' },
  fga: { label: 'Tiri tentati', value: sum('fga'), quoted: false, parts: 'pts' },
  tpa: { label: 'Triple tentate', value: sum('tpa'), quoted: false, parts: 'tpm' },
  h1p: { label: '1° tempo Punti', value: sum('h1p'), quoted: false, plays: true, parts: 'pts', sheet: false },
  to: { label: 'Palle perse', value: sum('to'), quoted: false, parts: '', sheet: false },
  pf: { label: 'Falli', value: sum('pf'), quoted: false, parts: '', sheet: false },
};

const TWO_WAY = { 1: 'pts', 2: 'ast', 3: 'reb', 4: 'tpm', 5: 'stl', 6: 'blk', 87: 'pa', 88: 'pr', 89: 'ra', 90: 'pra', 91: 'stocks' };
const MILESTONE = { 218: 'pts', 219: 'ast', 220: 'reb', 221: 'tpm', 222: 'stl', 223: 'blk', 224: 'q1a', 225: 'pra', 226: 'pa', 227: 'pr', 228: 'q1p', 229: 'q1r', 327: 'ra', 336: 'stocks' };
const YES = { 92: 'dd', 93: 'td' };

// { atleta: { mercato: { line, odds, openLine, openOdds, alts: [{ line, odds }] } } }
function parseQuotes(items) {
  const main = {}, alts = {};
  for (const it of items) {
    const id = it.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1];
    const american = it.odds?.american;
    const target = it.current?.target?.value;
    const type = it.type?.id;
    if (!id || !american?.value) continue;
    const odds = decimalOdds(american.value);
    if (!Number.isFinite(odds)) continue;
    const openOdds = american.open ? decimalOdds(american.open) : null;
    if (TWO_WAY[type] && target != null) {
      const key = `${id}|${TWO_WAY[type]}`;
      // La prima delle due quote per linea è l'Over (vedi parseOvers in lib.js).
      (main[key] ??= []).push({ line: target, odds, openLine: it.open?.target?.value ?? null, openOdds });
    } else if (MILESTONE[type] && target != null) {
      // "20+" è lo stesso evento di Over 19,5
      (alts[`${id}|${MILESTONE[type]}`] ??= new Map()).set(target - 0.5, { line: target - 0.5, odds, openLine: null, openOdds });
    } else if (YES[type]) {
      (alts[`${id}|${YES[type]}`] ??= new Map()).set(0.5, { line: 0.5, odds, openLine: null, openOdds });
    }
  }
  const out = {};
  for (const key of new Set([...Object.keys(main), ...Object.keys(alts)])) {
    const [id, market] = key.split('|');
    const ladder = [...(alts[key]?.values() ?? [])].sort((a, b) => a.line - b.line);
    const two = main[key]?.length >= 2 && main[key][0].line === main[key][1].line ? main[key][0] : null;
    // Senza linea principale si usa quella con probabilità più vicina al 50%.
    const best = two ?? ladder.reduce((b, q) => (!b || Math.abs(1 / q.odds - 0.5) < Math.abs(1 / b.odds - 0.5) ? q : b), null);
    if (best) (out[id] ??= {})[market] = { ...best, alts: ladder.map(({ line, odds }) => ({ line, odds })) };
  }
  return out;
}

const posGroup = p => (/C$/.test(p) ? 'C' : /F$/.test(p) ? 'F' : 'G');
const ZONES = ['Area ristretta', 'Pitturato', 'Media distanza', 'Angolo sinistro', 'Angolo destro', 'Tripla frontale'];

// shortcut: zone stimate dalle coordinate ESPN (canestro in 25,0; piedi), da sostituire se servono quelle ufficiali NBA
function shotZone({ x, y }, points) {
  if (points === 3) return y < 9 ? (x < 25 ? 3 : 4) : 5;
  if (Math.hypot(x - 25, y) <= 4) return 0;
  return Math.abs(x - 25) <= 8 && y <= 14 ? 1 : 2;
}

// Riduce il riepilogo ESPN (circa 500 KB) alle sole righe utili.
function parseGame(summary) {
  const comp = summary.header.competitions[0];
  const side = where => {
    const c = comp.competitors.find(t => t.homeAway === where);
    return { id: c.id, abbr: c.team.abbreviation, score: Number(c.score) };
  };
  const lines = new Map();
  for (const team of summary.boxscore.players ?? []) {
    const { names, athletes } = team.statistics[0];
    for (const a of athletes) {
      const stat = n => a.stats[names.indexOf(n)] ?? '0';
      const min = parseInt(stat('MIN'), 10) || 0;
      if (!min) continue;
      const pair = n => stat(n).split('-').map(Number);
      const [fgm, fga] = pair('FG'), [tpm, tpa] = pair('3PT'), [ftm, fta] = pair('FT');
      lines.set(a.athlete.id, {
        id: a.athlete.id, name: a.athlete.displayName, pos: posGroup(a.athlete.position?.abbreviation ?? 'G'), team: team.team.id, starter: a.starter, min,
        pts: +stat('PTS'), reb: +stat('REB'), ast: +stat('AST'), stl: +stat('STL'), blk: +stat('BLK'), to: +stat('TO'), pf: +stat('PF'), oreb: +stat('OREB'),
        fgm, fga, tpm, tpa, ftm, fta, q1p: 0, q1r: 0, q1a: 0, h1p: 0, zones: ZONES.map(() => [0, 0]), shots: [],
      });
    }
  }
  for (const play of summary.plays ?? []) {
    const [who, helper] = (play.participants ?? []).map(p => lines.get(p.athlete.id));
    const type = play.type?.text ?? '', quarter = play.period?.number;
    if (play.scoringPlay && who) {
      if (quarter === 1) who.q1p += play.scoreValue;
      if (quarter <= 2) who.h1p += play.scoreValue;
      if (quarter === 1 && helper && /assists\)/.test(play.text)) helper.q1a++;
    }
    if (quarter === 1 && who && /^(Offensive|Defensive) Rebound$/.test(type)) who.q1r++;
    if (play.shootingPlay && !/^Free Throw/.test(type) && play.coordinate && Math.abs(play.coordinate.x) < 100) {
      // Nelle stoppate il primo partecipante può essere lo stoppatore: conta chi tira.
      const shooter = / blocks /.test(play.text) ? [who, helper].find(p => p && play.text.includes(`blocks ${p.name}`)) : who;
      if (shooter) {
        const z = shooter.zones[shotZone(play.coordinate, play.pointsAttempted)];
        z[1]++;
        if (play.scoringPlay) z[0]++;
        shooter.shots.push([play.coordinate.x, play.coordinate.y, play.pointsAttempted === 3 ? 3 : 2, play.scoringPlay ? 1 : 0]);
      }
    }
  }
  return { id: summary.header.id, date: comp.date, home: side('home'), away: side('away'), hasPlays: !!summary.plays?.length, post: summary.header.season?.type === 3, lines: [...lines.values()] };
}

// Giorni pieni fra due partite: 0 = giorni consecutivi.
const restDays = (from, to) => Math.round((new Date(to) - new Date(from)) / 864e5) - 1;

// Storico per giocatore, dalla partita più recente, con il contesto che serve ai filtri.
function buildHistory(games) {
  const history = {}, last = {};
  for (const g of [...games].sort((a, b) => new Date(a.date) - new Date(b.date))) {
    const rest = {};
    for (const t of [g.home, g.away]) {
      rest[t.id] = last[t.id] ? restDays(last[t.id].date, g.date) : null;
      // La partita prima di un back-to-back si riconosce solo quando arriva la seconda.
      if (rest[t.id] === 0) for (const l of last[t.id].lines) l.b2b1 = true;
      last[t.id] = { date: g.date, lines: [] };
    }
    const teamIds = Object.groupBy(g.lines, l => l.team);
    for (const l of g.lines) {
      const home = l.team === g.home.id, opp = home ? g.away : g.home, own = home ? g.home : g.away;
      const team = teamIds[l.team], plays = p => p.fga + 0.44 * p.fta + p.to, total = f => team.reduce((t, p) => t + f(p), 0);
      const prev = history[l.id]?.[0];
      const line = {
        ...l, idle: prev ? restDays(prev.date, g.date) : null, total: own.score + opp.score, post: !!g.post,
        usg: 100 * plays(l) * (total(p => p.min) / 5) / (l.min * total(plays)), gameId: g.id, date: g.date, home, opp: opp.abbr, oppId: opp.id, rest: rest[l.team], hasPlays: g.hasPlays,
        margin: own.score - opp.score, mates: new Set(team.map(m => m.id)),
      };
      last[l.team].lines.push(line);
      (history[l.id] ??= []).unshift(line);
    }
  }
  return history;
}

const mean = a => (a.length ? a.reduce((t, v) => t + v, 0) / a.length : null);
const median = a => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
// 1 = valore più basso. A parità conta l'ordine di arrivo.
const rankMap = entries => Object.fromEntries(entries.filter(e => e[1] != null).sort((a, b) => a[1] - b[1]).map(([id], i) => [id, i + 1]));

// Cosa ha concesso ogni squadra in una partita. Si calcola una volta sola: serve per i ranking a ogni data.
const allowedCache = new WeakMap();
function allowed(g) {
  if (allowedCache.has(g)) return allowedCache.get(g);
  const poss = g.lines.reduce((t, l) => t + (l.fga + 0.44 * l.fta - l.oreb + l.to) / 2, 0); // stima standard, media delle due squadre
  const sides = [[g.home, g.away], [g.away, g.home]].map(([def, att]) => {
    const t = { id: def.id, poss, pts: att.score, tpa: 0, fta: 0, ast: 0, reb: 0, oreb: 0, dreb: 0, zones: ZONES.map(() => 0), pos: { G: {}, F: {}, C: {} } };
    for (const l of g.lines) {
      if (l.team !== att.id) continue;
      for (const k of ['tpa', 'fta', 'ast', 'reb', 'oreb']) t[k] += l[k];
      t.dreb += l.reb - l.oreb;
      for (const [m, { value }] of Object.entries(PRO_MARKETS)) t.pos[l.pos][m] = (t.pos[l.pos][m] ?? 0) + value(l);
      l.zones.forEach(([made], i) => { t.zones[i] += made * (i > 2 ? 3 : 2); });
    }
    t.paint = t.zones[0] + t.zones[1];
    return t;
  });
  allowedCache.set(g, sides);
  return sides;
}

// Posizioni di tutte le difese (1 = concede meno). Con last conta solo le ultime N di ogni squadra: games va dalla più recente.
function buildDefense(games, last = Infinity) {
  const teams = {};
  for (const g of games) for (const t of allowed(g)) {
    const list = (teams[t.id] ??= []);
    if (list.length < last) list.push(t);
  }
  const ids = Object.keys(teams);
  const per = f => ids.map(id => [id, mean(teams[id].map(f))]);
  const vsPos = {};
  for (const pos of ['G', 'F', 'C']) for (const m of Object.keys(PRO_MARKETS)) {
    const values = per(t => t.pos[pos][m] ?? 0);
    (vsPos[pos] ??= {})[m] = { rank: rankMap(values), avg: Object.fromEntries(values), league: mean(values.map(v => v[1])) };
  }
  const total = (id, k) => teams[id].reduce((s, t) => s + t[k], 0);
  return {
    count: ids.length, vsPos,
    zones: ZONES.map((_, i) => rankMap(per(t => t.zones[i]))),
    pace: rankMap(per(t => t.poss)),
    rating: rankMap(ids.map(id => [id, 100 * total(id, 'pts') / total(id, 'poss')])),
    ...Object.fromEntries(['paint', 'tpa', 'fta', 'ast', 'reb', 'oreb', 'dreb'].map(k => [k, rankMap(per(t => t[k]))])),
  };
}

// Zona da cui il giocatore ricava più punti su azione.
function dominantZone(hist) {
  const pts = ZONES.map((_, i) => hist.reduce((t, l) => t + l.zones[i][0] * (i > 2 ? 3 : 2), 0));
  const max = Math.max(0, ...pts);
  return max ? pts.indexOf(max) : null;
}

// Filtri numerici. get = valore di una partita; rank = posizione di una difesa (c: market, pos, zone; c.at(l) = difese da usare per quella partita).
const stat = (label, get) => ({ group: 'stats', label, get });
const split = (label, get) => ({ group: 'splits', label, get });
const opp = (label, rank) => ({ group: 'opp', label, rank, get: (l, c) => { const d = l.zones && c.at(l); return d ? rank(d, c, l.oppId) ?? null : null; } });
const METRICS = {
  rPos: opp('Difesa vs ruolo', (d, c, id) => d.vsPos[c.pos][c.market].rank[id]),
  rRating: opp('Efficienza difensiva', (d, c, id) => d.rating[id]),
  rPace: opp('Ritmo', (d, c, id) => d.pace[id]),
  rZone: opp('Difesa vs zona preferita', (d, c, id) => (c.zone == null ? null : d.zones[c.zone][id])),
  rPaint: opp('Punti in area concessi', (d, c, id) => d.paint[id]),
  rTpa: opp('Triple tentate concesse', (d, c, id) => d.tpa[id]),
  rFta: opp('Liberi tentati concessi', (d, c, id) => d.fta[id]),
  rAst: opp('Assist concessi', (d, c, id) => d.ast[id]),
  rReb: opp('Rimbalzi concessi', (d, c, id) => d.reb[id]),
  rOreb: opp('Rimbalzi offensivi concessi', (d, c, id) => d.oreb[id]),
  rDreb: opp('Rimbalzi difensivi concessi', (d, c, id) => d.dreb[id]),
  ...Object.fromEntries(ZONES.map((z, i) => [`rZ${i}`, opp(`Zona: ${z}`, (d, c, id) => d.zones[i][id])])),
  min: stat('Minuti', l => l.min),
  pts: stat('Punti', l => l.pts),
  ast: stat('Assist', l => l.ast),
  reb: stat('Rimbalzi', l => l.reb),
  usg: stat('Utilizzo %', l => l.usg ?? null),
  fgp: stat('Tiro %', l => (l.fga ? 100 * l.fgm / l.fga : null)),
  fga: stat('Tiri tentati', l => l.fga),
  tpa: stat('Triple tentate', l => l.tpa),
  tpm: stat('Triple segnate', l => l.tpm),
  fta: stat('Liberi tentati', l => l.fta),
  pf: stat('Falli', l => l.pf),
  margin: split('Scarto finale', l => l.margin),
  total: split('Punti totali partita', l => l.total),
  spread: split('Handicap di chiusura', l => l.spread ?? null),
  clTotal: split('Totale di chiusura', l => l.clTotal ?? null),
  clLine: split('Linea di chiusura giocatore', (l, c) => l.cl?.[c.market]?.line ?? null),
};

// Filtri più utili per mercato, oltre a quelli validi sempre.
function suggested(market) {
  const has = k => PRO_MARKETS[market].parts.includes(k);
  return [...new Set(['rPos', 'min', ...(has('pts') ? ['rZone', 'rPaint', 'rRating', 'usg', 'fga'] : []), ...(has('tpm') ? ['rTpa', 'rZ5', 'tpa'] : []),
    ...(has('ast') ? ['rAst', 'usg'] : []), ...(has('reb') ? ['rReb', 'rOreb', 'rDreb'] : []), ...(has('fta') ? ['rFta', 'fta'] : []), 'rPace', ...(PRO_MARKETS[market].quoted === false ? [] : ['clLine'])])];
}

// Estremi vuoti = nessun limite; un valore mancante non supera un limite.
const inRange = (v, [min, max]) => (min == null && max == null) || (v != null && (min == null || v >= min) && (max == null || v <= max));

// Quota principale di ogni giocatore, handicap e totale: ciò che resta di una partita già giocata.
function closingLines(id, quotes, odds) {
  const props = Object.fromEntries(Object.entries(quotes).map(([p, ms]) => [p, Object.fromEntries(Object.entries(ms).map(([m, q]) => [m, { line: q.line, odds: q.odds }]))]));
  return { id, spread: odds?.spread ?? null, total: odds?.overUnder ?? null, props };
}
// lines: Map id partita → closingLines. L'handicap ESPN è dal lato della squadra di casa.
function attachLines(history, lines) {
  for (const l of Object.values(history).flat()) {
    const c = lines.get(l.gameId);
    if (c) Object.assign(l, { spread: c.spread == null ? null : l.home ? c.spread : -c.spread, clTotal: c.total, cl: c.props[l.id] });
  }
}

// Stagioni passate dal game log ESPN: niente compagni, quarti, zone o ranking.
function parsePastSeason(json) {
  const out = [];
  for (const season of json.seasonTypes ?? []) {
    if (/preseason/i.test(season.displayName)) continue;
    for (const { eventId, stats } of (season.categories ?? []).flatMap(c => c.events ?? [])) {
      const ev = json.events?.[eventId];
      if (!ev || ev.team?.isAllStar) continue;
      const s = Object.fromEntries(json.names.map((n, i) => [n, stats[i]]));
      const pair = n => s[`${n}Made-${n}Attempted`].split('-').map(Number);
      const [fgm, fga] = pair('fieldGoals'), [tpm, tpa] = pair('threePointFieldGoals'), [ftm, fta] = pair('freeThrows');
      const home = ev.atVs !== '@', h = Number(ev.homeTeamScore), a = Number(ev.awayTeamScore);
      if (!Number(s.minutes)) continue;
      out.push({
        gameId: eventId, date: ev.gameDate, home, opp: ev.opponent.abbreviation, oppId: ev.opponent.id, min: +s.minutes, pts: +s.points, reb: +s.totalRebounds, ast: +s.assists,
        stl: +s.steals, blk: +s.blocks, to: +s.turnovers, pf: +s.fouls, fgm, fga, tpm, tpa, ftm, fta, margin: home ? h - a : a - h, total: h + a, post: /post|play-?in/i.test(season.displayName),
      });
    }
  }
  out.sort((a, b) => new Date(b.date) - new Date(a.date));
  // shortcut: il back-to-back qui segue le partite del giocatore, non il calendario della squadra (il game log non lo contiene)
  out.forEach((l, i) => {
    l.idle = l.rest = out[i + 1] ? restDays(out[i + 1].date, l.date) : null;
    if (l.rest === 0) out[i + 1].b2b1 = true;
  });
  return out;
}

const GRADES = ['F', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'];
// 60% difesa contro il ruolo in quel mercato, 20% ritmo, 20% efficienza difensiva. score 0-1, alto = favorevole all'Over.
function matchup(defense, pos, market, oppId) {
  const rank = defense.vsPos[pos][market].rank[oppId];
  if (!rank || defense.count < 2) return null;
  const part = r => (r - 1) / (defense.count - 1);
  const score = 0.6 * part(rank) + 0.2 * part(defense.pace[oppId]) + 0.2 * part(defense.rating[oppId]);
  return { rank, pace: defense.pace[oppId], rating: defense.rating[oppId], score, grade: GRADES[Math.min(12, Math.floor(score * 13))] };
}

// Stima semplice: produzione al minuto (metà stagione, metà ultime 10) per minuti attesi, corretta a metà per la difesa.
function project(hist, market, defense, pos, oppId) {
  if (PRO_MARKETS[market].yesNo || hist.length < 5) return null;
  const { value } = PRO_MARKETS[market];
  const perMin = gs => gs.reduce((t, l) => t + value(l), 0) / gs.reduce((t, l) => t + l.min, 0);
  const minutes = mean(hist.slice(0, 5).map(l => l.min));
  const d = defense.vsPos[pos][market];
  const factor = d.league && d.avg[oppId] != null ? 1 + (d.avg[oppId] / d.league - 1) / 2 : 1;
  return { minutes, value: (perMin(hist) + perMin(hist.slice(0, 10))) / 2 * minutes * factor };
}

const overRate = (hist, market, line) => {
  const { value } = PRO_MARKETS[market];
  const played = hist.map(value).filter(v => v !== line);
  return played.length ? played.filter(v => v > line).length / played.length : null;
};

const REST = {
  b2b1: l => !!l.b2b1, b2b: l => l.rest === 0,
  1: l => l.idle === 1, 2: l => l.idle === 2, 3: l => l.idle == null || l.idle >= 3,
};

function applyFilters(hist, f, c) {
  const mates = f.with?.length || f.without?.length;
  const out = hist.filter(l =>
    (!f.venue || l.home === (f.venue === 'home')) &&
    (!f.h2h || l.oppId === c.oppId) &&
    (!f.phase || l.post === (f.phase === 'post')) &&
    (!f.rest || REST[f.rest](l)) &&
    (!f.margin || (Math.abs(l.margin) >= 20) === (f.margin === 'blowout')) &&
    Object.entries(f.ranges ?? {}).every(([k, r]) => inRange(METRICS[k].get(l, c), r)) &&
    (!mates || (l.mates && (f.with ?? []).every(id => l.mates.has(id)) && !(f.without ?? []).some(id => l.mates.has(id)))));
  return f.last ? out.slice(0, f.last) : out;
}

// Rendimento su 36 minuti con e senza ogni compagno; servono almeno 3 partite per lato.
function mateImpact(hist, market, mates) {
  const { value } = PRO_MARKETS[market];
  const per36 = gs => 36 * gs.reduce((t, l) => t + value(l), 0) / gs.reduce((t, l) => t + l.min, 0);
  return mates.map(m => {
    const on = hist.filter(l => l.mates.has(m.id)), off = hist.filter(l => !l.mates.has(m.id));
    return on.length < 3 || off.length < 3 ? null : { ...m, on: per36(on), off: per36(off), games: off.length, diff: per36(off) - per36(on) };
  }).filter(Boolean).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}

// Giocatori dello stesso ruolo con media e minuti vicini: come sono andati contro questo avversario, rispetto alla loro media.
function similarPlayers(history, playerId, market, oppId) {
  const { value } = PRO_MARKETS[market];
  const me = history[playerId], avg = mean(me.map(value)), min = mean(me.map(l => l.min));
  return Object.entries(history).flatMap(([id, h]) => {
    if (id === playerId || h.length < 5 || h[0].pos !== me[0].pos) return [];
    const a = mean(h.map(value));
    if (Math.abs(a - avg) > Math.max(1, avg * 0.2) || Math.abs(mean(h.map(l => l.min)) - min) > 6) return [];
    return h.filter(l => l.oppId === oppId).map(l => ({ name: l.name, date: l.date, value: value(l), avg: a, line: l.cl?.[market]?.line ?? null }));
  }).sort((a, b) => new Date(b.date) - new Date(a.date));
}

function correlate(hist, market, line, others) {
  const over = hist.filter(l => PRO_MARKETS[market].value(l) > line);
  return others.map(o => ({ ...o, n: over.length, when: overRate(over, o.market, o.line), base: overRate(hist, o.market, o.line) }));
}

// Migliori giocate: la proiezione supera la linea, Over in almeno 6 delle ultime 10 e in metà stagione, avversario non duro.
// Ordine: media fra ultime 10, stagione e matchup.
function bestPicks(rows) {
  const score = r => (r.l10 + r.season + r.grade) / 3;
  return rows.filter(r => r.hist.length >= 10 && r.player.injury !== 'Out' && r.projection > r.line && r.l10 >= .6 && r.season >= .5 && r.grade >= .38)
    .sort((a, b) => score(b) - score(a));
}

// Probabilità di superare la linea: 60% proiezione (binomiale negativa con la variabilità del giocatore), 40% ultime 20 partite.
function overProb(values, mean, line) {
  const last = values.slice(0, 20), avg = last.reduce((t, v) => t + v, 0) / last.length;
  const variance = Math.max(mean * 1.05, last.reduce((t, v) => t + (v - avg) ** 2, 0) / last.length), r = mean * mean / (variance - mean), p = r / (r + mean);
  let term = p ** r, below = 0;
  for (let k = 0; k <= Math.floor(line); k++) { below += term; term *= (k + r) / (k + 1) * (1 - p); }
  return .6 * (1 - below) + .4 * last.filter(v => v > line).length / last.length;
}

// Consigli: regole di MyNbaPrediction. Quota sopra 1,70, minuti stabili, almeno 5 Over su 10, stima prudente che ripaga la quota.
// shortcut: il modello non è calibrato su stagioni passate, da fare se i risultati salvati si staccano dalle stime
function aiAdvice(rows, max = 5) {
  const all = rows.flatMap(r => {
    const mins = r.hist.slice(0, 10).map(l => l.min), l10 = r.values.slice(0, 10), l20 = r.values.slice(0, 20);
    if (!(r.odds > 1.7) || !r.projection || PRO_MARKETS[r.market].sheet === false || (r.player.injury && r.player.injury !== 'Active') || mins.length < 8) return [];
    const mAvg = mean(mins), mSd = Math.sqrt(mean(mins.map(m => (m - mAvg) ** 2)));
    if (mAvg < 24 || mSd > 4.5 || Math.min(...mins) < mAvg - 9) return [];
    const model = overProb(r.values, r.projection, r.line), pr = Math.min(model, .5 * model + .5 / r.odds), hits = l10.filter(v => v > r.line).length, ev = r.odds * pr;
    if (pr < .5 || hits < 5 || ev < 1) return [];
    const stop = r.values.findIndex(v => v <= r.line), streak = stop < 0 ? r.values.length : stop;
    const score = 100 * (.45 * pr + .25 * hits / l10.length + .15 * l20.filter(v => v > r.line).length / l20.length) + 15 * ((r.grade ?? .5) - .5) + 120 * (ev - 1) + Math.min(streak, 10) / 2;
    return [{ row: r, model, pr, hits, ev, streak, mAvg, score, b2b: restDays(r.hist[0].date, r.start) === 0 }];
  }).sort((a, b) => b.score - a.score);
  // Una per giocatore e, finché bastano per arrivare a cinque, due per partita.
  const players = new Set(), perGame = {}, one = all.filter(({ row: r }) => !players.has(r.player.id) && players.add(r.player.id));
  const spread = one.filter(({ row: r }) => (perGame[r.gameId] = (perGame[r.gameId] ?? 0) + 1) <= 2);
  return [...spread, ...one.filter(x => !spread.includes(x))].slice(0, max);
}

// I consigli di un giorno si aggiornano fino alla sua prima partita, poi restano fissi.
// Quelli sostituiti passano in old e contano nel risultato; se cambiano linea o quota, i valori precedenti vanno in was.
function mergeAdvice(list, entry, now) {
  const last = list.find(d => d.day === entry.day), key = p => `${p.playerId}|${p.market}`;
  if (now >= Math.min(entry.first, last?.first ?? Infinity)) return list;
  const issued = new Map([...(last?.old ?? []), ...(last?.picks ?? [])].map(p => [key(p), p]));
  const picks = entry.picks.map(p => {
    const before = issued.get(key(p));
    issued.delete(key(p));
    if (!before) return p;
    const was = before.line === p.line && before.odds === p.odds ? before.was : [...(before.was ?? []), { line: before.line, odds: before.odds }];
    return was ? { ...p, was } : p;
  });
  const old = [...issued.values()].map(p => ({ ...p, until: p.until ?? now }));
  return [...list.filter(d => d !== last), { ...entry, picks, old }].sort((a, b) => (a.day < b.day ? 1 : -1));
}

// 'win' | 'loss' | 'void' (push o non sceso in campo)
function gradePick(pick, game) {
  const l = game.lines.find(p => p.id === pick.playerId);
  if (!l) return { result: 'void', value: null };
  const value = PRO_MARKETS[pick.market].value(l);
  return { value, result: value === pick.line ? 'void' : value > pick.line ? 'win' : 'loss' };
}

if (typeof module !== 'undefined') {
  module.exports = { PRO_MARKETS, ZONES, METRICS, suggested, inRange, dominantZone, closingLines, attachLines, parsePastSeason, parseQuotes, shotZone, parseGame, buildHistory, buildDefense, matchup, project, overRate, applyFilters, mateImpact, similarPlayers, correlate, bestPicks, overProb, aiAdvice, mergeAdvice, gradePick, mean, median };
}
