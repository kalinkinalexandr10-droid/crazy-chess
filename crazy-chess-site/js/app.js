// Маршруты и страницы.
import { CARDS, CARD_IDS, EVENTS } from './cards.js';
import { episodes, parseFen } from './episodes.js';
import { newGame, apply } from './engine.js';
import { BOTS } from './bot.js';
import { Board } from './board.js';
import { lobby, game } from './play.js';
import { Scene, list, player, epCard, thumbs } from './replay.js';
import { $, $$, icon, art, cardFace, badge, store, calm, pieceSrc, sound } from './ui.js';

const NAV = [['play', 'Играть', icon.play], ['openings', 'Дебюты', icon.book], ['games', 'Разборы', icon.film], ['rules', 'Правила', icon.scroll]];
const main = $('#main');

function home(root) {
  root.innerHTML = `<div class="page home">
  <section class="hero"><a class="heroboard" href="#/games/7" aria-label="Открыть разбор «Берлинская стена»"><div class="b"></div></a>
    <div class="pitch"><h1>Шахматы, в&nbsp;которых короля можно перекрасить</h1><p>Пешки садятся на коней, короли стреляются, а соперника сбивает КамАЗ. 25 безумных дебютов против бота или друга.</p>
    <a class="btn go xl" href="#/play">Играть</a><a class="btn xl" href="#/games">Смотреть разборы</a></div></section>
  <section class="split"><div><h2>Дебюты, которых нет в учебниках</h2><p>Копи безумие и разыгрывай дебют вместо хода. У каждого есть слабое место: стену сносят слоны, ферзи боятся лошадей, а самозванца выводит допрос.</p><a class="btn" href="#/openings">Все 25 дебютов</a></div>
    <div class="fan">${['berlin', 'chingis', 'kamaz', 'pushkin', 'petr'].map(id => `<a class="card" href="#/openings/${id}">${cardFace(id)}</a>`).join('')}</div></section>
  <section class="split rev"><div><h2>Соперники со странностями</h2><p>Начни с Растерянного новичка, он прощает почти всё. Чингисхан ошибок не прощает.</p><a class="btn" href="#/play">Выбрать соперника</a></div>
    <div class="trio">${BOTS.map(b => `<a href="#/play/bot/${b.id}"><img src="${pieceSrc(b.art)}" alt="" width="90" height="90"><b>${b.name}</b><i>${b.elo} эло</i></a>`).join('')}</div></section>
  <section class="more"><h2>Разбор недавних партий</h2><div class="eps">${[9, 12, 5, 18].map(i => epCard(episodes[i - 1])).join('')}</div></section></div>`;
  thumbs(root);
  const e = episodes[6], sc = new Scene($('.heroboard .b', root), e, 'Партия «Берлинская стена» на доске');
  if (calm()) { sc.show(12, true); return; }
  let t = 0, last = performance.now(), raf;
  const tick = n => { t += Math.min(.1, (n - last) / 1000) * 1.3; last = n; if (t > e.dur + 1.5) t = 0; sc.show(Math.min(t, e.dur), true); raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

// позиция, на которой дебют видно лучше всего
const DEMO = {
  queens: ['rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNB1KBNR'], knights8: ['rnb1kbnr/pppppppp/8/3q1q2/8/8/PPPPPPPP/RNBQKBNR'], plen: ['rnb1kbnr/pppppppp/8/8/3q4/8/PPPPPPPP/RNBQKBNR', 35],
  slon: ['8/pp3ppp/8/3k4/8/8/PPP2PPP/R1B1KB1R', 27], lzhe: ['4k3/pppppppp/8/8/8/4K3/PPPP1PPP/R1BQ1B1R'], clones: ['4k3/pppppppp/8/8/3K4/8/PPPPPPPP/R1BQ1B1R'], pushkin: ['8/pppp1ppp/8/1k6/6K1/8/PPPP1PPP/8'],
  t34: ['rnb2rk1/ppp2ppp/3q1n2/3bp3/3p4/5N2/PPPPPPPP/RNBQKB1R', 28], dvurook: ['2k5/pppppppp/8/8/3R4/8/PPPPPPPP/R3K2R'], suvorov: ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR', undefined, [58, 23]], golod: ['r1bqkb1r/pppppppp/8/4n3/8/7P/6PP/2K2PP1', 28],
  troyan: ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKB1R', 6, [6, 21]], kamaz: ['r3k2r/ppp2ppp/3q4/3r4/3n4/8/PPP2PPP/R3K2R', 35], petr: ['4k3/8/8/8/8/8/PPPPPPPP/4K3', 51], dopros: ['3kkk2/2pppp2/8/8/8/8/PPPPPPPP/RNBQKBNR'],
  troyanq: ['r1b1kb1r/pp3ppp/2n1pn2/3q4/3p4/8/PPP2PPP/RNBQKBNR', 27, [8, 16], 1], prohod: ['6k1/2P3pp/1P2P3/8/3P4/8/5PPP/6K1', undefined, [10, 1]],
  iznanka: ['wall'], paradox: ['back'],
};
function demoStates(id) {
  const d = DEMO[id] ?? []; let s = newGame({ seed: 4, sandbox: true }), n = 1;
  if (d[0] === 'wall') s = { ...apply(s, { k: 'card', id: 'greatwall' }) }; else if (d[0] === 'back') { const a = s; s = apply(s, { k: 'move', from: 52, to: 36 }); return [s, apply(s, { k: 'card', id })]; }
  else if (d[0]) s.b = parseFen(d[0]).map(p => p && { ...p, id: n++, fake: p.t === 'k' && id === 'dopros' && p.c === 'b' && n !== 3 ? 1 : undefined });
  s.nid = 500;
  const out = [s, apply(s, { k: 'card', id, sq: d[1] })];
  if (d[2]) { const x = { ...out[1], turn: d[3] ?? 0, winner: null }; out.push(apply(x, { k: 'move', from: d[2][0], to: d[2][1] })); }
  return out;
}

function openings(root, id) {
  const c = CARDS[id];
  if (!c) {
    root.innerHTML = `<div class="page"><h1>Дебюты</h1><p class="lead">Число в углу показывает цену в безумии. Быстрые дебюты не тратят ход.</p>
    ${[['Быстрые', x => CARDS[x].quick], ['Обычные', x => !CARDS[x].quick && CARDS[x].cost < 8], ['Для настоящего безумия', x => CARDS[x].cost >= 8]].map(([h, f]) => `<h2>${h}</h2><div class="cards">${CARD_IDS.filter(f).sort((a, b) => CARDS[a].cost - CARDS[b].cost).map(i => `<a class="card" href="#/openings/${i}">${cardFace(i)}</a>`).join('')}</div>`).join('')}</div>`;
    return;
  }
  const eps = episodes.filter(e => e.o.includes(id)), k = CARD_IDS.indexOf(id), nx = CARD_IDS[(k + 1) % CARD_IDS.length];
  root.innerHTML = `<div class="game replay demo"><div class="stage"><div class="bwrap"><div class="b"></div></div><div class="ctl"><button class="btn go sm" data-do="show">${icon.play}Показать ещё раз</button></div></div>
    <aside class="side"><a class="back" href="#/openings">${icon.prev}Все дебюты</a><h1>${c.name}</h1><div class="facts"><span>${icon.bolt}${c.cost} безумия</span><span>${c.quick ? 'Не тратит ход' : 'Занимает ход'}</span>${c.once ? '<span>Один раз за партию</span>' : ''}</div>
    <p>${c.text}</p><h2>Где это было</h2><div class="chips">${eps.map(e => `<a class="chip" href="#/games/${e.id}">${icon.film}${e.title}</a>`).join('')}</div>
    <a class="btn go" href="#/play/sandbox">Попробовать в песочнице</a><a class="btn" href="#/openings/${nx}">Дальше: ${CARDS[nx].name}</a></aside></div>`;
  const b = new Board($('.b', root), { label: `Пример дебюта «${c.name}»` }), st = demoStates(id); let timers = [];
  const run = () => {
    timers.forEach(clearTimeout); b.fx.replaceChildren();
    st.forEach((s, i) => timers.push(setTimeout(() => {
      b.set(s.b, { secretFor: 'w', instant: !i }); b.mark({ last: s.last, sel: i === 0 && DEMO[id]?.[1] !== undefined ? [DEMO[id][1]] : [] });
      if (i === 1) { if (id === 't34') b.effect('blast', DEMO.t34[1]); if (id === 'kamaz') b.effect('truck', 3, art(['truck']), 1100); if (id === 'pushkin') { const o = b.big(art(['wk', 'shot', 'bk']), 'duel'); timers.push(setTimeout(() => o.remove(), 1600)); } if (id === 'swap') b.flip(true); }
      if (i === 2 && id === 'troyanq') b.effect('blast', DEMO.troyanq[1]);
      if (i === 0) b.flip(false);
    }, i * 1300)));
  };
  const click = e => { if (e.target.closest('[data-do=show]')) run(); };
  root.addEventListener('click', click); run();
  return () => { timers.forEach(clearTimeout); root.removeEventListener('click', click); };
}

function rules(root) {
  root.innerHTML = `<div class="page text"><h1>Правила</h1><p class="lead">Фигуры ходят как в обычных шахматах. Всё остальное немного сложнее.</p>
  <h2>Как победить</h2><p>У каждого игрока три короны. Съешь короля, и соперник потеряет одну. Шах не обязывает защищаться: если зеваешь, короля просто съедят. Когда королей несколько, нужно съесть всех.</p><p>Побеждает тот, кто отнял последнюю корону.</p>
  <p>Вместо последнего короля можно проявить благородство и пощадить его. Тогда партия закончится вничью, но все будут знать, чем она закончилась на самом деле.</p>
  <h2>Король умер, да здравствует король</h2><p>Пока короны есть, гибель короля запускает случайное событие, а пострадавший получает 2 безумия.</p><ul class="legend">${Object.values(EVENTS).map(v => `<li>${art(v.art.slice(0, 1))}<span><b>${v.name}.</b> ${v.text}</span></li>`).join('')}</ul>
  <h2>Безумие</h2><p>Каждый ход приносит 1 безумие, каждое взятие ещё 1. Больше 10 не накопить. За безумие разыгрываются дебюты, в руке их всегда четыре. Ненужный можно заменить за 1, но только раз за ход.</p>
  <p>Обычный дебют занимает ход. Быстрый не занимает, после него можно сходить фигурой.</p>
  <h2>Полный ряд</h2><p>Полная горизонталь из восьми твоих ферзей отнимает у соперника корону, после чего ряд расходится праздновать и остаются две фигуры. С ладьями так же, но вторая линия не считается: Берлинская стена это ещё не победа.</p>
  <h2>Проходной король</h2><p>Дошедшая до конца пешка может стать кем угодно, даже вторым королём. А дебют «Проходные короли» возвращает потерянную корону, если двойник дойдёт до края.</p>
  <h2>Обозначения</h2><ul class="legend"><li>${badge('!!')}<span>Блестящий ход, которого никто не ждал</span></li><li>${badge('??')}<span>Грубейшая ошибка</span></li><li>${art(['fire'])}<span>Горящий конь служит другому, а горящий ферзь скоро взорвётся</span></li><li>${art(['crown'])}<span>Твой тайный король, соперник короны не видит</span></li></ul>
  <a class="btn go xl" href="#/play">Понятно, играть</a>
  <p class="fine">Фигуры: Colin M.L. Burnett, CC BY-SA 3.0. Шрифт Rubik, SIL OFL. Сайт не связан с Chess.com.</p></div>`;
}

function nav(cur) {
  const n = $('.nav');
  n.innerHTML = `<a class="logo" href="#/" aria-label="Безумные шахматы, на главную">${badge('!!')}<span>Безумные шахматы</span></a>${NAV.map(([h, t, i]) => `<a href="#/${h}" ${cur === h ? 'aria-current="page"' : ''}>${i}<span>${t}</span></a>`).join('')}
  <div class="set"><button data-set="board" aria-label="Цвет доски">${icon.board}<span>Цвет доски</span></button><button data-set="sound" aria-pressed="${store.get('sound', true)}" aria-label="Звук">${store.get('sound', true) ? icon.sound : icon.mute}<span>Звук</span></button></div>`;
}
const THEMES = ['green', 'wood', 'night'];
const theme = () => { document.documentElement.dataset.board = store.get('board', 'green'); };
$('.nav').addEventListener('click', e => {
  const k = e.target.closest('[data-set]')?.dataset.set; if (!k) return;
  if (k === 'sound') { store.set('sound', !store.get('sound', true)); sound('move'); } else { store.set('board', THEMES[(THEMES.indexOf(store.get('board', 'green')) + 1) % THEMES.length]); theme(); }
  nav(location.hash.split('/')[1]); $(`[data-set=${k}]`).focus();
});

let leave, first = true;
function route() {
  const [, a = '', b, c] = location.hash.split('/');
  leave?.(); leave = null;
  // чистый узел на каждую страницу: старые обработчики уходят вместе с ним
  const root = document.createElement('div'); root.className = 'view'; main.replaceChildren(root);
  nav(a);
  if (a === 'play') leave = b ? game(root, ['bot', 'local', 'sandbox', 'online'].includes(b) ? b : 'bot', c) : lobby(root);
  else if (a === 'openings') leave = openings(root, b);
  else if (a === 'games') leave = b ? player(root, +b) : list(root);
  else if (a === 'rules') leave = rules(root);
  else leave = home(root);
  const h = $('h1', root)?.textContent; document.title = (a && h ? h + ' · ' : '') + 'Безумные шахматы';
  if (!first) { scrollTo(0, 0); main.focus({ preventScroll: true }); } first = false;
}
$('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
addEventListener('hashchange', route);
theme(); route();
