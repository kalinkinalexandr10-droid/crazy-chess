// Экран партии: бот, вдвоём, песочница, онлайн.
import { Board } from './board.js';
import { CARDS, EVENTS } from './cards.js';
import { newGame, apply, movesFrom, targets, blocked, cardsOf, colorOf, isPromo, lastStand, threatened, name, MAX_EN, CROWNS } from './engine.js';
import { BOTS, choose, evaluate } from './bot.js';
import { Link, newCode, validCode } from './online.js';
import { $, icon, art, ask, cardFace, sound, store, toast, pieceSrc } from './ui.js';

const LETTER = { p: '', n: 'К', b: 'С', r: 'Л', q: 'Ф', k: 'Кр' };
const seedNow = () => (crypto.getRandomValues(new Uint32Array(1))[0] | 0);

export function lobby(root) {
  const wins = store.get('wins', {});
  root.innerHTML = `<div class="page"><h1>Играть</h1>
  <section class="modes">
    <div class="panel"><h2>Против бота</h2><div class="bots">${BOTS.map(b => `<a class="bot" href="#/play/bot/${b.id}"><img src="${pieceSrc(b.art)}" alt="" width="56" height="56"><span><b>${b.name}</b> <i>(${b.elo})</i><small>${b.about}</small>${wins[b.id] ? `<small class="won">Твоих побед: ${wins[b.id]}</small>` : ''}</span></a>`).join('')}</div></div>
    <div class="col">
      <div class="panel"><h2>${icon.link} Онлайн по ссылке</h2><p>Создай комнату, отправь ссылку другу, и партия начнётся сама. Регистрация не нужна.</p><a class="btn go" href="#/play/online">Создать комнату</a></div>
      <div class="panel"><h2>Вдвоём на одном экране</h2><p>Ходите по очереди с одного устройства.</p><a class="btn" href="#/play/local">Начать</a></div>
      <div class="panel"><h2>Песочница</h2><p>Все 25 дебютов сразу и без ограничений.</p><a class="btn" href="#/play/sandbox">Открыть</a></div>
    </div>
  </section></div>`;
}

export function game(root, mode, arg) {
  const bot = mode === 'bot' ? BOTS.find(b => b.id === arg) ?? BOTS[0] : null;
  const online = mode === 'online', shared = mode === 'local' || mode === 'sandbox';
  const isHost = online && !arg, code = online ? arg ?? newCode() : '';
  if (online && !validCode(code)) { root.innerHTML = '<div class="page"><h1>Ссылка повреждена</h1><p>Попроси друга отправить её ещё раз.</p><a class="btn go" href="#/play">К выбору игры</a></div>'; return () => {}; }

  let s, acts = [], opts, my = 0, sel = -1, moves = [], card = null, busy = false, dead = false, timer, round = 0, linked = !online, view = null, link, wantAgain = false, foeAgain = false;
  root.innerHTML = `<div class="game">
    <div class="stage"><div class="who foe"></div><div class="bwrap"><div class="eval" aria-hidden="true"><i></i></div><div class="b"></div></div><div class="who me"></div></div>
    <aside class="side"><div class="status" role="status" aria-live="polite"></div><div class="hand"></div><div class="detail"></div><ol class="log" aria-label="Запись партии" tabindex="0"></ol>
    <div class="tools"><button class="btn sm" data-do="flip">${icon.flip}Перевернуть</button><button class="btn sm" data-do="again">Заново</button><button class="btn sm" data-do="resign">${icon.flag}Сдаться</button></div></aside></div>`;
  const board = new Board($('.b', root), { onPick: pick });
  const localTurn = () => !s.winner && !busy && linked && (shared || s.turn === my);
  const eye = () => (shared ? s.turn : my); // чьими глазами смотрим на руку и тайного короля

  function reset(o) {
    clearTimeout(timer); opts = o; s = newGame(o); acts = []; sel = -1; card = null; busy = false; view = null; wantAgain = foeAgain = false;
    board.flip(colorOf(s, my) === 'b'); draw(true); think();
  }

  function pick(q, how) {
    if (!localTurn()) return;
    if (card) {
      if (targets(s, card).includes(q)) return void act({ k: 'card', id: card, sq: q });
      if (CARDS[card].target) { card = null; draw(); }
    }
    if (sel >= 0 && moves.includes(q)) return void tryMove(sel, q);
    const p = s.b[q];
    if (p?.c === colorOf(s)) {
      if (how !== 'drop') { sel = how === 'key' && sel === q ? -1 : q; moves = sel < 0 ? [] : movesFrom(s, q); card = null; draw(); if (p.cap) toast('Эта фигура в плену'); return 'grab'; }
    } else if (how !== 'drop') { sel = -1; moves = []; draw(); }
  }

  async function tryMove(from, to) {
    const a = { k: 'move', from, to }, me = colorOf(s), hit = s.b[to];
    if (isPromo(s, from, to)) {
      const v = await ask({ title: 'Кем станет пешка?', cls: 'promo', buttons: 'qrbnk'.split('').map(t => ({ html: `<img src="${pieceSrc(me + t)}" alt="" width="52" height="52">`, label: { q: 'Ферзь', r: 'Ладья', b: 'Слон', n: 'Конь', k: 'Король' }[t], value: t })) });
      if (!v) return; a.promo = v;
    }
    if (hit?.t === 'k' && lastStand(s, hit.c)) {
      const v = await ask({ title: 'Последний король у тебя в руках', text: 'Съесть его и выиграть или поступить благородно и согласиться на ничью?', buttons: [{ text: 'Съесть', cls: 'go', value: 'eat' }, { text: 'Пощадить (½)', value: 'mercy' }] });
      if (!v) return; if (v === 'mercy') a.mercy = true;
    }
    if (dead || !localTurn()) return;
    act(a);
  }

  /** Единственная точка изменения партии. remote: действие пришло от соперника. */
  function act(a, remote = false) {
    let n;
    const was = colorOf(s, my);
    try { n = apply(s, a); } catch (e) { if (!remote) toast(e.message); return false; }
    if (online && !remote) link.send({ t: 'act', a, n: acts.length });
    acts.push(a); s = n; sel = -1; moves = []; card = null;
    draw(); effects(a);
    if (colorOf(s, my) !== was) setTimeout(() => { if (!dead) { board.flip(colorOf(s, my) === 'b'); toast('Король перекрашен: игроки поменялись сторонами'); } }, 350);
    if (s.winner) finish(); else think();
    return true;
  }

  function think() {
    if (!bot || s.winner || s.turn === my) return;
    busy = true; draw();
    timer = setTimeout(() => { if (dead) return; const a = choose(s, bot); busy = false; act(a); }, s.ev?.some(e => e.e === 'event') ? 2700 : 650);
  }

  function effects(a) {
    let snd = a.k === 'card' ? 'card' : 'move';
    if (a.k === 'card' && !(shared || acts.length && s.log.at(-1)?.seat === my)) toast(`${foeName()}: ${CARDS[a.id].name}`);
    for (const e of s.ev ?? []) {
      if (e.e === 'hit') { if (snd !== 'boom') snd = 'hit'; board.effect('puff', e.sq, '', 500); }
      if (e.e === 'blast') { snd = 'boom'; board.effect('blast', e.sq); }
      if (e.e === 'truck') { snd = 'boom'; board.effect('truck', e.f, art(['truck']), 1100); }
      if (e.e === 'fire') board.effect('flame', e.sq, art(['fire']));
      if (e.e === 'cage') board.effect('cage', e.sq);
      if (e.e === 'reveal') { board.effect('flame', e.sq, art(['crown']), 1500); toast('Раскрыт тайный король!'); }
      if (e.e === 'arrive') { board.effect('flame', e.sq, art(['crown']), 1500); toast(e.back ? 'Проходной король дошёл: корона возвращена' : 'Проходной король дошёл и стал ферзём'); }
      if (e.e === 'row') toast('Полный ряд! Соперник теряет корону');
      if (e.e === 'event') {
        snd = 'boom'; const v = EVENTS[e.id], o = board.big(art(v.art) + `<b>${v.name}</b><p>${v.text}</p>`, 'event'); setTimeout(() => o.remove(), 2600);
      }
      if (e.e === 'rewind') toast('Время повернулось вспять');
      if (e.e === 'duel') {
        snd = 'boom'; const h = e.shots.find(x => x.hit);
        const o = board.big(art(['wk', 'shot', 'bk']) + `<b>${h ? 'Попадание!' : 'Оба промахнулись'}</b>`, 'duel'); setTimeout(() => o.remove(), 1700);
      }
    }
    sound(snd);
  }

  const foeName = () => (bot ? bot.name : online ? 'Друг' : 'Соперник');
  const seatName = p => (shared ? (colorOf(s, p) === 'w' ? 'Белые' : 'Чёрные') : p === my ? 'Ты' : foeName());

  function finish() {
    const w = s.winner, draw_ = w.seat < 0, won = shared || w.seat === my;
    if (bot && w.seat === my) { const x = store.get('wins', {}); x[bot.id] = (x[bot.id] ?? 0) + 1; store.set('wins', x); }
    timer = setTimeout(async () => {
      if (dead) return;
      sound(draw_ || won ? 'win' : 'lose');
      const v = await ask({ title: draw_ ? 'Ничья ½' : shared ? `${seatName(w.seat)} победили` : won ? 'Партия автоматически выиграна' : 'Партия проиграна', text: w.why + '.', cls: draw_ ? 'draw' : won ? 'won' : 'lost',
        buttons: [{ text: 'Ещё партию', cls: 'go', value: 'again' }, { text: 'Посмотреть доску', value: 'look' }] });
      if (v === 'again' && !dead) again();
    }, 900);
  }

  function again() {
    if (!online) return void reset({ ...opts, seed: seedNow() });
    wantAgain = true; link.send({ t: 'again' }); draw();
    if (foeAgain) nextRound(); else toast('Ждём согласия друга');
  }
  function nextRound() { if (!isHost) return; round++; my = round % 2; reset({ seed: seedNow() }); sync(); }
  const sync = () => link.send({ t: 'init', opts, acts, seat: 1 - my, round });

  function draw(instant) {
    const me = eye(), mine = localTurn(), c = colorOf(s);
    board.set(s.b, { secretFor: shared && busy ? null : colorOf(s, me), instant });
    const ts = card && mine ? targets(s, card) : [];
    board.mark({ last: s.last, sel: sel >= 0 ? [sel] : [], to: moves, aim: ts.length === 64 ? [] : ts, check: s.winner ? [] : [...threatened(s, 'w'), ...threatened(s, 'b')] });
    board.root.classList.toggle('aiming', ts.length > 0);
    const v = evaluate(s, 'w'), pct = 50 + 46 * Math.tanh(v / 1400);
    const bar = $('.eval', root); bar.classList.toggle('flip', board.flipped); bar.firstElementChild.style.transform = `scaleY(${pct / 100})`;
    who($('.who.foe', root), 1 - my); who($('.who.me', root), my);
    const st = $('.status', root), danger = !s.winner && threatened(s, colorOf(s, me)).length;
    st.textContent = s.winner ? s.winner.why : !linked ? 'Ждём соединения' : busy ? `${bot.name} думает` : shared ? `Ходят ${c === 'w' ? 'белые' : 'чёрные'}${danger ? '. Королю угрожают!' : ''}` : s.turn === my ? (danger ? 'Твой ход. Королю угрожают!' : 'Твой ход') : 'Ход соперника';
    st.classList.toggle('danger', !!danger);
    hand(me, mine);
    $('.log', root).innerHTML = s.log.map(l => `<li class="${l.c}">${l.event ? `<em>${EVENTS[l.event].name}</em>` : l.row ? '<b>Полный ряд</b>' : l.card ? `<b>${CARDS[l.card].name}</b>${l.sq !== undefined ? ' ' + name(l.sq) : ''}` : LETTER[l.t] + (l.t === 'p' && !l.x ? '' : l.t === 'p' ? 'abcdefgh'[l.from & 7] : '') + (l.x ? '×' : '') + name(l.to) + (l.promo ? '=' + LETTER[l.promo] : '') + (l.xk ? ' <em>король!</em>' : '')}</li>`).join('');
    $('.log', root).scrollTop = 1e6;
    $('[data-do=resign]', root).disabled = !!s.winner || !linked; $('[data-do=again]', root).textContent = online ? (wantAgain ? 'Ждём друга' : 'Реванш') : 'Заново';
    $('[data-do=again]', root).disabled = online && (!s.winner || wantAgain);
  }

  function who(el, p) {
    const c = colorOf(s, p), on = !s.winner && s.turn === p;
    el.classList.toggle('on', on);
    el.innerHTML = `<img src="${pieceSrc(bot && p !== my ? bot.art : c + 'k')}" alt="" width="36" height="36"><b>${seatName(p)}${bot && p !== my ? ` <i>(${bot.elo})</i>` : ''}</b>${shared ? '' : `<span class="side-c">${c === 'w' ? 'белые' : 'чёрные'}</span>`}<span class="crowns" role="img" aria-label="Корон: ${s.crowns[p]} из ${CROWNS}">${Array.from({ length: CROWNS }, (_, i) => `<i class="${i < s.crowns[p] ? '' : 'lost'}"></i>`).join('')}</span>${s.sandbox ? '' : `<span class="en" role="img" aria-label="Безумие: ${s.en[p]} из ${MAX_EN}">${icon.bolt}<span>${s.en[p]}</span><i style="--n:${s.en[p]}"></i></span>`}`;
  }

  function hand(me, mine) {
    const ids = cardsOf(s, me), h = $('.hand', root), d = $('.detail', root), foc = document.activeElement?.dataset?.card;
    h.classList.toggle('all', s.sandbox);
    h.innerHTML = ids.map(id => {
      const no = mine ? blocked(s, id) : s.en[me] < CARDS[id].cost ? 'x' : '';
      return `<button class="card ${no ? 'off' : ''}" data-card="${id}" aria-pressed="${view === id}">${cardFace(id)}</button>`;
    }).join('');
    if (foc) $(`[data-card=${foc}]`, h)?.focus({ preventScroll: true });
    if (!ids.includes(view)) view = null;
    if (!view) { d.innerHTML = `<p class="hint">Нажми на дебют, чтобы узнать, что он делает. Обычный дебют занимает ход, безумие копится по 1 за ход и за каждое взятие.</p>`; return; }
    const c = CARDS[view], why = mine ? blocked(s, view) : s.winner ? 'Партия окончена' : 'Сейчас не твой ход';
    d.innerHTML = `<h3>${c.name}</h3><p>${c.text}</p>${why ? `<p class="why">${why}</p>` : c.target ? `<p class="aimtext">${c.ask} на доске.</p>` : ''}
      <div class="row">${!c.target ? `<button class="btn go sm" data-do="cast" ${why ? 'disabled' : ''}>Сыграть</button>` : ''}${s.sandbox ? '' : `<button class="btn sm" data-do="redraw" ${!mine || s.redrawn || s.en[s.turn] < 1 ? 'disabled' : ''}>Заменить за 1</button>`}</div>`;
  }

  const onClick = async e => {
    const c = e.target.closest('[data-card]')?.dataset.card, x = e.target.closest('[data-do]')?.dataset.do;
    if (c) { view = view === c ? null : c; card = view && localTurn() && CARDS[c].target && !blocked(s, c) ? c : null; sel = -1; moves = []; draw(); }
    if (x === 'cast' && localTurn()) act({ k: 'card', id: view });
    if (x === 'redraw' && localTurn()) act({ k: 'redraw', id: view });
    if (x === 'flip') { board.flip(); draw(); }
    if (x === 'again') { if (online || s.winner || !acts.length) again(); else if (await ask({ title: 'Начать заново?', text: 'Текущая партия пропадёт.', buttons: [{ text: 'Начать заново', cls: 'go', value: 1 }, { text: 'Играть дальше', value: 0 }] }) && !dead) again(); }
    if (x === 'resign' && !s.winner && await ask({ title: 'Сдаться?', text: 'Даже Наполеон иногда отступал.', buttons: [{ text: 'Сдаться', cls: 'red', value: 1 }, { text: 'Играть дальше', value: 0 }] }) && !dead && !s.winner) { clearTimeout(timer); busy = false; act({ k: 'resign', seat: shared ? s.turn : my }); }
  };
  root.addEventListener('click', onClick);
  const onKey = e => { if (e.key === 'Escape' && (card || sel >= 0)) { card = null; view = null; sel = -1; moves = []; draw(); } };
  document.addEventListener('keydown', onKey);

  if (online) {
    if (!isHost) my = 1;
    reset({ seed: 1 });
    const wait = document.createElement('div'); wait.className = 'wait'; $('.bwrap', root).append(wait);
    const show = html => { wait.innerHTML = html; wait.hidden = !html; };
    const url = `${location.origin}${location.pathname}#/play/online/${code}`;
    show('<h2>Соединяемся</h2><p>Обычно это занимает несколько секунд.</p>');
    link = new Link({
      ready() {
        if (linked) return;
        show(`<h2>Комната готова</h2><p>Отправь ссылку другу и не закрывай вкладку.</p><input readonly aria-label="Ссылка на партию"><button class="btn go">${icon.link}Скопировать ссылку</button>`);
        const inp = $('input', wait); inp.value = url; inp.onfocus = () => inp.select();
        $('button', wait).onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована'); } catch { inp.focus(); toast('Скопируй ссылку вручную'); } };
      },
      open() { if (isHost) { if (!round && !acts.length) reset({ seed: seedNow() }); linked = true; show(''); draw(); sync(); toast('Друг подключился'); } },
      msg(m) {
        if (m.t === 'busy') { link.close(); linked = false; draw(); return show('<h2>Комната занята</h2><p>В этой партии уже двое.</p><a class="btn go" href="#/play/online">Создать свою</a>'); }
        if (m.t === 'init' && !isHost && Array.isArray(m.acts) && m.acts.length < 5000) {
          my = m.seat === 0 ? 0 : 1; round = m.round | 0; linked = true;
          reset({ seed: m.opts?.seed | 0 });
          try { for (const a of m.acts) { s = apply(s, a); acts.push(a); } } catch { return show('<h2>Версии сайта не совпали</h2><p>Обновите страницу оба.</p>'); }
          show(''); board.flip(colorOf(s, my) === 'b'); draw(true); if (s.winner) finish(); else toast(`Ты играешь ${colorOf(s, my) === 'w' ? 'белыми' : 'чёрными'}`);
        }
        if (m.t === 'act' && linked && m.a && typeof m.a === 'object') {
          const a = { ...m.a }; if (a.k === 'resign') a.seat = 1 - my;
          const legal = m.n === acts.length && (a.k === 'resign' || s.turn !== my) && act(a, true);
          if (!legal) { if (isHost) sync(); else link.send({ t: 'sync' }); }
        }
        if (m.t === 'sync' && isHost) sync();
        if (m.t === 'again' && s.winner) { foeAgain = true; if (wantAgain) nextRound(); else toast('Друг хочет реванш'); }
      },
      lost(why) { linked = false; draw(); show('<h2>Связь прервалась</h2><p></p>'); $('p', wait).textContent = why; },
      fail(why) { linked = false; draw(); show('<h2>Не получилось</h2><p></p><a class="btn go" href="#/play">К выбору игры</a>'); $('p', wait).textContent = why; },
    });
    link.start(code, isHost);
  } else reset({ seed: seedNow(), sandbox: mode === 'sandbox' });

  return () => { dead = true; clearTimeout(timer); link?.close(); root.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
}
