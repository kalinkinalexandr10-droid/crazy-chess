// Проигрыватель разборов: позиции и текст из роликов на живой доске.
import { Board, linkIds } from './board.js';
import { episodes, parseFen } from './episodes.js';
import { CARDS } from './cards.js';
import { evaluate } from './bot.js';
import { $, $$, icon, art, overlayArt, badge, sound, calm } from './ui.js';

let uid = 1;
export function timeline(e) {
  let prev = Array(64).fill(null);
  return e.steps.map(([t, f]) => [t, (prev = linkIds(prev, parseFen(f), () => 'r' + uid++))]);
}

/** Рисует момент t разбора e на доске. */
export class Scene {
  constructor(el, e, label) { this.e = e; this.steps = timeline(e); this.board = new Board(el, { coords: false, label }); this.at = -1; this.key = ''; }
  show(t, quiet) {
    let i = this.steps.length - 1; while (i > 0 && this.steps[i][0] > t) i--;
    if (i !== this.at) {
      const a = this.steps[this.at]?.[1], b = this.steps[i][1];
      if (!quiet && a && i === this.at + 1) sound(b.filter(Boolean).length < a.filter(Boolean).length ? 'hit' : 'move');
      this.board.set(b, { instant: Math.abs(i - this.at) > 1 }); this.at = i;
    }
    const marks = this.e.marks.filter(m => m[0] <= t && t < m[1]), fx = this.e.fx.filter(f => f[0] <= t && t < f[1]), key = JSON.stringify([marks, fx]);
    if (key !== this.key) {
      this.key = key; this.board.fx.replaceChildren();
      const hl = {}; for (const f of fx) if (f[2] === 'hl') hl[f[3]] = [...(hl[f[3]] ?? []), ...f[4]];
      this.board.mark(hl);
      this.board.arrow(fx.filter(f => f[2] === 'arrow').map(f => [f[3], f[4]]));
      for (const m of marks) m[3] < 0 ? this.board.big(badge(m[2]), 'mark') : this.board.badge(m[3], m[2]);
      for (const f of fx) if (f[2] === 'art') this.board.big(overlayArt[f[3]], 'pic ' + f[3]);
    }
    this.board.root.style.setProperty('--dark', this.e.dark ? Math.min(1, t / this.e.dur) : 0);
    return i;
  }
}

export function list(root) {
  root.innerHTML = `<div class="page"><h1>Разборы партий</h1><p class="lead">Восемнадцать партий, после которых шахматы уже не будут прежними. Каждую можно смотреть, перематывать и слушать.</p><div class="eps">${episodes.map(epCard).join('')}</div></div>`;
  thumbs(root);
}
export const epCard = e => `<a class="ep" href="#/games/${e.id}"><div class="thumb" data-ep="${e.id}"></div><b>${e.title}</b><small>${e.res}</small></a>`;
/** Обложка: самая безумная позиция партии, рисуется только когда видна. */
export function thumbs(root) {
  const io = new IntersectionObserver(es => es.forEach(x => {
    if (!x.isIntersecting) return; io.unobserve(x.target);
    const e = episodes[x.target.dataset.ep - 1], f = e.steps[Math.floor(e.steps.length * .62)][1];
    new Board(x.target, { coords: false, label: `Позиция из партии «${e.title}»` }).set(parseFen(f).map((p, i) => p && { ...p, id: i }), { instant: true });
  }), { rootMargin: '200px' });
  $$('.thumb', root).forEach(t => io.observe(t));
}

export function player(root, id) {
  const e = episodes[id - 1];
  if (!e) { location.replace('#/games'); return () => {}; }
  const nx = episodes[id % episodes.length];
  root.innerHTML = `<div class="game replay">
    <div class="stage"><div class="bwrap"><div class="eval" aria-hidden="true"><i></i></div><div class="b"></div></div>
      <p class="sub" aria-live="off"></p>
      <div class="ctl"><button class="btn sm" data-do="prev" aria-label="Предыдущая позиция">${icon.prev}</button><button class="btn go sm" data-do="play"></button><button class="btn sm" data-do="next" aria-label="Следующая позиция">${icon.next}</button>
      <input type="range" min="0" max="${e.dur}" step="0.1" value="0" aria-label="Перемотка"><button class="btn sm" data-do="speed" aria-label="Скорость">1×</button></div></div>
    <aside class="side"><a class="back" href="#/games">${icon.prev}Все разборы</a><h1>${e.id}. ${e.title}</h1>
      <div class="chips">${e.o.map(o => `<a class="chip" href="#/openings/${o}">${art(CARDS[o].art.slice(0, 1))}${CARDS[o].name}</a>`).join('')}</div>
      <button class="btn sm" data-do="voice" aria-pressed="false">${icon.voice}Озвучить текст</button>
      <ol class="script">${e.c.map((c, i) => `<li><button data-i="${i}">${c[1]}</button></li>`).join('')}</ol>
      <a class="btn go" href="#/games/${nx.id}">Дальше: ${nx.title}</a></aside></div>`;
  const sc = new Scene($('.b', root), e, `Партия «${e.title}»`), range = $('input', root), sub = $('.sub', root), bar = $('.eval', root);
  let t = 0, on = false, speed = 1, last = 0, raf, cap = -1, voice = false, dead = false;
  const synth = window.speechSynthesis;
  const ruVoice = () => synth?.getVoices().find(v => v.lang.toLowerCase().startsWith('ru'));
  if (!synth) $('[data-do=voice]', root).hidden = true;
  if (e.flip) bar.classList.add('flip');

  function render(quiet) {
    const i = sc.show(t, quiet);
    range.value = t; range.setAttribute('aria-valuetext', `${Math.round(t)} из ${Math.round(e.dur)} секунд`);
    bar.firstElementChild.style.transform = `scaleY(${.5 + .46 * Math.tanh(evaluate({ b: sc.steps[i][1] }, 'w') / 1400)})`;
    let c = e.c.length - 1; while (c > 0 && e.c[c][0] > t) c--;
    if (c !== cap) {
      cap = c; sub.textContent = e.c[c][1];
      $$('.script li', root).forEach((l, j) => l.classList.toggle('on', j === c));
      const ol = $('.script', root), li = ol.children[c]; ol.scrollTo({ top: li.offsetTop - ol.clientHeight / 3, behavior: calm() ? 'auto' : 'smooth' });
      if (voice && on) say(c);
    }
  }
  function say(c) { synth.cancel(); const u = new SpeechSynthesisUtterance(e.c[c][1]); u.lang = 'ru-RU'; const v = ruVoice(); if (v) u.voice = v; u.rate = 1.1 * speed; synth.speak(u); }
  function tick(now) {
    if (!on) return;
    const dt = Math.min(.1, (now - last) / 1000) * speed; last = now;
    const nextCap = e.c[cap + 1]?.[0] ?? e.dur;
    // текст читается медленнее ролика: ждём конца фразы
    if (!(voice && synth.speaking && t + dt >= nextCap)) t += dt;
    if (t >= e.dur) { t = e.dur; set(false); }
    render(); if (on) raf = requestAnimationFrame(tick);
  }
  function set(v) {
    on = v; cancelAnimationFrame(raf);
    if (on) { if (t >= e.dur) t = 0; last = performance.now(); if (voice) say(Math.max(cap, 0)); raf = requestAnimationFrame(tick); } else synth?.cancel();
    $('[data-do=play]', root).innerHTML = on ? icon.pause + 'Пауза' : icon.play + 'Смотреть';
  }
  const seek = x => { t = Math.max(0, Math.min(e.dur, x)); render(true); };
  const jump = d => { set(false); const i = Math.max(0, Math.min(sc.steps.length - 1, sc.at + d)); seek(sc.steps[i][0]); };
  const click = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.i) { seek(e.c[b.dataset.i][0]); set(true); }
    switch (b.dataset.do) {
      case 'play': set(!on); break; case 'prev': jump(-1); break; case 'next': jump(1); break;
      case 'speed': speed = speed === 1 ? 1.5 : speed === 1.5 ? .5 : 1; b.textContent = speed + '×'; break;
      case 'voice': voice = !voice; b.setAttribute('aria-pressed', voice); if (voice) set(true); else synth.cancel();
    }
  };
  root.addEventListener('click', click);
  range.addEventListener('input', () => seek(+range.value));
  const vis = () => { if (document.hidden && !dead) set(false); };
  document.addEventListener('visibilitychange', vis);
  set(false); render(true);
  return () => { dead = true; set(false); root.removeEventListener('click', click); document.removeEventListener('visibilitychange', vis); };
}
