// Mappa di tiro di MyNbaPrediction (github.com/Avode05/mynbaprediction), ripresa com'è. Prima i calcoli, poi i disegni.
globalThis.MNPTiro = (() => {
  const ZONE = { rim: 'sotto canestro', ml: 'da due, lato sinistro', mlc: 'da due, centro-sinistra', mc: 'da due, al centro', mrc: 'da due, centro-destra', mr: 'da due, lato destro', c3l: 'tripla, angolo sinistro', c3r: 'tripla, angolo destro', w3l: 'tripla da sinistra', w3c: 'tripla centrale', w3r: 'tripla da destra' };
  const ang = (x, y) => Math.atan2(x - 25, y) * 180 / Math.PI;   // 0 = di fronte al canestro
  function zona(x, y, valore) {
    const a = ang(x, y);
    if (valore === 3) return y <= 8.95 ? (x < 25 ? 'c3l' : 'c3r') : a < -22 ? 'w3l' : a > 22 ? 'w3r' : 'w3c';
    if (Math.hypot(x - 25, y) <= 8) return 'rim';
    return a < -54 ? 'ml' : a < -18 ? 'mlc' : a <= 18 ? 'mc' : a <= 54 ? 'mrc' : 'mr';
  }
  // tiro: {x, y, v (2 o 3), ok}.
  const conta = tiri => { const z = Object.fromEntries(Object.keys(ZONE).map(k => [k, [0, 0]])); for (const t of tiri) { const c = z[zona(t.x, t.y, t.v)]; c[1]++; if (t.ok) c[0]++; } return z; };
  /* un tiro vale solo per la palla con il centro più vicino, e solo insieme a tiri della stessa zona: due colori non si mescolano */
  function gruppi(tiri, r = 1.2) {
    const w = r * Math.sqrt(3), h = r * 1.5, m = new Map();
    for (const t of tiri) {
      const j0 = Math.round(t.y / h); let best = null;
      for (let j = j0 - 1; j <= j0 + 1; j++) { const off = j & 1 ? w / 2 : 0, x = Math.round((t.x - off) / w) * w + off, y = j * h, d = (x - t.x) ** 2 + (y - t.y) ** 2; if (!best || d < best.d) best = { x, y, d, j }; }
      const z = zona(t.x, t.y, t.v), k = [best.x.toFixed(2), best.j, z].join('|'), e = m.get(k) || { x: best.x, y: best.y, z, n: 0 };
      e.n++; m.set(k, e);
    }
    return [...m.values()];
  }
  // scarto fra giocatore e riferimento, in punti percentuali; sotto 3 tiri non si giudica
  const scarto = (c, ref) => c[1] >= 3 && ref[1] >= 3 ? (c[0] / c[1] - ref[0] / ref[1]) * 100 : null;
  const livello = d => d == null ? null : d <= -10 ? 0 : d <= -4 ? 1 : d < 4 ? 2 : d < 10 ? 3 : 4;
  return { ZONE, zona, conta, gruppi, scarto, livello };
})();


if (typeof document !== 'undefined') globalThis.TIRO = (() => {
  const T = globalThis.MNPTiro, COL = { 0: ['#ff8a80', '#ef4444', '#8f1616'], 1: ['#ffc48a', '#fb923c', '#a84a0c'], 2: ['#fff09a', '#facc15', '#a87b06'], 3: ['#dcfb8f', '#a3e635', '#577f10'], 4: ['#7ff0a4', '#22c55e', '#0d6b30'], g: ['#a3acba', '#6b7280', '#414754'], v: ['#2b354b', '#1b2130', '#0e121b'] }, ORO = '#d8b25a';
  const TESTO = { rim: [25, 3.2], ml: [12, 2.6], mlc: [15.2, 13.4], mc: [25, 16.4], mrc: [34.8, 13.4], mr: [38, 2.6], c3l: [3.7, 6.7], c3r: [46.3, 6.7], w3l: [6.3, 23.5], w3c: [25, 28.6], w3r: [43.7, 23.5] };
  const FONDO = 35, Y = y => +(FONDO - y).toFixed(2), P = l => l.map(([x, y]) => `${x.toFixed(2)},${Y(y)}`).join(' ');
  // disegni comuni a tutte le mappe: le sfumature e la palla
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(COL).map(([k, [luce, tinta, ombra]]) => `<radialGradient id="mnpZ${k}" cx=".35" cy=".2" r=".95"><stop stop-color="${luce}"/><stop offset=".42" stop-color="${tinta}"/><stop offset="1" stop-color="${ombra}"/></radialGradient>`).join('')}<linearGradient id="mnpOro" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="12" y2="14" spreadMethod="reflect"><stop stop-color="#fff0b8"/><stop offset=".45" stop-color="${ORO}"/><stop offset="1" stop-color="#8a6420"/></linearGradient><g id="mnpPalla"><circle r="1"/><path d="M-1 0H1M0-1V1M-.68-.73Q-.12 0-.68 .73M.68-.73Q.12 0 .68 .73" fill="none" stroke="#05070c" stroke-opacity=".8" stroke-width=".13"/></g></defs></svg>`);

  const linee = c => `<g fill="none" stroke="${c}" stroke-width=".22"><rect x=".1" y=".1" width="49.8" height="40"/><path d="M3 40.25V${Y(8.95)}A23.75 23.75 0 0 1 47 ${Y(8.95)}V40.25"/><rect x="17" y="${Y(13.75)}" width="16" height="19"/><circle cx="25" cy="${Y(13.75)}" r="6"/><path d="M21 ${Y(0)}A4 4 0 0 1 29 ${Y(0)}"/><path d="M22 ${Y(-1.25)}H28" stroke-width=".4"/><circle cx="25" cy="${Y(0)}" r=".75"/></g>`;
  const pc = c => c[1] ? Math.round(c[0] / c[1] * 100) + '%' : '';
  const sfuma = (k, tipo) => `url(#mnp${tipo}${k})`, campione = k => `<i style="background:linear-gradient(135deg,${COL[k].join()})"></i>`;
  const voto = (c, ref) => { const l = T.livello(T.scarto(c, ref)); return l == null ? ['–', '#cbd5e1'] : ['FDCBA'[l], COL[l][1]]; };   // scarto dal riferimento, in punti: A da +10, B da +4, C in linea, D da −4, F da −10
  const svg = (nome, z, dentro) => `<svg viewBox="0 0 50 40.25" role="img" aria-label="${esc(nome)}. ${Object.keys(T.ZONE).filter(k => z[k][1]).map(k => `${T.ZONE[k]} ${z[k].join(' su ')}`).join(', ')}">${dentro}</svg>`;

  function palle(nome, tiri, z, ref, scritte) {
    const h = T.gruppi(tiri), n = h.map(e => e.n).sort((a, b) => a - b), mx = Math.max(4, n[Math.floor(n.length * .95)] || 0);   // palla piena: almeno 4 tiri
    const colore = Object.fromEntries(Object.keys(T.ZONE).map(k => [k, sfuma(T.livello(T.scarto(z[k], ref[k])) ?? 'g', 'Z')]));
    return svg(nome, z, linee(ORO + '99') + h.filter(e => e.y <= FONDO).map(e => `<use href="#mnpPalla" transform="translate(${e.x.toFixed(2)} ${Y(e.y)}) scale(${(1.15 * Math.min(1, Math.max(.6, Math.sqrt(e.n / mx)))).toFixed(2)})" fill="${colore[e.z]}"/>`).join('')
      + Object.keys(TESTO).filter(k => scritte && z[k][1] >= 3).map(k => { const [x, y] = k === 'rim' ? [25, -4.4] : k === 'c3l' ? [5.4, 9.8] : k === 'c3r' ? [44.6, 9.8] : k[0] === 'w' ? [TESTO[k][0], TESTO[k][1] + 6 - (k === 'w3c' ? 2.5 : 0)] : TESTO[k]; return `<text x="${x}" y="${Y(y)}" class="tx" style="fill:${voto(z[k], ref[k])[1]}">${voto(z[k], ref[k])[0]}</text>`; }).join(''));
  }

  // una zona spiegata a parole: tiri, percentuale, media e voto
  const Zona = k => T.ZONE[k][0].toUpperCase() + T.ZONE[k].slice(1);
  const spiega = (k, c, ref, media) => `${Zona(k)}: ${c[1] ? `${c[0]} tiri a segno su ${c[1]} (${pc(c)}).` : 'nessun tiro.'}${ref[1] ? ` ${media} da lì è ${pc(ref)}.` : ''}${T.scarto(c, ref) == null ? ' Troppo pochi tiri per dare un voto.' : ` Voto ${voto(c, ref)[0]}.`}`;
  function riassunto(z, ref, difesa) {
    const l = Object.keys(T.ZONE).map(k => [k, T.scarto(z[k], ref[k])]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]), dice = (t, x) => `<b>${t}:</b> ${T.ZONE[x[0]]}, ${pc(z[x[0]])} contro una media del ${pc(ref[x[0]])}. `;
    if (!l.length) return 'Troppo pochi tiri per dare un voto. ';
    const su = l[0], giu = l[l.length - 1];
    return (T.livello(su[1]) > 2 ? dice(difesa ? 'Concede di più' : 'Punto forte', su) : '') + (T.livello(giu[1]) < 2 ? dice(difesa ? 'Concede di meno' : 'Punto debole', giu) : '') || 'Nessuna zona si stacca dalla media. ';
  }

  function zone(nome, z, ref, media) {
    const arco = (a0, a1) => Array.from({ length: 13 }, (_, i) => { const a = (a0 + (a1 - a0) * i / 12) * Math.PI / 180; return [25 + 23.75 * Math.sin(a), 23.75 * Math.cos(a)]; });
    const lim = Math.atan2(22, 8.95) * 180 / Math.PI, t22 = Math.tan(22 * Math.PI / 180) * FONDO, C = [25, 0];
    const f = { w3l: [[0, FONDO], [25 - t22, FONDO], C, [0, 8.95]], w3c: [[25 - t22, FONDO], [25 + t22, FONDO], C], w3r: [[50, FONDO], [25 + t22, FONDO], C, [50, 8.95]],
      c3l: [[0, 8.95], [3, 8.95], [3, -5.25], [0, -5.25]], c3r: [[50, 8.95], [47, 8.95], [47, -5.25], [50, -5.25]],
      ml: [[3, -5.25], ...arco(-lim, -54), C, [25, -5.25]], mlc: [...arco(-54, -18), C], mc: [...arco(-18, 18), C], mrc: [...arco(18, 54), C], mr: [C, ...arco(54, lim), [47, -5.25], [25, -5.25]] };
    const col = k => sfuma(T.livello(T.scarto(z[k], ref[k])) ?? 'v', 'Z'), st = `stroke="url(#mnpOro)" stroke-width=".42" stroke-linejoin="round"`;
    return svg(nome, z, Object.entries(f).map(([k, l]) => `<polygon data-z="${esc(spiega(k, z[k], ref[k], media))}" points="${P(l)}" fill="${col(k)}" ${st}/>`).join('') + `<circle data-z="${esc(spiega('rim', z.rim, ref.rim, media))}" cx="25" cy="${Y(0)}" r="8" fill="${col('rim')}" ${st}/><g pointer-events="none">${linee('#ffffff66')}</g>`
      + Object.entries(TESTO).map(([k, [x, y]]) => `<g data-z="${esc(spiega(k, z[k], ref[k], media))}"><rect x="${x - 3.3}" y="${Y(y) - 2.2}" width="6.6" height="4.5" rx=".5" fill="#0b0f17e6" stroke="${ORO}" stroke-width=".14"/><text x="${x}" y="${Y(y) - .3}" class="tz b" style="fill:${voto(z[k], ref[k])[1]}">${voto(z[k], ref[k])[0]}</text><text x="${x}" y="${Y(y) + 1.6}" class="tz">${pc(z[k])}</text><title>${esc(spiega(k, z[k], ref[k], media))}</title></g>`).join(''));
  }

  const palla = r => `<svg viewBox="-1 -1 2 2" style="width:${r}px;height:${r}px"><use href="#mnpPalla" fill="url(#mnpZg)"/></svg>`;
  const legenda = (freq, difesa) => `<div class="tleg">${[4, 3, 2, 1, 0].map((l, i) => `<span>${campione(l)} <b>${'FDCBA'[l]}</b> ${(difesa ? ['concede molto', 'concede', 'nella media', 'concede poco', 'concede pochissimo'] : ['molto sopra la media', 'sopra', 'nella media', 'sotto', 'molto sotto'])[i]}</span>`).join('')}<span>${campione(freq ? 'g' : 'v')} meno di 3 tiri</span>${freq ? `<span>Pochi tiri ${palla(8)}${palla(12)}${palla(16)} molti</span>` : ''}</div>`;
  return { palle, zone, legenda, riassunto };
})();
if (typeof module !== 'undefined') module.exports = globalThis.MNPTiro;
