'use strict';
const C = CASE, app = document.getElementById('app'), DEMO = !NET;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const LS = { get(k) { try { return JSON.parse(localStorage.getItem('ne-' + k)) } catch { return null } }, set(k, v) { try { v == null ? localStorage.removeItem('ne-' + k) : localStorage.setItem('ne-' + k, JSON.stringify(v)) } catch {} } };
const uid = () => Math.random().toString(36).slice(2, 10);
const PID = LS.get('pid') || uid(); LS.set('pid', PID);
const NAMES = ['Нічний патруль', 'Верхня полиця', 'Стоп-кран', 'Чайна ложка', 'Плацкарт', 'Останній вагон'];

/* ---------- зв'язок ---------- */
const mem = { g: null, ev: [] };   // демо: усе в пам'яті сторінки, копія в браузері на випадок перезавантаження
const keepDemo = () => { if (DEMO && mem.g) LS.set('demo', { g: mem.g, ev: mem.ev, at: Date.now(), team: me.team, view, ui: Object.fromEntries(['solo', 'said', 'tab', 'who', 'open', 'qa', 'ver', 'wh', 'pz', 'sp', 'fz', 'inp'].map(k => [k, ui[k]])) }) };
function backDemo() { const d = LS.get('demo'); if (!d?.g || Date.now() - d.at > 864e5) return false; mem.g = d.g; mem.ev = d.ev; me.team = d.team; Object.assign(ui, d.ui); hostKey = 'demo'; view = d.view || 'phone'; const keep = { ...d.ui }; code = '2027'; S = d.g.state; EV = d.ev.slice(); since = EV.at(-1)?.[0] || 0; seenStep = S.step; sync().then(() => { Object.assign(ui, keep); draw(); toast('Гру відновлено з того самого місця.') }); return true }
addEventListener('pagehide', keepDemo);
async function rpc(fn, a) {
  if (DEMO) {
    if (fn === 'ne_create') { mem.g = { state: a.p_state, rev: 1 }; mem.ev = []; return { code: '2027', key: 'demo' } }
    if (!mem.g) return fn === 'ne_sync' ? null : false;
    if (fn === 'ne_sync') return { ...mem.g, now: Date.now(), events: mem.ev.filter(e => e[0] > a.p_since) };
    if (fn === 'ne_act') { if (mem.ev.some(e => e[1] === a.p_team && e[2] === a.p_key)) return false; mem.ev.push([mem.ev.length + 1, a.p_team, a.p_key, a.p_val, Date.now()]); return true }
    if (a.p_patch) { mem.g.state = { ...mem.g.state, ...a.p_patch }; mem.g.rev++ } if (a.p_points) mem.ev.push([mem.ev.length + 1, a.p_team, 'adj:' + uid(), a.p_points, Date.now()]); return true;
  }
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(NET.url + '/rest/v1/rpc/' + fn, { method: 'POST', signal: c.signal, headers: { 'content-type': 'application/json', apikey: NET.key }, body: JSON.stringify(a) });
    if (!r.ok) throw Error(r.status); return await r.json();
  } finally { clearTimeout(t) }
}
let S = null, EV = [], since = 0, skew = 0, off = 0, busy = false, lost = false, code = null, hostKey = null;
const now = () => Date.now() + skew;
async function sync() {
  if (!code || busy) return; busy = true; const c = code;
  try {
    const r = await rpc('ne_sync', { p_code: c, p_since: since }); if (c !== code) return;
    off = 0; if (!r) { lost = true; S = null } else { lost = false; skew = r.now - Date.now(); S = r.state; for (const e of r.events) if (e[0] > since) { EV.push(e); since = e[0]; onEvent(e) } }
  } catch { off++ } finally { busy = false } draw();
}
const act = async (key, val, team = me.team) => { let ok = false; try { ok = await rpc('ne_act', { p_code: code, p_team: team, p_key: key, p_val: val }) } catch { toast('Немає зв\'язку. Спробуйте ще раз.') } await sync(); return ok };
const host = async (patch, team = null, points = null) => { try { if (!await rpc('ne_host', { p_code: code, p_key: hostKey, p_patch: patch, p_team: team, p_points: points })) toast('Пульт не від цієї гри.') } catch { toast('Немає зв\'язку. Спробуйте ще раз.') } await sync() };
function setCode(c) { if (c === code) return; code = c; S = null; EV = []; since = 0; lost = false; seenStep = -1; if (c) sync() }

/* ---------- правила ---------- */
const step = () => C.steps[S.step] || C.steps[0], idx = id => C.steps.findIndex(s => s.id === id), past = id => S.step >= idx(id);
const evs = (t, p) => EV.filter(e => e[1] === t && e[2].startsWith(p)), ev = (t, k) => EV.find(e => e[1] === t && e[2] === k);
const LOCKS = Object.keys(C.locks), actNo = () => past('act3') ? 3 : past('act1') ? 1 : 0;
const norm = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[ʼ’`"'!?]/g, '').trim();
function lockOk(id, v) { const l = C.locks[id]; let x = norm(v); if (l.re) return x.split(/[^a-zа-яіїєґ]+/).some(w => l.re.test(w)); if (l.num === 1) x = x.replace(/\D/g, '').slice(0, 4); if (l.num === 2) x = x.replace(/[^\d.,]/g, ''); return l.a.includes(x) }
const rank = (id, t) => EV.filter(e => e[2] === 'lock:' + id).findIndex(e => e[1] === t);
const bqLive = i => S.step === idx('bq') + i && left() > 0;
const bellsDone = () => S.step > idx('bells') || (S.step === idx('bells') && left() === 0), bellHits = t => (ev(t, 'bells')?.[3]?.s || []).filter((x, i) => x === C.bells[i]).length, bellPts = t => bellsDone() ? bellHits(t) : 0;
function score(t, final) {
  let n = 0;
  for (const id of LOCKS) { const r = rank(id, t); if (r >= 0) n += 10 + ([5, 3, 1][r] || 0) }
  n -= 5 * evs(t, 'hint:').length;
  C.blitz.forEach((b, i) => { const e = ev(t, 'bq:' + i); if (e && e[3]?.o === b.a && !bqLive(i)) n += 5 });
  n += bellPts(t); { const r = mRank(t); if (r >= 0) n += 10 + ([5, 3, 1][r] || 0) }
  if (ev(t, 'kitten')?.[3]?.o === 'tell') n += 10;
  if (ev(t, 'swap')?.[3]?.o === 'no') n += 5;
  for (const e of evs(t, 'adj:')) n += +e[3] || 0;
  if (final) n += vScore(t); return n;
}
const ver = t => ev(t, 'ver')?.[3], vScore = t => { const v = ver(t); return v ? C.version.reduce((s, q) => s + ([].concat(q.a).includes(v[q.k]) ? q.p : 0), 0) : 0 };
const solved = t => ver(t)?.who === 'stefa';
const mRank = t => EV.filter(e => e[2] === 'morse').findIndex(e => e[1] === t);
const standing = final => S.teams.map((n, t) => ({ n, t, s: score(t, final), at: ev(t, 'ver')?.[4] || Infinity })).sort((a, b) => b.s - a.s || a.at - b.at);
const charges = t => 3 + (ev(t, 'swap')?.[3]?.o === 'yes' ? 1 : 0) - evs(t, 'poly:').length;
const polyNote = t => { const n = charges(t); return n > 0 ? `Поліграф старенький. На всю гру лишилося перевірок: ${n}.` : ev(t, 'swap')?.[3]?.o === 'yes' ? 'Поліграф не витримав і зламався остаточно.' : past('swap') ? 'Поліграф не витримав і зламався.' : 'Поліграф не витримав і зламався. Може, хтось зуміє його полагодити?' };
const target = (t, r) => C.order[(t + r) % 6], visited = t => { const s = step(); const r = s.id === 'act2' ? s.i : past('swap') ? 6 : 0; return Array.from({ length: r }, (_, i) => target(t, i)) };
function docsOf(t) {
  const a = actNo();
  return Object.keys(C.docs).filter(k => { const d = C.docs[k]; if (d.lock) return ev(t, 'lock:' + d.lock) || past(C.locks[d.lock].act === 1 ? 'act3' : 'version'); if (d.after) return past('act2'); if (d.choice) return a >= d.act && ev(t, d.choice[0])?.[3]?.o === d.choice[1]; return a >= d.act });
}
const members = t => evs(t, 'm:').reduce((o, e) => (o[e[2].split(':')[1]] = e[3], o), {});
const left = () => S.left != null ? S.left : S.end ? Math.max(0, S.end - now()) : null;
const mmss = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') };
const names = l => l.map(t => S.teams[t]).join(', ');

/* ---------- малювання ---------- */
const me = { team: null }, ui = { tab: 'docs', open: null, who: null, inp: {}, wh: {}, ver: {}, pz: {}, sp: {}, fz: [], po: [], zm: {}, bp: [], role: null, msg: 0, qa: {} };
let view = 'phone', html = '', seenStep = -1;
function put(h) {
  if (h === html || (ui.poly && pr)) return; html = h; const t = document.createElement('template'); t.innerHTML = h; morph(app, t.content); wheels(); flaps();
}
// змінює лише те, що справді змінилося: фото, анімації, відео й поля лишаються на місці
function morph(a, b) {
  const A = [...a.childNodes], B = [...b.childNodes];
  B.forEach((n, i) => {
    const o = A[i]; if (!o) { a.append(n); fresh(n); return }
    if (o.nodeName !== n.nodeName || o.dataset?.key !== n.dataset?.key || o.id !== n.id) { o.replaceWith(n); fresh(n); return }
    if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return }
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    if (!o.matches('.fl, [data-clock], input, canvas')) morph(o, n);
  });
  for (const o of A.slice(B.length)) o.remove();
}
const fresh = n => { if (n.querySelectorAll) for (const e of [n, ...n.querySelectorAll('input[id]')]) if (e.tagName === 'INPUT' && ui.inp[e.id] != null) e.value = ui.inp[e.id] };
function toast(t) { const d = document.createElement('div'); d.className = 'msg'; d.innerHTML = '<p></p>'; d.firstChild.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 3200) }
const clk = () => { const l = S && left(); return l == null ? '' : mmss(l) };
const slim = () => innerWidth < 760 && innerHeight > innerWidth;   // телефон, тримають вертикально
addEventListener('resize', () => draw());
const soloNav = () => { if (!ui.solo || !S) return ''; const b = backTo(); if (b) return `<button class="nx ar mid" data-a="${b[0]}" data-v="${b[1]}">Назад</button><span class="gap"></span>`;
  return (S.step ? '<button class="ar ic" data-a="soloprev" aria-label="Попередній етап"></button>' : '') + (S.step < C.steps.length - 1 ? `<button class="nx" data-a="solonext">${step().id === 'act2' && step().i < 4 ? 'Наступний пасажир' : /^act/.test(step().id) ? 'Наступний етап' : 'Далі'}</button>` : '') };
function draw() {
  if (S && seenStep !== S.step) { const first = seenStep < 0; seenStep = S.step; onStep(first) }
  put((view === 'host' ? drawHost : view === 'screen' ? drawScreen : drawPhone)() + (DEMO && ui.solo && S && S.step && ui.said !== S.step ? `<div class="msg say1" role="status"><p><b>Ведучий</b><br>${cur().say}</p><button class="btn b" data-a="said">${step().id === 'film' ? 'Дивитися фільм' : 'Зрозуміло'}</button></div>` : '') + (DEMO && ui.solo ? `<nav class="demo">${ui.solo ? `<button data-a="exit">Вийти</button>` : ''}${[['host', 'Пульт'], ['screen', 'Екран'], ['phone', 'Телефон']].filter(x => !ui.solo || x[0] !== 'host' && !slim()).map(([k, n]) => `<button data-a="view" data-v="${k}" class="${view === k ? 'on' : ''}">${n}</button>`).join('')}${soloNav()}</nav>` : ''));
  document.body.classList.toggle('isdemo', DEMO); document.documentElement.classList.toggle('fixed', !!document.querySelector('.tbl')); document.documentElement.style.setProperty('--nav', (document.querySelector('.demo')?.offsetHeight || 0) + 'px'); bri(); tick(); gains(); hostMsg(); spotSync(); keepDemo();
}
let wasOut = null, bellWas = '', wasFree = false;
setInterval(() => { for (const e of document.querySelectorAll('[data-cov]')) { const n = covered(me.team, e.dataset.cov); if (n) e.textContent = n; else draw() } }, 500);
function tick() {
  if (!S) return; const l = left(); for (const e of document.querySelectorAll('[data-clock]')) e.classList.contains('fl') ? (old[e.dataset.k] !== clk().padStart(5) || !e.children.length) && flapTo(e, clk().padStart(5), true) : e.textContent = clk();
  const fr = view === 'phone' && freeHint(me.team); if (fr !== wasFree) { wasFree = fr; if (ui.tab === 'locks') { draw(); return } }
  const out = l === 0; if (out !== wasOut) { const w = wasOut; wasOut = out; if (w !== null && out && view === 'screen') ding(2); if (w !== null) draw() }
}
function onStep(first) {
  ui.open = ui.sheet = null; ui.tbl = 0; ui.tr = null; document.querySelector('.prs')?.remove(); if (step().id !== 'bells' && step().id !== 'morse') hush(); const s = step(); if (view === 'phone') { ui.tab = s.id === 'act2' ? 'who' : s.id === 'act1' || s.id === 'act3' ? 'docs' : ui.tab; ui.who = s.id === 'act2' && me.team != null ? target(me.team, s.i) : null; scrollTo(0, 0); if (!first) try { navigator.vibrate?.(120) } catch {} }
  if (view === 'screen' && !first && step().id !== 'film') ding(1);
}
// телефон відчутно кличе: вібрація, а де її немає (iPhone) – тихий дзвіночок; край екрана спалахує всюди
let buzzed = +LS.get('bz') || 0;
function buzz() {
  document.querySelector('.edge')?.remove(); const g = document.createElement('div'); g.className = 'edge'; document.body.append(g); setTimeout(() => g.remove(), 2600);
  try { if (navigator.vibrate && navigator.vibrate([240, 90, 240, 90, 380])) return } catch {}
  if (fx?.state === 'running') for (const [f, at] of [[880, 0], [1174.7, .16], [880, .7], [1174.7, .86]]) { const o = fx.createOscillator(), v = fx.createGain(), t = fx.currentTime + at; o.frequency.value = f; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.3, t + .008); v.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(v).connect(fx.destination); o.start(t); o.stop(t + .75) }
}
function hostMsg() { const m = S?.msg; if (view !== 'phone' || me.team == null || !m || m.id <= buzzed || (m.to !== -1 && m.to !== me.team)) return; buzzed = m.id; LS.set('bz', m.id); if (now() - m.id < 6e4 && m.id > ui.msg) buzz() }
document.addEventListener('pointerup', () => { if (view === 'phone' && !navigator.vibrate) try { fx ||= new (window.AudioContext || webkitAudioContext)(); fx.resume() } catch {} });
let ticker = '';
function onEvent(e) {
  if (view === 'host' && e[2].startsWith('call:') && now() - e[4] < 60000) { ding(2); try { navigator.vibrate?.([200, 100, 200]) } catch {} document.title = 'Вас кличуть!'; setTimeout(() => document.title = C.title, 15000) }
  if (view === 'phone' && e[1] === me.team && e[2].startsWith('done:') && now() - e[4] < 20000) (buzz(), toast('Ведучий уже йде до вас.'));
  if (view === 'phone' && e[1] === me.team && e[2].startsWith('bl:') && !e[2].startsWith(`bl:${PID}-`) && now() - e[4] < 5000) { const v = e[3]; if (v.n != null) { ring(v.n); setTimeout(() => flashBell(v.n), 30) } else if (v.p) ours(bellSeq(me.team)) }
  if (view !== 'screen' || !S) return; const [, t, k] = e, n = S.teams[t];
  if (k.startsWith('lock:') && now() - e[4] < 15000) { const id = k.slice(5), r = rank(id, t); ticker = r ? `${n}: ще один замок відімкнено` : `${n} першими відімкнули "${C.locks[id].t}"`; if (!r) ding(1) }
}
const fig = (n, alt = '', c = '') => `<span class="fig ${c}"><img src="img/${n}" alt="${esc(alt)}"><img class="g" src="img/g-${n.replace('.jpg', '.webp')}" alt="" style="animation-delay:-${n.length % 5}s"></span>`, art = (k, c) => C.art.includes(k) ? fig(k + '.jpg', '', c) : '';
const has = k => C.portraits.includes(k), por = (k, c) => has(k) ? fig('p-' + k + '.jpg', C.people[k].name, c) : '';
const rulesHtml = l => `<ul class="rules">${l.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>`;
const dh = d => d.h.replace(/<img src="img\/(\S+?)"[^>]*>/, (m, f) => `<button class="zoom" data-a="zoom" data-v="${f}" aria-label="Роздивитися">${m}<span>Роздивитися</span></button>`);
const pic = d => d.img ? `<button class="zoom" data-a="zoom" data-v="${d.img}" aria-label="Роздивитися світлину">${fig(d.img, d.t)}<span>Роздивитися</span></button>` : d.art ? art(d.art) : '';

/* коліщатка замків */
const WH = { l3: '00:00', l2: '0000', l4: '0,0' };
const wheelHtml = k => `<div class="wheels" id="wh-${k}" role="group" aria-label="Кодовий замок">${[...WH[k]].map((c, i) => c === '0' ? `<div class="ww"><div class="wheel" data-w="${k}:${i}" tabindex="0" role="spinbutton" aria-valuemin="0" aria-valuemax="9" aria-label="Коліщатко ${i + 1}">${Array.from({ length: 10 }, (_, n) => `<span>${n}</span>`).join('')}</div></div>` : `<i>${c}</i>`).join('')}</div>`;
function wheels() { for (const w of app.querySelectorAll('.wheel')) { if (w._on) continue; w._on = 1; w.scrollTop = (ui.wh[w.dataset.w] || 0) * 46; w.onscroll = () => { const v = Math.max(0, Math.min(9, Math.round(w.scrollTop / 46))); if (v !== (ui.wh[w.dataset.w] || 0)) { ui.wh[w.dataset.w] = v; w.setAttribute('aria-valuenow', v); try { navigator.vibrate?.(8) } catch {} } }; w.onclick = e => { const n = +e.target.textContent; if (e.target.tagName === 'SPAN') w.scrollTo({ top: n * 46, behavior: 'smooth' }) } } }
const wheelVal = k => [...WH[k]].map((c, i) => c === '0' ? ui.wh[k + ':' + i] || 0 : c).join('');
document.addEventListener('keydown', e => { const w = e.target.closest?.('.wheel'), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (w && d) { e.preventDefault(); w.scrollTo({ top: ((ui.wh[w.dataset.w] || 0) + d) * 46 }) } });

/* вокзальне табло */
const ABC = 'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ0123456789 ', old = {};
const fl = (k, t, n, c = '') => `<span class="fl ${c}" data-k="${k}" data-s="${esc(String(t).toUpperCase().slice(0, n).padEnd(n))}" aria-label="${esc(t)}"></span>`;
const flr = (k, t, n, c) => fl(k, String(t).padStart(n), n, c);
function flapTo(el, txt, slow) {
  const k = el.dataset.k, was = el.children.length ? old[k] || '' : ''; old[k] = txt; const a = [...txt]; while (el.children.length < a.length) el.append(document.createElement('i')); while (el.children.length > a.length) el.lastChild.remove();
  a.forEach((c, i) => { const e = el.children[i], from = was[i] ?? ' '; e.className = c === ':' ? 'c' : ''; clearInterval(e.iv); if (c === from || c === ':' || matchMedia('(prefers-reduced-motion:reduce)').matches) { e.textContent = c; return }
    let n = slow ? 1 : 3 + (i % 5) + (Math.random() * 4 | 0); e.textContent = from; e.iv = setInterval(() => { n--; e.textContent = n > 0 ? ABC[Math.random() * ABC.length | 0] : c; e.classList.remove('t'); void e.offsetWidth; e.classList.add('t'); if (n <= 0) clearInterval(e.iv) }, 75) });
}
const flaps = () => { for (const e of app.querySelectorAll('.fl[data-s]')) if (e._s !== e.dataset.s) { e._s = e.dataset.s; flapTo(e, e._s) } };

/* телефон */
function drawPhone() {
  if (!code) return `<div class="ph"><div class="hero">${fig('train.jpg', 'Нічний експрес у засніженому лісі', 'th0')}</div><div class="pad st"><h1>Таємниця Північного експреса</h1><p>Введіть код, який видно на великому екрані.</p><form class="st" data-f="code"><input id="code" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Код гри" placeholder="Чотири цифри"><button class="btn">Сісти в потяг</button></form></div></div>`;
  if (!S) return `<div class="ph"><div class="pad st"><h1>${lost ? 'Такої гри немає' : 'Під\'єднуємося'}</h1><p>${lost ? `Код ${esc(code)} не підходить. Введіть чотири цифри, які зараз на великому екрані.` : 'Зачекайте кілька секунд.'}</p>${lost ? '<form class="st" data-f="code"><input id="code" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Код гри" placeholder="Чотири цифри"><button class="btn">Сісти в потяг</button></form>' : ''}</div></div>`;
  if (me.team == null || !S.teams[me.team] || !members(me.team)[PID]) return drawJoin();
  const t = me.team, s = step(), fin = past('podium');
  const head = `${off > 2 ? '<div class="off">Немає зв\'язку. Гра продовжиться, щойно він з\'явиться.</div>' : ''}<header><h3>${esc(S.teams[t])}<br><small>${esc(members(t)[PID].r)}</small></h3>${left() != null && s.id !== 'f' ? '<span class="d" data-clock></span>' : ''}<span class="d">${score(t, fin)}<small> б.</small></span><button class="q" data-a="rules" aria-label="Правила гри">?</button></header>`;
  const m = S.msg && S.msg.id > ui.msg && (S.msg.to === -1 || S.msg.to === t) && now() - S.msg.id < 9e5 ? `<div class="msg hostm" role="alert"><p><b class="from">Начальник потяга${S.msg.to === -1 ? '' : ', лише вам'}</b>${esc(S.msg.x)}</p><button data-a="okmsg">Зрозуміло</button></div>` : '';
  return `<div class="ph" data-key="${[S.step, ui.tab, ui.open, ui.who]}">${head}${phoneBody(t, s)}${canCall(s) ? callBtn(t) : ''}</div>${sheetHtml(t)}${m}`;
}
function drawJoin() {
  const T = me.team;
  if (T == null || !S.teams[T]) return `<div class="ph"><div class="pad st"><h1>Оберіть команду</h1><div>${S.teams.map((n, i) => { const c = Object.keys(members(i)).length; return `<button class="row" data-a="team" data-v="${i}"><span><b class="d">${esc(n)}</b><small>${c ? 'Уже під\'єдналися: ' + c : 'Поки порожньо'}</small></span></button>` }).join('')}</div></div></div>`;
  const taken = Object.values(members(T)).map(x => x.r);
  return `<div class="ph"><div class="pad st"><button class="back ar" data-a="unteam">Інша команда</button><h1>Ваша роль</h1><p>Вона лише підказує, за чим стежити. Робити можна все.</p><div class="st">${C.roles.map(([r, x]) => `<button class="opt" data-a="role" data-v="${r}"><b>${r}</b><small>${x}${taken.includes(r) ? ' Уже є в команді.' : ''}</small></button>`).join('')}</div></div></div>`;
}
const choice = (o, a) => o.map(([k, n, x]) => `<button class="opt" data-a="${a}" data-v="${k}"><b>${n}</b>${x ? `<small>${x}</small>` : ''}</button>`).join('');
function kittenCard(t) {
  if (!ev(t, 'lock:l3') || ev(t, 'kitten')) return '';
  return `<section class="pad st" data-key="kit">${fig(C.kitten.img, 'Кошеня у футлярі від скрипки')}<h2>${C.kitten.t}</h2><p>${C.kitten.q}</p>${choice(C.kitten.o, 'kitten')}</section>`;
}
const watch = (h, p, c = '', d = 0) => `<div class="wt"><div class="pad st ${c}" ${d ? `style="--d:${d}s"` : ''}><h1>${h}</h1><p>${p}</p></div>${fig('train.jpg')}</div>`;
/* куди веде "назад" з кожного меню; null – ми вже на головній сторінці етапу */
function backTo() {
  const s = step(); if (view !== 'phone' || me.team == null || !S || !['act1', 'act2', 'act3'].includes(s.id)) return null;
  const home = s.id === 'act2' ? target(me.team, s.i) : null;
  if (ui.sheet) return ['sheet', '', 'Назад'];
  if (ui.poly) return ['nopoly', '', 'До допиту'];
  if (ui.tab === 'docs' && ui.open) return ['doc', '', 'Усі докази'];
  if (home) return ui.tab === 'who' && ui.who === home ? null : ['home', '', 'До допиту: ' + C.people[home].short];
  if (ui.tab === 'who' && ui.who) return ['who', '', 'Усі пасажири'];
  return ui.tab === 'docs' ? null : ['tab', 'docs', 'До доказів'];
}
const backBar = () => { const u = ui.sheet; ui.sheet = null; const b = backTo(); ui.sheet = u; return b ? `<div class="bbar" data-key="bb"><button class="back ar" data-a="${b[0]}" data-v="${b[1]}">${b[2]}</button></div>` : '' };
function phoneBody(t, s) {
  const L = left();
  if (s.id === 'lobby') return `<div class="wt"><div class="pad st"><h1>Ви на борту</h1><p>Потяг рушить, коли зберуться всі.</p><div>${Object.values(members(t)).map(m => `<div class="row"><span><b class="d">${esc(m.r)}</b><small>${esc((C.roles.find(r => r[0] === m.r) || [])[1])}</small></span></div>`).join('')}</div><button class="back" data-a="rerole">Змінити роль</button></div>${fig('train.jpg')}</div>`;
  if (s.id === 'prologue') return `<div class="pad st"><h1>Дзвін зник</h1><p>Послухайте начальника потяга і придивіться до пасажирів. Кожен із них щось приховує.</p><div>${C.order.map(k => `<div class="row">${por(k, 'th')}<span><b class="d">${C.people[k].name}</b><small>${C.people[k].job}</small></span></div>`).join('')}</div></div>`;
  if (s.id === 'rules') return `<div class="pad st"><h1>Правила</h1>${rulesHtml(C.rules)}</div>`;
  if (s.id === 'film') return watch('Дивіться на екран', 'Зараз побачите, що сталося цієї ночі.');
  if (s.id === 'blitz') return watch('Дивіться на екран', 'Світлина ось-ось проявиться. Запам\'ятайте кожну дрібницю.');
  if (s.id === 'bq') { const b = C.blitz[s.i], e = ev(t, 'bq:' + s.i), end = L === 0;
    return `<div class="pad st"><h2>${b.q}</h2>${b.o.map((o, i) => `<button class="opt ${end ? i === b.a ? 'ok' : e?.[3].o === i ? 'no' : '' : e?.[3].o === i ? 'on' : ''}" data-a="bq" data-v="${i}" ${e || end ? 'disabled' : ''}>${o}</button>`).join('')}<p>${end ? e ? e[3].o === b.a ? 'Правильно, 5 балів!' : 'Цього разу ні.' : 'Час вийшов.' : e ? 'Відповідь команди прийнято.' : 'Порадьтеся й торкніться один раз. Рахується перший дотик у команді.'}</p></div>` }
  if (s.id === 'swap') { const e = ev(t, 'swap');
    if (e) return watch(e[3].o === 'yes' ? 'Обмін відбувся' : 'Ви відмовилися', e[3].o === 'yes' ? `На екрані видно: ви підозрюєте, що це ${C.people[e[3].who].name}. Поліграф полагоджено: маєте ще одну перевірку.` : 'Ви отримали 5 балів.');
    return `<div class="pad st"><h1>${C.swap.t}</h1><p>${C.swap.q}</p><div class="two">${C.order.map(k => `<button class="opt" data-a="swap" data-v="${k}">${C.people[k].short}</button>`).join('')}</div><button class="opt" data-a="swap" data-v="no"><b>${C.swap.no}</b><small>${C.swap.noN}</small></button></div>` }
  if (s.id === 'bells') return bellsPhone(t);
  if (s.id === 'morse') return morsePhone(t);
  if (s.id === 'version') return versionForm(t);
  if (s.id === 'f') { const v = ver(t), q = { 2: 'who', 3: 'where', 4: 'why' }[s.i], z = q && C.version.find(x => x.k === q); let r = '';
    if (z) r = v ? [].concat(z.a).includes(v[q]) ? 'Ваша команда відповіла правильно!' : 'Ваша відповідь була інша.' : 'Ваша команда не встигла відповісти.';
    return watch(['Коли?', 'Хто не брав?', 'Хто взяв?', 'Де дзвін?', 'Навіщо?', 'Це ще не все'][s.i], r || 'Дивіться на великий екран.', r === 'Ваша команда відповіла правильно!' ? 'won' : '') }
  if (s.id === 'podium') { const st = standing(true), i = st.findIndex(x => x.t === t), v = vScore(t); return watch(`${i + 1} місце`, `${v >= 100 ? C.titles.full : v >= 70 ? C.titles.good : v >= 30 ? C.titles.half : C.titles.low}.<br><br>За відповідь: ${v} зі 100. Разом: ${st[i].s}.`, 'late1', st.length * 1.1 + 1.2) }
  if (s.id === 'story') return watch(C.story.t, 'Дивіться на великий екран.');
  if (s.id === 'thought') return watch(C.thought.q, C.thought.act);
  // дії 1–3
  const w = s.id === 'act2' ? C.people[target(t, s.i)] : null;
  const say = L === 0 ? ['Час вийшов', { act1: 'Дослухайте ведучого. До невідімкнених замків зможете повернутися на етапі 3.', act2: 'Подякуйте й чекайте сигналу: зараз перейдете до наступного пасажира.', act3: 'Збирайтеся за столом і готуйте відповідь.' }[s.id]]
    : w ? [`Ваш пасажир: ${w.name}`, S.virt?.includes(target(t, s.i)) ? 'Допитайте його тут, у телефоні.' : 'Підійдіть саме до нього. Показуйте докази, які суперечать його словам.']
    : s.id === 'act3' ? ['Розпечатуйте другий конверт', 'Нові папери вже й тут, у доказах. Допитайте кого хочете у вкладці "Пасажири". Етап триває, доки не вийде час.'] : ['Коли й хто міг узяти дзвін?', 'Прочитайте папери з конверта, вони є й тут. Потім відмикайте замки.'];
  const top = `<section class="now"><h2>${say[0]}</h2><p>${say[1]}</p></section>`;
  const open = LOCKS.filter(k => C.locks[k].act <= actNo() && !ev(t, 'lock:' + k)).length;
  const tabs = `<div class="tabs">${[['docs', 'Докази'], ['locks', open ? `Замки (${open})` : 'Замки'], ['board', 'Дошка'], ['who', 'Пасажири']].map(([k, n]) => `<button data-a="tab" data-v="${k}" class="${ui.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  return (backBar() ? '' : top) + (ui.open ? '' : kittenCard(t)) + tabs + backBar() + `<div class="pad">${ui.tab === 'docs' ? tabDocs(t) : ui.tab === 'locks' ? tabLocks(t) : ui.tab === 'board' ? tabBoard(t) : tabWho(t, s)}</div>` + (ui.poly ? polyHtml() : '');
}
function tabDocs(t) {
  const l = docsOf(t); if (ui.open && l.includes(ui.open)) { const d = C.docs[ui.open]; return `<article class="paper"><h2 style="margin-bottom:14px">${d.t}</h2>${pic(d)}<div class="doc">${dh(d)}</div></article>${/^act[23]$/.test(step().id) && (S.virt || []).length < C.order.length ? `<button class="btn b" style="margin-top:18px" data-a="present" data-v="${ui.open}">Показати пасажирові</button>` : ''}` }
  const seen = LS.get('seen' + code) || [];
  return `<div class="tiles">${l.slice().reverse().map(k => { const d = C.docs[k]; return `<button class="tile" data-a="doc" data-v="${k}" data-key="${k}">${d.img ? fig(d.img) : mini(k)}<b>${d.t}</b><small>${d.print ? 'Конверт ' + d.print : ev(t, 'lock:' + d.lock) ? 'Відімкнули ви' : 'Лише в телефоні'}</small>${seen.includes(k) ? '' : '<i class="tag">Нове</i>'}</button>` }).join('')}</div>${past('act3') ? '' : '<p class="mu" style="padding-top:22px">Догана, технічна картка торта й рецепт лежать у другому конверті. Вони з\'являться тут на етапі 3.</p>'}`;
}
// чотири хвилини без жодного відімкненого замка – одна підказка безкоштовна
const freeHint = t => { const s = step(); if (t == null || !/^act[13]$/.test(s.id) || left() == null) return false; const d = s.min * 6e4, from = now() - d + left(), last = Math.max(0, ...EV.filter(e => e[1] === t && /^(lock|free):/.test(e[2])).map(e => e[4])); return left() === 0 || now() - Math.max(from, last) >= 24e4 };
function tabLocks(t) {
  return LOCKS.filter(k => C.locks[k].act <= actNo()).sort((a, b) => C.locks[b].act - C.locks[a].act || (a < b ? -1 : 1)).map(k => {
    const l = C.locks[k], r = rank(k, t);
    if (r >= 0) return `<div class="lock" data-key="${k}-ok"><h3>${l.t}</h3><p>Відімкнено, ${10 + ([5, 3, 1][r] || 0)} балів.${r === 0 ? ' Ви були першими!' : ''}</p>${l.open ? `<button class="mini" data-a="doc" data-v="${l.open}">Відкрити доказ</button>` : ''}</div>`;
    const h = [0, 1].filter(i => ev(t, `hint:${k}:${i}`) || ev(t, `free:${k}:${i}`)), fr = freeHint(t), nh = l.q2 ? (lit(t, k) ? 0 : 1) : h.length;
    return `<div class="lock" data-key="${k}">${art('lk-' + k)}<h3>${l.t}</h3><p>${l.q2 && !lit(t, k) ? l.q2 : l.q}</p>${h.map(i => `<p class="mu">Підказка: ${l.hints[i]}</p>`).join('')}${l.kind ? game(k, l) : `<form data-f="lock" data-k="${k}">${WH[k] ? wheelHtml(k) : `<input id="in-${k}" autocomplete="off" aria-label="${esc(l.t)}: відповідь" placeholder="${l.ph}">`}<button class="btn">Відімкнути</button></form>`}${nh < 2 && !h.includes(nh) ? `<button class="back" data-a="hint" data-v="${k}:${nh}">${fr ? 'Взяти підказку без втрати балів' : ui.ask === k ? 'Точно взяти? Мінус 5 балів' : 'Взяти підказку за 5 балів'}</button>` : ''}</div>`
  }).join('');
}
const markOf = (t, k) => evs(t, `mk:${k}:`).at(-1)?.[3];
function tabWho(t, s) {
  if (!ui.who) return `<p class="mu" style="padding-bottom:10px">${polyNote(t)}</p>` + C.order.map(k => { const p = C.people[k], m = markOf(t, k); return `<button class="row" data-a="who" data-v="${k}">${por(k, 'th')}<span><b class="d">${p.name}</b><small>${p.job}, ${p.place}</small></span>${m ? `<i style="font-style:normal" class="tag ${m === 'sus' ? 'r' : 'g'}">${m === 'sus' ? 'Підозра' : 'Не брав'}</i>` : ''}</button>` }).join('');
  const k = ui.who, p = C.people[k], cur = s.id === 'act2' && target(t, s.i) === k, free = past('act3'), can = cur || free, m = markOf(t, k), vis = visited(t).includes(k), virt = S.virt?.includes(k);
  const poly = p.st.map((x, i) => { const e = ev(t, `poly:${k}:${i}`); return `<div class="state"><p>"${x[0]}"</p>${e ? `<b class="stamp ${x[1] ? '' : 'f'}">${x[1] ? 'Правда' : 'Неправда'}</b>` : can ? `<button class="mini" data-a="poly" data-v="${i}" ${charges(t) > 0 ? '' : 'disabled style="opacity:.4"'}>Перевірити</button>` : '<span></span>'}</div>` }).join('');
  const live = can && !virt;
  return `${s.id === 'act2' && cur ? '<button class="back" data-a="who" data-v="">Подивитися на інших пасажирів</button>' : ''}${can ? `<div class="hd">${por(k)}<div><h2>${p.name}</h2><p class="mu">${p.job}, ${p.place}</p></div></div>${live ? '<p style="margin-bottom:18px">Розмовляйте з пасажиром уголос. Телефон тут за нотатник: підказує, про що спитати, і перевіряє слова.</p>' : ''}` : `<div style="margin:8px 0 24px">${por(k)}</div><h1>${p.name}</h1><p class="mu" style="margin:6px 0 18px">${p.job}, ${p.place}</p>`}<div class="chips" style="margin-bottom:22px"><button class="chip ${m === 'sus' ? 'on' : ''}" data-a="mark" data-v="sus">Підозрюємо</button><button class="chip ${m === 'ok' ? 'on' : ''}" data-a="mark" data-v="ok">Не брав</button></div>
  <h3>${live ? 'Що він каже'.replace('він', k === 'solomia' || k === 'stefa' ? 'вона' : 'він') : 'Свідчення'}</h3><p class="mu" style="margin:4px 0 8px">${can ? polyNote(t) : 'Поліграф запрацює під час допиту.'}</p>${poly}
  ${can && virt ? virtual(t, k, p) : can ? `<h3 style="margin:24px 0 6px">Про що спитати</h3>${p.qa.map(q => `<p style="padding:8px 0">${q[0]}</p>`).join('')}<p class="mu" style="padding-top:8px">Відповіді почуєте від самого пасажира.</p><h3 style="margin:26px 0 6px">Показати доказ</h3><p class="mu" style="margin-bottom:12px">Пасажир повірить лише тому, що побачить. Торкніться доказу, поверніть телефон до пасажира й покажіть пальцем на потрібне місце. Або дайте папір із конверта.</p><div class="chips">${docsOf(t).map(d => `<button class="chip" data-a="present" data-v="${d}">${C.docs[d].t}</button>`).join('')}</div>` : ''}
  ${vis ? `<h3 style="margin:24px 0 6px">Нотатки з допиту</h3><ul class="todo">${p.proto.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}`;
}
function virtual(t, k, p) {
  const o = ui.qa[k] || {}; const said = x => x ? `<p class="said">${x}</p>` : '';
  return `<h3 style="margin:24px 0 10px">Запитати</h3><div class="st">${p.qa.map((q, i) => `<button class="opt ${o['q' + i] ? 'on' : ''}" data-a="ask" data-v="${i}">${q[0]}</button>${o['q' + i] ? said(q[1]) : ''}`).join('')}</div><h3 style="margin:24px 0 10px">Показати доказ</h3><div class="chips">${docsOf(t).map(d => `<button class="chip ${o.show === d ? 'on' : ''}" data-a="show" data-v="${d}" aria-pressed="${o.show === d}">${C.docs[d].t}</button>`).join('')}</div>`;
}
function versionForm(t) {
  if (ver(t)) return `<div class="pad st"><h1>Відповідь надіслано</h1><p>Змінити її вже не можна. Чекаємо на інші команди.</p><div>${C.version.map(q => `<div class="row"><span><small>${q.q}</small><b class="d">${esc(optName(q, ver(t)[q.k]))}</b></span></div>`).join('')}</div></div>`;
  const all = C.version, done = all.every(q => ui.ver[q.k]);
  return `<div class="pad st">${DEMO && ui.solo ? '<button class="back ar" data-a="backact">Повернутися до допитів</button>' : ''}<h1>Ваша відповідь</h1><p>Порадьтеся всією командою. Надсилає хтось один, і лише один раз.</p>${all.map(q => `<section class="st" style="padding-top:20px"><h2>${q.q}</h2><div class="${typeof q.o === 'string' ? 'two' : 'st'}">${opts(q).map(([v, n, x]) => `<button class="opt ${ui.ver[q.k] === v ? 'on' : ''}" data-a="ver" data-k="${q.k}" data-v="${v}" aria-pressed="${ui.ver[q.k] === v}">${x ? `<b>${n}</b><small>${x}</small>` : n}</button>`).join('')}</div></section>`).join('')}<button class="btn" style="margin-top:20px" data-a="send" ${done ? '' : 'disabled'}>${done ? ui.sure ? 'Так, надіслати остаточно' : 'Надіслати відповідь' : 'Дайте відповідь на всі запитання'}</button></div>`;
}
const opts = q => typeof q.o === 'string' ? [...C.order.map(k => [k, C.people[k].name]), ...(q.o === 'people+' ? [['chief', 'Начальник потяга'], ['none', 'Ніхто']] : [])] : q.o, optName = (q, v) => (opts(q).find(x => x[0] === v) || ['', ''])[1];

/* поліграф */
function polyHtml() { const p = C.people[ui.poly.k], x = p.st[ui.poly.i]; return `<div class="poly" role="dialog" aria-label="Поліграф"><p style="font-size:1.15rem">${S.virt?.includes(ui.poly.k) ? 'Тримайте кнопку п\'ять секунд.' : `${p.short} тримає палець на кнопці й повторює:`}<br><b style="display:block;margin-top:12px;font-size:1.45rem;line-height:1.3">"${x[0]}"</b></p><canvas id="wave"></canvas><button class="finger" id="finger">Палець сюди</button><button class="back ar" data-a="nopoly">Назад</button></div>` }
let pr = null;
function paperGrid(g, cv, off) { const W = cv.width, H = cv.height, s = H / 16; g.fillStyle = '#f4eddf'; g.fillRect(0, 0, W, H); g.lineWidth = 1; for (let i = 0; i <= 16; i++) { g.strokeStyle = i % 4 ? '#6b152924' : '#6b152955'; g.beginPath(); g.moveTo(0, i * s); g.lineTo(W, i * s); g.stroke() } for (let x = -(off % (s * 4)), n = 0; x < W; x += s, n++) { g.strokeStyle = n % 4 ? '#6b152924' : '#6b152955'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() } g.fillStyle = '#2a181255'; for (let x = -(off % (s * 2)); x < W; x += s * 2) for (const y of [s * .5, H - s * .5]) { g.beginPath(); g.arc(x, y, s * .2, 0, 7); g.fill() } }
function polyRun(on) {
  const cv = document.getElementById('wave'), b = document.getElementById('finger'); if (!cv || !b) return; clearInterval(pr?.i);
  if (!on) { if (pr && !pr.done) { pr = null; b.classList.remove('on'); b.textContent = 'Палець сюди'; paperGrid(cv.getContext('2d'), cv, 0) } return }
  const { k, i } = ui.poly, lie = !C.people[k].st[i][1], t0 = performance.now(), pts = []; cv.width = cv.clientWidth * 2; cv.height = cv.clientHeight * 2; const g = cv.getContext('2d'); b.classList.add('on'); pr = { done: false };
  paperGrid(g, cv, 0);
  pr.i = setInterval(() => {
    const t = (performance.now() - t0) / 5000, tense = t > .5 && lie ? 1 : .2 + .22 * Math.sin(t * 9) ** 2;
    pts.push(.5 + (Math.random() - .5) * tense * .8); b.textContent = t < 1 ? Math.ceil(5 - t * 5) : '';
    const W = cv.width, H = cv.height, x0 = W * .8, dx = W / 85, y1 = pts.at(-1) * H; paperGrid(g, cv, pts.length * dx);
    g.strokeStyle = '#141a2a'; g.lineWidth = W / 230; g.lineJoin = 'round'; g.beginPath(); pts.forEach((y, n) => g.lineTo(x0 - (pts.length - 1 - n) * dx, y * H)); g.stroke();
    g.strokeStyle = '#0006'; g.lineWidth = W / 90; g.beginPath(); g.moveTo(W + 20, H * .5 + 14); g.lineTo(x0 + 6, y1 + 12); g.stroke();   // тінь і стрілка з пером
    g.strokeStyle = '#1a1a1c'; g.lineWidth = W / 120; g.beginPath(); g.moveTo(W + 20, H * .5); g.lineTo(x0, y1); g.stroke(); g.fillStyle = '#a5182f'; g.beginPath(); g.arc(x0, y1, W / 95, 0, 7); g.fill();
    if (t >= 1) { clearInterval(pr.i); pr.done = true; b.outerHTML = `<b class="res" style="color:${lie ? '#ff8d9d' : '#7fd0a2'}">${lie ? 'Неправда' : 'Правда'}</b>`; try { navigator.vibrate?.(lie ? [90, 60, 90] : 60) } catch {} setTimeout(() => { ui.poly = null; pr = null; act(`poly:${k}:${i}`, 1).then(() => { if (charges(me.team) <= 0) toast('Поліграф заскреготів, пустив дим і зламався.') }) }, 2600) }
  }, 50);
}

/* міні-ігри */
const PZ0 = [7, 13, 18, 0, 11, 16, 1, 19, 3, 14, 5, 8, 17, 2, 10, 4, 12, 15, 9, 6], PX = 5, PY = 4;
// знахідки спільні для всієї команди
const foundSp = (t, k) => C.locks[k].spots.map((_, i) => i).filter(i => ev(t, `sp:${k}:${i}`)).sort((a, b) => ev(t, `sp:${k}:${a}`)[0] - ev(t, `sp:${k}:${b}`)[0]);
// тицяння навмання: кожен третій хибний дотик команди накриває картину на всіх її телефонах
const misses = (t, k) => evs(t, `mi:${k}:`).map(e => +e[2].split(':')[2]).sort((a, b) => a - b);
const coverTo = (t, k) => { const m = misses(t, k), n = m.length / 3 | 0; return n ? m[n * 3 - 1] + Math.min(90, 15 + 15 * n) * 1000 : 0 }, covered = (t, k) => Math.max(0, Math.ceil((coverTo(t, k) - now()) / 1000));
const bri = () => { document.documentElement.dataset.pb = view === 'screen' ? LS.get('pb') || 0 : 0 };
let hadSp = null, mySp = new Set();
function spotSync() {
  if (view !== 'phone' || me.team == null || !S) { hadSp = null; return } const all = [];
  for (const k of LOCKS) if (C.locks[k].kind === 'torn' && !lit(me.team, k) && torn(me.team, k).ok && !ev(me.team, 'lock:' + k) && !ui['done' + k]) { ui['done' + k] = 1; setTimeout(async () => { if (!await act('lock:' + k, 1) && !ev(me.team, 'lock:' + k)) delete ui['done' + k]; else if (ui.tbl) { ui.tbl = 0; draw() } }, 1900) }
  for (const k of LOCKS) if (C.locks[k].kind === 'spot') { const f = foundSp(me.team, k); f.forEach(i => all.push(k + ':' + i)); if (f.length >= C.locks[k].n && !ev(me.team, 'lock:' + k) && !ui['done' + k]) { ui['done' + k] = 1; act('lock:' + k, 1) } }
  if (hadSp) for (const x of all) if (!hadSp.has(x) && !mySp.has(x)) { const [k, i] = x.split(':'); toast('Ваша команда знайшла: ' + C.locks[k].names[i].split(':')[0]) }
  hadSp = new Set(all);
}
// порваний рахунок: ходи команди відтворюються за порядком, тож на всіх телефонах картина однакова
let fx = null;   // клацання рубильника
function clack(p) { try { navigator.vibrate?.(p < 1 ? 30 : 10) } catch {} try { fx ||= new (window.AudioContext || webkitAudioContext)(); fx.resume(); const t = fx.currentTime + .13, n = fx.sampleRate * .09 | 0, b = fx.createBuffer(1, n, fx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 14); const s = fx.createBufferSource(), f = fx.createBiquadFilter(), g = fx.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2100 * p; f.Q.value = .8; g.gain.value = .9; s.connect(f).connect(g).connect(fx.destination); s.start(t) } catch {} }
const lit = (t, k) => !ev(t, 'fz:' + k);
function torn(t, k) {
  const l = C.locks[k], o = [...l.start], r = [...l.turn], done = new Set(), go = ([m, to]) => { if (to == null) r[m]++; else { const at = o.indexOf(m); o[at] = o[to]; o[to] = m } };
  for (const e of evs(t, `pc:${k}:`)) { done.add(e[2]); (e[3]?.l || []).forEach(go) } for (const p of ui.po) if (p.k === k && p.t === t && !done.has(p.id)) go(p.o); return { o, r, ok: r.every(x => x % 4 === 0) && o.every((x, i) => x === i) };
}
// хід видно одразу, а команді він летить пачкою; якщо зв'язок зник, пробуємо ще
let tsend = 0;
function tornMove(k, o) { ui.po.push({ k, t: me.team, o, id: null }); draw(); clearTimeout(tsend); tsend = setTimeout(tornSend, 120) }
let tbusy = false;
async function tornSend() {
  if (tbusy) return; tbusy = true;
  try {
    for (;;) {
      ui.po = ui.po.filter(p => !(p.id && ev(p.t, p.id))); const f = ui.po[0]; if (!f || !code || evs(f.t, `pc:${f.k}:`).length > 170) break;
      const id = f.id || `pc:${f.k}:${PID}-${Math.round(now())}`; if (!f.id) ui.po.filter(p => !p.id && p.t === f.t && p.k === f.k).slice(0, 40).forEach(p => { p.id = id });
      const b = ui.po.filter(p => p.id === id); if (!await act(id, { l: b.map(p => p.o) }, f.t) && !ev(f.t, id)) await new Promise(r => setTimeout(r, 1500)); else if (!ev(f.t, id)) { await new Promise(r => setTimeout(r, 300)); await sync() }
    }
  } finally { tbusy = false }
}
function tornHtml(k, l) {
  const t = me.team;
  if (lit(t, k)) {
    const on = ui.fz, X = [10.87, 40.725, 70.58], Y = [3.54, 26.372, 49.204];
    return `<div class="fz ${ui.fzl || ''}" data-key="fz"><img src="img/fz-panel.webp" alt="" draggable="false"><img class="lamp" src="img/fz-lamp.webp" alt="" draggable="false">${l.dev.map((n, i) => `<button class="sw ${on.includes(i) ? 'on' : ''}" style="left:${X[i % 3] - 5.1}%;top:${Y[i / 3 | 0]}%" data-a="fz" data-v="${i}" data-key="sw${i}" aria-pressed="${on.includes(i)}"><i></i><span>${n}</span></button>`).join('')}<button class="ms ${ui.fzm ? 'on' : ''}" data-a="fzgo" data-v="${k}" data-key="ms"><i></i><span>Важіль</span></button></div>`;
  }
  const { o, r, ok } = torn(t, k), d = ui.tr?.k === k ? ui.tr : null;
  const pcs = Array.from({ length: 20 }, (_, m) => { const p = o.indexOf(m), g = d && d.m === m; return `<button class="ts ${g ? 'dr' : ''}" data-m="${m}" data-key="ts${m}" aria-label="Клаптик, місце ${p + 1}" style="left:${p % 4 * 25}%;top:${(p / 4 | 0) * 20}%;transform:${g ? `translate(${d.dx}px,${d.dy}px) scale(1.1)` : 'none'}"><i style="background-position:${m % 4 / 3 * 100}% ${(m / 4 | 0) / 4 * 100}%;transform:rotate(${r[m] * 90}deg)"></i></button>` }).join('');
  return `<button class="btn" data-a="tbl">Скласти рахунок</button>${ui.tbl ? `<div class="tbl" data-key="tbl" role="dialog" aria-label="Порваний рахунок"><header><h2>Порваний рахунок</h2><button data-a="tbl" class="back">До замків</button></header><div class="tn ${ok ? 'ok' : ''}" data-key="tn" data-k="${k}">${pcs}<img src="img/${l.img}" alt="" draggable="false"></div><p>${ok ? 'Склали!' : 'Тягніть клаптик на інше місце: вони поміняються. Торкніться, щоб повернути.'}</p></div>` : ''}`;
}
function game(k, l) {
  if (l.kind === 'torn') return tornHtml(k, l);
  if (l.kind === 'swap') { if (ui.pz[k]?.length !== PZ0.length) ui.pz[k] = [...PZ0]; const a = ui.pz[k]; return `<div class="pz" data-key="pz">${a.map((n, i) => `<button data-a="pz" data-v="${k}:${i}" class="${ui.pick === i ? 'on' : ''}" aria-label="Клаптик ${i + 1}" style="background-image:url(img/${l.img});background-position:${n % PX / (PX - 1) * 100}% ${(n / PX | 0) / (PY - 1) * 100}%"></button>`).join('')}</div>` }
  const f = foundSp(me.team, k), z = l.zoom && (ui.zm[k] ??= slim() ? 1.34 : 1); const cv = z ? covered(me.team, k) : 0; return `${z ? `<p class="mu">Наближайте двома пальцями або кнопками, гортайте й торкайтеся знахідки. За три хибні дотики команди картину накриють.</p>` : '<p class="mu only">Гортайте світлину вбік, щоб побачити її всю.</p>'}<div class="zw" data-key="zw${k}"><div class="${z ? 'zspan' : 'span'}" data-key="sp${k}"${z ? ` data-z="${k}"` : ''}><div class="spot" data-a="spot" data-v="${k}" data-key="spot"${z ? ` style="width:${z * 100}%"` : ''}><img src="img/${l.img}" draggable="false" alt="${l.alt || 'Світлина ресторану'}">${f.map(i => `<i style="left:${l.spots[i][0] * 100}%;top:${l.spots[i][1] * 100}%"></i>`).join('')}</div></div>${cv ? `<div class="cover" data-key="cov"><b data-cov="${k}">${cv}</b><p>Професор накрив картину: навмання тицяти не можна. Поки що порадьтеся, що і де ви бачили.</p></div>` : ''}</div>${z ? `<div class="zbt"><button data-a="zm" data-v="${k}:-1" aria-label="Віддалити">−</button><button data-a="zm" data-v="${k}:1" aria-label="Наблизити">+</button></div>` : ''}<p>Знайдено ${f.length} з ${l.n}.</p>${f.length ? `<ul class="todo">${f.map(i => `<li>${l.names[i]}</li>`).join('')}</ul>` : ''}`;
}
const BT = 10000, BE = C.bellT.at(-1) + 1500, BR = BE + 15000, BP = [0, BR, 2 * BR];   // раз зі світлом, двічі лише на слух, між повторами 15 секунд
const bellAt = () => step().id !== 'bells' ? -1 : S.t0 ? now() - S.t0 : left() != null ? step().sec * 1000 - left() : -1;
const bellNow = () => {
  const e = bellAt(), sec = ms => Math.max(1, Math.ceil(ms / 1000)); if (e < BT) return ['wait' + sec(BT - Math.max(0, e)), -1]; if (e >= BT + BP[2] + BE) return ['end', -1];
  const n = Math.floor((e - BT) / BR), x = e - BT - n * BR; if (x >= BE) return [`pause${n}:${sec(BR - x)}`, -1]; if (n) return ['dark' + n, -1];
  const i = C.bellT.findLastIndex(t => x >= t), gap = (C.bellT[i + 1] ?? C.bellT[i] + 800) - C.bellT[i]; return x - C.bellT[i] < Math.min(480, gap * .72) ? ['on' + i, C.bells[i]] : ['off' + i, -1];
};
// ті самі шість дзвонів звучать і на екрані, і в телефонах
let bufs = null, tuneOn = [], tuneKey = '';
function bellLoad() { loud(); return bufs ||= Promise.all([0, 1, 2, 3, 4, 5].map(i => fetch(`img/bl${i}.mp3`).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => snd.decodeAudioData(b, ok, no))))).then(b => bufs = b).catch(() => { bufs = null }) }
function ring(i, at = 0) { if (!snd || !Array.isArray(bufs)) return; const s = snd.createBufferSource(); s.buffer = bufs[i]; s.connect(snd.destination); s.start(snd.currentTime + at); tuneOn.push(s); if (tuneOn.length > 60) tuneOn.shift() }
function hush() { for (const s of tuneOn) try { s.stop() } catch {} tuneOn = []; tuneKey = '' }
function bellTune() { if (view !== 'screen' || !snd || !S?.t0) return; if (!Array.isArray(bufs)) { bellLoad(); return } if (DEMO && ui.solo && ui.said !== S.step) return; const k = code + ':' + S.t0; if (k === tuneKey) return; hush(); tuneKey = k; const e = bellAt(); for (const o of BP.map(x => x + BT)) C.bellT.forEach((t, i) => { const d = o + t - e; if (d > -40) ring(C.bells[i], Math.max(0, d) / 1000) }) }
setInterval(() => { if (!S || step().id !== 'bells') return; bellTune(); const [st, on] = bellNow(); if (st === bellWas) return; const was = bellWas; bellWas = st; if (st === 'end' && DEMO && ui.solo && view === 'screen' && !ev(me.team, 'bells')) return A.view('phone'); const ph = x => x.replace(/^o[nf]+\d+/, 'p'); if (ph(st) !== ph(was)) draw(); const row = document.querySelector('.sc .bls'); if (row && on >= 0) swing(row.children[on]); if (row) [...row.children].forEach((b, i) => b.classList.toggle('on', i === on)) }, 40);
setInterval(() => { if (S && view === 'phone' && step().id === 'bells' && !DEMO && !document.hidden && !bellsDone()) sync() }, 650);
// спільна мелодія команди: удар на одному телефоні чути на всіх
let bq = Promise.resolve(), bn = 0;
function bellSeq(t) { const s = [], done = new Set(), go = v => { if (v.n != null) { if (s.length < C.bells.length) s.push(v.n) } else if (v.u) s.pop(); else if (v.c) s.length = 0 }; for (const e of evs(t, 'bl:')) { done.add(e[2]); go(e[3]) } for (const p of ui.bp) if (p.t === t && !done.has(p.id)) go(p.v); return s }
function bellMove(v) { const t = me.team; if (evs(t, 'bl:').length > 140) return toast('Забагато спроб. Надсилайте те, що є.'); const p = { t, v, id: `bl:${PID}-${Math.round(now())}-${bn++}` }; ui.bp.push(p); bq = bq.then(async () => { if (!await act(p.id, v, t) && !ev(t, p.id)) ui.bp = ui.bp.filter(x => x !== p) }) }
const ours = s => s.forEach((n, i) => { ring(n, C.bellT[i] / 1000); setTimeout(() => flashBell(n), C.bellT[i]) });
const swing = b => { const m = b.querySelector('.bl'), k = 1 + (b.dataset.i ^ 1) % 2 * .15, s = Math.random() < .5 ? 1 : -1, reduce = matchMedia('(prefers-reduced-motion:reduce)').matches; m.getAnimations().forEach(x => x.cancel()); if (!reduce) m.animate([0, 13, -10, 7.5, -5, 3, -1.5, 0].map((r, i) => ({ transform: `rotate(${r * s}deg)`, offset: [0, .09, .27, .45, .62, .78, .9, 1][i], easing: 'ease-in-out' })), { duration: 2100 * k }) };
function flashBell(n) { const b = document.querySelector(`.bls button[data-i="${n}"]`); if (!b) return; swing(b); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit') }
const BW = [[282, 360], [252, 338], [226, 312], [196, 278], [178, 254], [152, 226]];   // справжні розміри дзвонів на балці
const bellRow = (on, tag, a = '') => `<div class="bls">${[0, 1, 2, 3, 4, 5].map(i => `<${tag} class="${on === i ? 'on' : ''}" data-i="${i}" style="--w:${BW[i][0]};--h:${BW[i][1]}" ${a ? `data-a="${a}" data-v="${i}" aria-label="Дзвін ${i + 1}"` : ''}><img class="bl" src="img/bell${i}.webp" alt="" draggable="false"><img class="hk" src="img/hook.webp" alt="" draggable="false"><b>${i + 1}</b></${tag}>`).join('')}</div>`;
function bellsPhone(t) {
  const e = ev(t, 'bells'), st = bellNow()[0], n = C.bells.length;
  if (bellsDone()) return watch(e ? `Вгадано ударів: ${bellHits(t)} з ${n}` : 'Час вийшов', e ? `За кожен по балу, разом ${bellHits(t)}.` : 'Ваша команда не встигла повторити мелодію.');
  if (e) return watch('Мелодію надіслано', 'Чекаємо на інші команди.');
  if (st !== 'end') return `<div class="pad st"><h1>Слухайте екран</h1><p>Мелодія з десяти ударів прозвучить тричі. Перший раз дзвони світитимуться, далі – лише звук.</p><p>Потім ви складатимете її разом, кожен зі свого телефона. Домовтеся, хто запам'ятовує початок, хто середину, а хто кінець.</p>${ui.bon ? '<p class="mu">Звук увімкнено.</p>' : '<button class="btn" data-a="bellon">Увімкнути звук у телефоні</button>'}</div>`;
  const s = bellSeq(t); return `<div class="pad st bph"><h1>Повторіть мелодію</h1><p>Дзвоніть разом: кожен удар чує вся команда.</p>${bellRow(-1, 'button', 'bell')}<p class="seq">${C.bells.map((_, i) => `<i class="${s[i] != null ? 'f' : ''}">${s[i] != null ? s[i] + 1 : ''}</i>`).join('')}</p><div class="two"><button class="opt" data-a="bellu" ${s.length ? '' : 'disabled'}>Забрати останній</button><button class="opt" data-a="bellp" ${s.length ? '' : 'disabled'}>Послухати нашу</button></div><button class="btn" data-a="bellsend" ${s.length === n ? '' : 'disabled'}>${s.length === n ? ui.bsure ? 'Так, надіслати' : 'Надіслати' : `Ще ударів: ${n - s.length}`}</button><button class="back" data-a="bellclr">Почати спочатку</button></div>`;
}

/* телеграма: лампа блимає морзянкою по колу */
const MU = 340, MSTART = 4000, MSEQ = []; let MLEN = 0;
{ let t = 0; [...C.morse.word].forEach((c, i) => { for (const x of C.morse.abc[c]) { const d = x === '-' ? MU * 3 : MU; MSEQ.push([t, d, i]); t += d + MU } t += MU * 4 }); MLEN = t + MU * 8 }
const morseAt = () => { const e = (step().id === 'morse' && S.t0 ? now() - S.t0 : -1) - MSTART; if (e < 0 || left() === 0) return [false, -1]; const x = e % MLEN, h = MSEQ.findLast(m => x >= m[0]); return [x < h[0] + h[1], x > MSEQ.at(-1)[0] + MU * 5 ? -1 : (MSEQ.find(m => x < m[0] + m[1] + MU * 1.5) || h)[2]] };
let mWas = '', mKey = '';
function morseTune() {
  if (!snd || !S?.t0 || !(view === 'screen' || (DEMO && ui.solo && view === 'phone'))) return; const e = now() - S.t0 - MSTART, n = Math.max(0, Math.floor((e + 1500) / MLEN)), k = code + ':' + S.t0 + ':' + n; if (k === mKey || left() === 0) return; if (!mKey.startsWith(code + ':' + S.t0)) hush(); mKey = k;
  for (const [t, d] of MSEQ) { const at = (n * MLEN + t - e) / 1000; if (at < 0) continue; const o = snd.createOscillator(), g = snd.createGain(), T = snd.currentTime + at; o.frequency.value = 640; g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(.22, T + .012); g.gain.setValueAtTime(.22, T + d / 1000 - .02); g.gain.linearRampToValueAtTime(0, T + d / 1000); o.connect(g).connect(snd.destination); o.start(T); o.stop(T + d / 1000 + .02); tuneOn.push(o) }
}
setInterval(() => { if (!S || step().id !== 'morse') { mKey = ''; return } morseTune(); const [on, i] = morseAt(), k = on + ':' + i; if (k === mWas) return; mWas = k; for (const l of document.querySelectorAll('.mlamp')) l.classList.toggle('on', on); for (const p of document.querySelectorAll('.mpos')) [...p.children].forEach((x, j) => x.classList.toggle('on', j === i)) }, 30);
const mLamp = () => { const [on, i] = morseAt(); return `<div class="mlb"><span class="mlamp ${on ? 'on' : ''}"><img src="img/fz-lamp.webp" alt="Сигнальна лампа"></span><div class="mpos">${[...C.morse.word].map((_, j) => `<i class="${i === j ? 'on' : ''}">${j + 1}</i>`).join('')}</div></div>` };
const mSign = s => [...s].map(x => `<i class="${x === '-' ? 'l' : ''}"></i>`).join('');
function morsePhone(t) {
  const ok = ev(t, 'morse'), end = left() === 0; if (ok || end) return watch(ok ? 'Телеграму розшифровано' : 'Час вийшов', `"${C.morse.text.replace('___', C.morse.word)}"<br><br>${ok ? 'Подумайте, кому могло знадобитися це слово.' : 'Ось що було в телеграмі. Подумайте, кому могло знадобитися це слово.'}`);
  return `<div class="pad st"><h1>Перехоплена телеграма</h1>${DEMO && ui.solo ? mLamp() : ''}<article class="paper"><p class="mtx">${C.morse.text.replace('___', '<b>? ? ? ? ? ?</b>')}</p></article><p>Останнє слово передає лампа на екрані: короткий спалах – крапка, довгий – тире. Слово повторюється по колу. Розберіть літери між собою.</p><form class="mf" data-f="morse"><input id="in-morse" maxlength="12" autocomplete="off" autocapitalize="characters" aria-label="Розшифроване слово" placeholder="Слово з 6 літер"><button class="btn">Розшифрувати</button></form><h2>Абетка Морзе</h2><div class="mabc">${Object.entries(C.morse.abc).map(([c, s]) => `<div><b>${c}</b><span>${mSign(s)}</span></div>`).join('')}</div></div>`;
}

/* дошка слідства: доказ – нитка – пасажир */
const links = t => { const m = {}; for (const e of evs(t, 'ln:')) { const [, d, p] = e[2].split(':'); m[d + ':' + p] = e[3] } return Object.keys(m).filter(k => m[k]).map(k => k.split(':')) };
const mini = k => `<span class="thb"><span class="paper doc">${C.docs[k].h}</span></span>`;
const SHORT = { plan: 'Список', log: 'Журнал', book: 'Книга скарг', pass: 'Паспорт', empty: 'Вітрина', bill: 'Рахунок', phone: 'Валіза', photo: 'Ресторан', dogana: 'Догана', tech: 'Торт', recipe: 'Рецепт', cake: 'Кухня', news: 'Газета', sleeve: 'Записка', offense: 'Записка' };
function sheetHtml(t) {
  if (!ui.sheet) return ''; const [m, k] = ui.sheet, L = links(t); let h = '';
  if (m === 'doc') { const d = C.docs[k]; h = `<article class="paper"><h2 style="margin-bottom:14px">${d.t}</h2>${pic(d)}<div class="doc">${dh(d)}</div></article><h3 style="margin:24px 0 12px">До кого веде цей доказ?</h3><div class="to">${C.order.map(p => `<button class="${L.some(x => x[0] === k && x[1] === p) ? 'on' : ''}" data-a="thread" data-v="${k}:${p}" aria-pressed="${L.some(x => x[0] === k && x[1] === p)}"><img src="img/p-${p}.jpg" alt=""><span>${C.people[p].short}</span></button>`).join('')}</div>` }
  else { const p = C.people[k], hd = `<div class="hd">${por(k)}<div><h2>${p.name}</h2><p class="mu">${p.job}, ${p.place}</p></div></div>`;
    if (m === 'ans') { const d = ui.sheet[2], r = p.press.filter(x => x[0] === d).map(x => x[2]); h = `${hd}<p class="mu">Ви показали: ${C.docs[d].t}</p>${(r.length ? r : ['Цікавий папір. Але до чого тут я?']).map(x => `<p class="said" style="font-size:1.18rem">${x}</p>`).join('')}<button class="btn" style="margin-top:20px" data-a="sheet">Зрозуміло</button>` }
    else { const l = L.filter(x => x[1] === k && docsOf(t).includes(x[0])); h = `${hd}<h3>Свідчення</h3>${p.st.map((x, i) => `<div class="state"><p>"${x[0]}"</p>${ev(t, `poly:${k}:${i}`) ? `<b class="stamp ${x[1] ? '' : 'f'}">${x[1] ? 'Правда' : 'Неправда'}</b>` : '<span></span>'}</div>`).join('')}${visited(t).includes(k) ? `<h3 style="margin:22px 0 6px">Нотатки з допиту</h3><ul class="todo">${p.proto.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}<h3 style="margin:22px 0 12px">Докази на нитках</h3>${l.length ? `<div class="chips">${l.map(([d]) => `<button class="chip" data-a="pin" data-v="${d}">${C.docs[d].t}</button>`).join('')}</div>` : '<p class="mu">Поки жодного. Тягніть нитку від шпильки доказу до цього пасажира.</p>'}` } }
  return `<div class="shade" data-key="sheet${ui.sheet}" data-a="sheet"><section class="sheet" data-a="nop" role="dialog" aria-label="Картка"><div class="sh"><i></i><button data-a="sheet" aria-label="Закрити"></button></div><div class="sb">${h}</div></section></div>`;
}
function tabBoard(t) {
  const D = docsOf(t).filter(k => k !== 'plan'), R = Math.ceil(D.length / 3), PH = 122, CH = 122, H = PH * 2 + R * CH + 24, L = links(t).filter(([d]) => D.includes(d));
  const px = k => 50 + C.order.indexOf(k) % 3 * 100, top = k => C.order.indexOf(k) < 3, py = k => top(k) ? 84 : H - 106;
  const dx = k => 50 + D.indexOf(k) % 3 * 100, dy = k => PH + 18 + (D.indexOf(k) / 3 | 0) * CH;
  const path = ([d, p]) => { const o = (C.order.indexOf(p) - 2.5) * 5, x1 = px(p), y1 = py(p), x2 = dx(d) + o * .3, y2 = dy(d); return `<path d="M${x1} ${y1} Q ${(x1 + x2) / 2 + o} ${(y1 + y2) / 2 + 14}, ${x2} ${y2}" class="${ui.pin === d ? 'on' : ''}"/>` };
  return `<h2>Дошка слідства</h2><p class="mu" style="margin:6px 0 18px">Торкніться картки чи пасажира, щоб перечитати. Нитку тягніть від золотої шпильки до пасажира.</p>
  <div class="bd ${ui.pin ? 'pick' : ''}" style="height:${H}px">${D.map((k, i) => `<button class="bc ${ui.pin === k ? 'on' : ''}" style="left:${i % 3 * 33.333}%;top:${dy(k) - 6}px;--r:${[-2, 1.4, 2.2, 1, -1.6][i % 5]}deg" data-a="pin" data-v="${k}" data-key="${k}"><span class="cd1"><i class="pin"></i>${C.docs[k].img ? `<img src="img/${C.docs[k].img}" alt="">` : mini(k)}<b>${SHORT[k] || C.docs[k].t}</b></span></button>`).join('')}
  ${C.order.map((k, i) => `<button class="bp ${ui.pin && L.some(([d, p]) => d === ui.pin && p === k) ? 'on' : ''}" style="left:${i % 3 * 33.333}%;${i < 3 ? 'top:10px' : 'bottom:10px'}" data-a="link" data-v="${k}" data-key="${k}">${has(k) ? `<img src="img/p-${k}.jpg" alt="">` : ''}<span>${C.people[k].short}</span></button>`).join('')}
  <svg viewBox="0 0 300 ${H}" preserveAspectRatio="none" aria-hidden="true">${L.map(path).join('')}</svg></div>`;
}

/* видно, коли додаються бали */
let had = {};
function gains() {
  if (!S) { had = {}; return } const T = view === 'phone' ? me.team == null ? [] : [me.team] : view === 'screen' ? S.teams.map((_, t) => t) : [];
  for (const t of T) {
    const n = score(t, past('podium')), k = code + view + t, was = had[k]; had[k] = n; if (was == null || was === n) continue; const d = n - was;
    const e = document.createElement('div'); e.className = 'gain ' + (d < 0 ? 'neg ' : '') + view; e.innerHTML = '<b></b><span></span>'; e.firstChild.textContent = (d > 0 ? '+' : '−') + Math.abs(d);
    e.lastChild.textContent = view === 'screen' ? S.teams[t] : why(t, d);
    if (view === 'screen') { const row = app.querySelector(`.r[data-t="${t}"]`); if (!row) continue; const b = row.getBoundingClientRect(); e.style.top = b.top + b.height / 2 + 'px'; e.style.left = b.left + b.width / 2 + 'px'; row.classList.remove('hit'); void row.offsetWidth; row.classList.add('hit') }
    document.body.append(e); setTimeout(() => e.remove(), 3000);
  }
}
function why(t, d) { const e = EV.filter(x => x[1] === t && /^(lock|hint|kitten|swap|adj|ver|bells|bq|morse)/.test(x[2])).at(-1)?.[2] || ''; if (past('podium')) return 'за остаточну відповідь'; if (e.startsWith('lock')) { const r = rank(e.slice(5), t); return r === 0 ? 'Замок відімкнено, ви перші!' : 'Замок відімкнено' } return e.startsWith('hint') ? 'за підказку' : e.startsWith('kitten') ? 'за чесне донесення' : e.startsWith('swap') ? 'за витримку' : e.startsWith('adj') ? 'від ведучого' : e.startsWith('morse') ? 'Телеграму розшифровано' : e.startsWith('bells') ? 'за мелодію' : 'за пильне око' }

/* виклик ведучого */
const AT = { table: 'за своїм столом', taras: 'біля Тараса', solomia: 'біля Соломії', prof: 'біля професора', stefa: 'біля пані Стефи', roman: 'біля Романа', max: 'біля Макса' };
const calls = t => evs(t, 'call:').filter(e => !ev(t, 'done:' + e[2].slice(5)));
const canCall = s => !ui.solo && ['act1', 'act2', 'swap', 'act3', 'morse', 'version'].includes(s.id);
const callBtn = t => { const c = calls(t)[0]; return `<button class="hlp" data-a="call" ${c ? 'disabled' : ''}>${c ? 'Ведучого покликано. Зачекайте, він підійде' : 'Покликати ведучого'}</button>` };

/* пульт */
const cur = step;
function drawHost() {
  if (DEMO && !code) return `<div class="ho" style="max-width:620px"><div class="st"><h1>Спробувати самому</h1><p>Ви пройдете всю гру на цьому пристрої, від фільму до кінцівки. Пасажири відповідатимуть у телефоні.</p><button class="btn b" data-a="solo">Пройти самому</button><h2 style="margin-top:26px">Гра з командами</h2><p>Створюється на сайті, там і QR-код для гравців.</p><a class="btn alt" style="text-align:center" href="https://antoneva-lab.github.io/north-express/#host" target="_blank" rel="noopener">Відкрити пульт ведучого</a></div></div>`;
  if (!code || !hostKey) { const n = ui.n || 5; return `<div class="ho" style="max-width:620px"><div class="st"><h1>Нова гра</h1><p>На 20–25 гравців найкраще 4 або 5 команд. Назви можна змінити.</p><div class="chips">${[2, 3, 4, 5, 6].map(i => `<button class="chip ${i === n ? 'on' : ''}" data-a="cnt" data-v="${i}">${i} ${i < 5 ? 'команди' : 'команд'}</button>`).join('')}</div>${Array.from({ length: n }, (_, i) => `<input id="tn${i}" maxlength="22" aria-label="Команда ${i + 1}" value="${esc(ui.inp['tn' + i] ?? NAMES[i])}">`).join('')}<button class="btn" data-a="create">Створити гру</button></div></div>` }
  if (!S) return `<div class="ho st"><h1>${lost ? 'Гру вже видалено' : 'Під\'єднуємося'}</h1>${lost ? '<button class="btn" data-a="new">Створити нову</button>' : ''}</div>`;
  const s = cur(), run = S.left == null && S.end, L = left();
  const teams = S.teams.map((n, t) => { const v = ver(t), mc = Object.keys(members(t)).length, info = [`гравців ${mc}`, `замків ${evs(t, 'lock:').length} з ${LOCKS.length}`, charges(t) > 0 ? `перевірок на поліграфі ${charges(t)}` : 'поліграф зламався']; if (s.id === 'morse') info.push(ev(t, 'morse') ? 'телеграму розшифровано' : 'ще розшифровують'); if (s.id === 'version') info.push(v ? 'відповідь надіслано' : 'відповіді ще немає');
    return `<div class="tm"><div class="top"><h3>${esc(n)}</h3><b class="d" style="font-size:2rem">${score(t, past('podium'))}</b></div><p class="mu" style="font-size:.9rem">${info.join(', ')}</p><div class="chips"><button class="chip" data-a="pts" data-v="${t}:5">+5</button><button class="chip" data-a="pts" data-v="${t}:-5">−5</button><button class="chip" data-a="help" data-v="${t}">Підказати</button></div></div>` }).join('');
  return `<div class="ho">${off > 2 ? '<div class="off">Немає зв\'язку з сервером. Перевірте інтернет.</div>' : ''}<div class="bar"><h2>Код гри ${esc(code)}</h2>${DEMO ? '' : '<a href="#screen" target="_blank">Екран для проєктора</a><button data-a="qr">Керувати з телефона</button>'}<button data-a="howto">Як вести гру</button><button data-a="steps">Усі етапи</button><button data-a="newask">Нова гра</button></div>${S.teams.map((n, t) => calls(t).map(c => `<div class="call" role="alert" data-key="${c[2]}"><p><b>${esc(n)}</b>Кличуть вас. Вони ${AT[c[3]?.at] || AT.table}.</p><button class="btn" data-a="going" data-v="${t}:${c[2].slice(5)}">Іду</button></div>`).join('')).join('')}
  <div class="grid"><div class="st" style="align-content:start;gap:22px"><div><h1>${s.n}</h1></div>${s.min || s.sec ? `<div class="acts" style="align-items:center"><span class="clock" data-clock></span><button class="chip" data-a="pause">${run ? 'Пауза' : 'Продовжити'}</button><button class="chip" data-a="add">+1 хвилина</button></div>` : ''}
  <div class="st"><h3>Прочитайте вголос</h3><p class="say">${s.say}</p></div><div class="st"><h3>Зробіть</h3><ul class="todo">${s.todo.map(x => `<li>${x}</li>`).join('')}</ul></div>${s.late ? `<p class="late0 ${L === 0 ? 'on' : ''}"><b>${L === 0 ? 'Час вийшов.' : 'Коли вийде час:'}</b> ${s.late}</p>` : ''}<div class="acts"><button class="btn o" data-a="step" data-v="-1" ${S.step ? '' : 'disabled'}>Назад</button>${S.step < C.steps.length - 1 ? `<button class="btn" data-a="step" data-v="1" style="flex:2" data-key="nx">Далі: ${C.steps[S.step + 1].n}</button>` : '<button class="btn" data-a="over" style="flex:2" data-key="over">Завершити гру</button>'}</div>
  ${!past('version') ? `<div><h3 style="margin-bottom:6px">Хто грає пасажирів</h3><p class="mu" style="margin-bottom:12px">Якщо на роль немає людини, натисніть на ім'я. Тоді пасажир відповідатиме в телефоні: і на запитання, і на показані докази.</p><div class="chips">${C.order.map(k => `<button class="chip ${S.virt?.includes(k) ? 'on' : ''}" data-a="virt" data-v="${k}">${C.people[k].short}: ${S.virt?.includes(k) ? 'у телефоні' : 'людина'}</button>`).join('')}</div></div>` : ''}</div>
  <div>${teams}<form class="st" data-f="say" style="margin-top:20px"><h3>Повідомлення всім</h3><p class="mu">Гравці побачать підпис "Начальник потяга".</p><input id="hmsg" maxlength="160" autocomplete="off" aria-label="Повідомлення всім командам" placeholder="З'явиться на всіх телефонах"><button class="btn b">Надіслати</button></form></div></div></div>`;
}
function dlg(h) { document.querySelector('dialog')?.remove(); const d = document.createElement('dialog'); d.innerHTML = h + '<button class="back ar" data-a="close" style="margin-top:12px">Назад</button>'; document.body.append(d); d.addEventListener('click', e => { if (e.target === d) d.remove() }); d.addEventListener('close', () => d.remove()); d.showModal() }
const base = () => location.href.split('#')[0];
function qr(t) { const q = qrcode(0, 'M'); q.addData(t); q.make(); return `<div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div>` }
const go = n => { const i = Math.max(0, Math.min(C.steps.length - 1, n)), s = C.steps[i], d = (s.min || 0) * 6e4 + (s.sec || 0) * 1e3; return host({ step: i, end: d ? now() + d : null, left: null, t0: now() }) };

/* екран */
let snd = null;
const loud = () => { try { if (navigator.audioSession) navigator.audioSession.type = 'playback' } catch {} if (!snd) snd = new (window.AudioContext || webkitAudioContext)(); if (snd.state !== 'running') snd.resume().catch(() => {}); return snd };   // щоб iPhone грав і в беззвучному режимі
document.addEventListener('click', () => { if (snd && snd.state !== 'running') snd.resume().catch(() => {}) }, true);
function ding(n) { if (!snd) return; const t0 = snd.currentTime; for (let j = 0; j < n; j++) for (const [f, a, d] of [[523, .3, 3], [1046, .16, 2.2], [1254, .1, 1.6], [1570, .08, 1.1], [2093, .05, .8]]) { const o = snd.createOscillator(), g = snd.createGain(), t = t0 + j * .7; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(snd.destination); o.start(t); o.stop(t + d) } }
const longest = l => Math.max(...l.map(x => String(x).length)), fit = (n, w) => `style="--f:${Math.min(2.7, w / (n * .7 + .6)).toFixed(2)}em"`;   // ширина літер за найдовшим рядком
const board = f => `<div class="board" ${fit(longest(S.teams) + 6, 30)}>${standing(f).map((x, i) => `<div class="r" data-t="${x.t}">${fl('n' + i, x.n, longest(S.teams))}${fl('l' + i, LOCKS.filter(k => ev(x.t, 'lock:' + k)).length + '/' + LOCKS.length, 3, 'y')}${flr('s' + i, x.s, 3)}</div>`).join('')}</div>`;
const pairs = (p, l, w = 30) => { const a = longest(l.map(x => x[0])), b = longest(l.map(x => x[1])); return `<div class="board" ${fit(a + b, w)}>${l.map(([x, y], i) => `<div class="r">${fl(p + 'a' + i, x, a)}${fl(p + 'b' + i, y, b, 'y')}</div>`).join('')}</div>` };
const bigClock = () => `<span class="fl xl" data-clock data-k="clock"></span>`;
function drawScreen() {
  if (!code || !S) return `<div class="sc"><div class="in"><h1>${C.title}</h1><p>Спершу створіть гру на сторінці ведучого в цьому ж браузері.</p></div></div>`;
  const wait = DEMO && ui.solo && ui.said !== S.step; return scr(step()).replace('class="sc', `data-key="${S.step}${step().id === 'bq' || left() !== 0 ? '' : 'x'}" class="${wait ? 'hold ' : ''}sc`) + (snd || step().id === 'blitz' ? '' : '<button class="snd" data-a="snd">Увімкнути звук</button>') + (!DEMO && step().id === 'lobby' ? `<button class="snd bri" data-a="bri">Яскравість: ${['звичайна', 'вища', 'найвища'][LS.get('pb') || 0]}</button>` : '');
}
const cnt = '<div class="cnt3"><p>Дивіться уважно</p><i>3</i><i>2</i><i>1</i></div>';
const half = (n, h, c = '') => `<div class="sc ${c}"><div class="half">${fig(n)}<div class="in">${h}</div></div></div>`;
const sc = (h, c = '', k = '') => `<div class="sc ${k}"><div class="in ${c}">${h}</div></div>`;
const who = (k, ok) => { const l = S.teams.map((_, t) => t).filter(t => [].concat(ok).includes(ver(t)?.[k])); return `<p class="mu">${l.length ? 'Відповіли правильно: ' + esc(names(l)) : 'Цього не вгадала жодна команда.'}</p>` };
function scr(s) {
  const L = left(), T = S.teams.map((n, t) => [n, t]);
  switch (s.id) {
    case 'lobby': return half('train.jpg', `<h1 style="font-size:2.6em">${C.title}</h1><div class="scan">${qr(base() + '#k-' + code)}<div><p>Скануйте й обирайте команду. Код гри:</p>${fl('code', code, 4, 'xl')}</div></div>${pairs('lob', T.map(([n, t]) => { const c = Object.keys(members(t)).length; return [n, c ? c + '' : ' '] }), 14)}`);
    case 'rules': return sc(`<h1>Правила</h1>${rulesHtml(C.rules)}`, '', 'iv');
    case 'film': return `<div class="sc"><video id="film" src="img/${slim() ? C.films.introv : C.films.intro}" ${slim() ? '' : 'poster="img/bell.jpg"'} ${DEMO && ui.solo && ui.said !== S.step ? '' : 'autoplay'} playsinline ${snd ? '' : 'muted'}></video></div>`;
    case 'prologue': return sc(C.portraits.length === 6 ? `<h1 style="font-size:3.8em">Хто був на борту</h1><div class="pas" style="margin:0 -1.4em">${C.order.map((k, i) => `<div style="animation-delay:${i * .25}s">${por(k, '')}<b>${C.people[k].name}</b><span>${C.people[k].job.split(/,| з /)[0]}</span></div>`).join('')}</div>` : `<h1>Хто був на борту</h1>${pairs('pas', C.order.map(k => [C.people[k].name, C.people[k].job.split(/[ ,]/)[0]]), 50)}`);
    case 'act1': case 'act3': return sc(`<div class="st" style="gap:1.8em"><h2>${s.id === 'act1' ? 'Вивчаємо докази' : 'Другий конверт'}</h2>${bigClock()}<p>${s.id === 'act1' ? 'Чотири замки. Хто відімкне першим, дістане більше балів.' : 'Нові замки й нові папери. Допитуйте будь-кого й готуйте відповідь.'}</p>${ticker ? `<div class="tick">${esc(ticker)}</div>` : ''}</div>${board()}`, 'cols');
    case 'blitz': return L === 0 ? sc('<h1>Час!</h1><p>Чотири запитання про фото. Відповідайте в телефонах.</p>') : slim() ? `<div class="sc"><div class="in"><div class="blz"><span class="fl" style="font-size:3em" data-clock data-k="clock"></span><p>Гортайте вбік</p></div><div class="span"><img class="dev" src="img/table.jpg?2" alt=""></div></div>${cnt}</div>` : `<div class="sc"><div class="full dev" style="background-image:url(img/table.jpg?2)"></div>${cnt}<div class="ct"><span class="fl" style="font-size:3.6em" data-clock data-k="clock"></span></div></div>`;
    case 'bq': { const b = C.blitz[s.i], n = T.filter(([, t]) => ev(t, 'bq:' + s.i)).length, ok = T.map(x => x[1]).filter(t => ev(t, 'bq:' + s.i)?.[3].o === b.a);
      return sc(`<h1 style="font-size:4.6em">${b.q}</h1><div class="ops">${b.o.map((o, i) => `<div class="${L === 0 ? i === b.a ? 'ok' : 'dim' : ''}">${o}</div>`).join('')}</div><p>${L === 0 ? ok.length ? 'По 5 балів: ' + esc(names(ok)) : 'Ніхто не вгадав.' : `Відповіли ${n} з ${S.teams.length}. Лишилося <b data-clock></b>`}</p>`, '', 'iv') }
    case 'act2': return sc(`<div class="st" style="gap:1.8em"><h2>Допит ${s.i + 1} з 5</h2>${bigClock()}<p>${L === 0 ? 'Час вийшов. Зачекайте на сигнал ведучого.' : 'Знайдіть на табло свою команду й підійдіть до пасажира.'}</p></div>${pairs('int', T.map(([n, t]) => [n, C.people[target(t, s.i)].short]))}`, 'cols');
    case 'bells': { const [st, on] = bellNow(), end = bellsDone(); return sc(`<h1>${end ? 'Ось як вона звучала' : st === 'end' ? 'Складіть її в телефонах' : /^wait/.test(st) ? 'Приготуйтеся' : /^(dark|pause)/.test(st) ? 'А тепер лише на слух' : 'Слухайте дзвони'}</h1>${end ? `<p class="seq big1">${C.bells.map(i => `<i>${i + 1}</i>`).join('')}</p>` : bellRow(on, 'i').replace('"bls"', /^dark/.test(st) ? '"bls dim"' : '"bls"')}<p>${end ? T.map(([n, t]) => `${esc(n)}: ${bellHits(t)}`).join(', ') : st === 'end' ? `Надіслали ${T.filter(([, t]) => ev(t, 'bells')).length} з ${S.teams.length}. Лишилося <b data-clock></b>` : /^wait/.test(st) ? `Мелодія почнеться за <b class="bcd">${st.slice(4)}</b>` : /^pause/.test(st) ? `${st[5] === '0' ? 'Другий' : 'Третій, останній'} раз – за <b class="bcd">${st.split(':')[1]}</b>` : /^dark/.test(st) ? 'Дзвони не світяться. Слухайте.' : 'Десять ударів. Мелодія прозвучить тричі.'}</p>`) }
    case 'swap': return sc(`<h1>Макс має пропозицію</h1><p>Назвіть підозрюваного, і Макс полагодить вам поліграф. Та ім'я побачать усі. А чи правду ви кажете, ніхто не знає.</p>${pairs('swp', T.map(([n, t]) => { const e = ev(t, 'swap')?.[3]; return [n, e ? e.o === 'yes' ? C.people[e.who].short : 'МОВЧАТЬ' : 'РАДЯТЬСЯ'] }), 46)}`, '', 'wn');
    case 'morse': { const n = T.filter(([, t]) => ev(t, 'morse')), end = L === 0; return sc(end ? `<h1>Телеграма</h1><p class="mbig">${C.morse.text.replace('___', `<b>${C.morse.word}</b>`)}</p><p>${n.length ? 'Розшифрували: ' + esc(names(n.map(x => x[1]))) : 'Цього разу не розшифрував ніхто.'}</p>` : `<div class="mscr">${mLamp()}<div class="st"><h2>Перехоплена телеграма</h2><p>Короткий спалах – крапка, довгий – тире. Абетка у ваших телефонах.</p>${left() != null && L < 75 ? `<p>Підказка: перша літера – ${C.morse.word[0]}</p>` : ''}<p>Розшифрували ${n.length} з ${S.teams.length}. Лишилося <b data-clock></b></p></div></div>`) }
    case 'version': return sc(`<div class="st" style="gap:1.8em"><h2>Остаточна відповідь</h2>${bigClock()}<p>Хто взяв, хто допоміг, де дзвін і задля чого?</p></div>${pairs('ver', T.map(([n, t]) => [n, ver(t) ? 'ГОТОВО' : 'РАДЯТЬСЯ']))}`, 'cols');
    case 'f': return [
      () => sc(`<h1>Коли зник дзвін</h1><div class="when">${[['21:10', 'Вітрину замкнули й накрили чохлом. Дзвін на місці.'], ['21:50', 'У потязі гасне світло. Сигнальний дзвінок на дверцятах не працює.'], ['22:01', 'Світло повернулося. Чохол на місці, тож ніхто нічого не помічає.'], ['22:40', 'Провідник знімає чохол. Дзвона немає.']].map(([a, b], i) => `<div style="animation-delay:${i * .9}s">${fl('w' + i, a, 5, i === 1 || i === 2 ? 'y' : '')}<span>${b}</span></div>`).join('')}</div><p>Дзвінок не пролунав жодного разу. Отже, дзвін забрали в ці 11 хвилин темряви.</p>`),
      () => sc(`<h1 style="font-size:4.4em">П'ятеро були зайняті</h1><div class="six">${['prof', 'max', 'solomia', 'taras', 'roman'].map((k, i) => `<div style="animation-delay:${i * .6}s">${por(k, '')}<h3>${C.people[k].short}</h3><p>${C.people[k].alibi}</p></div>`).join('')}</div>`),
      () => half(has('stefa') ? 'p-stefa.jpg' : 'table.jpg', `<h1>${C.people.stefa.name}</h1><p>Казала, що спала. Але о 21:48 замовила варення в ресторані, її хустка й кошик є на фото, а ключ висів за два кроки.</p>${who('who', 'stefa')}`, 'culp'),
      () => half('cake.jpg', `<h1>Під кришкою для торта</h1><p>Торт із підставкою мав важити 4,2 кг, а ваги показали 8,3. Зайві 4,1 кг – це точна вага дзвона.</p><p>Світло вимкнув кухар Роман, син пані Стефи.</p>${who('where', 'cake')}${who('help', ['roman', 'chief']).replace('Відповіли правильно', 'Знали, хто допоміг').replace('Цього не вгадала жодна команда.', '')}`),
      () => `<div class="sc iv"><div class="half"><span class="fig"><video src="img/${C.films.old}" autoplay muted loop playsinline></video></span><div class="in"><h1>31 грудня 1986 року</h1><p>Молодий провідник Тарас затримав потяг на 11 хвилин, щоб швидка забрала жінку до лікарні. Його покарали. Тієї ночі народився Роман.</p><p>Сьогодні в Тараса останній рейс. Пані Стефа взяла дзвін, щоб нарешті вигравіювати на ньому подяку: "Тарасові, за 11 хвилин. 1986–2026".</p>${who('why', 'thanks')}</div></div></div>`,
      () => sc(`<div class="tw">${C.twist.clues.map(([t, a, b, c], i) => `<div style="animation-delay:${i * 1.1}s,9s"><small>${t}</small><p><i>${a}</i><b>${b}</b><i>${c}</i></p></div>`).join('')}</div><div class="late"><h1>${C.twist.t}</h1></div><div class="late2"><p style="font-size:1.8em">${C.twist.x}</p></div>`, 'twist')][s.i]();
    case 'podium': return sc(`<h1 style="font-size:4.6em">Найкращі детективи</h1><div class="board" ${fit(longest(S.teams) + 6, 46)}>${standing(true).map((x, i) => `<div class="r pr" style="--d:${(S.teams.length - 1 - i) * 1.1 + .5}s" data-t="${x.t}">${fl('pn' + i, i + 1 + ' ' + x.n, longest(S.teams) + 2, i ? '' : 'y')}${flr('ps' + i, x.s, 3, i ? '' : 'y')}</div>`).join('')}</div>`);
    case 'story': return sc(`<h1 style="font-size:3.6em">${C.story.t}</h1><div class="sto">${C.story.x.map(([a, b], i) => `<div style="animation-delay:${1 + i * (DEMO && ui.solo ? 2 : 9)}s"><b>${a}</b><span>${b}</span></div>`).join('')}</div>`);
    case 'thought': return sc(`${C.thought.x.map(x => `<p style="font-size:2em">${x}</p>`).join('')}<h1 style="font-size:7em">${C.thought.q}</h1><p style="font-size:1.7em">${C.thought.act}</p>`, 'slow', 'iv');
  } return '';
}

/* ---------- дії ---------- */
document.addEventListener('input', e => { if (e.target.id) ui.inp[e.target.id] = e.target.value });
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target.dataset;
  if (f.f === 'code') { const c = (document.getElementById('code')?.value || ui.inp.code || '').replace(/\D/g, ''); if (c.length === 4) { document.getElementById('code').value = ''; ui.inp.code = ''; if (c === code) { lost = false; draw(); sync() } else join(c) } else toast('Код складається з чотирьох цифр.') }
  if (f.f === 'lock') { const id = 'in-' + f.k, v = WH[f.k] ? wheelVal(f.k) : ui.inp[id] || ''; if (!v.trim()) return; const el = document.getElementById(WH[f.k] ? 'wh-' + f.k : id);
    if (ui.cool > Date.now()) return toast(`Замок заклинило. Ще ${Math.ceil((ui.cool - Date.now()) / 1000)} с.`);
    if (lockOk(f.k, v)) { delete ui.inp[id]; el.blur(); if (await act('lock:' + f.k, 1)) toast('Відімкнено!') } else { ui.cool = Date.now() + 8000; el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); toast('Не підходить. Порадьтеся ще раз.') } }
  if (f.f === 'morse') { const el = document.getElementById('in-morse'), v = norm(ui.inp['in-morse'] || ''); if (!v) return; if (ui.cool > Date.now()) return toast(`Телеграф перегрівся. Ще ${Math.ceil((ui.cool - Date.now()) / 1000)} с.`);
    if (v === norm(C.morse.word)) { delete ui.inp['in-morse']; el.blur(); await act('morse', 1) } else { ui.cool = Date.now() + 12000; toast('Не те слово. Звірте літери з лампою.') } }
  if (f.f === 'say') { const x = (ui.inp.hmsg || '').trim(); if (x) { ui.inp.hmsg = ''; document.getElementById('hmsg').value = ''; await host({ msg: { id: now(), to: -1, x } }); toast('Надіслано.') } }
});
function join(c) { LS.set('code', c); const m = LS.get('team' + c); me.team = m ?? null; setCode(c); if (DEMO) sync(); draw() }
/* щоб ніхто не завершив етап випадково */
const early = () => { const id = step().id; if (id === 'act1' || id === 'act3') return left() !== 0; if (ui.solo && DEMO) return false; return id === 'version' ? S.teams.some((_, t) => Object.keys(members(t)).length && !ver(t)) : false };
function sure(how) {
  const id = step().id, solo = how === 'solo', n = LOCKS.filter(k => C.locks[k].act <= actNo() && !(solo && ev(me.team, 'lock:' + k))).length, time = left() ? `До кінця етапу ще ${clk()}. ` : '';
  const x = id === 'act3' ? [solo ? 'Завершити розслідування?' : 'Завершити етап 3?', time + (solo ? `${n ? `Невідімкнених замків: ${n}. ` : ''}Далі будуть телеграма й остаточна відповідь: хто взяв дзвін і навіщо. Щоб розпитати іншого пасажира, лишіться й відкрийте вкладку "Пасажири".` : 'Далі буде телеграма, а потім остаточна відповідь. Допитувати команди вже не зможуть.'), solo ? 'Перейти далі' : 'Завершити етап', solo ? 'Допитувати далі' : 'Лишитися']
    : id === 'act1' ? ['Завершити етап 1?', time + (n && solo ? `Невідімкнених замків: ${n}. До них можна вернутися на етапі 3.` : 'Далі буде гра на уважність.'), 'Завершити етап', 'Лишитися']
    : ['Не всі надіслали відповідь', 'Команди без відповіді отримають 0 зі 100 балів.', 'Однаково далі', 'Зачекати'];
  dlg(`<h2>${x[0]}</h2><p style="margin:12px 0 20px">${x[1]}</p><div class="st"><button class="btn" data-a="stay">${x[3]}</button><button class="btn alt" data-a="finish" data-v="${how}">${x[2]}</button></div>`); document.querySelector('dialog .back')?.remove();
}
async function soloGo(d = 1) { await go(S.step + d); A.view(['rules', 'bells', 'film', 'prologue', 'blitz', 'f', 'podium', 'story', 'thought'].includes(step().id) ? 'screen' : 'phone') }
const A = {
  view(v) { view = v; seenStep = S ? S.step : -1; if (v === 'phone' && S) { const s = step(); ui.who = s.id === 'act2' && me.team != null ? target(me.team, s.i) : null; if (s.id === 'act2') ui.tab = 'who' } scrollTo(0, 0) },
  team(v) { me.team = +v; if (members(+v)[PID]) LS.set('team' + code, +v) }, unteam() { me.team = null }, async role(v) { LS.set('team' + code, me.team); await act(`m:${PID}:${Date.now()}`, { r: v }); },
  rerole() { const t = me.team; EV = EV.filter(e => !(e[1] === t && e[2].startsWith('m:' + PID))) }, leave() { LS.set('code', null); ui.inp.code = ''; try { history.replaceState(null, '', location.pathname) } catch {} setCode(null) },
  soloprev() { return soloGo(-1) }, home() { ui.tab = 'who'; ui.open = null; ui.who = target(me.team, step().i); scrollTo(0, 0) },
  tab(v) { ui.tab = v; ui.open = null; ui.who = null; ui.ask = null }, doc(v) { ui.tab = 'docs'; ui.open = v || null; if (v) { const k = 'seen' + code, l = LS.get(k) || []; if (!l.includes(v)) LS.set(k, [...l, v]) } scrollTo(0, 0) },
  who(v) { ui.who = v || null; scrollTo(0, 0) }, mark(v) { const k = ui.who, m = markOf(me.team, k); act(`mk:${k}:${Date.now()}`, m === v ? '' : v) },
  hint(v) { if (freeHint(me.team)) { ui.ask = null; return act('free:' + v, 1) } const k = v.split(':')[0]; if (ui.ask !== k) { ui.ask = k; return } ui.ask = null; act('hint:' + v, 1) },
  poly(v) { ui.poly = { k: ui.who, i: +v }; pr = null; requestAnimationFrame(() => { const c = document.getElementById('wave'); if (c) { c.width = c.clientWidth * 2; c.height = c.clientHeight * 2; paperGrid(c.getContext('2d'), c, 0) } }) }, nopoly() { clearInterval(pr?.i); pr = null; ui.poly = null },
  ask(v) { (ui.qa[ui.who] ??= {})['q' + v] = 1; requestAnimationFrame(() => document.querySelector(`[data-a=ask][data-v="${v}"] + .said`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) }, show(v) { (ui.qa[ui.who] ??= {}).show = v; ui.sheet = ['ans', ui.who, v] },
  kitten(v) { act('kitten', { o: v }).then(() => toast(v === 'keep' ? 'Соломія шепоче: "Дякую. Я цього не забуду".' : 'Соломія образилася. Вона щось бачила, але вам уже не розкаже. Її записка – у доказах.')) },
  bq(v) { act('bq:' + step().i, { o: +v }) }, swap(v) { act('swap', v === 'no' ? { o: 'no' } : { o: 'yes', who: v }) },
  ver(v, el) { ui.ver[el.dataset.k] = v; ui.sure = false }, send() { if (!ui.sure) { ui.sure = true; return } ui.sure = false; act('ver', { ...ui.ver }) },
  okmsg() { ui.msg = S.msg.id },
  cnt(v) { ui.n = +v }, async create() { const n = ui.n || 5, teams = Array.from({ length: n }, (_, i) => (ui.inp['tn' + i] ?? NAMES[i]).trim() || NAMES[i]);
    try { const r = await rpc('ne_create', { p_state: { step: 0, teams, virt: [] } }); hostKey = r.key; LS.set('host', r); setCode(null); setCode(r.code) } catch { toast('Не вдалося створити гру. Перевірте інтернет.') } },
  async solo() { ui.solo = true; ui.said = null; LS.set('seen2027', null); LS.set('team2027', null); me.team = null; await A.create(); await host({ virt: [...C.order] }); view = 'phone' },
  call() { const s = step(), first = s.id === 'act2' ? target(me.team, s.i) : 'table'; dlg(`<h2 style="margin-bottom:16px">Де ви зараз?</h2><div class="st">${[first, ...Object.keys(AT).filter(k => k !== first)].map(k => `<button class="opt" data-a="callat" data-v="${k}">${AT[k][0].toUpperCase() + AT[k].slice(1)}</button>`).join('')}</div>`) },
  async callat(v) { document.querySelector('dialog')?.remove(); if (!calls(me.team).length) await act('call:' + Math.round(now()), { at: v }) },
  async going(v) { const [t, id] = v.split(':'); await act('done:' + id, 1, +t) },
  pz(v) { const [k, i] = v.split(':'), a = ui.pz[k]; if (ui.pick == null) { ui.pick = +i; return } if (ui.pick !== +i) { [a[ui.pick], a[+i]] = [a[+i], a[ui.pick]]; if (a.every((n, j) => n === j)) act('lock:' + k, 1) } ui.pick = null },
  tbl() { ui.tbl = !ui.tbl; ui.tr = null },
  fz(v) { if (ui.fzm) return; const i = +v; ui.fz = ui.fz.includes(i) ? ui.fz.filter(x => x !== i) : [...ui.fz, i]; clack(1) },
  async fzgo(k) {
    if (ui.fzm) return; if (!ui.fz.length) return toast('Спершу ввімкніть хоча б один прилад.'); if (ui.cool > Date.now()) return toast(`Щиток ще гарячий. Зачекайте ${Math.ceil((ui.cool - Date.now()) / 1000)} с.`);
    const a = C.locks[k].a, ok = a.length === ui.fz.length && a.every(x => ui.fz.includes(x)), wait = ms => new Promise(r => setTimeout(r, ms)); ui.fzm = 1; clack(.55); draw(); await wait(ok ? 330 : 900);
    if (!ok) { ui.fzm = 0; ui.cool = Date.now() + 10000; clack(.55); draw(); return toast('Лампа світить собі далі. Отже, того вечора було ввімкнено не це.') }
    ui.fzl = 'die'; draw(); try { navigator.vibrate?.([60, 90, 40, 160, 220]) } catch {} await wait(1500); await act('fz:' + k, 1); ui.fzm = 0; ui.fzl = ''; if (!lit(me.team, k)) ui.tbl = 1; draw();
  },
  zm(v) { const [k, d] = v.split(':'), w = document.querySelector(`[data-z="${k}"]`), q = w.getBoundingClientRect(); setZoom(w, ui.zm[k] * (d > 0 ? 1.6 : 1 / 1.6), q.width / 2, q.height / 2) },
  spot(k, b, e) { const l = C.locks[k], q = b.getBoundingClientRect(), x = (e.clientX - q.left) / q.width, y = (e.clientY - q.top) / q.height, f = foundSp(me.team, k); if (l.zoom && covered(me.team, k)) return; if (l.zoom && ui.zm[k] < 3.4) return toast('Здалеку не розгледіти. Спершу наблизьте це місце.'); if (ui.cool > Date.now()) return toast('Не поспішайте. Придивіться ще раз.');
    const near = n => Math.hypot(x - l.spots[n][0], (y - l.spots[n][1]) * .75) < (l.zoom ? Math.max(l.spots[n][2], 15 / q.width) : l.spots[n][2]); if (f.some(near)) return toast('Це вже знайдено.'); const i = l.spots.findIndex((_, n) => near(n));
    if (i < 0) { if (l.zoom) { ui.cool = Date.now() + 2500; return act(`mi:${k}:${Math.round(now())}`, 1).then(() => { const n = misses(me.team, k).length % 3; if (n) toast(n === 1 ? 'Тут нічого підозрілого. Ще два хибні дотики, і картину накриють.' : 'Знову ні. Ще один хибний дотик, і картину накриють.'); draw() }) } ui.miss = (ui.miss || 0) + 1; const w = ui.miss % 3 === 0; ui.cool = Date.now() + (w ? 20000 : 2500); return toast(w ? 'Знову ні. Порадьтеся 20 секунд і спробуйте ще.' : 'Тут нічого підозрілого.') }
    mySp.add(k + ':' + i); return act(`sp:${k}:${i}`, 1).then(() => { toast('Є! ' + l.names[i].split(':')[0]); draw() }) },
  bell(v) { const n = +v, s = bellSeq(me.team), w = bellLoad(); ui.bsure = 0; Array.isArray(bufs) ? ring(n) : w?.then?.(() => ring(n)); flashBell(n); try { navigator.vibrate?.(12) } catch {} if (s.length < C.bells.length) bellMove({ n }) }, bellon() { ui.bon = 1; const p = bellLoad(); p?.then?.(() => ring(2)) }, bellu() { ui.bsure = 0; bellMove({ u: 1 }) }, bellclr() { ui.bsure = 0; if (bellSeq(me.team).length) bellMove({ c: 1 }) }, bellp() { bellLoad(); ours(bellSeq(me.team)); bellMove({ p: 1 }) },
  bellsend() { if (!ui.bsure) { ui.bsure = 1; return } ui.bsure = 0; act('bells', { s: bellSeq(me.team) }) },
  pin(v) { ui.sheet = ['doc', v] }, link(v) { ui.sheet = ['who', v] }, sheet() { ui.sheet = null }, nop() {},
  present(v) { document.querySelector('.prs')?.remove(); const d = C.docs[v], l = document.createElement('div'); l.className = 'prs'; l.innerHTML = `<header><p>Доказ показує команда</p><h2></h2></header><div class="prb"><article class="paper"><h2>${d.t}</h2>${pic(d)}<div class="doc">${dh(d)}</div></article></div><button class="btn ar" data-a="unpresent">Назад</button>`; l.querySelector('h2').textContent = S.teams[me.team]; document.body.append(l) }, unpresent() { document.querySelector('.prs')?.remove() },
  zoom(v) { document.querySelector('.lb')?.remove(); const l = document.createElement('div'); l.className = 'lb'; l.innerHTML = `<div class="lbs"><img src="img/${v}" alt=""></div><p>Торкніться, щоб наблизити. Гортайте пальцем.</p><button class="btn b ar">Назад</button>`; document.body.append(l); const s = l.firstChild, i = s.firstChild;
    i.onclick = e => { const r = i.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; const big = l.classList.toggle('big'); if (big) { const n = i.getBoundingClientRect(); s.scrollLeft = x * n.width - s.clientWidth / 2; s.scrollTop = y * n.height - s.clientHeight / 2 } }; l.lastChild.onclick = () => l.remove() },
  thread(v) { const [d, p] = v.split(':'), on = links(me.team).some(x => x[0] === d && x[1] === p); return act(`ln:${v}:${Date.now()}`, on ? 0 : 1) },
  exit() { dlg('<h2>Вийти з гри?</h2><p style="margin:12px 0 20px">Пройдене не збережеться, гру доведеться почати спочатку.</p><div class="st"><button class="btn" data-a="close">Лишитися</button><button class="btn alt" data-a="bye">Вийти</button></div>'); document.querySelector('dialog .back')?.remove() },
  bye() { document.querySelector('dialog')?.remove(); hush(); A.new(); view = 'host'; scrollTo(0, 0) },
  async said() { ui.said = S.step; const id = step().id; if (id === 'bells') { hush(); bellLoad() } if (id === 'film') { if (!snd) loud(); draw(); const v = document.getElementById('film'); if (v) { v.muted = false; v.play().catch(() => {}) } } else if (['blitz', 'bq', 'bells'].includes(id)) await go(S.step) },
  async solonext() { if (S.step === 0 && (me.team == null || !members(me.team)[PID])) return toast('Спершу оберіть команду й роль.'); if (step().id === 'version' && !ver(me.team)) return toast('Спершу надішліть відповідь.'); if (step().id === 'vote' && !ev(me.team, 'vote') && !wrongAll()) return toast('Спершу віддайте голос: від нього залежить кінцівка.'); if (early()) return sure('solo'); return soloGo() },
  new() { mem.g = null; mem.ev = []; LS.set('demo', null); ui.sheet = null; ui.solo = false; ui.poly = null; ui.wh = {}; ui.open = ui.who = ui.pin = ui.pick = null; ui.pz = {}; ui.sp = {}; mySp.clear(); hadSp = null; for (const k of LOCKS) delete ui['done' + k]; ui.fz = []; ui.fzm = 0; ui.fzl = ''; ui.po = []; ui.tr = null; ui.tbl = 0; ui.miss = 0; ui.bp = []; ui.tab = 'docs'; LS.set('host', null); hostKey = null; document.querySelector('dialog')?.remove(); setCode(null); me.team = null; ui.ver = {}; ui.qa = {} }, newask() { dlg('<h2>Почати нову гру?</h2><p style="margin:12px 0 18px">Поточна гра зникне з цього пульта, а гравцям знадобиться новий код.</p><button class="btn" data-a="new">Так, нова гра</button>') },
  step(v) { return v === '1' && early() ? sure('step') : go(S.step + +v) }, stay() { document.querySelector('dialog')?.remove() },
  finish(v) { document.querySelector('dialog')?.remove(); return v === 'solo' ? soloGo() : go(S.step + 1) },
  backact() { return go(idx('act3')).then(() => { ui.said = S.step; A.view('phone') }) }, steps() { dlg(`<h2 style="margin-bottom:12px">Перейти до етапу</h2><div class="steps">${C.steps.map((s, i) => `<button data-a="jump" data-v="${i}" class="${i === S.step ? 'on' : ''}">${s.n}</button>`).join('')}</div>`) }, jump(v) { document.querySelector('dialog')?.remove(); return go(+v) }, close() { document.querySelector('dialog')?.remove() },
  pause() { return host(S.left != null ? { end: now() + S.left, left: null } : { left: left(), end: null }) }, add() { return host(S.left != null ? { left: S.left + 6e4 } : { end: Math.max(now(), S.end) + 6e4 }) },
  virt(v) { const l = S.virt || []; return host({ virt: l.includes(v) ? l.filter(x => x !== v) : [...l, v] }) }, pts(v) { const [t, p] = v.split(':'); return host(null, +t, +p) },
  help(v) { const t = +v, l = LOCKS.filter(k => C.locks[k].act <= actNo() && !ev(t, 'lock:' + k)); dlg(`<h2 style="margin-bottom:12px">Підказка для "${esc(S.teams[t])}"</h2>${l.length ? l.map(k => `<h3 style="margin:14px 0 8px">${C.locks[k].t}</h3><div class="st">${C.locks[k].hints.map((h, i) => `<button class="opt" data-a="tip" data-v="${t}:${k}:${i}">${h}</button>`).join('')}</div>`).join('') : '<p>Зараз у команди немає невідімкнених замків.</p>'}`) },
  tip(v) { const [t, k, i] = v.split(':'); document.querySelector('dialog')?.remove(); return host({ msg: { id: now(), to: +t, x: 'Підказка. ' + C.locks[k].t + ': ' + C.locks[k].hints[+i] } }) },
  over() { dlg('<h2>Завершити гру?</h2><p style="margin:12px 0 20px">Ця сторінка повернеться на початок. На екрані й у телефонах лишиться остання думка вечора. Повернутися до цієї гри з пульта вже не вийде.</p><button class="btn" data-a="new">Завершити гру</button>') },
  howto() { dlg('<h2 style="margin-bottom:20px">Як вести гру</h2>' + rulesHtml(C.hostRules)) }, rules() { dlg('<h2 style="margin-bottom:20px">Правила</h2>' + rulesHtml(C.rules)) },
  filmend() {}, qr() { dlg(`<h2 style="margin-bottom:8px">Керування з телефона</h2><p style="margin-bottom:16px">Відскануйте своїм телефоном. Гравцям цей код не показуйте.</p>${qr(base() + '#h-' + code + '-' + hostKey)}`) },
  bri() { LS.set('pb', ((LS.get('pb') || 0) + 1) % 3); bri() },
  snd() { loud(); const v = document.getElementById('film'); if (v) { v.muted = false; v.currentTime = 0; v.play().catch(() => {}) } else ding(1) }
};
document.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; if (b.dataset.busy) return; b.dataset.busy = 1; try { await A[b.dataset.a]?.(b.dataset.v, b, e) } finally { delete b.dataset.busy } draw() });
for (const [n, on] of [['pointerdown', 1], ['pointerup', 0], ['pointercancel', 0]]) document.addEventListener(n, e => { if (n !== 'pointerdown' || e.target.id === 'finger') { if (on) e.preventDefault(); polyRun(on) } });
document.addEventListener('pointerdown', () => { if (view === 'host' && !snd && !DEMO) loud(); });   // щоб виклик було чути
document.addEventListener('contextmenu', e => { if (e.target.id === 'finger') e.preventDefault() });

/* картка закривається рухом униз */
let sw = null;
document.addEventListener('pointerdown', e => { const s = e.target.closest?.('.sheet'); if (s && (e.target.closest('.sh') || s.querySelector('.sb').scrollTop <= 0)) sw = { s, y: e.clientY, d: 0, id: e.pointerId } });
document.addEventListener('touchmove', e => { if (!sw) return; const d = e.touches[0].clientY - sw.y; if (d <= 0 && !sw.d) { sw = null; return } sw.d = Math.max(0, d); if (sw.d > 6) { if (e.cancelable) e.preventDefault(); sw.s.style.transform = `translateY(${sw.d}px)` } }, { passive: false });
for (const n of ['touchend', 'touchcancel']) document.addEventListener(n, () => { if (!sw) return; const { s, d } = sw; sw = null; if (d > 90) { ui.sheet = null; draw() } else s.style.transform = '' });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.sheet) { ui.sheet = null; draw() } });

/* нитка тягнеться пальцем від шпильки */
let pull = null;
document.addEventListener('pointerdown', e => { const c = e.target.closest?.('.pin') && e.target.closest('.bc'); if (!c) return; e.preventDefault(); const q = e.target.getBoundingClientRect(), v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.setAttribute('class', 'pull'); v.innerHTML = '<path/>'; pull = { k: c.dataset.v, x: q.left + q.width / 2, y: q.top + q.height / 2, id: e.pointerId, v, far: 0 }; document.body.append(v) });
document.addEventListener('pointermove', e => { if (!pull || e.pointerId !== pull.id) return; const { x, y, v } = pull; if (Math.hypot(e.clientX - x, e.clientY - y) > 12) pull.far = 1; v.firstChild.setAttribute('d', `M${x} ${y} Q ${(x + e.clientX) / 2} ${(y + e.clientY) / 2 + 24}, ${e.clientX} ${e.clientY}`); const o = document.elementFromPoint(e.clientX, e.clientY)?.closest('.bp'); for (const b of app.querySelectorAll('.bp')) b.classList.toggle('aim', b === o) });
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, e => { if (!pull || e.pointerId !== pull.id) return; const p = pull; pull = null; p.v.remove(); for (const b of app.querySelectorAll('.aim')) b.classList.remove('aim'); if (!p.far) return; const stop = c => { c.stopPropagation(); c.preventDefault() }; document.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', stop, true), 80);
  const o = n === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY)?.closest('.bp'); if (o) { if (links(me.team).some(([d, q]) => d === p.k && q === o.dataset.v)) return toast('Ця нитка вже є.'); try { navigator.vibrate?.(30) } catch {} act(`ln:${p.k}:${o.dataset.v}:${Date.now()}`, 1).then(draw) } });

/* збільшення картини: двома пальцями, кнопками або коліщатком */
function setZoom(w, z, x, y) { const k = w.dataset.z, o = ui.zm[k], n = Math.max(1, Math.min(12, z)), s = w.firstElementChild; if (n === o) return; const X = (w.scrollLeft + x) * n / o - x, Y = (w.scrollTop + y) * n / o - y; ui.zm[k] = n; s.style.width = n * 100 + '%'; w.scrollLeft = X; w.scrollTop = Y }
let pinch = null, pinched = 0;
const two = (e, w) => { const [a, b] = e.touches, q = w.getBoundingClientRect(); return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2 - q.left, y: (a.clientY + b.clientY) / 2 - q.top } };
// клаптики рахунку: тягнути – поміняти місцями, торкнутися – повернути
const tslot = (d, e) => { const q = d.box.getBoundingClientRect(), x = Math.floor((d.cx + e.clientX - d.x - q.left) / q.width * 4), y = Math.floor((d.cy + e.clientY - d.y - q.top) / q.height * 5); return x < 0 || y < 0 || x > 3 || y > 4 ? -1 : y * 4 + x };
const tmark = p => { for (const b of document.querySelectorAll('.ts.tg')) b.classList.remove('tg'); if (p >= 0 && ui.tr) { const { o } = torn(me.team, ui.tr.k); if (o[p] !== ui.tr.m) document.querySelector(`.ts[data-m="${o[p]}"]`)?.classList.add('tg') } };
document.addEventListener('pointerdown', e => {
  const box = e.target.closest?.('.tn'); if (!box || (ui.tr && !e.isPrimary)) return; const k = box.dataset.k, T = torn(me.team, k), q = box.getBoundingClientRect(); if (T.ok) return; e.preventDefault();
  // беремо клаптик за місцем під пальцем, навіть якщо попередній ще летить
  const X = Math.max(0, Math.min(3, Math.floor((e.clientX - q.left) / q.width * 4))), Y = Math.max(0, Math.min(4, Math.floor((e.clientY - q.top) / q.height * 5))), m = T.o[Y * 4 + X], b = box.querySelector(`.ts[data-m="${m}"]`); if (ui.tr) { ui.tr.b.classList.remove('dr'); ui.tr.b.style.transform = 'none' } try { box.setPointerCapture(e.pointerId) } catch {}
  ui.tr = { k, b, box, m, id: e.pointerId, x: e.clientX, y: e.clientY, cx: q.left + q.width * (X + .5) / 4, cy: q.top + q.height * (Y + .5) / 5, dx: 0, dy: 0, p: -1 }; b.classList.add('dr'); b.style.transform = 'translate(0px,0px) scale(1.1)';
});
document.addEventListener('pointermove', e => {
  const d = ui.tr; if (!d || e.pointerId !== d.id) return; d.dx = Math.round(e.clientX - d.x); d.dy = Math.round(e.clientY - d.y); if (Math.hypot(d.dx, d.dy) > 12) d.mv = 1;
  if (d.mv) { d.b.style.transform = `translate(${d.dx}px,${d.dy}px) scale(1.1)`; const p = tslot(d, e); if (p !== d.p) { d.p = p; tmark(p) } }
});
function tdrop(e) {
  const d = ui.tr; if (!d || e.pointerId !== d.id) return; const p = d.mv ? tslot(d, e) : -1; tmark(-1); ui.tr = null; d.b.classList.remove('dr'); d.b.style.transform = 'none'; html = ''; try { navigator.vibrate?.(8) } catch {}
  if (!d.mv && e.type === 'pointerup') tornMove(d.k, [d.m]); else if (p >= 0 && torn(me.team, d.k).o[p] !== d.m) tornMove(d.k, [d.m, p]); else draw();
}
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(n, tdrop);
document.addEventListener('touchmove', e => { if (e.cancelable && e.target.closest?.('.tbl')) e.preventDefault() }, { passive: false });   // стіл із клаптиками стоїть нерухомо
document.addEventListener('touchstart', e => { const w = e.touches.length === 2 && e.target.closest?.('.zspan'); if (w) { const p = two(e, w); pinch = { w, d: p.d, z: ui.zm[w.dataset.z], x: p.x, y: p.y }; e.preventDefault() } }, { passive: false });
document.addEventListener('touchmove', e => { if (!pinch || e.touches.length !== 2) return; e.preventDefault(); const p = two(e, pinch.w); pinch.w.scrollLeft -= p.x - pinch.x; pinch.w.scrollTop -= p.y - pinch.y; pinch.x = p.x; pinch.y = p.y; setZoom(pinch.w, pinch.z * p.d / pinch.d, p.x, p.y) }, { passive: false });
for (const n of ['touchend', 'touchcancel']) document.addEventListener(n, e => { if (pinch && e.touches.length < 2) { pinch = null; pinched = Date.now() } });
document.addEventListener('click', e => { if (Date.now() - pinched < 400 && e.target.closest?.('.zspan')) { e.stopPropagation(); e.preventDefault() } }, true);
document.addEventListener('wheel', e => { const w = e.ctrlKey && e.target.closest?.('.zspan'); if (w) { e.preventDefault(); const q = w.getBoundingClientRect(); setZoom(w, ui.zm[w.dataset.z] * Math.exp(-e.deltaY / 200), e.clientX - q.left, e.clientY - q.top) } }, { passive: false });

/* ---------- запуск ---------- */
function route() {
  const h = location.hash.slice(1), hk = h.match(/^h-(\d{4})-([0-9a-f]{32})$/), k = h.match(/^k-(\d{4})$/), saved = LS.get('host');
  if (hk) { LS.set('host', { code: hk[1], key: hk[2] }); hostKey = hk[2]; view = 'host'; setCode(hk[1]); try { history.replaceState(null, '', '#host') } catch {} }
  else if (h === 'host' || h === 'screen') { view = h; if (saved) { hostKey = saved.key; setCode(saved.code) } }
  else if (DEMO) { view = 'host' } else { view = 'phone'; const c = k ? k[1] : LS.get('code'); if (c) join(c) }
  draw();
}
if (DEMO) LS.set('host', null);
const restored = DEMO && backDemo();
addEventListener('hashchange', route); addEventListener('storage', e => { if (e.key === 'ne-host' && view === 'screen' && !DEMO) route() });
restored ? draw() : route(); setInterval(tick, 250); setInterval(sync, DEMO ? 1000 : 1500); document.addEventListener('visibilitychange', () => document.hidden || sync());
let wl; const wake = async () => { try { if (view !== 'phone' && !document.hidden) wl = await navigator.wakeLock?.request('screen') } catch {} }; document.addEventListener('visibilitychange', wake); wake();
