// Interfaccia in stile MyNbaPrediction. I dati arrivano da data.js, i calcoli da pro-lib.js.
const NAMES = {
  pts: 'Punti', reb: 'Rimbalzi', ast: 'Assist', tpm: 'Triple', pra: 'Punti+Rimb+Ass', pr: 'Punti+Rimbalzi', pa: 'Punti+Assist', ra: 'Rimbalzi+Assist',
  q1p: 'Punti 1Q', q1r: 'Rimbalzi 1Q', q1a: 'Assist 1Q', ftm: 'Liberi segnati', fta: 'Liberi tentati', fgm: 'Tiri segnati', fga: 'Tiri tentati', tpa: 'Triple tentate',
  h1p: 'Punti 1° tempo', stl: 'Recuperi', blk: 'Stoppate', stocks: 'Recuperi+Stoppate', to: 'Palle perse', pf: 'Falli', dd: 'Doppia doppia', td: 'Tripla doppia',
};
const ORDER = Object.keys(NAMES), BEST = ORDER.filter(m => PRO_MARKETS[m].sheet !== false);
const PLAYS = ['Pick & roll con palla', 'Tiro sugli scarichi', 'Contropiede', 'Passaggio consegnato', 'Uno contro uno', 'Pick & roll da bloccante', 'Spalle a canestro', 'Uscita dai blocchi', 'Rimbalzo d\'attacco', 'Taglio a canestro', 'Altro'];
const SHOTS = ['Ricevi e tira', 'Dal palleggio', 'Sotto i 3 metri'];
const ROLE = { G: 'Guardia', F: 'Ala', C: 'Centro' }, ROLES = { G: 'alle guardie', F: 'alle ali', C: 'ai centri' };
const SITUATIONS = [['venue', 'home', 'In casa'], ['venue', 'away', 'In trasferta'], ['rest', 'b2b', 'Seconda sera di fila'], ['rest', 'b2b1', 'Prima di due sere'], ['rest', '1', '1 giorno di riposo'], ['rest', '2', '2 giorni'], ['rest', '3', '3+ giorni'], ['margin', 'close', 'Combattuta'], ['margin', 'blowout', 'Scarto 20+'], ['phase', 'reg', 'Stagione regolare'], ['phase', 'post', 'Playoff']];

// ---------- colori delle squadre e pezzi grafici ripresi da MyNbaPrediction ----------
const LOGO2 = Object.fromEntries('ATL:dfe5ec54 e9072b45|BOS:00844269 dfe5ec29|BKN:dfe5ec59 00000039|CHA:1b096251 00798e9 a2a2a69|CHI:f0094057 00000021|CLE:cb955854 9e003645|DAL:00000047 0064b520 b9c5cc7|DEN:001d3f50 ffc60032 a21b2e12|DET:e9072b44 00408d25 bfc1c35|GS:00408d72 ffba0025|HOU:ce0e2d86 ffd52010|IND:0c243f57 fed51f29 9ea2a211|LAC:07103e49 dfe5ec48|LAL:ffba0041 36007217 0000003|MEM:07103e51 4f77ac37 70737210|MIA:b3002b48 00000027 ffa2004|MIL:004c2658 f0dfc329|MIN:1a428a38 bbc4c723 00984512|NO:001e3f55 c6985725|NY:ff851242 00408d29 9ea3a39|OKC:00296426 ff381d17 007bc511 ffbc0f4|ORL:1f55a653 00000010|PHI:00408d61 e9072b39|PHX:ffa20048 ff601235 00000010 b759136|POR:00000053 ff373c22|SAC:66298436 70737220|SA:00000060 c1cfd522|TOR:f00940100|UTAH:502c86100|WSH:00275d50 c1cfd510 ff11356'
  .split('|').map(x => { const [t, c] = x.split(':'); return [t, c.split(' ').map(h => ['#' + h.slice(0, 6), +h.slice(6)])]; }));
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lumi = c => c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
// Il colore più netto possibile che lascia leggibile il testo chiaro sopra.
const deep = h => { const k = hexRgb('#131a29'); let q = .85, c; do { c = hexRgb(h).map((v, i) => Math.round(v * q + k[i] * (1 - q))); q -= .02; } while (lumi(c) > .085); return `rgb(${c})`; };
const shades = t => { const cs = LOGO2[t] ?? [['#8b97b3', 100]]; return cs.length > 1 ? cs : [cs[0], ['#' + hexRgb(cs[0][0]).map(v => Math.round(v * .4).toString(16).padStart(2, '0')).join(''), cs[0][1]]]; };
const bands = l => {
  const all = l.reduce((t, c) => t + c[1], 0), w = l.map(c => Math.max(c[1], .14 * all)), tot = w.reduce((a, b) => a + b);
  let p = 0;
  return l.map((c, i) => { const a = p + w[i] * .44, b = p + w[i] * .56; p += w[i]; return `${deep(c[0])} ${Math.round(a / tot * 100)}% ${Math.round(b / tot * 100)}%`; }).join(',');
};
const teamCache = {};
const teamVars = t => teamCache[t] ??= (() => { const l = shades(t), a = l[0][0], b = (LOGO2[t]?.[1] ?? l[0])[0]; return `--t:${a};--g1:${a};--g2:${b};--gt:${lumi(hexRgb(b)) < .03 ? '#ffffff' : b};--st:${bands(l)}`; })();
const far = (a, b) => Math.hypot(...a.match(/\d+/g).map((v, i) => v - b.match(/\d+/g)[i]));
const gameVars = (a, h) => { const A = deep(shades(a)[0][0]), H = shades(h).map(c => deep(c[0])); return `--a:${A};--h:${far(A, H[0]) >= 60 ? H[0] : H.reduce((x, y) => far(A, y) > far(A, x) ? y : x)}`; };

const avatar = (p, size) => `<span class="avx" style="${teamVars(p.team)};--s:${size}px" aria-hidden="true">${esc(p.name.split(' ').map(w => w[0]).slice(0, 2).join(''))}<img class="hs" loading="lazy" alt="" src="${photo(p.id, 200)}" onerror="this.remove()"></span>`;
const gradeCol = s => s == null ? 'var(--muted)' : s >= .77 ? '#22c55e' : s >= .54 ? '#a3e635' : s >= .31 ? '#facc15' : s >= .08 ? '#fb923c' : '#ef4444'; // confini delle lettere A, B, C, D, F
const ring = m => m ? `<div class="ringp" style="--p:${Math.max(4, m.score * 100)};--c:${gradeCol(m.score)}"><b style="color:${gradeCol(m.score)}">${m.grade}</b><span>matchup</span></div>` : '';
const rateCls = v => v == null ? '' : v >= .7 ? 'up' : v >= .5 ? 'md' : 'dn';
const rankCls = (r, n = 30) => !r ? '' : r > n * 2 / 3 ? 'up' : r <= n / 3 ? 'dn' : '';
const bars = r => { const v = r.values.slice(0, 10).reverse(), max = Math.max(r.line * 1.15, ...v, 1); return v.length ? `<div class="bars" style="--x:${r.line / max * 100}%" role="img" aria-label="Ultime partite: ${v.join(', ')}">${v.map(x => `<i style="height:${Math.max(4, x / max * 100)}%;background:var(--${x > r.line ? 'over' : 'under'})"></i>`).join('')}</div>` : ''; };
const yes = r => PRO_MARKETS[r.market].yesNo;
const versus = p => `${esc(p.team)} ${p.home ? 'vs' : '@'} ${esc(p.opp.abbreviation)}`;
const hour = d => when(d, { hour: '2-digit', minute: '2-digit' });
const injury = p => p.injury && p.injury !== 'Active' ? ` <span class="tag dub">${{ Out: 'FUORI', 'Day-To-Day': 'IN DUBBIO' }[p.injury] ?? esc(p.injury)}</span>` : '';
const act = (a, html, cls = '', on) => `<button type="button" class="${cls}${on ? ' on' : ''}" data-a="${esc(a)}"${on == null ? '' : ` aria-pressed="${!!on}"`}>${html}</button>`;
const starred = r => store.favs.includes(r.key);

function card(r) {
  return `<article class="pr aiCard" style="${teamVars(r.player.team)}" data-a="open:${rows.indexOf(r)}" tabindex="0" role="button" aria-label="Apri ${esc(r.name)}, ${NAMES[r.market]}">
    <div class="aiTop">${avatar(r.player, 46)}<div style="min-width:0;flex:1"><div class="aiName">${starred(r) ? '★ ' : ''}${esc(r.name)}</div><div class="aiMeta">${versus(r.player)}, ore ${hour(r.start)}${injury(r.player)}</div></div>${ring(r.m)}</div>
    <div class="aiMid"><div class="aiPick">${yes(r) ? '<b>Sì</b>' : `Over <b>${num(r.line)}</b>`} <span>${NAMES[r.market].toLowerCase()}</span>${r.proj ? `<small class="altra">proiezione ${num(r.projection)} (${signed(r.projection - r.line, 1)})</small>` : ''}</div>${yes(r) ? '' : bars(r)}</div>
    <div class="aiOdds">${r.odds ? `Quota <b>${num(r.odds, 2)}</b>` : 'Senza quota, linea dalla sua media'}. Ultime 10: <b class="${rateCls(r.l10)}">${pct(r.l10)}</b></div></article>`;
}
const slim = (r, text, badge) => `<button type="button" class="hrow" style="${teamVars(r.player.team)}" data-a="open:${rows.indexOf(r)}">${avatar(r.player, 38)}<div class="txt"><div class="t1">${esc(r.name)} <span style="color:var(--muted);font-weight:500;font-size:12px">${versus(r.player)}</span></div><div class="t2">${text}</div></div>${badge}</button>`;
const what = r => `<span class="side over">OVER</span>${num(r.line)} ${NAMES[r.market].toLowerCase()}${r.odds ? `, quota ${num(r.odds, 2)}` : ''}`;
const gameList = () => events.filter(e => rows.some(r => r.gameId === e.id));
const gameChip = (e, a, on) => { const t = Object.fromEntries(e.competitions[0].competitors.map(c => [c.homeAway, c.team.abbreviation])); return `<button type="button" class="game ${on ? 'on' : ''}" style="${gameVars(t.away, t.home)}" data-a="${a}:${esc(e.id)}"><div class="teams">${esc(t.away)} <span>@</span> ${esc(t.home)}</div><div class="time">ore ${hour(e.date)}</div></button>`; };

// ---------- Home ----------
const st = { tab: 'home', best: 'all', market: 'pts', game: '', q: '', sort: 'l10', dir: -1, view: 'cards', shown: 40, panel: innerWidth >= 700, preset: '', f: { window: 'l10', min: 0, grade: 0, odds: '', favs: false, hideOut: true, hideDoubt: false, ranges: {} } };

function drawHome() {
  $('homeT').textContent = `Partite NBA di ${when(gameList()[0].date, { weekday: 'long', day: 'numeric', month: 'long' })}`;
  $('homeGames').innerHTML = gameList().map(e => gameChip(e, 'goto')).join('');
  drawAdvice();
  const usable = rows.filter(r => r.m && r.player.injury !== 'Out' && r.hist.length >= 10 && BEST.includes(r.market) && r.odds);
  const run = r => { const i = r.values.findIndex(v => v <= r.line); return i < 0 ? r.values.length : i; };
  $('best').innerHTML = onePerPlayer(bestPicks(usable)).slice(0, 6).map(card).join('') || NO_BEST;
  $('streaks').innerHTML = onePerPlayer(usable.filter(r => run(r) >= 3).sort((a, b) => run(b) - run(a))).slice(0, 5).map(r => slim(r, what(r), `<div class="badge" style="color:var(--over)">${run(r)}<small>DI FILA</small></div>`)).join('') || '<div class="empty">Nessuna serie aperta.</div>';
  $('goodMatch').innerHTML = onePerPlayer([...usable].sort((a, b) => b.grade - a.grade || b.l10 - a.l10)).slice(0, 5).map(matchRow).join('') || '<div class="empty">Nessun dato.</div>';
}

// ---------- Consigli AI ----------
let advice = [];
const clock = d => when(d, { weekday: 'long', hour: '2-digit', minute: '2-digit' });
const fair = x => 1 / x.pr;
function reasons({ row: r, model, pr, hits, streak, mAvg, b2b }) {
  const opp = esc(r.player.opp.abbreviation), why = [
    `Proiezione <b>${num(r.projection)}</b>: il modello stima il ${pct(model)} di superare ${num(r.line)}. Il consiglio usa una stima più prudente, corretta con la quota: <b>${pct(pr)}</b>.`,
    `Ha superato ${num(r.line)} in <b>${hits} delle ultime 10</b>${streak >= 4 ? `, con <b>${streak} partite di fila</b>` : ''}.`, `Minuti stabili: circa <b>${num(mAvg, 0)}</b> a partita.`];
  if (r.m?.score >= .6) why.push(`${opp} concede molto ${ROLES[r.player.pos]} in questa statistica: matchup <b>${r.m.grade}</b>.`);
  if (defense.pace[r.player.opp.id] > 22) why.push(`${opp} gioca veloce: più possessi, più occasioni.`);
  if (r.h2hN >= 2) why.push(`Contro ${opp}: Over nel ${pct(r.h2h)} di ${r.h2hN} partite.`);
  return { why, risks: [r.player.injury && r.player.injury !== 'Active' && `ora risulta ${esc(r.player.injury)}`, r.m?.score < .4 && `difesa di ${opp} dura su questa statistica`, b2b && 'gioca la seconda sera di fila', r.hist.length < 10 && 'poche partite in stagione'].filter(Boolean) };
}
function adviceCard(x, i) {
  const { row: r } = x, { why, risks } = reasons(x), p = r.player;
  return `<div class="aiCard ${i ? '' : 'first'}" style="${teamVars(p.team)}"><div class="aiTop">${avatar(p, i ? 46 : 64)}<div style="min-width:0;flex:1"><div class="aiName">${esc(r.name)}</div><div class="aiMeta">${versus(p)}, ore ${hour(r.start)}</div></div>${ring(r.m)}</div>
    <div class="aiMid"><div class="aiPick">Over <b>${num(r.line)}</b> <span>${NAMES[r.market].toLowerCase()}</span></div>${bars(r)}</div>
    <div class="aiOdds">Quota <b>${num(r.odds, 2)}</b>, conviene da <b>${num(fair(x), 2)}</b> in su. Probabilità stimata <b class="up">${pct(x.pr)}</b></div>
    ${risks.length ? `<div class="aiRisk">Attenzione: ${risks.join('; ')}.</div>` : ''}
    <details class="aiMore" open><summary>Perché, e verifica la tua quota</summary><ul class="aiWhy">${why.map(t => `<li>${t}</li>`).join('')}</ul>
      <div class="aiIn"><input type="number" step="0.5" min="0.5" value="${r.line}" aria-label="Linea del tuo bookmaker"><input type="number" step="0.01" min="1.01" placeholder="Quota" aria-label="Quota del tuo bookmaker">${act(`verify:${i}`, 'Verifica', 'btn')}</div><p class="aiChk hidden" role="status"></p></details>
    ${act(`advice:${i}`, 'Analisi completa', 'btn wide')}</div>`;
}
function drawAdvice() {
  // Consigli del cloud, uguali su ogni dispositivo: il primo giorno che ha ancora partite da giocare, con linea e quota di quando sono stati salvati.
  const today = [...(cloudAdvice ?? [])].reverse().find(d => d.picks.some(p => events.some(e => e.id === p.gameId)));
  advice = (today?.picks ?? []).flatMap(p => {
    const base = rows.find(r => r.gameId === p.gameId && r.player.id === p.playerId && r.market === p.market);
    return base ? [{ ...p, row: makeRow(base.player, events.find(e => e.id === p.gameId), p.market, { line: p.line, odds: p.odds, alts: base.alts }, base.today) }] : [];
  });
  $('aiWhen').textContent = !today?.updated ? '' : `${today.picks.length} consigli, aggiornati ${clock(today.updated)}. ${Date.now() < today.first ? `Possono cambiare fino a ${clock(today.first)}, inizio della prima partita: quelli sostituiti passano in «Come ha fatto il modello».` : 'Ora sono definitivi.'}`;
  $('aiList').innerHTML = advice.map(adviceCard).join('') || `<div class="empty">${cloudAdvice ? 'Nessun consiglio per le prossime partite. Arrivano quando escono le quote, se qualche Over supera i controlli.' : 'Non riesco a leggere i consigli salvati nel cloud. Ricarica la pagina.'}</div>`;
  const sizes = [2, 3, 5].filter(n => n <= advice.length), mult = (n, f) => advice.slice(0, n).reduce((t, x) => t * f(x), 1);
  $('aiMulti').innerHTML = sizes.length ? `<details class="how"><summary>Se li metti in multipla</summary><div class="aiCard">${grid(['Multipla', 'Vincono tutti', 'Quota minima'], sizes.map(n => [`I primi ${n}`, pct(mult(n, x => x.pr)), num(mult(n, fair), 2)]))}<p class="sub" style="margin-top:8px">Più eventi metti insieme, più cala la probabilità. Due giocate della stessa partita si influenzano: lì il calcolo è approssimato.</p></div></details>` : '';
  drawPast();
}
// Quando è affidabile: Over riusciti e previsti, per probabilità stimata e per tipo di giocata.
function reliability(picks) {
  if (!picks.length) return '';
  const table = (title, key) => {
    const groups = {};
    for (const p of picks) (groups[key(p)] ??= []).push(p);
    return grid([title, 'Riusciti', 'Reale', 'Previsto'], Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([k, l]) => { const ok = l.filter(p => p.result === 'win').length; return [k, `${ok}/${l.length}`, pct(ok / l.length), pct(mean(l.map(p => p.pr)))]; }));
  };
  return `<details class="how" open><summary>Quando è affidabile</summary>${table('Probabilità', p => (p.pr < .55 ? '50-55%' : p.pr < .6 ? '55-60%' : 'oltre 60%'))}<div style="height:10px"></div>${table('Giocata', p => NAMES[p.market])}<p class="secHint" style="margin-top:8px">Il modello è affidabile dove Reale è almeno pari a Previsto. Sotto le 30 giocate per riga conta ancora molto il caso.</p></details>`;
}
let pastDay = ''; // serata scelta nel riquadro; vuoto = l'ultima
function drawPast() {
  const done = p => p.result === 'win' || p.result === 'loss', fresh = Date.now() - 2 * 864e5;
  // Una partita finita da poco può essere già nel browser e non ancora nel cloud: il risultato si calcola qui.
  const list = (cloudAdvice ?? []).map(d => ({ ...d, picks: [...d.picks, ...(d.old ?? [])].map(p => (p.result || !games.has(p.gameId) ? p : { ...p, ...gradePick(p, games.get(p.gameId)) })).filter(p => done(p) || (!p.result && d.first > fresh && (Date.now() >= d.first || p.until || p.was))) })).filter(d => d.picks.length);
  const all = list.flatMap(d => d.picks).filter(done), won = all.filter(p => p.result === 'win').length;
  const row = p => {
    const [c, v, t] = p.result === 'win' ? ['over', p.value, 'VINTA'] : p.result ? ['under', p.value, 'PERSA'] : ['muted', '…', 'IN ATTESA'];
    return `<div class="hrow"><div class="txt"><div class="t1">${esc(p.name)}</div><div class="t2">Over ${num(p.line)} ${NAMES[p.market].toLowerCase()}, quota ${num(p.odds, 2)}${p.was ? `. Prima: ${p.was.slice(-3).map(w => `${num(w.line)} a ${num(w.odds, 2)}`).join(', ')}` : ''}${p.until ? `. Sostituito ${clock(p.until)}` : ''}</div></div><div class="badge" style="color:var(--${c})">${v}<small>${t}</small></div></div>`;
  };
  if (!list.length) { $('aiPast').innerHTML = '<div class="secHint">Il risultato compare quando le partite sono finite.</div>'; return; }
  const evenings = list.filter(d => d.picks.some(done)).length, open = list.find(d => d.day === pastDay) ?? list[0], date = (d, o) => when(`${d.day}T12:00`, o);
  const rate = Math.round(won / all.length * 100), expected = Math.round(mean(all.map(p => p.pr)) * 100);
  $('aiPast').innerHTML = (all.length ? `<div class="esTot"><b>${won}</b> su ${all.length} linee superate<span>${rate}%</span></div><div class="esBar" aria-hidden="true"><i style="width:${rate}%"></i><u style="left:${expected}%"></u></div><div class="esLeg">Il modello ne prevedeva il ${expected}%, ${evenings === 1 ? 'ultima serata' : `ultime ${evenings} serate`}</div>` : '')
    + `<div class="esGiorni" role="group" aria-label="Scegli la serata">${list.slice(0, 7).reverse().map(d => {
      const ok = d.picks.filter(p => p.result === 'win').length, n = d.picks.filter(done).length; // in attesa: non contano ancora
      return `<button type="button" class="esG" data-a="pastDay:${d.day}" aria-pressed="${d === open}" aria-label="${date(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${ok} superate su ${n}"><small>${date(d, { weekday: 'short' })}<br>${date(d, { day: 'numeric' })}</small><b${d.picks.length > 9 ? ' style="font-size:15px"' : ''}>${n ? `${ok}/${n}` : '…'}</b><span class="esP">${d.picks.length > 6 ? `<small>${n ? pct(ok / n) : 'attesa'}</small>` : d.picks.map(p => `<i ${p.result === 'win' ? 'class="ok"' : p.result ? '' : 'style="background:var(--muted)"'}></i>`).join('')}</span></button>`;
    }).join('')}</div><details class="how" ${open.picks.length > 6 ? '' : 'open'} style="margin-top:12px"><summary>Le ${open.picks.length} giocate della serata</summary><div class="hlist one">${open.picks.map(row).join('')}</div></details>${reliability(all)}`;
}

// ---------- Migliori ----------
const NO_BEST = '<div class="empty">Nessuna giocata supera tutti i controlli.</div>';
const onePerPlayer = list => { const seen = new Set(); return list.filter(r => !seen.has(r.player.id) && seen.add(r.player.id)); };
const matchRow = r => slim(r, what(r), `<div class="badge" style="color:${gradeCol(r.grade)}">${r.m.grade}<small>MATCHUP</small></div>`);
function drawBest() {
  $('bestGames').innerHTML = gameBar(); $('bestPanel').append($('panel'));
  $('bestTabs').innerHTML = act('best:all', 'Tutte', '', st.best === 'all') + BEST.map(m => act(`best:${m}`, NAMES[m], '', st.best === m)).join('');
  drawPanel(); drawBestList();
}
function drawBestList() {
  const picks = m => bestPicks(rows.filter(r => r.market === m && passes(r)));
  if (st.best === 'all') {
    // Una linea senza quota nasce dalla media del giocatore: nella classifica generale contano solo quelle vere.
    $('bestList').innerHTML = `<div class="aiList">${onePerPlayer(bestPicks(rows.filter(r => r.odds && BEST.includes(r.market) && passes(r)))).slice(0, 10).map(card).join('') || NO_BEST}</div>
      <div class="cols2">${BEST.map(m => `<div><h2>${NAMES[m]}</h2><div class="hlist one">${picks(m).slice(0, 3).map(r => slim(r, what(r), `<div class="badge" style="color:var(--over)">${pct(r.l10)}<small>ULTIME 10</small></div>`)).join('') || NO_BEST}</div></div>`).join('')}</div>`;
    return;
  }
  const hard = rows.filter(r => r.market === st.best && passes(r) && r.m && r.player.injury !== 'Out' && r.hist.length >= 10).sort((a, b) => a.grade - b.grade || a.l10 - b.l10).slice(0, 5);
  $('bestList').innerHTML = `<div class="aiList">${picks(st.best).slice(0, 10).map(card).join('') || NO_BEST}</div><h2>Avversari più duri</h2><div class="hlist one">${hard.map(matchRow).join('') || '<div class="empty">Nessun giocatore con questi filtri.</div>'}</div>`;
}
// ---------- Props ----------
const percent = (label, key) => ({ group: 'Percentuale di Over', label, get: r => r[key] == null ? null : r[key] * 100 });
const EXPLORE = {
  odds: { group: 'Quota e partita', label: 'Quota', get: r => r.odds }, line: { group: 'Quota e partita', label: 'Linea', get: r => r.line },
  gameTotal: { group: 'Quota e partita', label: 'Totale punti della partita', get: r => r.today.total }, gameSpread: { group: 'Quota e partita', label: 'Handicap della squadra', get: r => r.today.spread },
  l5: percent('Ultime 5, %', 'l5'), l10: percent('Ultime 10, %', 'l10'), l15: percent('Ultime 15, %', 'l15'), l20: percent('Ultime 20, %', 'l20'), l30: percent('Ultime 30, %', 'l30'), season: percent('Stagione, %', 'season'), h2h: percent('Scontri diretti, %', 'h2h'),
  h2hN: { group: 'Percentuale di Over', label: 'Scontri diretti, partite', get: r => r.h2hN },
  minutes: { group: 'Giocatore', label: 'Minuti attesi', get: r => r.proj?.minutes ?? null }, edge: { group: 'Giocatore', label: 'Proiezione meno linea', get: r => r.proj ? r.proj.value - r.line : null }, margin: { group: 'Giocatore', label: 'Margine sulla quota', get: r => r.margin == null ? null : r.margin * 100 },
  ...Object.fromEntries(Object.entries(METRICS).filter(([, m]) => m.rank).map(([k, m]) => [k, { group: 'Difesa avversaria (1 = più dura)', label: m.label, get: r => m.rank(defense, r.ctx, r.player.opp.id) ?? null }])),
};
const clean = s => s.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();

function passes(r) {
  const { f } = st, odds = { '': () => true, low: o => o && o < 1.7, even: o => o >= 1.7 && o <= 2.1, high: o => o > 2.1 }[f.odds];
  return (!st.game || r.gameId === st.game) && (!f.min || r[f.window] >= f.min) &&
    (!f.grade || (r.grade != null && Math.min(12, Math.floor(r.grade * 13)) >= f.grade)) && odds(r.odds) && (!f.favs || starred(r)) && (!f.hideOut || r.player.injury !== 'Out') && (!f.hideDoubt || !r.player.injury || r.player.injury === 'Active') &&
    Object.entries(f.ranges).every(([k, x]) => inRange(EXPLORE[k].get(r), x));
}
function propRows() {
  const q = clean(st.q), val = r => st.sort === 'name' ? r.name : r[st.sort];
  return rows.filter(r => r.market === st.market && (!q || clean(r.name + r.player.team).includes(q)) && passes(r))
    // Con meno di 10 partite la percentuale inganna: in fondo.
    .sort((a, b) => (b.hist.length >= 10) - (a.hist.length >= 10) || (val(a) == null) - (val(b) == null) || (st.sort === 'name' ? a.name.localeCompare(b.name) * -st.dir : (val(a) - val(b)) * st.dir));
}

const COLS = [['name', 'Giocatore'], ['line', 'Over'], ['odds', 'Quota'], ['l5', 'Ult. 5'], ['l10', 'Ult. 10'], ['season', 'Stagione'], ['h2h', 'Contro'], ['projection', 'Proiezione'], ['grade', 'Matchup'], ['margin', 'Margine']];
function table(list) {
  const rate = v => `<td><b class="${rateCls(v)}">${pct(v)}</b></td>`;
  return `<div class="tblWrap"><table class="ptable"><thead><tr>${COLS.map(([k, t]) => `<th scope="col" class="${k === 'name' ? 'pl' : ''}" aria-sort="${st.sort !== k ? 'none' : st.dir < 0 ? 'descending' : 'ascending'}">${act(`sort:${k}`, `${t}${st.sort === k ? `<i>${st.dir < 0 ? '↓' : '↑'}</i>` : ''}`)}</th>`).join('')}</tr></thead><tbody>${list.map(r => `<tr data-a="open:${rows.indexOf(r)}"><td class="pl" style="${teamVars(r.player.team)}"><button type="button">${esc(r.name)}</button><small>${versus(r.player)}</small></td>
    <td><b>${yes(r) ? 'Sì' : num(r.line)}</b></td><td><b>${num(r.odds, 2)}</b></td>${rate(r.l5)}${rate(r.l10)}${rate(r.season)}<td><b class="${rateCls(r.h2h)}">${pct(r.h2h)}</b><small>${r.h2hN || ''}</small></td><td><b>${num(r.projection)}</b></td><td class="vt"><span style="color:${gradeCol(r.grade)}">${r.m?.grade ?? '–'}</span></td><td><b class="${r.margin > 0 ? 'up' : r.margin < 0 ? 'dn' : ''}">${signed(r.margin == null ? null : r.margin * 100)}</b></td></tr>`).join('')}</tbody></table></div>`;
}
function drawList() {
  const list = propRows(), { f } = st, n = Object.keys(f.ranges).length + !!f.min + !!f.grade + !!f.odds + f.favs + !f.hideOut + f.hideDoubt;
  $('filtN').textContent = n; $('filtN').classList.toggle('hidden', !n); $('filtBtn').setAttribute('aria-expanded', st.panel);
  $('count').textContent = `${list.length} giocatori`;
  $('list').innerHTML = !list.length ? '<div class="empty" style="margin-top:12px">Nessun giocatore con questi filtri. Prova ad allargarli.</div>' : (st.view === 'table' ? table(list.slice(0, st.shown)) : `<div class="prl">${list.slice(0, st.shown).map(card).join('')}</div>`) + (list.length > st.shown ? act('more', 'Mostra altri', 'more') : '');
}
const refresh = () => st.tab === 'best' ? drawBestList() : drawList();
const gameBar = () => `<button type="button" class="game ${st.game ? '' : 'on'}" style="--a:var(--s1);--h:var(--s1)" data-a="game:"><div class="teams">Tutte</div><div class="time">${gameList().length} partite</div></button>` + gameList().map(e => gameChip(e, 'game', st.game === e.id)).join('');
function drawProps() {
  $('games').innerHTML = gameBar(); $('panelHome').append($('panel'));
  $('marketTabs').innerHTML = ORDER.map(m => act(`market:${m}`, NAMES[m], '', st.market === m)).join('');
  $('viewSeg').innerHTML = act('view:cards', 'Giocatori', st.view === 'cards' ? 'n' : '', st.view === 'cards') + act('view:table', 'Tabella', st.view === 'table' ? 'n' : '', st.view === 'table');
  $('sort').value = st.sort;
  drawPanel(); drawList();
}
function drawPanel() {
  const { f } = st, opt = (list, cur) => list.map(([v, t]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`).join('');
  $('panel').classList.toggle('hidden', !st.panel);
  if (!st.panel) return;
  const groups = Object.groupBy(Object.entries(EXPLORE).filter(([k]) => !f.ranges[k]), ([, m]) => m.group);
  $('panel').innerHTML = `<div class="row"><label>Over almeno <select data-f="min">${opt([[0, 'qualsiasi'], ...[.5, .6, .7, .8, .9, 1].map(v => [v, pct(v)])], f.min)}</select></label><label>su <select data-f="window">${opt([['l5', 'ultime 5'], ['l10', 'ultime 10'], ['l20', 'ultime 20'], ['season', 'stagione'], ['h2h', 'scontri diretti']], f.window)}</select></label></div>
    <div class="row"><label>Matchup <select data-f="grade">${opt([[0, 'qualsiasi'], [4, 'da C-'], [7, 'da B-'], [10, 'da A-']], f.grade)}</select></label><label>Quota <select data-f="odds">${opt([['', 'qualsiasi'], ['low', 'sotto 1,70'], ['even', '1,70 - 2,10'], ['high', 'sopra 2,10']], f.odds)}</select></label></div>
    <div class="row"><label class="toggle"><input type="checkbox" data-f="favs" ${f.favs ? 'checked' : ''}> Solo preferiti</label><label class="toggle"><input type="checkbox" data-f="hideOut" ${f.hideOut ? 'checked' : ''}> Nascondi chi è fuori</label><label class="toggle"><input type="checkbox" data-f="hideDoubt" ${f.hideDoubt ? 'checked' : ''}> Nascondi chi è in dubbio</label></div>
    ${Object.entries(f.ranges).map(([k, [a, b]]) => `<div class="xr"><b>${esc(EXPLORE[k].label)}</b><label>da <input type="number" step="any" data-x="${k}:0" value="${a ?? ''}"></label><label>a <input type="number" step="any" data-x="${k}:1" value="${b ?? ''}"></label>${act(`xdel:${k}`, 'Togli', 'btn')}</div>`).join('')}
    <div class="row"><select data-f="add" aria-label="Aggiungi un filtro"><option value="">Aggiungi un filtro</option>${Object.entries(groups).map(([g, l]) => `<optgroup label="${g}">${opt(l.map(([k, m]) => [k, esc(m.label)]))}</optgroup>`).join('')}</select>${act('xclear', 'Azzera', 'btn')}</div>
    <div class="row"><select data-f="preset" aria-label="Filtri salvati"><option value="">Filtri salvati</option>${opt(Object.keys(store.presets).map(n => [esc(n), esc(n)]), esc(st.preset))}</select><input class="search" id="presetName" maxlength="30" placeholder="Nome" aria-label="Nome per questi filtri">${act('save', 'Salva', 'btn')}${st.preset ? act('unsave', 'Elimina', 'btn') : ''}</div>`;
}
function applyPreset(name) {
  const p = store.presets[name];
  st.preset = p ? name : '';
  if (p) { st.f = { window: p.window, min: Number(p.min), grade: Number(p.grade), odds: p.odds, favs: p.favs, hideOut: p.hideOut, hideDoubt: !!p.hideDoubt, ranges: structuredClone(p.ranges ?? {}) }; if (p.markets?.[0]) st.market = p.markets[0]; }
  DRAW[st.tab]();
}

// ---------- Scheda giocatore ----------
let S = null, seasonNote = '';
const noFilters = () => ({ with: [], without: [], ranges: {}, last: 10 });
const context = () => ({ ...S.row.ctx, at: l => defenseAt(l.date, S.window) });
const nameKey = s => clean(s).replace(/(jr|sr|ii|iii|iv)$/, ''); // ESPN e NBA non scrivono "Jr." allo stesso modo
const nbaPlays = Object.fromEntries(Object.entries(NBA_PLAYS.players).map(([n, v]) => [nameKey(n), v]));
const wide = matchMedia('(min-width:1180px)');
const isOpen = () => $('sheetBg').classList.contains('open');

function openRow(row) {
  const same = isOpen() && S?.row.player.id === row.player.id;
  S = { row, line: row.line, tab: S?.tab ?? 'and', f: same ? S.f : noFilters(), window: same ? S.window : 0, season: same ? S.season : seasonYear, past: same ? S.past : {}, blue: same ? S.blue : '', shotBy: S?.shotBy ?? 'g', shotN: S?.shotN ?? 0, sel: null, fopen: same && S.fopen, more: S?.more };
  if (!same) {
    $('sheet').style.cssText = teamVars(row.player.team);
    $('sheet').innerHTML = '<div class="shGrid"><div id="sHead"></div><div id="sFilt" class="shAside" aria-label="Filtri"></div><div id="sBody"></div></div>';
  }
  if (!isOpen()) { $('sheetBg').classList.add('open'); window.history.pushState({ sheet: 1 }, ''); }
  dock(); drawSheet();
  if (!same) { $('sheet').scrollTop = 0; $('sheet').querySelector('[data-a=close]').focus({ preventScroll: true }); }
}
function dock() {
  const open = isOpen(), over = open && !wide.matches;
  document.body.classList.toggle('dock', open && wide.matches);
  document.body.style.overflow = over ? 'hidden' : '';
  document.querySelectorAll('body>header,body>main,body>nav').forEach(x => { x.inert = over; });
}
wide.addEventListener('change', dock);
function hideSheet() {
  const row = S?.row;
  $('sheetBg').classList.remove('open'); dock();
  document.querySelector(`main [data-a="open:${rows.indexOf(row)}"]`)?.focus({ preventScroll: true });
}
addEventListener('popstate', () => { if (isOpen()) hideSheet(); });

// Quarti e tempi non esistono nei dati delle stagioni passate.
function seasonHistory() {
  if (S.season === seasonYear) return S.row.hist;
  const get = y => PRO_MARKETS[S.row.market].plays ? [] : S.past[y] ?? [];
  return S.season === 'all' ? [...S.row.hist, ...get(seasonYear - 1), ...get(seasonYear - 2)] : get(S.season);
}
async function setSeason(season) {
  const current = S;
  current.season = season; seasonNote = '';
  for (const y of season === 'all' ? [seasonYear - 1, seasonYear - 2] : season === seasonYear ? [] : [season]) {
    if (current.past[y]) continue;
    seasonNote = 'Carico la stagione';
    try { current.past[y] = parsePastSeason(await getJson(`https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/${current.row.player.id}/gamelog?season=${y}`)); seasonNote = ''; }
    catch { seasonNote = 'Stagione non caricata. Riprova.'; break; }
  }
  if (S === current) drawSheet();
}

function view() {
  const { row, line, f } = S, c = context(), value = PRO_MARKETS[row.market].value, all = applyFilters(seasonHistory(), { ...f, last: 0 }, c), hist = f.last ? all.slice(0, f.last) : all;
  return { row, line, c, value, all, hist, over: hist.filter(l => value(l) > line).length, odds: line === row.line ? row.odds : row.alts.find(a => a.line === line)?.odds ?? null };
}
const metricName = k => k === 'rZone' && S.row.ctx.zone != null ? `Difesa: ${ZONES[S.row.ctx.zone].toLowerCase()}` : METRICS[k].label;
// Un tocco filtra subito: avversari con difesa simile (±5) o minuti vicini a quelli attesi (±6).
function nearRange(k) {
  const { row } = S, r = METRICS[k].rank?.(defenseAt(row.start, S.window), context(), row.player.opp.id);
  if (r) return [Math.max(1, r - 5), Math.min(30, r + 5)];
  const min = k === 'min' && row.proj ? Math.round(row.proj.minutes) : null;
  return min ? [Math.max(0, min - 6), min + 6] : [null, null];
}
const activeCount = f => f.with.length + f.without.length + Object.keys(f.ranges).length + ['venue', 'rest', 'margin', 'phase', 'h2h'].filter(k => f[k]).length;

function drawSheet(keepFilters, plotOnly) {
  const v = view(), { row, line, hist, over, odds, value } = v, p = row.player, avg = mean(hist.map(value)), bin = yes(row);
  const mine = ORDER.map(m => rows.find(r => r.player.id === p.id && r.gameId === row.gameId && r.market === m)).filter(Boolean);
  const pillX = $('sHead').querySelector('.pillbar')?.scrollLeft;
  $('sHead').innerHTML = `<div class="shh pl"><button type="button" class="rb" data-a="close" aria-label="Chiudi">←</button>${avatar(p, 52)}
      <div class="t"><b>${esc(p.name)}${injury(p)}</b><small>${versus(p)}, ore ${hour(row.start)}, ${ROLE[p.pos]}</small></div>
      <button type="button" class="rb favBtn ${starred(row) ? 'on' : ''}" data-a="fav" aria-pressed="${starred(row)}" aria-label="Preferito: ${NAMES[row.market]}">${starred(row) ? '★' : '☆'}</button></div>
    <div class="pillbar">${mine.map(r => act(`open:${rows.indexOf(r)}`, NAMES[r.market], '', r.market === row.market)).join('')}</div>
    <div class="verd" style="${teamVars(p.team)}"><div class="vMain">${bin ? '<b style="margin-left:0">Sì</b>' : `<small>Over</small><b>${num(line)}</b>`}<span>${NAMES[row.market]}</span>${line !== row.line ? `<div style="color:#dbe2f0">Linea principale ${num(row.line)}</div>` : ''}</div>${ring(row.m)}
      <div class="vStat"><div><small>Quota</small><b>${num(odds, 2)}</b></div><div><small>${S.f.last ? `Ultime ${hist.length}` : 'Partite'}</small><b style="color:var(--${over / hist.length >= .7 ? 'over' : over / hist.length >= .5 ? 'mid' : 'under'})">${over}/${hist.length}</b></div>
        <div><small>Over riuscito</small><b>${pct(overRate(hist, row.market, line))}</b></div><div><small>Serve alla quota</small><b>${odds ? pct(1 / odds) : '–'}</b></div><div><small>Proiezione</small><b>${num(row.projection)}</b></div></div></div>
    <button type="button" class="btn primary wide" style="margin-top:12px" data-a="track">Aggiungi alle mie giocate</button>
    <div class="fbtn">${act('fopen', `${S.fopen ? 'Chiudi filtri' : 'Tutti i filtri'}${activeCount(S.f) ? ` <span class="dot">${activeCount(S.f)}</span>` : ''}`, 'btn primary', S.fopen)}<span>${v.all.length} partite dopo i filtri</span></div>`;
  const bar = $('sHead').querySelector('.pillbar'), on = bar.querySelector('.on');
  bar.scrollLeft = pillX ?? on.offsetLeft - bar.offsetLeft - 60;
  if (!keepFilters) drawFilters(v);
  $('sFilt').classList.toggle('open', !!S.fopen);
  // Mentre si trascina un cursore dentro il grafico si ridisegna solo il disegno.
  if (plotOnly) { $('plot').innerHTML = plot(v); return; }
  const top = $('sheet').scrollTop;
  $('sBody').innerHTML = `<div class="shTabs" role="tablist">${[['and', 'Andamento'], ['tiri', 'Tiri e gioco'], ['mat', 'Matchup'], ['quo', 'Quote']].map(([k, t]) => `<button type="button" role="tab" aria-selected="${S.tab === k}" class="${S.tab === k ? 'on' : ''}" data-a="stab:${k}">${t}</button>`).join('')}</div>${PANES[S.tab](v, avg)}`;
  $('sheet').scrollTop = top;
}

// Filtri accanto al grafico (sopra, sugli schermi stretti).
function drawFilters({ row, c }) {
  const { f } = S, p = row.player, now = defenseAt(row.start, S.window), top = $('sFilt').scrollTop;
  const chip = (a, on, t) => act(a, t, 'chip sm', on), sit = l => `<div class="chips" style="margin-top:6px">${l.map(([k, v, t]) => chip(`split:${k}:${v}`, f[k] === v, t)).join('')}</div>`;
  const metrics = ks => `<div class="chips">${ks.map(k => { const r = METRICS[k].rank?.(now, c, p.opp.id); return chip(`metric:${k}`, !!f.ranges[k], `${esc(metricName(k))}${r ? `<em class="${rankCls(r, now.count)}">#${r}</em>` : ''}`); }).join('')}</div>${ks.filter(k => f.ranges[k]).map(slider).join('')}`;
  const keys = g => Object.keys(METRICS).filter(k => METRICS[k].group === g && (k !== 'clLine' || PRO_MARKETS[row.market].quoted !== false));
  const best = suggested(row.market).filter(k => METRICS[k].rank), rest = keys('opp').filter(k => !best.includes(k));
  const value = PRO_MARKETS[row.market].value, avg = l => mean(l.map(value));
  const mates = p.mates.filter(m => (history[m.id]?.length ?? 0) >= 3).sort((a, b) => (b.injury === 'Out') - (a.injury === 'Out') || history[b.id].length - history[a.id].length);
  const quick = [chip('split:h2h:true', !!f.h2h, `Contro ${esc(p.opp.abbreviation)}`), ...best.slice(0, 4).map(k => chip(`metric:${k}`, !!f.ranges[k], `${esc(metricName(k))} <em class="${rankCls(METRICS[k].rank(now, c, p.opp.id), now.count)}">#${METRICS[k].rank(now, c, p.opp.id) ?? '–'}</em>`)), ...SITUATIONS.slice(0, 3).map(([k, v, t]) => chip(`split:${k}:${v}`, f[k] === v, t)), chip('metric:min', !!f.ranges.min, 'Minuti')];
  $('sFilt').innerHTML = `<div class="quick"><div class="chips">${quick.join('')}</div>${Object.keys(f.ranges).map(slider).join('')}</div><div class="fhead" style="display:flex;justify-content:space-between;align-items:center;min-height:32px"><b>Filtri</b>${activeCount(f) || S.season !== seasonYear || f.last !== 10 ? act('clear', 'Azzera', 'btn') : ''}</div>
    <div class="fsec"><h4>Stagione</h4><div class="chips">${[[seasonYear, `${seasonYear - 1}/${seasonYear % 100}`], [seasonYear - 1, `${seasonYear - 2}/${(seasonYear - 1) % 100}`], [seasonYear - 2, `${seasonYear - 3}/${(seasonYear - 2) % 100}`], ['all', 'Tutte']].map(([y, t]) => chip(`season:${y}`, S.season === y, t)).join('')}</div></div>
    <div class="fsec"><h4>Partite</h4><div class="row">${[5, 10, 15, 20, 30].map(n => chip(`last:${n}`, f.last === n, n)).join('')}${chip('last:0', !f.last, 'Max')}<span class="stepper">${act('lstep:-1', '−')}<b>${f.last || 'Max'}</b>${act('lstep:1', '+')}</span></div></div>
    <div class="fsec"><h4>Difesa avversaria (1 = più dura)</h4>${metrics(best)}${S.more ? `<div style="height:6px"></div>${metrics(rest)}` : act('fmore', 'Tutte le difese', 'lk')}<div class="chips" style="margin-top:10px">${[[0, 'Stagione'], [5, 'Ultime 5'], [10, '10'], [15, '15']].map(([n, t]) => chip(`window:${n}`, S.window === n, t)).join('')}</div></div>
    <div class="fsec"><h4>Situazione</h4><div class="chips">${chip('split:h2h:true', !!f.h2h, `Solo contro ${esc(p.opp.abbreviation)}`)}</div>${sit(SITUATIONS.slice(0, 2))}${sit(SITUATIONS.slice(2, 7))}${sit(SITUATIONS.slice(7))}</div>
    <div class="fsec"><h4>Compagni con / senza</h4><div class="mates">${mates.map(m => { const on = avg(row.hist.filter(l => l.mates.has(m.id))), off = avg(row.hist.filter(l => !l.mates.has(m.id))), s = f.with.includes(m.id) ? 'with' : f.without.includes(m.id) ? 'without' : '', d = on == null || off == null ? null : off - on;
      return `<button type="button" class="mate ${s}" data-a="mate:${esc(m.id)}">${{ with: 'Con ', without: 'Senza ' }[s] ?? ''}${esc(m.name)}${m.injury === 'Out' ? '<small>FUORI</small>' : ''}<em class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${signed(d, 1)}</em></button>`; }).join('')}</div><p class="hint">Primo tocco con, secondo senza, terzo toglie. Il numero è quanto cambia la sua media quando il compagno manca.</p></div>
    <div class="fsec"><h4>Minuti e tiri</h4>${metrics(keys('stats'))}</div>
    <div class="fsec"><h4>Partita e quote</h4>${metrics(keys('splits'))}</div>`;
  $('sFilt').scrollTop = top;
}
function slider(k) {
  const r = S.f.ranges[k], vals = METRICS[k].rank ? [1, 30] : seasonHistory().map(l => METRICS[k].get(l, context())).filter(v => v != null);
  if (!vals.length) return `<p class="hint">${esc(metricName(k))}: nessun dato per queste partite.</p>`;
  const lo = Math.floor(Math.min(...vals)), hi = Math.ceil(Math.max(...vals)), at = [r[0] ?? lo, r[1] ?? hi];
  return `<div class="rng" data-key="${k}"><b>${esc(metricName(k))}<span>${num(at[0], 0)} - ${num(at[1], 0)}</span></b>${['Da', 'A'].map((t, i) => `<div class="range2"><span>${t}</span><input type="range" min="${lo}" max="${hi}" value="${at[i]}" style="--v:${(at[i] - lo) / (hi - lo || 1) * 100}" aria-label="${esc(metricName(k))}, ${t.toLowerCase()}"><b></b></div>`).join('')}${METRICS[k].rank ? `<div class="chips">${[['1', '10', 'Dure'], ['11', '20', 'Medie'], ['21', '30', 'Facili']].map(([a, b, t]) => act(`range:${k}:${a}:${b}`, t, 'chip sm', at[0] === +a && at[1] === +b)).join('')}</div>` : ''}</div>`;
}

function chart({ row, line, hist, value, c }) {
  const arr = hist.slice(0, 82).reverse(), bin = yes(row);
  if (!arr.length) return `<p style="color:var(--muted);padding:30px;text-align:center">${seasonNote || (PRO_MARKETS[row.market].plays && S.season !== seasonYear ? 'Quarti e tempi non ci sono nelle stagioni passate.' : 'Nessuna partita con questi filtri.')}</p>`;
  const W = innerWidth < 560 ? 380 : 640, H = 250, pl = 34, pr = 8, pt = 18, pb = 36, max = Math.ceil(Math.max(line * 1.4, ...arr.map(value), 1));
  const bw = (W - pl - pr) / Math.max(arr.length + 1, 6), y = v => pt + (H - pt - pb) * (1 - v / max), few = arr.length <= 15;
  const txt = (x, yy, t, fill, size, more = '') => `<text x="${x}" y="${yy}" fill="${fill}" font-size="${size}" text-anchor="middle" ${more}>${t}</text>`;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Partite">`, labels = '';
  arr.forEach((l, i) => {
    const v = value(l), x = pl + i * bw + bw * .15, w = bw * .7, top = Math.min(y(v), y(0) - 2), on = S.sel === l.gameId, d = when(l.date, { day: 'numeric', month: 'numeric' });
    s += `<rect data-gi data-a="sel:${esc(l.gameId)}" role="button" tabindex="0" aria-label="${esc(`${d} ${l.opp}: ${v}`)}" x="${x}" y="${top}" width="${w}" height="${y(0) - top}" rx="3" fill="url(#sf-${v > line ? 'over' : 'under'})" opacity="${on ? 1 : .9}" ${on ? 'stroke="#fff" stroke-width="2"' : ''}/>`;
    if (few) labels += txt(x + w / 2, top - 4, bin ? (v ? 'Sì' : 'No') : v, '#e8edf7', 11.5, 'stroke="#0b101b" stroke-width="3" paint-order="stroke" font-weight="700" pointer-events="none"');
    if (few || i % Math.ceil(28 / bw) === 0) s += txt(x + w / 2, H - 20, esc(l.opp), '#c3cce0', 10);
    if (few) s += txt(x + w / 2, H - 7, d, '#c3cce0', 9);
  });
  const xi = pl + arr.length * bw + bw * .15, wi = bw * .7;
  s += `<rect x="${xi}" y="${y(line)}" width="${wi}" height="${y(0) - y(line)}" rx="3" fill="none" stroke="#e8edf7" stroke-dasharray="4 3"/>${txt(xi + wi / 2, (y(line) + y(0)) / 2 + 5, '?', '#e8edf7', 14, 'font-weight="800"')}${txt(xi + wi / 2, H - 20, esc(row.player.opp.abbreviation), '#ffb067', 10)}${txt(xi + wi / 2, H - 7, when(row.start, { day: 'numeric', month: 'numeric' }), '#ffb067', 9)}`;
  if (S.blue) {
    const vs = arr.map(l => METRICS[S.blue].get(l, c)), known = vs.filter(v => v != null);
    if (known.length) {
      const lo = Math.min(...known), hi = Math.max(...known), yy = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo || 1)), pts = vs.flatMap((v, i) => v == null ? [] : [[pl + i * bw + bw / 2, yy(v)]]);
      s += `<polyline points="${pts.map(q => q.join()).join(' ')}" fill="none" stroke="#60a5fa" stroke-width="2" pointer-events="none"/>${pts.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="3" fill="#60a5fa" pointer-events="none"/>`).join('')}`;
    }
  }
  return `${s}<line x1="${pl}" x2="${W - pr}" y1="${y(line)}" y2="${y(line)}" stroke="#ff7a1a" stroke-width="2" stroke-dasharray="6 5" pointer-events="none"/>${labels}<rect x="0" y="${y(line) - 9}" width="${pl - 1}" height="18" rx="9" fill="#0b0f17" stroke="#ff7a1a"/>${txt((pl - 1) / 2, y(line) + 4, num(line), '#ff7a1a', 11, 'font-weight="700"')}</svg>`;
}
const plot = v => `${chart(v)}<p class="sub" style="margin:4px 0;font-size:12px;color:var(--muted)">Media ${num(mean(v.hist.map(v.value)))}, mediana ${num(median(v.hist.map(v.value)))}. Tocca una barra per la partita.</p>${gameBox(v)}`;
function advanced() {
  const { ranges } = S.f, list = Object.entries(METRICS).filter(([k]) => !ranges[k] && (k !== 'clLine' || PRO_MARKETS[S.row.market].quoted !== false));
  const names = { opp: 'Difesa avversaria (1 = più dura)', stats: 'Minuti e tiri', splits: 'Partita e quote' }, on = Object.keys(ranges);
  return `<div class="thr"><label for="adv">Filtri avanzati</label><select id="adv"><option value="">Scegli un filtro</option>${Object.entries(names).map(([g, t]) => `<optgroup label="${t}">${list.filter(([, m]) => m.group === g).map(([k]) => `<option value="${k}">${esc(metricName(k))}</option>`).join('')}</optgroup>`).join('')}</select>${on.map(k => act(`metric:${k}`, `${esc(metricName(k))} ✕`, 'chip sm', true)).join('')}</div>${on.length ? `<div class="advBox">${on.map(slider).join('')}</div>` : ''}`;
}
function gameBox({ hist, value, line, row }) {
  const l = hist.find(x => x.gameId === S.sel);
  if (!l) return '';
  const cells = [['MIN', l.min], ['PTS', l.pts], ['REB', l.reb], ['AST', l.ast], ['3PM', l.tpm], ['TIRI', `${l.fgm}/${l.fga}`], ['LIBERI', `${l.ftm}/${l.fta}`], ['STL', l.stl], ['BLK', l.blk], ['PERSE', l.to], ['FALLI', l.pf], ['CHIUSURA', num(l.cl?.[row.market]?.line)]], v = value(l);
  return `<div class="gdet"><div class="gh"><span>${when(l.date, { day: 'numeric', month: 'long' })} ${l.home ? 'vs' : '@'} ${esc(l.opp)}</span><span class="res" style="background:var(--card2)">${l.margin > 0 ? 'Vinta' : 'Persa'} di ${Math.abs(l.margin)}</span></div><div class="gg">${cells.map(([k, x]) => `<div>${k}<b>${x}</b></div>`).join('')}</div>${yes(row) ? '' : `<p style="margin-top:8px">${NAMES[row.market]}: <b class="${v > line ? 'up' : 'dn'}">${v}</b> contro ${num(line)}</p>`}</div>`;
}

const grid = (heads, body) => `<div class="scroll"><table><thead><tr>${heads.map((h, i) => `<th scope="col" class="${i ? '' : 'l'}">${h}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map((x, i) => `<td class="${i ? '' : 'l'}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const date = d => when(d, { day: 'numeric', month: 'short' });
const kpi = (v, t, cls = '') => `<div class="kpi"><b class="${cls}">${v}</b><small>${t}</small></div>`;

// Mappa di tiro di MyNbaPrediction. Media = tutti i tiri NBA della stagione.
let leagueShots = null;
const toShot = ([x, y, v, ok]) => ({ x, y, v, ok }), near = s => Math.hypot(s.x - 25, s.y) < 36;
const shotsOf = lines => lines.flatMap(l => l.shots ?? []).map(toShot).filter(near);
function shotMap(p) {
  const all = Object.values(history).flat();
  leagueShots ??= MNPTiro.conta(shotsOf(all));
  const cut = l => S.shotN ? l.slice(0, S.shotN) : l, lastOpp = new Set(cut(recent.filter(g => g.home.id === p.opp.id || g.away.id === p.opp.id)).map(g => g.id));
  const opp = esc(p.opp.abbreviation), against = () => shotsOf(all.filter(l => l.oppId === p.opp.id && (S.shotBy === 'c' || lastOpp.has(l.gameId))));
  const def = S.shotBy === 'd', shots = def ? against() : shotsOf(cut(history[p.id] ?? [])), z = MNPTiro.conta(shots), ref = S.shotBy === 'c' ? MNPTiro.conta(against()) : leagueShots;
  const seg = (a, list, cur) => `<div class="seg">${list.map(([v, t]) => act(`${a}:${v}`, t, cur === v ? 'n' : '', cur === v)).join('')}</div>`, name = def ? `Difesa di ${opp}` : esc(p.name);
  return `<h2>${def ? `Dove concede ${opp}?` : 'Da dove segna meglio?'}</h2><div class="row" style="flex-wrap:wrap">${seg('shotBy', [['g', 'Giocatore'], ['c', `Contro ${opp}`], ['d', `Difesa ${opp}`]], S.shotBy)}${seg('shotN', [[5, 'L5'], [10, 'L10'], [20, 'L20'], [0, 'Stagione']], S.shotN)}</div>
    ${shots.length ? `<div class="smap"><figure class="tiro"><figcaption>Quanto segna</figcaption><p class="zdet" aria-live="polite">${TIRO.riassunto(z, ref, def)}Tocca una zona per i dettagli.</p>${TIRO.zone(`${name}: percentuali per zona`, z, ref, S.shotBy === 'c' ? `Quanto concede ${opp}` : 'La media NBA')}${TIRO.legenda(false, def)}</figure><figure class="tiro"><figcaption>Dove tira</figcaption>${TIRO.palle(`${name}: dove si tira`, shots, z, ref)}${TIRO.legenda(true, def)}</figure></div><p class="tnote">${shots.length} tiri di questa stagione, confrontati con ${S.shotBy === 'c' ? `quelli concessi da ${opp}` : 'la media NBA'}.</p>` : '<div class="empty">Nessun tiro in queste partite.</div>'}`;
}

const PANES = {
  and(v, avg) {
    const { row, line, all, hist, value } = v, rate = l => overRate(l, row.market, line), k = (l, t) => kpi(pct(rate(l)), t, rateCls(rate(l))), m = l => num(mean(l.map(value)));
    const closed = hist.filter(l => l.cl?.[row.market]), beat = closed.filter(l => value(l) > l.cl[row.market].line).length;
    return `<div class="chart"><div class="chartHead"><span>${NAMES[row.market]}${activeCount(S.f) ? ', partite filtrate' : ''}</span><div class="seg">${[5, 10, 15, 20, 30, 0].map(n => act(`last:${n}`, n ? `L${n}` : 'Max', S.f.last === n ? 'n' : '', S.f.last === n)).join('')}</div></div>
      ${yes(row) ? '' : `<div class="thr"><span>Linea</span>${act('step:-1', '−')}<b>${num(line)}</b>${act('step:1', '+')}${line !== row.line ? act('step:0', `Torna a ${num(row.line)}`, '', true) : ''}</div>`}
      ${advanced()}
      <div id="plot">${plot(v)}</div></div>
      <div class="kpis">${k(row.hist, 'Stag.')}${k(row.hist.filter(l => l.oppId === row.player.opp.id), 'Contro')}${k(all.slice(0, 5), 'L5')}${k(all.slice(0, 10), 'L10')}${k(all.slice(0, 20), 'L20')}${k(all, `Tutte (${all.length})`)}</div>
      <div class="splits">${kpi(m(all.filter(l => l.home)), 'Media in casa')}${kpi(m(all.filter(l => !l.home)), 'In trasferta')}${kpi(closed.length ? `${beat}/${closed.length}` : '–', 'Oltre la chiusura')}</div>`;
  },
  tiri({ row: { player: p } }) {
    const own = history[p.id] ?? [], opp = esc(p.opp.abbreviation), pts = ZONES.map((_, i) => own.reduce((t, l) => t + l.zones[i][0] * (i > 2 ? 3 : 2), 0)), sum = pts.reduce((a, b) => a + b, 0), dz = i => defense.zones[i][p.opp.id];
    const tone = r => ({ up: 'good', dn: 'bad' })[rankCls(r)] ?? 'mid', col = r => ({ up: '#4ade80', dn: '#f87171' })[rankCls(r)] ?? '#facc15';
    const shape = [[5, 'M0 142H30A237.5 237.5 0 0 0 470 142H500V380H0Z', 250, 330], [2, 'M30 0V142A237.5 237.5 0 0 0 470 142V0Z', 102, 120], [3, 'M0 0H30V142H0Z', 44, 45], [4, 'M470 0H500V142H470Z', 456, 45], [1, 'M170 0H330V190H170Z', 250, 135], [0, 'M205 0V48A45 45 0 0 0 295 48V0Z', 250, 36]];
    const zones = sum ? `<svg class="court" viewBox="0 0 500 380" role="img" aria-label="${esc(ZONES.map((z, i) => `${z} ${pct(pts[i] / sum)}, difesa ${dz(i)}`).join('; '))}">${shape.map(([i, d]) => `<path class="${tone(dz(i))}" d="${d}"/>`).join('')}${shape.map(([i, , x, y]) => `<g transform="translate(${x} ${y})"><text>${pct(pts[i] / sum)}</text><text class="sub" y="17">#${dz(i)}</text></g>`).join('')}</svg>` : '<p class="nota">Nessun tiro in questa stagione.</p>';
    const data = nbaPlays[nameKey(p.name)], rank = (l, i) => l[i].indexOf(p.opp.abbreviation) + 1 || null;
    let play = '<p class="nota">La NBA non pubblica questi dati per lui.</p>';
    if (data) {
      const list = [...Object.entries(data[0]).map(([i, x]) => [PLAYS[i], x, rank(NBA_PLAYS.plays, i)]), ['Tiri liberi', mean(own.map(l => l.ftm)) ?? 0, defense.fta[p.opp.id]]].sort((a, b) => b[1] - a[1]), tot = list.reduce((t, x) => t + x[1], 0), shots = Object.entries(data[1]), all = shots.reduce((t, x) => t + x[1], 0) || 1;
      play = `<div class="gp">${list.map(([n, x, r]) => `<div><span>${n}</span><i><u style="width:${x / list[0][1] * 100}%"></u></i><b>${num(x)}</b><small>${pct(x / tot)}</small><em class="${rankCls(r)}">${r ? `#${r}` : '–'}</em></div>`).join('')}</div>
        <h2>Tipo di tiro</h2><div class="shots">${shots.map(([i, x]) => { const r = rank(NBA_PLAYS.shots, i); return `<div style="flex:${x / all};--c:${col(r)}"><b>${pct(x / all)}</b>${SHOTS[i]}<small>#${r}</small></div>`; }).join('')}</div><p class="sub" style="margin-top:10px">Punti a partita, dati NBA del ${when(NBA_PLAYS.date, { day: 'numeric', month: 'long' })}.</p>`;
    }
    return `<p class="nota" style="margin-top:14px">Il numero con # è la difesa di ${opp}: <b class="dn">1 la più dura</b>, <b class="up">30 la più facile</b>.</p>${shotMap(p)}<h2>Da dove arrivano i suoi punti</h2><div class="box">${zones}<p class="sub" style="margin-top:10px">Quota dei suoi punti su azione da ogni zona.</p></div><h2>Tipi di gioco</h2><div class="box">${play}</div>`;
  },
  mat({ row, line, value }) {
    const { player: p, market, m, hist } = row, opp = esc(p.opp.abbreviation), vs = hist.filter(l => l.oppId === p.opp.id), sim = yes(row) || !hist.length ? [] : similarPlayers(history, p.id, market, p.opp.id).slice(0, 10);
    const cell = (t, r) => `<div>${esc(t)}<b class="${rankCls(r)}">#${r}</b></div>`;
    return `<h2>Matchup contro ${opp}</h2>${m ? `<div class="box"><div class="mBig">${ring(m)}<div><b style="font-size:16px">${NAMES[market]} concessi ${ROLES[p.pos]}: #${m.rank} su ${defense.count}</b><br><span class="sub">1 è la difesa più dura, ${defense.count} la più facile.</span></div></div>
      <div class="defRow">${ORDER.filter(k => !PRO_MARKETS[k].yesNo).map(k => { const x = matchup(defense, p.pos, k, p.opp.id); return `<div>${PRO_MARKETS[k].label}<b style="color:${gradeCol(x.score)}">${x.grade}</b></div>`; }).join('')}</div></div>
      <h2>Difesa di ${opp}</h2><div class="box"><div class="defRow" style="margin:0">${Object.keys(METRICS).filter(k => METRICS[k].rank && !['rPos', 'rZone'].includes(k)).map(k => cell(METRICS[k].label.replace(' concessi', '').replace(' concesse', ''), METRICS[k].rank(defense, row.ctx, p.opp.id))).join('')}</div></div>` : ''}
      <h2>Precedenti</h2>${vs.length ? grid(['Data', 'Min', NAMES[market], 'Punti', 'Rimb.', 'Assist'], vs.map(l => [date(l.date), l.min, `<b class="${value(l) > line ? 'up' : 'dn'}">${value(l)}</b>`, l.pts, l.reb, l.ast])) : '<div class="empty">Nessuna partita contro di loro in questa stagione.</div>'}
      ${sim.length ? `<h2>Giocatori simili contro ${opp}</h2><p class="secHint">In media ${signed(mean(sim.map(s => s.value - s.avg)), 1)} rispetto al loro solito.</p>${grid(['Giocatore', 'Data', 'Linea', NAMES[market], 'Sua media'], sim.map(s => [esc(s.name), date(s.date), num(s.line), `<b class="${s.line == null ? '' : s.value > s.line ? 'up' : 'dn'}">${s.value}</b>`, num(s.avg)]))}` : ''}`;
  },
  quo({ row, line, hist, value }) {
    const { market, player: p } = row, ladder = [...row.alts, ...(row.odds && !row.alts.some(a => a.line === row.line) ? [row] : [])].sort((a, b) => a.line - b.line);
    const impact = yes(row) ? [] : mateImpact(row.hist, market, p.mates).slice(0, 8), others = rows.filter(r => r.player.id === p.id && r.gameId === row.gameId && r.market !== market && r.odds).map(r => ({ market: r.market, line: r.line })), pairs = correlate(row.hist, market, line, others);
    return `<h2>Tutte le linee</h2>${ladder.length ? grid(['Over', 'Quota', 'Riuscito', 'Serve', 'Differenza'], ladder.map(a => { const r = overRate(hist, market, a.line), d = r == null ? null : (r - 1 / a.odds) * 100; return [act(`line:${a.line}`, yes(row) ? 'Sì' : num(a.line), 'chip sm', a.line === line), num(a.odds, 2), pct(r), pct(1 / a.odds), `<b class="${d > 0 ? 'up' : 'dn'}">${signed(d)}</b>`]; })) : '<div class="empty">Nessuna quota per questa giocata.</div>'}
      ${impact.length ? `<h2>Quando manca un compagno</h2><p class="secHint">${NAMES[market]} ogni 36 minuti.</p>${grid(['Compagno', 'Con', 'Senza', 'Differenza', 'Assenze'], impact.map(i => [esc(i.name) + (i.injury === 'Out' ? ' <span class="tag dub">FUORI</span>' : ''), num(i.on), num(i.off), `<b class="${i.diff > 0 ? 'up' : 'dn'}">${signed(i.diff, 1)}</b>`, i.games]))}` : ''}
      ${pairs.length && pairs[0].n ? `<h2>Se esce questo Over</h2>${grid(['Altro Over', 'Quando esce', 'Di solito'], pairs.map(x => [`${NAMES[x.market]} ${num(x.line)}`, pct(x.when), pct(x.base)]))}` : ''}
      <h2>Partite</h2>${grid(['Data', 'Avversario', NAMES[market], 'Linea', 'Min', 'Scarto'], hist.map(l => [date(l.date), `${l.home ? 'vs' : '@'} ${esc(l.opp)}`, `<b class="${value(l) > line ? 'up' : 'dn'}">${value(l)}</b>`, num(l.cl?.[market]?.line), l.min, signed(l.margin)]))}`;
  },
};

// ---------- Preferiti ----------
function drawFavs() {
  const today = rows.filter(starred), rest = store.favs.filter(k => !rows.some(r => r.key === k));
  $('favs').innerHTML = !store.favs.length ? '<div class="empty">Apri un giocatore e tocca la stella per trovarlo qui.</div>' : `<div class="prl">${today.map(card).join('')}</div>${rest.length ? `<h2>Oggi non giocano</h2><div class="hlist">${rest.map(k => { const [id, m] = k.split('|'); return `<div class="hrow"><div class="txt"><div class="t1">${esc(history[id]?.[0].name ?? 'Giocatore')}</div><div class="t2">${NAMES[m]}</div></div>${act(`unfav:${k}`, 'Togli', 'btn')}</div>`; }).join('')}</div>` : ''}`;
}

// ---------- Le mie giocate ----------
const live = {}, parlay = new Set();
async function refreshPicks() {
  const open = store.picks.filter(p => !p.result && new Date(p.start) < Date.now());
  await pool(new Set(open.map(p => p.gameId)), async id => {
    try {
      const cached = games.get(id), summary = cached ? null : await getJson(`${NBA}/summary?event=${id}`), status = summary?.header.competitions[0].status.type, game = cached ?? parseGame(summary);
      for (const p of open.filter(o => o.gameId === id)) {
        const { result, value } = gradePick(p, game);
        if (cached || status.completed) Object.assign(p, { result, value }); else live[p.id] = { value: value ?? 0, clock: status.shortDetail };
      }
    } catch { /* si riprova al giro successivo; la giocata resta aperta */ }
  });
  persist(); drawPicks();
}
function drawPicks() {
  // Non ridisegnare mentre si scrive quota o puntata.
  if ($('picks').contains(document.activeElement) && document.activeElement.type === 'number') return;
  const closed = store.picks.filter(p => p.result && p.result !== 'void' && p.odds), won = closed.filter(p => p.result === 'win').length;
  const profit = closed.reduce((t, p) => t + (p.result === 'win' ? p.stake * (p.odds - 1) : -p.stake), 0), staked = closed.reduce((t, p) => t + p.stake, 0), legs = store.picks.filter(p => parlay.has(p.id) && p.odds && !p.result);
  const stat = (v, t) => `<div class="expStat"><b>${v}</b><span>${t}</span></div>`;
  $('picks').innerHTML = !store.picks.length ? '<div class="empty">Apri un giocatore e premi «Aggiungi alle mie giocate» per seguirlo qui.</div>' : `<div class="expGrid" style="margin-bottom:14px">${stat(`${won}/${closed.length}`, 'vinte')}${stat(signed(profit, 2), 'unità di profitto')}${stat(staked ? pct(profit / staked) : '–', 'rendimento')}${stat(legs.length ? num(legs.reduce((t, p) => t * p.odds, 1), 2) : '–', `quota multipla (${legs.length})`)}</div>
    ${store.picks.map((p, i) => `<div class="box bet"><div><b>${esc(p.name)}</b><div class="sub">${NAMES[p.market]} Over ${num(p.line)}, ${esc(p.vs)}, ${when(p.start, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div>
      <div class="res ${p.result === 'win' ? 'up' : p.result === 'loss' ? 'dn' : ''}">${p.result ? { win: 'Vinta', loss: 'Persa', void: 'Annullata' }[p.result] + (p.value == null ? '' : ` (${p.value})`) : live[p.id] ? `${live[p.id].value} su ${num(p.line)}<div class="sub">${esc(live[p.id].clock)}</div><progress max="${p.line + .5}" value="${live[p.id].value}"></progress>` : 'In attesa'}</div>
      <div class="fin"><label>Quota <input type="number" min="1.01" step="0.01" data-pick="odds:${i}" value="${p.odds?.toFixed(2) ?? ''}"></label><label>Unità <input type="number" min="0" step="0.5" data-pick="stake:${i}" value="${p.stake}"></label>${p.result ? '' : `<label class="toggle"><input type="checkbox" data-pick="leg:${i}" ${p.odds ? '' : 'disabled'} ${parlay.has(p.id) ? 'checked' : ''}> Multipla</label>`}</div>${act(`unpick:${i}`, 'Togli', 'btn')}</div>`).join('')}
    <p class="tnote">È un registro personale: l'app non piazza scommesse. La quota della multipla è il prodotto delle singole; nella stessa partita il bookmaker ne offre una diversa.</p>`;
}

// ---------- navigazione ed eventi ----------
const DRAW = { home: drawHome, best: drawBest, props: drawProps, fav: drawFavs, picks: () => { drawPicks(); refreshPicks(); } };
function goTab(tab) {
  st.tab = tab;
  for (const k of Object.keys(DRAW)) $(`tab-${k}`).classList.toggle('hidden', k !== tab);
  document.querySelectorAll('nav.tabs button').forEach(b => { const on = b.dataset.a === `tab:${tab}`; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  if (ready && rows.length) DRAW[tab]();
  scrollTo(0, 0);
}
const toggleFav = key => { store.favs = store.favs.includes(key) ? store.favs.filter(k => k !== key) : [...store.favs, key]; persist(); };
const setLine = v => { S.line = Math.max(.5, v); S.sel = null; drawSheet(true); };
const redraw = () => { S.sel = null; drawSheet(); };
const ACT = {
  tab: goTab,
  best: m => { st.best = m; drawBest(); },
  goto: id => { st.game = id; goTab('props'); },
  game: id => { st.game = id; st.shown = 40; DRAW[st.tab](); },
  market: m => { st.market = m; st.shown = 40; drawProps(); },
  view: v => { st.view = v; drawProps(); },
  sort: k => { st.dir = st.sort === k ? -st.dir : -1; st.sort = k; $('sort').value = k; drawList(); },
  panel: () => { st.panel = !st.panel; drawPanel(); refresh(); document.querySelectorAll('[data-a=panel]').forEach(b => b.setAttribute('aria-expanded', st.panel)); },
  more: () => { st.shown += 40; drawList(); },
  xdel: k => { delete st.f.ranges[k]; drawPanel(); refresh(); },
  xclear: () => { st.f = { window: 'l10', min: 0, grade: 0, odds: '', favs: false, hideOut: true, hideDoubt: false, ranges: {} }; st.preset = ''; drawPanel(); refresh(); },
  save: () => { const n = $('presetName').value.trim(); if (!n) { $('presetName').focus(); return; } store.presets[n] = { ...structuredClone(st.f), markets: [st.market] }; persist(); st.preset = n; drawPanel(); },
  unsave: () => { delete store.presets[st.preset]; persist(); st.preset = ''; drawPanel(); },
  open: i => openRow(rows[i]),
  advice: i => openRow(advice[i].row),
  pastDay: d => { pastDay = d; drawPast(); $('aiPast').querySelector('.esG[aria-pressed=true]').focus({ preventScroll: true }); },
  close: () => window.history.back(),
  fav: () => { toggleFav(S.row.key); drawSheet(true); DRAW[st.tab === 'picks' ? 'home' : st.tab](); },
  unfav: k => { toggleFav(k); drawFavs(); },
  track: () => {
    const { row, line } = S, id = `${row.gameId}|${row.key}|${line}`, b = $('sHead').querySelector('[data-a=track]');
    if (!store.picks.some(p => p.id === id)) { store.picks.unshift({ id, playerId: row.player.id, name: row.name, market: row.market, line, odds: view().odds, stake: 1, gameId: row.gameId, start: row.start, vs: `${row.player.team} ${row.player.home ? 'vs' : '@'} ${row.player.opp.abbreviation}` }); persist(); }
    b.textContent = $('say').textContent = 'Aggiunta alle tue giocate';
    if (st.tab === 'picks') drawPicks();
  },
  unpick: i => { store.picks.splice(i, 1); persist(); drawPicks(); },
  shotBy: v => { S.shotBy = v; drawSheet(true); },
  shotN: n => { S.shotN = Number(n); drawSheet(true); },
  verify: i => {
    const x = advice[i], card = $('aiList').querySelectorAll('.aiCard')[i], [line, odds] = [...card.querySelectorAll('.aiIn input')].map(e => e.valueAsNumber), out = card.querySelector('.aiChk');
    out.classList.remove('hidden');
    if (!(line > 0) || !(odds > 1)) { out.textContent = 'Scrivi la linea e la quota del tuo bookmaker, per esempio 18,5 e 1,85.'; return; }
    const model = overProb(x.row.values, x.row.projection, line), pr = Math.min(model, .5 * model + .5 / odds), hits = x.row.values.slice(0, 10).filter(v => v > line).length, ev = odds * pr;
    const [t, c] = ev >= 1.05 && hits >= 5 ? ['CONVIENE', 'up'] : ev >= 1 ? ['AL LIMITE', 'md'] : ['NON CONVIENE', 'dn'];
    out.innerHTML = `Over ${num(line)} a ${num(odds, 2)}: <b class="${c}">${t}</b>. Probabilità ${pct(pr)}, ${hits} su 10 nelle ultime, conviene da ${num(1 / pr, 2)}.`;
  },
  fopen: () => { S.fopen = !S.fopen; drawSheet(); },
  fmore: () => { S.more = true; drawFilters(view()); },
  stab: t => { S.tab = t; drawSheet(true); },
  last: n => { S.f.last = Number(n); redraw(); },
  lstep: d => { S.f.last = Math.max(1, (S.f.last || view().all.length) + Number(d)); redraw(); },
  season: s => { S.sel = null; setSeason(s === 'all' ? s : Number(s)); drawSheet(); },
  window: n => { S.window = Number(n); redraw(); },
  split: (k, v) => { const x = v === 'true' ? true : v; S.f[k] = S.f[k] === x ? undefined : x; redraw(); },
  metric: k => { const r = S.f.ranges; if (r[k]) { delete r[k]; if (S.blue === k) S.blue = ''; } else { r[k] = nearRange(k); S.blue = k; } redraw(); },
  range: (k, a, b) => { S.f.ranges[k] = [Number(a), Number(b)]; redraw(); },
  mate: id => { const { f, row } = S, now = f.with.includes(id) ? 'with' : f.without.includes(id) ? 'without' : '', next = { '': 'with', with: 'without', without: '' }[now]; f.with = f.with.filter(x => x !== id); f.without = f.without.filter(x => x !== id); if (next) f[next].push(id); redraw(); },
  clear: () => { S.f = noFilters(); S.window = 0; S.blue = ''; S.sel = null; setSeason(seasonYear); },
  step: d => setLine(Number(d) ? S.line + Number(d) : S.row.line),
  line: v => setLine(Number(v)),
  sel: id => { S.sel = S.sel === id ? null : id; drawSheet(true); },
};
document.addEventListener('click', e => {
  const zone = e.target.closest('[data-z]');
  if (zone) { zone.closest('figure').querySelector('.zdet').textContent = zone.dataset.z; return; }
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const [name, ...args] = b.dataset.a.split(':'), box = b.closest('[id]')?.id;
  const x = b.parentElement?.scrollLeft;
  ACT[name](...args);
  // Il riquadro è stato ridisegnato: fuoco e scorrimento tornano dov'erano.
  if (!b.isConnected) {
    const again = box && $(box)?.querySelector(`[data-a="${CSS.escape(b.dataset.a)}"]`);
    if (again) { again.focus({ preventScroll: true }); if (x) again.parentElement.scrollLeft = x; }
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && isOpen()) window.history.back();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-a]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
document.addEventListener('input', e => {
  const t = e.target, rng = t.closest('.rng');
  if (t.id === 'search') { st.q = t.value; st.shown = 40; drawList(); }
  else if (t.id === 'sort') { st.sort = t.value; st.dir = -1; drawList(); }
  else if (t.id === 'adv') { if (t.value) ACT.metric(t.value); }
  else if (rng) {
    const [a, b] = [...rng.querySelectorAll('input')].map(i => i.valueAsNumber), lo = Math.min(a, b), hi = Math.max(a, b);
    t.style.setProperty('--v', (t.value - t.min) / (t.max - t.min || 1) * 100);
    rng.querySelector('span').textContent = `${num(lo, 0)} - ${num(hi, 0)}`;
    S.f.ranges[rng.dataset.key] = [lo > Number(t.min) ? lo : null, hi < Number(t.max) ? hi : null];
    S.sel = null;
    if (t.closest('#sBody')) { drawSheet(false, true); return; }
    drawSheet(true); // il cursore non va ridisegnato mentre si trascina
  } else if (t.dataset.x) { const [k, i] = t.dataset.x.split(':'); st.f.ranges[k][i] = Number.isNaN(t.valueAsNumber) ? null : t.valueAsNumber; refresh(); }
  else if (t.dataset.f === 'add') { if (t.value) { st.f.ranges[t.value] = [null, null]; drawPanel(); refresh(); } }
  else if (t.dataset.f === 'preset') applyPreset(t.value);
  else if (t.dataset.f) { st.f[t.dataset.f] = t.type === 'checkbox' ? t.checked : ['min', 'grade'].includes(t.dataset.f) ? Number(t.value) : t.value; refresh(); }
});
document.addEventListener('change', e => {
  if (e.target.closest('#sBody .rng')) { drawSheet(); return; }
  if (!e.target.dataset.pick) return;
  const [k, i] = e.target.dataset.pick.split(':'), p = store.picks[i], v = e.target.valueAsNumber;
  if (k === 'leg') parlay[e.target.checked ? 'add' : 'delete'](p.id); else p[k] = k === 'odds' ? (v > 1 ? v : null) : Math.max(0, v || 0);
  persist(); e.target.blur(); drawPicks();
});
// Rotellina del mouse sulle barre che scorrono di lato.
addEventListener('wheel', e => { const b = !e.deltaX && !e.ctrlKey && e.target.closest?.('.pillbar,.games,.shTabs'); if (!b) return; const x = b.scrollLeft; b.scrollLeft += e.deltaY; if (b.scrollLeft !== x) e.preventDefault(); }, { passive: false });
setInterval(() => { if (st.tab === 'picks' && !document.hidden) refreshPicks(); }, 30000);

const ui = {
  progress(text, part) { $('load').innerHTML = `${esc(text)}<br><progress class="loadBar" max="1" ${part == null ? '' : `value="${part}"`}></progress>`; },
  ready() {
    const notes = [...problems, ...(missing.length ? [`Quote non ancora uscite: ${missing.join(', ')}.`] : [])];
    $('load').className = rows.length ? (notes.length ? 'nota' : 'hidden') : 'empty';
    $('load').textContent = notes.join(' ') || 'Le quote di oggi non sono ancora uscite. Riprova più tardi.';
    goTab(st.tab);
  },
  lines() { if (S && isOpen()) drawSheet(); },
};
$('today').textContent = when(new Date(), { weekday: 'short', day: 'numeric', month: 'short' });
load();
