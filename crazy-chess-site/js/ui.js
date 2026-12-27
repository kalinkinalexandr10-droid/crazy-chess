// Мелочи интерфейса: иконки, рисунки дебютов, звук, настройки, уведомления.
import { CARDS } from './cards.js';

export const $ = (q, el = document) => el.querySelector(q);
export const $$ = (q, el = document) => [...el.querySelectorAll(q)];
export const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);

const P = d => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  play: P('<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>'), pause: P('<path d="M8 5v14M16 5v14" stroke-width="4"/>'),
  prev: P('<path d="M15 5l-7 7 7 7"/>'), next: P('<path d="M9 5l7 7-7 7"/>'),
  book: P('<path d="M4 5.500A2.500 2.500 0 0 1 6.500 3H20v15H6.500A2.500 2.500 0 0 0 4 20.500z"/><path d="M4 20.500A2.500 2.500 0 0 0 6.500 21H20v-3"/>'),
  film: P('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>'),
  scroll: P('<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  sound: P('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9a4 4 0 0 1 0 6"/>'), mute: P('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.500l4 5M21 9.500l-4 5"/>'),
  board: P('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18M3 12h18"/>'),
  flag: P('<path d="M5 21V4h13l-3 4 3 4H5"/>'), flip: P('<path d="M7 4v14l-3-3M17 20V6l3 3"/>'), swap: P('<path d="M4 8h14l-3-3M20 16H6l3 3"/>'),
  link: P('<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'),
  voice: P('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10.500h8"/>'), close: P('<path d="M6 6l12 12M18 6L6 18"/>'), bolt: P('<path d="M13 2L5 14h6l-1 8 8-12h-6z" fill="currentColor"/>'),
};

const G = d => `<svg class="glyph" viewBox="0 0 45 45" aria-hidden="true">${d}</svg>`;
const glyph = {
  crown: G('<path d="M7 33V14l8.500 8L22.500 9l7 13 8.500-8v19z" fill="#f7c631" stroke="#3b2b00" stroke-width="1.800" stroke-linejoin="round"/>'),
  shot: G('<path d="M4 22.500h26" stroke="#f7c631" stroke-width="3" stroke-dasharray="7 4"/><path d="M31 13l3 6 7-2-4 5.500 4 5.500-7-2-3 6-1.500-7-6-2.500 6-2.500z" fill="#fa412d"/>'),
  fire: G('<path d="M23 4c2 8 12 11 12 23a12.500 12.500 0 0 1-25 0c0-6 4-8 5-14 3 2 4 4 4 7 3-4 4.500-9 4-16z" fill="#fa412d"/><path d="M23 22c1 5 6 6 6 11a6.500 6.500 0 0 1-13 0c0-5 5-6 7-11z" fill="#f7c631"/>'),
  truck: G('<path d="M3 13h24v18H3z" fill="#e58f2a" stroke="#241300" stroke-width="1.800"/><path d="M27 17h8l7 8v6H27z" fill="#f7a93c" stroke="#241300" stroke-width="1.800"/><path d="M30 20h4l4 5h-8z" fill="#cfe8f5"/><circle cx="11" cy="33" r="4.500" fill="#1d1b19" stroke="#c9c7c5" stroke-width="2"/><circle cx="34" cy="33" r="4.500" fill="#1d1b19" stroke="#c9c7c5" stroke-width="2"/>'),
  alps: G('<path d="M2 37L16 12l8 13 6-8 13 20z" fill="#7d8b99" stroke="#20262b" stroke-width="1.800" stroke-linejoin="round"/><path d="M16 12l-5 9 5-2 4 3 1-2zM30 17l-4 6 4-1 4 2z" fill="#fff"/>'),
  hat: G('<path d="M3 31C8 12 16 9 22.500 9S37 12 42 31c-6-4-12-5-19.500-5S9 27 3 31z" fill="#23262e" stroke="#c9a94a" stroke-width="2" stroke-linejoin="round"/><circle cx="22.500" cy="17" r="4" fill="#fff"/><circle cx="22.500" cy="17" r="2.600" fill="#c33"/>'),
  ask: G('<circle cx="22.500" cy="22.500" r="15" fill="#c93430"/><path d="M17.500 18.500c0-7 10.500-7 10.500-.5 0 4.500-5.500 4.500-5.500 8.500" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="22.500" cy="32.500" r="2.400" fill="#fff"/>'),
  clock: G('<circle cx="22.500" cy="23" r="16" fill="#e9e7e4" stroke="#1baca6" stroke-width="4"/><path d="M22.500 13v10l-7 4" fill="none" stroke="#262421" stroke-width="3" stroke-linecap="round"/><path d="M9 6L4 14l9 1z" fill="#1baca6"/>'),
  wall: G('<path d="M4 9h8v5h6V9h9v5h6V9h8v29H4z" fill="#8d8780" stroke="#2b2825" stroke-width="1.800" stroke-linejoin="round"/><path d="M4 22h37M4 30h37M16 22v8M29 22v8M10 30v8M23 30v8M35 30v8M23 14v8" stroke="#2b2825" stroke-width="1.500"/>'),
};
export const pieceSrc = code => `assets/pieces/${code}.svg`;
export const art = list => `<span class="art n${list.length}">${list.map(a => glyph[a] ?? `<img src="${pieceSrc(a)}" alt="" width="45" height="45">`).join('')}</span>`;
export const wallGlyph = glyph.wall;
export const overlayArt = {
  duel: art(['wk', 'shot', 'bk']), trojan: art(['fire', 'bn', 'fire']), napoleon: art(['hat']), half: '<span class="half">½</span>',
};
export const cardFace = (id, tag = 'span') => {
  const c = CARDS[id];
  return `<${tag} class="cost" aria-label="Цена: ${c.cost}">${c.cost}</${tag}>${art(c.art)}<b>${c.name}</b>`;
};
export const badge = m => `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15.500" fill="${m === '!!' ? 'var(--brilliant)' : 'var(--blunder)'}"/>${m === '!!'
  ? '<path d="M8.500 7h5.400l-.9 11.500H9.400zM18.100 7h5.400l-.9 11.500H19zM9 21h4.400v4.400H9zM18.600 21H23v4.400h-4.400z" fill="#fff"/>'
  : '<g fill="none" stroke="#fff" stroke-width="3.200"><path d="M6.800 12.500c0-6 7.400-5.600 7.400-.6 0 3.300-3.700 3.400-3.700 7"/><path d="M17.800 12.500c0-6 7.400-5.600 7.400-.6 0 3.300-3.700 3.400-3.700 7"/></g><path d="M8.800 21.200h3.500v3.500H8.800zM19.800 21.200h3.500v3.500h-3.500z" fill="#fff"/>'}</svg>`;

/* настройки */
const mem = {};
export const store = {
  get(k, d) { try { const v = localStorage.getItem('cc.' + k); return v === null ? d : JSON.parse(v); } catch { return mem[k] ?? d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem('cc.' + k, JSON.stringify(v)); } catch { /* приватный режим */ } },
};
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* звук синтезируется на месте, файлов нет */
let ac;
export function sound(kind) {
  if (!store.get('sound', true)) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    if (ac.state !== 'running' && !navigator.userActivation?.hasBeenActive) return;
    const t = ac.currentTime;
    const noise = (dur, freq, vol, q = 1) => {
      const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
      s.connect(f).connect(g).connect(ac.destination); s.start(t);
    };
    const tone = (freq, at, dur, vol = .12, type = 'triangle') => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + dur);
      o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + dur);
    };
    if (kind === 'move') noise(.07, 900, 1.1, 1.5);
    if (kind === 'hit') { noise(.1, 500, 1.6, 1); noise(.05, 2200, .5); }
    if (kind === 'card') { tone(392, 0, .14); tone(587, .07, .22); }
    if (kind === 'boom') { noise(.7, 110, 3.5, .6); tone(55, 0, .5, .3, 'sine'); }
    if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .1, .35));
    if (kind === 'lose') [392, 330, 262].forEach((f, i) => tone(f, i * .14, .35));
  } catch { /* нет звука, играем молча */ }
}

export function toast(text) {
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = text;
  $('.toasts').append(d);
  setTimeout(() => d.remove(), 3800);
}

/** Диалог с кнопками; возвращает значение нажатой кнопки или null, если закрыли. */
export function ask({ title, text = '', html = '', buttons, cls = '' }) {
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.className = 'dlg ' + cls;
    d.innerHTML = `<form method="dialog"><h2></h2><p></p>${html}<div class="row">${buttons.map((b, i) => `<button class="btn ${b.cls ?? ''}" value="${i}" ${b.label ? `aria-label="${b.label}"` : ''}>${b.html ?? b.text}</button>`).join('')}</div></form>`;
    $('h2', d).textContent = title; $('p', d).textContent = text; if (!text) $('p', d).remove();
    // CSP запрещает отправку форм, поэтому закрываем сами
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); d.close(b.value); } else if (e.target === d) d.close(''); });
    d.addEventListener('close', () => { d.remove(); res(d.returnValue === '' ? null : buttons[+d.returnValue].value); });
    document.body.append(d); d.returnValue = ''; d.showModal();
  });
}
