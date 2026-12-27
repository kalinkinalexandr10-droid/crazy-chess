// Правила безумных шахмат. Чистые функции: одинаковые действия дают одинаковое состояние
// на обоих концах онлайн-партии, поэтому вся случайность берётся из state.rng.
import { CARDS, CARD_IDS, EVENTS } from './cards.js';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
export const MAX_EN = 10, CROWNS = 3;
const HAND = 4;
const other = c => (c === 'w' ? 'b' : 'w');
export const rank = q => q >> 3, file = q => q & 7;
export const name = q => 'abcdefgh'[file(q)] + (8 - rank(q));
const on = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]], ALL = [...DIAG, ...ORTH];
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
// строка r-й горизонтали с точки зрения цвета (1 = первая линия)
const row = (c, r) => (c === 'w' ? 8 - r : r - 1);

function rnd(s) { // mulberry32
  s.rng = (s.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];

export function newGame({ seed = 1, sandbox = false } = {}) {
  const s = { b: [], color: ['w', 'b'], turn: 0, en: [3, 3], crowns: [CROWNS, CROWNS], hand: [[], []], used: [[], []], sandbox, rng: seed | 0, nid: 1,
    ep: -1, prev: null, last: null, winner: null, ply: 0, quiet: 0, log: [], redrawn: false };
  for (const ch of START.replaceAll('/', '')) {
    if (ch === '8') for (let i = 0; i < 8; i++) s.b.push(null);
    else s.b.push({ id: s.nid++, t: ch.toLowerCase(), c: ch === ch.toLowerCase() ? 'b' : 'w' });
  }
  for (const p of [0, 1]) while (!sandbox && s.hand[p].length < HAND) draw(s, p);
  if (sandbox) s.en = [MAX_EN, MAX_EN];
  return s;
}

function draw(s, p) {
  const pool = CARD_IDS.filter(id => !s.hand[p].includes(id) && !(CARDS[id].once && s.used[p].includes(id)));
  if (pool.length) s.hand[p].push(pick(s, pool));
}

export const colorOf = (s, seat = s.turn) => s.color[seat];
export const cardsOf = (s, seat = s.turn) => (s.sandbox ? CARD_IDS.filter(id => !(CARDS[id].once && s.used[seat].includes(id))) : s.hand[seat]);

/** Псевдолегальные ходы: шаха как запрета нет, короля просто съедают. */
export function movesFrom(s, q) {
  const { b } = s, p = b[q], out = [];
  if (!p || p.t === 'wall' || p.cap) return out;
  const r = rank(q), f = file(q), en = other(p.c);
  const step = (dr, df) => { const R = r + dr, F = f + df; if (on(R, F)) { const x = b[R * 8 + F]; if (!x || (x.c === en && !x.ghost)) out.push(R * 8 + F); } };
  const slide = (dirs, jump) => {
    for (const [dr, df] of dirs) for (let R = r + dr, F = f + df; on(R, F); R += dr, F += df) {
      const x = b[R * 8 + F];
      if (!x || (x.c === en && !x.ghost)) out.push(R * 8 + F);
      if (x && !jump) break;
    }
  };
  switch (p.t) {
    case 'p': {
      const d = p.c === 'w' ? -1 : 1;
      if (on(r + d, f) && !b[q + 8 * d]) {
        out.push(q + 8 * d);
        if (r === row(p.c, 2) && !b[q + 16 * d]) out.push(q + 16 * d);
      }
      for (const df of [-1, 1]) if (on(r + d, f + df)) {
        const to = q + 8 * d + df;
        if (b[to] ? b[to].c === en && !b[to].ghost : to === s.ep && b[q + df]?.c === en) out.push(to);
      }
      break;
    }
    case 'n': for (const [a, c] of KN) step(a, c); break;
    case 'b': slide(DIAG, p.alps); break;
    case 'r': slide(ORTH); break;
    case 'q': slide(ALL); break;
    case 'k': {
      for (const [a, c] of ALL) step(a, c);
      const h = row(p.c, 1) * 8;
      if (!p.mv && q === h + 4) {
        const free = (...a) => a.every(i => !b[h + i]), rk = i => { const x = b[h + i]; return x?.t === 'r' && x.c === p.c && !x.mv && !x.cap; };
        if (rk(7) && free(5, 6)) out.push(h + 6);
        if (rk(0) && free(1, 2, 3)) out.push(h + 2);
      }
    }
  }
  return out;
}

export const isPromo = (s, from, to) => s.b[from]?.t === 'p' && (rank(to) === 0 || rank(to) === 7);

export function allMoves(s, c = colorOf(s)) {
  const out = [];
  for (let q = 0; q < 64; q++) if (s.b[q]?.c === c) for (const to of movesFrom(s, q)) out.push({ k: 'move', from: q, to });
  return out;
}

const squares = (s, fn) => s.b.reduce((a, p, q) => (fn(p, q) && a.push(q), a), []);
export const kings = (s, c) => squares(s, p => p?.t === 'k' && p.c === c);

/** Короли цвета c, которых соперник может съесть следующим ходом. */
export function threatened(s, c) {
  const ks = kings(s, c);
  return ks.length ? ks.filter(k => allMoves(s, other(c)).some(m => m.to === k)) : [];
}

export function targets(s, id) {
  const me = colorOf(s), foe = other(me);
  switch (CARDS[id].target) {
    case 'ownPawn': return squares(s, p => p?.t === 'p' && p.c === me);
    case 'enemyKnight': return squares(s, p => p?.t === 'n' && p.c === foe);
    case 'enemyQueen': return squares(s, p => p?.t === 'q' && p.c === foe && !p.bomb);
    case 'enemyKing': return kings(s, foe);
    case 'enemyPiece': return squares(s, p => p && p.c === foe && p.t !== 'k' && !p.cap);
    case 'any': return [...Array(64).keys()];
  }
  return [];
}

const around = (s, q, dirs = ALL) => dirs.filter(([a, c]) => on(rank(q) + a, file(q) + c)).map(([a, c]) => q + a * 8 + c);
const freeRow = (s, c, r) => [...Array(8).keys()].map(f => row(c, r) * 8 + f).filter(q => !s.b[q]);
const walls = s => squares(s, p => p?.t === 'wall');
const hasSecret = (s, c) => s.b.some(p => p?.c === c && p.secret);

/** Почему дебют сейчас нельзя сыграть; пустая строка, если можно. */
export function blocked(s, id) {
  const c = CARDS[id], seat = s.turn, me = colorOf(s), foe = other(me);
  if (!cardsOf(s).includes(id)) return 'Этого дебюта нет в руке';
  if (s.en[seat] < c.cost) return `Не хватает безумия: нужно ${c.cost}`;
  if (c.target && !targets(s, id).length) return 'Нет подходящей цели';
  const has = t => s.b.some(p => p?.t === t && p.c === me);
  switch (id) {
    case 'chingis': return has('p') ? '' : 'Не осталось пешек';
    case 'berlin': return squares(s, (p, q) => ownHalfPawn(p, q, me)).length ? '' : 'Нет пешек на своей половине';
    case 'queens': return has('q') ? 'Сначала потеряй ферзя' : freeRow(s, me, 3).length ? '' : 'Третья горизонталь занята';
    case 'knights8': return freeRow(s, me, 3).length ? '' : 'Третья горизонталь занята';
    case 'knights6': return six(s, me).length ? '' : 'Третья горизонталь занята';
    case 'prohod': return runners(s, me).length ? '' : 'Нужна пешка на четвёртой горизонтали или дальше';
    case 'iznanka': return freeRow(s, me, 3).length || walls(s).length ? '' : 'Некуда выйти слонам';
    case 'greatwall': return wallSquares(s, me).length ? '' : 'Некуда ставить стену';
    case 'petr': return hasSecret(s, me) ? 'Тайный король уже выбран' : '';
    case 'lzhe': case 'clones': return kings(s, me).some(k => around(s, k).some(q => !s.b[q])) ? '' : 'Вокруг короля нет места';
    case 'suvorov': return has('b') ? '' : 'Не осталось слонов';
    case 'dvurook': return squares(s, p => p?.t === 'r' && p.c === me).some(r => rookTwin(s, r) >= 0) ? '' : 'Ладьям некуда удваиваться';
    case 'paradox': return s.prev ? '' : 'Ещё нечего отменять';
  }
  return '';
}

const ownHalfPawn = (p, q, c) => p?.t === 'p' && p.c === c && (c === 'w' ? rank(q) > 3 : rank(q) < 4);
const six = (s, c) => [1, 2, 3, 4, 5, 6].map(f => row(c, 3) * 8 + f).filter(q => !s.b[q]);
const ahead = (q, c) => (c === 'w' ? 7 - rank(q) : rank(q));
// до четырёх самых дальних пешек; тайный король остаётся тайным
const runners = (s, c) => squares(s, (p, q) => p?.t === 'p' && p.c === c && !p.secret && !p.cap && ahead(q, c) >= 3).sort((a, b) => ahead(b, c) - ahead(a, c)).slice(0, 4);
const wallSquares = (s, c) => [...Array(8).keys()].map(f => row(c, f % 2 ? 4 : 5) * 8 + f).filter(q => !s.b[q]);
const rookTwin = (s, q) => around(s, q, [[0, 1], [0, -1], [-1, 0], [1, 0]]).find(x => !s.b[x]) ?? -1;

/** Применяет действие и возвращает новое состояние; s не меняется. Бросает ошибку на недопустимом действии. */
export function apply(s0, a, fast = false) {
  if (s0.winner) throw new Error('Партия окончена');
  const s = { ...s0, b: s0.b.slice(), en: s0.en.slice(), crowns: s0.crowns.slice(), color: s0.color.slice(), hand: s0.hand.map(h => h.slice()), used: s0.used.map(h => h.slice()),
    log: fast ? s0.log : s0.log.slice(), ev: [] };
  const seat = s.turn, me = colorOf(s), foe = other(me);
  const before = { b: s0.b, ep: s0.ep };
  let ends = true;

  if (a.k === 'move') {
    move(s, a, me, foe, fast);
  } else if (a.k === 'card') {
    const c = CARDS[a.id];
    if (!c) throw new Error('Неизвестный дебют');
    const why = blocked(s0, a.id);
    if (why) throw new Error(why);
    if (c.target && !targets(s0, a.id).includes(a.sq)) throw new Error('Недопустимая цель');
    if (!s.sandbox) {
      s.en[seat] -= c.cost;
      s.hand[seat].splice(s.hand[seat].indexOf(a.id), 1);
    }
    if (!fast) s.log.push({ seat, c: me, card: a.id, sq: a.id === 'petr' ? undefined : a.sq });
    s.used[seat].push(a.id);
    if (!s.sandbox) draw(s, seat);
    s.last = null; s.ep = -1; s.quiet = 0;
    FX[a.id](s, me, foe, a.sq);
    ends = !c.quick;
  } else if (a.k === 'redraw') {
    if (s.sandbox || s.redrawn || s.en[seat] < 1 || !s.hand[seat].includes(a.id)) throw new Error('Сейчас нельзя менять дебют');
    s.en[seat]--; s.redrawn = true;
    const i = s.hand[seat].indexOf(a.id);
    draw(s, seat);
    s.hand[seat].splice(i, 1, s.hand[seat].pop());
    ends = false;
  } else if (a.k === 'resign') {
    s.winner = { seat: 1 - (a.seat ?? seat), why: 'Белый флаг: партия сдана' };
    return s;
  } else throw new Error('Неизвестное действие');

  if (!s.winner) judge(s, seat, a, fast);
  if (s.winner) return s;
  if (!ends) { stuck(s); return s; }
  finishTurn(s, seat);
  s.prev = a.k === 'card' && (a.id === 'swap' || a.id === 'paradox') ? null : before;
  return s;
}

function move(s, a, me, foe, fast) {
  const p = s.b[a.from];
  if (!p || p.c !== me || !movesFrom(s, a.from).includes(a.to)) throw new Error('Так ходить нельзя даже здесь');
  const seat = s.turn;
  let hit = s.b[a.to], hitSq = a.to;
  if (p.t === 'p' && !hit && file(a.from) !== file(a.to)) { hitSq = a.to + (me === 'w' ? 8 : -8); hit = s.b[hitSq]; }
  if (a.mercy) {
    if (hit?.t !== 'k' || !lastStand(s, foe)) throw new Error('Щадить некого');
    s.winner = { seat: -1, why: 'Благородная ничья: король пощажён' };
    return;
  }
  s.b[hitSq] = null; s.b[a.from] = null;
  const n = { ...p, mv: 1 };
  delete n.troy;
  let promo;
  if (p.t === 'p' && rank(a.to) % 7 === 0) {
    promo = 'qrbnk'.includes(a.promo) && a.promo ? a.promo : 'q';
    n.t = promo; // проходной король из роликов разрешён
  }
  s.b[a.to] = n;
  if (p.t === 'k' && Math.abs(a.to - a.from) === 2 && rank(a.from) === rank(a.to)) {
    const h = rank(a.from) * 8, [x, y] = a.to > a.from ? [7, 5] : [0, 3];
    if (s.b[h + x]) { s.b[h + y] = { ...s.b[h + x], mv: 1 }; s.b[h + x] = null; }
  }
  s.ep = p.t === 'p' && Math.abs(a.to - a.from) === 16 ? (a.from + a.to) / 2 : -1;
  s.quiet = hit || p.t === 'p' ? 0 : s.quiet + 1;
  if (hit) {
    s.en[seat] = Math.min(MAX_EN, s.en[seat] + 1);
    s.ev.push({ e: 'hit', sq: hitSq });
    fall(s, hit, hitSq);
  }
  if (n.run && rank(a.to) === row(me, 8)) arrive(s, seat, a.to);
  s.last = [a.from, a.to];
  if (!fast) s.log.push({ seat, c: me, t: p.t, from: a.from, to: a.to, x: !!hit, xk: hit?.t === 'k', promo });
}

/** Проходной король дошёл: возвращает потерянную корону, а если все на месте, становится ферзём. */
function arrive(s, seat, q) {
  const { run, tmp, fake, ...p } = s.b[q], back = s.crowns[seat] < CROWNS;
  if (back) s.crowns[seat]++;
  s.b[q] = kings(s, p.c).length === 1 ? p : back ? null : { ...p, t: 'q' };
  s.ev.push({ e: 'arrive', sq: q, back });
}

/** Останется ли сторона без короля и без корон, если съесть этого короля. */
export const lastStand = (s, c) => kings(s, c).length === 1 && s.crowns[s.color.indexOf(c)] === 1;

/** Последствия гибели фигуры: если погиб последний король, а пешка была тайным королём, она раскрывается. */
function fall(s, dead) {
  if (dead.t !== 'k' || kings(s, dead.c).length) return;
  const q = s.b.findIndex(p => p?.c === dead.c && p.secret);
  if (q < 0) return;
  const { secret, tmp, bomb, ...p } = s.b[q];
  s.b[q] = { ...p, t: 'k', mv: 1 };
  s.ev.push({ e: 'reveal', sq: q });
}

function judge(s, seat, a, fast) {
  // Полная горизонталь ферзей или ладей (вторая линия не в счёт) отнимает корону, и ряд расходится праздновать
  const my = colorOf(s, seat), foeSeat = 1 - seat;
  for (let r = 0; r < 8; r++) for (const t of ['q', 'r']) {
    const l = s.b.slice(r * 8, r * 8 + 8);
    if (!l.every(p => p?.t === t && p.c === my) || (t === 'r' && r === row(my, 2))) continue;
    const why = t === 'q' ? 'Ряд ферзей: автопобеда' : 'Ряд ладей: автопобеда';
    s.ev.push({ e: 'row', r });
    if (!--s.crowns[foeSeat]) { s.winner = { seat, why }; return; }
    for (const f of [0, 1, 2, 5, 6, 7]) { s.b[r * 8 + f] = null; s.ev.push({ e: 'gone', sq: r * 8 + f }); }
    if (!fast) s.log.push({ seat, c: my, row: t });
  }
  const dead = [seat, foeSeat].filter(p => !kings(s, colorOf(s, p)).length);
  for (const p of dead) s.crowns[p]--;
  const out = dead.filter(p => !s.crowns[p]);
  if (out.length) { s.winner = out.length > 1 ? { seat: -1, why: 'Короли закончились' } : { seat: 1 - out[0], why: 'Съеден последний король' }; return; }
  for (const p of dead) succession(s, p, a, fast);
}

const free = s => squares(s, p => !p);
/** Возвращает короля на доску: по возможности на первую линию и не под удар. */
function crown(s, c, extra) {
  const all = free(s);
  // пешки бьют по диагонали только занятые клетки, поэтому проверяем каждую клетку с фигурой на ней
  const safe = q => { const b = s.b.slice(); b[q] = { t: 'k', c }; return !allMoves({ ...s, b }, other(c)).some(m => m.to === q); };
  const home = all.filter(q => rank(q) === row(c, 1));
  let spots = home.filter(safe);
  if (!spots.length) spots = all.filter(safe);
  if (!spots.length) spots = all.length ? all : squares(s, p => p.t !== 'k');
  const q = pick(s, spots);
  put(s, q, 'k', c, extra);
  return q;
}

/** Король погиб, но короны ещё есть: случается одно из исторических событий. */
function succession(s, p, a, fast) {
  const c = colorOf(s, p), foe = other(c);
  const own = t => squares(s, x => x?.c === c && (t ? x.t === t : x.t !== 'k') && !x.tmp);
  const traitors = squares(s, x => x?.c === foe && x.t !== 'k' && !x.tmp);
  const killer = a.k === 'move' && s.b[a.to]?.c === foe && s.b[a.to].t !== 'k' ? a.to : -1;
  const can = { heir: own('p').length, ghost: 1, revolt: killer >= 0, smuta: own().length > 1, days: 1, defect: traitors.length, quake: 1 };
  const id = pick(s, Object.keys(EVENTS).filter(k => can[k]));
  const rise = (q, extra) => { const { secret, cap, bomb, ...x } = s.b[q]; s.b[q] = { ...x, t: 'k', mv: 1, ...extra }; s.ev.push({ e: 'reveal', sq: q }); };
  switch (id) {
    case 'heir': rise(pick(s, own('p'))); break;
    case 'ghost': crown(s, c, { ghost: 2 }); break;
    case 'revolt': s.b[killer] = null; s.ev.push({ e: 'hit', sq: killer }); crown(s, c); break;
    case 'smuta': { const l = own(); rise(l.splice(Math.floor(rnd(s) * l.length), 1)[0]); rise(pick(s, l), { fake: 1 }); break; }
    case 'days': {
      const k = crown(s, c);
      for (const q of around(s, k).filter(q => !s.b[q]).slice(0, 2)) put(s, q, 'n', c);
      break;
    }
    case 'defect': { const q = pick(s, traitors), { secret, cap, troy, ...x } = s.b[q]; s.b[q] = { ...x, c }; s.ev.push({ e: 'fire', sq: q }); crown(s, c); break; }
    case 'quake': {
      const qs = squares(s, (x, q) => x && x.t !== 'k' && x.t !== 'wall' && rank(q) > 1 && rank(q) < 6), ps = qs.map(q => s.b[q]);
      for (const q of qs) s.b[q] = null;
      const spots = free(s).filter(q => rank(q) > 1 && rank(q) < 6);
      for (const x of ps) s.b[spots.splice(Math.floor(rnd(s) * spots.length), 1)[0]] = { ...x, mv: 1 };
      crown(s, c);
    }
  }
  s.ep = -1;
  s.en[p] = Math.min(MAX_EN, s.en[p] + 2);
  s.ev.push({ e: 'event', id, seat: p });
  if (!fast) s.log.push({ seat: p, c, event: id });
}

function finishTurn(s, seat) {
  const c = colorOf(s, seat), booms = [];
  // сроки действия считаются в ходах владельца фигуры, у стены: в полуходах
  for (let q = 0; q < 64; q++) {
    const p = s.b[q];
    if (!p) continue;
    if (p.t === 'wall') { s.b[q] = p.ttl > 1 ? { ...p, ttl: p.ttl - 1 } : null; continue; }
    if (p.c !== c || !(p.cap || p.alps || p.tmp || p.ghost || p.bomb)) continue;
    const n = { ...p };
    if (n.bomb && !--n.bomb) { delete n.bomb; booms.push(q); }
    for (const k of ['cap', 'alps', 'ghost']) if (n[k] && !--n[k]) delete n[k];
    // настоящего короля съели раньше: последний клон занимает его место
    if (n.tmp === 1 && p.t === 'k' && kings(s, c).length === 1) { delete n.tmp; delete n.fake; delete n.run; }
    if (n.tmp && !--n.tmp) { s.b[q] = null; s.ev.push({ e: 'gone', sq: q }); } else s.b[q] = n;
  }
  for (const q of booms) {
    s.ev.push({ e: 'blast', sq: q });
    for (const x of [q, ...around(s, q)]) if (s.b[x] && s.b[x].t !== 'k') kill(s, x);
    s.quiet = 0;
  }
  s.turn = 1 - seat; s.ply++; s.redrawn = false;
  s.en[s.turn] = s.sandbox ? MAX_EN : Math.min(MAX_EN, s.en[s.turn] + 1);
  if (s.quiet >= 100) s.winner = { seat: -1, why: '50 ходов без событий' };
  else stuck(s);
}

function stuck(s) {
  if (!allMoves(s).length && !cardsOf(s).some(id => !blocked(s, id))) s.winner = { seat: -1, why: 'Ходить нечем: ничья' };
}

const put = (s, q, t, c, extra) => { s.b[q] = { id: s.nid++, t, c, mv: 1, ...extra }; s.ev.push({ e: 'spawn', sq: q }); };
const kill = (s, q) => { const p = s.b[q]; s.b[q] = null; s.ev.push({ e: 'hit', sq: q }); if (p) fall(s, p); };
const pushPawn = (s, q, c) => {
  const to = q + (c === 'w' ? -8 : 8);
  if (s.b[to]) return;
  const p = s.b[q];
  s.b[q] = null;
  s.b[to] = rank(to) === 0 || rank(to) === 7 ? { ...p, t: 'q' } : { ...p, mv: 1 };
};

const FX = {
  swap(s) { s.color.reverse(); s.ev.push({ e: 'swap' }); },
  chingis(s, me) { for (const q of squares(s, p => p?.t === 'p' && p.c === me)) { s.b[q] = { ...s.b[q], t: 'n' }; s.ev.push({ e: 'spawn', sq: q }); } },
  knights8(s, me, foe) {
    for (const q of freeRow(s, me, 3)) put(s, q, 'n', me, { tmp: 4 }); // 4: этот ход уже считается
    for (const q of squares(s, p => p?.t === 'q' && p.c === foe)) {
      const home = freeRow(s, foe, 1), p = s.b[q];
      if (rank(q) === row(foe, 1)) continue;
      s.b[q] = null;
      if (home.length) s.b[pick(s, home)] = p;
      s.ev.push({ e: 'gone', sq: q });
    }
  },
  knights6(s, me) { for (const q of six(s, me)) put(s, q, 'n', me, { tmp: 3 }); },
  queens(s, me) { for (const q of freeRow(s, me, 3)) put(s, q, 'q', me); },
  berlin(s, me) { for (const q of squares(s, (p, i) => ownHalfPawn(p, i, me))) { s.b[q] = { ...s.b[q], t: 'r', mv: 1 }; s.ev.push({ e: 'spawn', sq: q }); } },
  greatwall(s, me) { for (const q of wallSquares(s, me)) put(s, q, 'wall', 'x', { ttl: 7 }); },
  iznanka(s, me) {
    for (const q of walls(s)) { s.b[q] = null; s.ev.push({ e: 'hit', sq: q }); }
    for (const f of [1, 2, 5, 6]) { const q = row(me, 3) * 8 + f; if (!s.b[q]) put(s, q, 'b', me); }
  },
  petr(s, me, foe, q) { s.b[q] = { ...s.b[q], secret: 1 }; },
  lzhe(s, me) {
    const spots = kings(s, me).flatMap(k => around(s, k)).filter(q => !s.b[q]);
    put(s, pick(s, spots), 'k', me, { fake: 1 });
  },
  clones(s, me) { for (const k of kings(s, me).slice(0, 1)) for (const q of around(s, k)) if (!s.b[q]) put(s, q, 'k', me, { tmp: 4, fake: 1 }); },
  pushkin(s, me, foe) {
    const shots = [];
    for (const [from, at] of [[me, foe], [foe, me]]) {
      const a = kings(s, from)[0], b = pick(s, kings(s, at)), hit = rnd(s) < 1 / 6 && !s.b[b].ghost;
      shots.push({ from: a, to: b, hit });
      if (hit) { s.ev.push({ e: 'duel', shots }); kill(s, b); return; }
    }
    s.ev.push({ e: 'duel', shots });
  },
  troyan(s, me, foe, q) { s.b[q] = { ...s.b[q], c: me, troy: 1, cap: undefined, secret: undefined }; s.ev.push({ e: 'fire', sq: q }); },
  troyanq(s, me, foe, q) { s.b[q] = { ...s.b[q], bomb: 1 }; s.ev.push({ e: 'fire', sq: q }); },
  prohod(s, me) { for (const q of runners(s, me)) { s.b[q] = { ...s.b[q], t: 'k', mv: 1, fake: 1, run: 1, tmp: 6 }; s.ev.push({ e: 'spawn', sq: q }); } },
  kamaz(s, me, foe, sq) {
    const f = file(sq);
    s.ev.push({ e: 'truck', f });
    for (let r = 0; r < 8; r++) {
      const q = r * 8 + f, p = s.b[q];
      if (!p) continue;
      if (p.t === 'k') {
        const side = [q - 1, q + 1].filter(x => rank(x) === r && x >= 0 && !s.b[x]);
        if (side.length) { s.b[q] = null; s.b[pick(s, side)] = { ...p, mv: 1 }; }
      } else kill(s, q);
    }
  },
  t34(s, me, foe, sq) {
    s.ev.push({ e: 'blast', sq });
    for (const q of [sq, ...around(s, sq)]) { const p = s.b[q]; if (p && p.c !== me && p.t !== 'k') kill(s, q); }
  },
  plen(s, me, foe, q) { s.b[q] = { ...s.b[q], cap: 2 }; s.ev.push({ e: 'cage', sq: q }); },
  slon(s, me, foe, q) {
    s.b[q] = { ...s.b[q], cap: 2 };
    for (const x of around(s, q, ORTH)) if (!s.b[x]) put(s, x, 'b', me, { tmp: 3 });
    s.ev.push({ e: 'cage', sq: q });
  },
  suvorov(s, me) { for (const q of squares(s, p => p?.t === 'b' && p.c === me)) { s.b[q] = { ...s.b[q], alps: 2 }; s.ev.push({ e: 'spawn', sq: q }); } },
  napoleon(s, me, foe) {
    const ps = squares(s, p => p?.t === 'p' && p.c === me && !p.cap);
    for (const q of me === 'w' ? ps : ps.reverse()) pushPawn(s, q, me);
    const rear = squares(s, (p, q) => p?.c === foe && p.t !== 'k' && rank(q) === row(foe, 1));
    if (rear.length) { const q = pick(s, rear); kill(s, q); s.ev.push({ e: 'fire', sq: q }); }
  },
  dvurook(s, me) { for (const q of squares(s, p => p?.t === 'r' && p.c === me)) { const x = rookTwin(s, q); if (x >= 0) put(s, x, 'r', me); } },
  golod(s, me, foe, q) {
    kill(s, q);
    const ps = squares(s, (p, i) => p?.t === 'p' && p.c === me && !s.b[i + (me === 'w' ? -8 : 8)]);
    for (let i = 0; i < 2 && ps.length; i++) pushPawn(s, ps.splice(Math.floor(rnd(s) * ps.length), 1)[0], me);
  },
  dopros(s, me, foe) {
    for (const q of squares(s, p => p?.c === foe && p.secret)) { const { secret, ...p } = s.b[q]; s.b[q] = p; s.ev.push({ e: 'reveal', sq: q }); }
    const ks = kings(s, foe);
    let fakes = ks.filter(q => s.b[q].fake);
    if (fakes.length === ks.length) fakes = fakes.slice(1);
    for (const q of fakes) { s.b[q] = null; s.ev.push({ e: 'gone', sq: q }); }
  },
  paradox(s) { s.b = s.prev.b.slice(); s.ep = s.prev.ep; s.ev.push({ e: 'rewind' }); },
};
