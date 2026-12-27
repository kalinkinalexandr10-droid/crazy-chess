// Бот: перебор на два полухода плюс дебюты. Не подглядывает: тайного короля и генератор случайных чисел игрока он не видит.
import { apply, allMoves, colorOf, cardsOf, blocked, targets, kings, rank, file } from './engine.js';
import { CARDS } from './cards.js';

export const BOTS = [
  { id: 'novice', name: 'Растерянный новичок', elo: '400', art: 'bp', about: 'Путает фигуры, но искренне старается.', noise: 220, cards: .25, deep: false },
  { id: 'ferz', name: 'Сумасшедший ферзь', elo: '8000', art: 'bq', about: 'Вызывает на дуэль без предупреждения.', noise: 45, cards: .7, deep: true },
  { id: 'chingis', name: 'Чингисхан', elo: '12 000', art: 'bn', about: 'Видит ответный удар и копит безумие на орду.', noise: 6, cards: 1, deep: true },
];

const VAL = { p: 100, n: 310, b: 320, r: 500, q: 900, k: 1500, wall: 0 }, CROWN = 2500;

export function evaluate(s, me) {
  let v = 0;
  for (let q = 0; q < 64; q++) {
    const p = s.b[q];
    if (!p || p.t === 'wall') continue;
    let x = VAL[p.t];
    if (p.fake) x = 120;
    if (p.tmp && !p.run) x *= .3;
    if (p.bomb) x *= .5;
    if (p.cap) x *= .85;
    const adv = p.c === 'w' ? 7 - rank(q) : rank(q), mid = 3.5 - Math.abs(file(q) - 3.5);
    if (p.run) x += adv * 45;
    else if (p.t === 'p') x += adv * adv * 2 + mid * 3;
    else if (p.t === 'n' || p.t === 'b') x += mid * 5 + Math.min(adv, 4) * 4;
    else if (p.t === 'k') x -= adv * 12;
    v += p.c === me ? x : -x;
  }
  if (s.crowns) { const i = s.color.indexOf(me); v += (s.crowns[i] - s.crowns[1 - i]) * CROWN; }
  return v;
}

const WIN = 1e6;
// худшее, что соперник сделает одним ходом фигурой
function reply(s, me) {
  if (s.winner) return s.winner.seat < 0 ? 0 : colorOf(s, s.winner.seat) === me ? WIN : -WIN;
  const base = evaluate(s, me);
  let worst = base;
  const foe = colorOf(s), ks = kings(s, me);
  for (const m of allMoves(s, foe)) {
    const x = s.b[m.to];
    if (!x) continue; // тихие ходы почти не меняют оценку
    if (x.t === 'k' && ks.length === 1 && s.crowns[s.color.indexOf(me)] === 1) return -WIN / 2;
    const n = apply(s, m, true);
    let v = evaluate(n, me);
    if (!n.winner && allMoves(n, me).some(r => r.to === m.to)) v += Math.min(VAL[s.b[m.from].t], VAL[x.t]) * .8; // фигура защищена
    if (v < worst) worst = v;
  }
  return worst;
}

export function choose(s0, bot, random = Math.random) {
  const seat = s0.turn, me = colorOf(s0);
  // убираем то, чего бот знать не должен
  const s = { ...s0, rng: (random() * 2 ** 31) | 0, b: s0.b.map(p => (p?.secret && p.c !== me ? { ...p, secret: undefined } : p)) };
  let best = null, top = -Infinity;
  const consider = (a, bonus = 0) => {
    let n;
    try { n = apply(s, a, true); } catch { return; }
    let v;
    if (n.winner) v = n.winner.seat === seat ? WIN : n.winner.seat < 0 ? -200 : -WIN;
    else {
      const mine = colorOf(n, seat); // после перекраски цвет другой
      v = n.turn !== seat || !bot.deep ? (bot.deep ? reply(n, mine) : evaluate(n, mine)) : evaluate(n, mine);
    }
    v += bonus + random() * bot.noise;
    if (v > top) { top = v; best = a; }
  };
  for (const m of allMoves(s)) consider(m);
  if (random() < bot.cards) for (const id of cardsOf(s)) {
    if (blocked(s, id)) continue;
    if (id === 'pushkin') { // исход случаен, поэтому смотрим на ситуацию, а не на результат
      if (evaluate(s, me) < -500 || bot.id === 'ferz' && random() < .3) { const v = reply({ ...s, turn: 1 - seat }, me) + 90; if (v > top) { top = v; best = { k: 'card', id }; } }
      continue;
    }
    if (id === 'petr' || id === 'dopros' || id === 'suvorov' || id === 'plen') continue; // быстрые, решаются ниже
    const price = -CARDS[id].cost * 14;
    let ts = CARDS[id].target ? targets(s, id) : [undefined];
    if (id === 'kamaz') ts = [0, 1, 2, 3, 4, 5, 6, 7];
    if (id === 't34') ts = ts.filter(q => rank(q) % 7 && file(q) % 7);
    for (const sq of ts) consider({ k: 'card', id, sq }, price);
  }
  // быстрые дебюты не тратят ход: играем их до основного действия
  const winning = top > WIN / 2;
  if (!winning && bot.deep) {
    const can = id => cardsOf(s).includes(id) && !blocked(s, id);
    const pawns = can('petr') ? targets(s, 'petr') : [];
    if (pawns.length) return { k: 'card', id: 'petr', sq: pawns[Math.floor(random() * pawns.length)] };
    if (can('dopros') && kings(s, me === 'w' ? 'b' : 'w').length > 1) return { k: 'card', id: 'dopros' };
    if (can('plen') && top < evaluate(s, me) - 1500) { // король под ударом: берём нападающего в плен
      const foe = me === 'w' ? 'b' : 'w', k = kings(s, me);
      const hit = allMoves(s, foe).find(m => k.includes(m.to) && s.b[m.from].t !== 'k');
      if (hit) return { k: 'card', id: 'plen', sq: hit.from };
    }
  }
  return best ?? cardsOf(s).filter(id => !blocked(s, id)).map(id => ({ k: 'card', id, sq: targets(s, id)[0] }))[0] ?? { k: 'resign' };
}
