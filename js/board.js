// Доска: рисует фигуры, анимирует перемещения и сообщает о нажатиях. Правил не знает.
import { pieceSrc, wallGlyph, badge, calm } from './ui.js';
const NAMES = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король', wall: 'стена' };
const ADJ = { w: ['белый', 'белая'], b: ['чёрный', 'чёрная'] };
const sqName = q => 'abcdefgh'[q & 7] + (8 - (q >> 3));

export class Board {
  constructor(root, { onPick, coords = true, label = 'Шахматная доска' } = {}) {
    this.root = root; this.els = new Map(); this.flipped = false; this.pieces = Array(64).fill(null); this.onPick = onPick; this.coords = coords;
    root.classList.add('board'); if (onPick) root.classList.add('live');
    root.innerHTML = '<div class="sqs"></div><svg class="arrows" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="pcs" aria-hidden="true"></div><div class="fx" aria-hidden="true"></div>';
    [this.sqs, this.arrows, this.pcs, this.fx] = root.children;
    if (onPick) { root.setAttribute('role', 'group'); root.setAttribute('aria-label', label); } else { root.setAttribute('role', 'img'); root.setAttribute('aria-label', label); this.sqs.setAttribute('aria-hidden', 'true'); }
    this.cells = Array.from({ length: 64 }, (_, i) => {
      const e = document.createElement(onPick ? 'button' : 'div');
      if (onPick) { e.type = 'button'; e.tabIndex = -1; }
      e.className = 'sq ' + ((i + (i >> 3)) % 2 ? 'dk' : 'lt');
      return e;
    });
    this.flip(false);
    if (onPick) this.listen();
  }

  flip(v = !this.flipped) {
    this.flipped = v;
    this.sqs.replaceChildren(...(v ? this.cells.slice().reverse() : this.cells));
    for (const [i, c] of this.cells.entries()) {
      const r = i >> 3, f = i & 7;
      c.dataset.r = this.coords && f === (v ? 7 : 0) ? 8 - r : '';
      c.dataset.f = this.coords && r === (v ? 0 : 7) ? 'abcdefgh'[f] : '';
    }
    for (const [, e] of this.els) this.place(e, e.sq);
    this.focusSq ??= 52;
    if (this.onPick) this.cells[this.focusSq].tabIndex = 0;
  }

  xy(q) { const s = this.flipped ? 63 - q : q; return [s & 7, s >> 3]; }
  place(e, q) { e.sq = q; const [x, y] = this.xy(q); e.style.transform = `translate(${x * 100}%,${y * 100}%)`; }

  /** pieces: 64 значения {id,t,c,...} или null. secretFor: цвет, чьего тайного короля можно показать. */
  set(pieces, { secretFor, instant } = {}) {
    this.pcs.classList.toggle('instant', !!instant);
    const seen = new Set();
    pieces.forEach((p, q) => {
      if (!p) return;
      seen.add(p.id);
      let e = this.els.get(p.id);
      // троянский конь выглядит чужим, пока не сходит
      const look = p.t === 'wall' ? 'wall' : (p.troy ? (p.c === 'w' ? 'b' : 'w') : p.c) + p.t;
      if (!e) {
        e = document.createElement('div'); e.className = instant ? 'pc' : 'pc new'; this.els.set(p.id, e); this.pcs.append(e); this.place(e, q);
      } else if (e.sq !== q) this.place(e, q);
      if (e.look !== look) {
        e.look = look;
        if (look === 'wall') e.innerHTML = wallGlyph; else e.innerHTML = `<img src="${pieceSrc(look)}" alt="" draggable="false">`;
      }
      e.classList.toggle('cap', !!p.cap); e.classList.toggle('tmp', !!p.tmp); e.classList.toggle('troy', !!p.troy || !!p.bomb); e.classList.toggle('run', !!p.run);
      e.classList.toggle('secret', !!p.secret && secretFor === p.c); e.classList.toggle('alps', !!p.alps); e.classList.toggle('ghost', !!p.ghost);
    });
    for (const [id, e] of this.els) if (!seen.has(id)) {
      this.els.delete(id);
      if (instant || calm()) e.remove(); else { e.classList.add('dead'); setTimeout(() => e.remove(), 200); }
    }
    this.pieces = pieces;
    if (this.onPick) this.cells.forEach((c, q) => {
      const p = pieces[q];
      const say = !p ? 'пусто' : p.t === 'wall' ? 'стена' : `${ADJ[p.c][p.t === 'p' || p.t === 'r' ? 1 : 0]} ${NAMES[p.t]}${p.cap ? ', в плену' : ''}${p.bomb ? ', сейчас взорвётся' : ''}${p.run ? ', проходной двойник' : ''}${p.secret && secretFor === p.c ? ', тайный король' : ''}`;
      c.setAttribute('aria-label', `${sqName(q)}, ${say}`);
    });
  }

  /** marks: {класс: [клетки]} */
  mark(marks) {
    this.cells.forEach((c, q) => { c.className = 'sq ' + ((q + (q >> 3)) % 2 ? 'dk' : 'lt'); for (const k in marks) if (marks[k]?.includes(q)) c.classList.add(k); if (this.pieces[q]) c.classList.add('full'); });
  }

  arrow(list) {
    this.arrows.innerHTML = list.map(([a, b]) => {
      const [x, y] = this.xy(a), [X, Y] = this.xy(b), d = Math.hypot(X - x, Y - y), ux = (X - x) / d, uy = (Y - y) / d;
      const x1 = x + .5 + ux * .45, y1 = y + .5 + uy * .45, x2 = X + .5 - ux * .45, y2 = Y + .5 - uy * .45;
      return `<path d="M${x1} ${y1}L${x2 - ux * .3} ${y2 - uy * .3}" stroke="var(--blunder)" stroke-width=".17"/><path d="M${x2} ${y2}l${-ux * .45 - uy * .25} ${-uy * .45 + ux * .25}l${uy * .5} ${-ux * .5}z" fill="var(--blunder)"/>`;
    }).join('');
  }

  effect(cls, q, html = '', ms = 900) {
    const e = document.createElement('div'); e.className = 'ef ' + cls; e.innerHTML = html;
    if (q !== undefined) { const [x, y] = this.xy(q); e.style.left = x * 12.5 + '%'; e.style.top = y * 12.5 + '%'; }
    this.fx.append(e);
    if (ms) setTimeout(() => e.remove(), ms);
    return e;
  }
  badge(q, m) { return this.effect('badge', q, badge(m), 0); }
  big(html, cls = '') { return this.effect('big ' + cls, undefined, html, 0); }

  listen() {
    const at = e => {
      const r = this.root.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8);
      if (x < 0 || x > 7 || y < 0 || y > 7) return -1;
      const s = y * 8 + x; return this.flipped ? 63 - s : s;
    };
    let drag = null;
    this.sqs.addEventListener('pointerdown', e => {
      if (e.button) return;
      const q = at(e); if (q < 0) return;
      this.focus(q);
      const res = this.onPick(q, 'down');
      const p = this.pieces[q], el = p && this.els.get(p.id);
      if (res === 'grab' && el) { drag = { q, el, x: e.clientX, y: e.clientY, on: false }; try { this.sqs.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ } }
    });
    this.sqs.addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      drag.on = true; drag.el.classList.add('drag');
      const r = this.root.getBoundingClientRect(), s = r.width / 8;
      drag.el.style.transform = `translate(${e.clientX - r.left - s / 2}px,${e.clientY - r.top - s / 2}px) scale(1.15)`;
    });
    const up = e => {
      if (!drag) return;
      const d = drag; drag = null; d.el.classList.remove('drag');
      if (d.on) { this.pcs.classList.add('instant'); this.place(d.el, d.q); const q = e.type === 'pointerup' ? at(e) : -1; if (q >= 0 && q !== d.q) this.onPick(q, 'drop'); }
    };
    this.sqs.addEventListener('pointerup', up); this.sqs.addEventListener('pointercancel', up);
    this.sqs.addEventListener('click', e => { if (e.detail === 0) this.onPick(this.cells.indexOf(e.target.closest('.sq')), 'key'); });
    this.sqs.addEventListener('keydown', e => {
      const d = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return;
      e.preventDefault();
      const s = this.flipped ? -d : d, q = this.focusSq, n = q + s;
      if (n < 0 || n > 63 || (Math.abs(d) === 1 && n >> 3 !== q >> 3)) return;
      this.focus(n); this.cells[n].focus();
    });
  }
  focus(q) { this.cells[this.focusSq].tabIndex = -1; this.focusSq = q; this.cells[q].tabIndex = 0; }
}

/** Связывает две расстановки: одинаковые фигуры получают одинаковые id, чтобы доска показала движение. */
export function linkIds(prev, next, gen) {
  const out = next.map((p, q) => (p && prev[q] && prev[q].t === p.t && prev[q].c === p.c ? prev[q] : null));
  const gone = prev.map((p, q) => (p && !out[q] ? q : -1)).filter(q => q >= 0);
  next.forEach((p, q) => {
    if (!p || out[q]) return;
    let best = -1, bd = 99;
    for (const g of gone) if (prev[g] && prev[g].t === p.t && prev[g].c === p.c) { const d = Math.max(Math.abs((g & 7) - (q & 7)), Math.abs((g >> 3) - (q >> 3))); if (d < bd) { bd = d; best = g; } }
    if (best >= 0) { gone.splice(gone.indexOf(best), 1); out[q] = prev[best]; } else out[q] = { ...p, id: gen() };
  });
  return out;
}
