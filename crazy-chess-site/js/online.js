// Игра по ссылке: браузеры соединяются напрямую (WebRTC), сервер PeerJS нужен только для знакомства.
const PREFIX = 'crazy-chess-ru-';
let lib;
const load = () => (lib ??= new Promise((ok, no) => {
  if (window.Peer) return ok();
  const s = document.createElement('script');
  s.src = 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = () => { lib = null; no(new Error('load')); };
  document.head.append(s);
}));
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
export const validCode = c => /^[a-z0-9]{8}$/.test(c);

function guestId() {
  try { let v = sessionStorage.getItem('cc.guest'); if (!v) sessionStorage.setItem('cc.guest', v = newCode()); return v; } catch { return newCode(); }
}

export class Link {
  /** on: {ready, open, msg, lost, fail} */
  constructor(on) { this.on = on; this.dead = false; }
  async start(code, host) {
    this.host = host; this.code = code;
    try { await load(); } catch { return this.dead || this.on.fail('Не удалось загрузить модуль связи. Проверь интернет и обнови страницу.'); }
    if (this.dead) return;
    const p = this.peer = host ? new window.Peer(PREFIX + code) : new window.Peer();
    p.on('open', () => { if (this.dead) return; if (host) this.on.ready(); else if (!this.conn?.open) this.dial(); });
    p.on('connection', c => {
      const id = c.metadata?.id;
      // тот же друг вернулся после обрыва: старое соединение ещё может казаться живым
      if (this.conn?.open && id && id === this.guest) { const old = this.conn; this.conn = null; old.close(); }
      if (this.conn?.open) { c.on('open', () => { c.send({ t: 'busy' }); setTimeout(() => c.close(), 500); }); return; }
      this.guest = id;
      this.use(c);
    });
    p.on('disconnected', () => setTimeout(() => { if (!this.dead && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
    p.on('error', e => {
      if (this.dead) return;
      if (e.type === 'peer-unavailable') return this.retry('Комната не найдена. Возможно, друг закрыл вкладку.');
      if (e.type === 'unavailable-id') return this.on.fail('Эта комната уже открыта в другой вкладке.');
      if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') return this.on.lost('Нет связи с сервером знакомств. Пробуем ещё раз.');
      this.on.fail('Браузер не смог установить соединение.');
    });
  }
  dial() { if (!this.dead && !this.peer.disconnected) this.use(this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json', metadata: { id: guestId() } })); }
  retry(why) {
    this.tries = (this.tries ?? 0) + 1;
    if (this.tries > 10) return this.on.fail(why);
    this.on.lost(why); clearTimeout(this.timer); this.timer = setTimeout(() => this.dial(), 3000);
  }
  use(c) {
    this.conn = c;
    c.on('open', () => { if (this.conn === c) { this.tries = 0; this.on.open(); } });
    c.on('data', m => { if (this.conn === c && m && typeof m === 'object') this.on.msg(m); });
    c.on('close', () => { if (this.dead || this.conn !== c) return; this.conn = null; if (this.host) this.on.lost('Соперник отключился. Ждём, ссылка ещё работает.'); else this.retry('Связь прервалась, переподключаемся.'); });
  }
  send(m) { if (this.conn?.open) this.conn.send(m); }
  close() { this.dead = true; clearTimeout(this.timer); this.peer?.destroy(); }
}
