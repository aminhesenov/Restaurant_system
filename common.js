const CATS = { qazan: 'Qazan yeməkləri', manqal: 'Manqal', doner: 'Dönər', salat: 'Salatlar', sorba: 'Şorbalar', meyve: 'Fast food', ickiler: 'İçkilər' };
const $ = id => document.getElementById(id);
const load = (k, d = []) => JSON.parse(localStorage.getItem('rest_' + k)) || d;
// Cihazlar arasında sinxronizasiya: Firebase Realtime Database ünvanını dırnaqların içinə yazın
const DB_URL = '';
const SHARED = ['products', 'tables', 'sales_archive', 'kitchen_orders', 'staff'];
const put = (k, v) => localStorage.setItem('rest_' + k, JSON.stringify(v));
let version = 0, flushing = false, timer;
function queue(k, patch) { put('outbox', [...load('outbox'), { uid: Date.now() + '-' + Math.random(), k, patch }]); version++; }
// Yalnız dəyişən qeydlər göndərilir ki, cihazlar bir-birinin işini silməsin
function save(k, v) {
  if (DB_URL && SHARED.includes(k)) {
    const old = new Map(load(k).map(x => [x.id, JSON.stringify(x)])), patch = {};
    v.forEach(x => { const s = JSON.stringify(x); if (old.get(x.id) !== s) patch['r' + x.id] = s; old.delete(x.id); });
    old.forEach((_, id) => patch['r' + id] = null);
    if (Object.keys(patch).length) queue(k, patch);
  }
  put(k, v);
  flush();
}
function offline(on) {
  let box = document.getElementById('offline');
  if (!on) return box && box.remove();
  if (box) return;
  box = document.createElement('div');
  box.className = 'toast'; box.id = 'offline'; box.style.background = '#dc2626';
  box.textContent = 'Baza ilə əlaqə yoxdur. İnterneti yoxlayın.';
  document.body.appendChild(box);
}
async function request(path, options) {
  const res = await fetch(DB_URL.replace(/\/$/, '') + path, options);
  if (!res.ok) throw new Error(res.status);
  return res.json();
}
async function flush() {
  if (!DB_URL || flushing) return;
  flushing = true;
  try {
    let e;
    while ((e = load('outbox')[0])) {
      await request('/rest/' + e.k + '.json', { method: 'PATCH', body: JSON.stringify(e.patch) });
      put('outbox', load('outbox').filter(x => x.uid !== e.uid));
    }
  } catch (err) { offline(true); } finally { flushing = false; }
}
async function pull() {
  await flush();
  if (load('outbox').length) return;
  const start = version;
  let data;
  try { data = await request('/rest.json'); offline(false); } catch (err) { return offline(true); }
  if (start !== version || load('outbox').length) return;
  if (!data) {
    // Boş baza yalnız admin cihazındakı mövcud məlumatla doldurulur
    if (location.pathname.endsWith('admin.html')) {
      SHARED.forEach(k => { const list = load(k); if (list.length) queue(k, Object.fromEntries(list.map(x => ['r' + x.id, JSON.stringify(x)]))); });
      flush();
    }
    return;
  }
  let changed = false;
  SHARED.forEach(k => {
    const list = Object.values(data[k] || {}).map(x => JSON.parse(x)).sort((a, b) => a.id - b.id);
    if (JSON.stringify(list) !== JSON.stringify(load(k))) { put(k, list); changed = true; }
  });
  if (changed) render();
}
function sync() { clearTimeout(timer); timer = setTimeout(pull, 200); }
if (DB_URL) setTimeout(() => {
  if (window.EventSource) {
    const source = new EventSource(DB_URL.replace(/\/$/, '') + '/rest.json');
    source.addEventListener('put', sync); source.addEventListener('patch', sync);
  }
  setInterval(pull, 10000); pull();
});
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const sum = list => list.reduce((s, o) => s + o.price * o.quantity, 0);
const fullName = p => p.first + ' ' + p.last;
const low = s => s.trim().toLocaleLowerCase('az');
const staff = role => load('staff').filter(p => p.role === role);
const waitersOf = t => [...new Set(t.orders.flatMap(o => o.waiters || []))].join(', ');
if (!localStorage.getItem('rest_products')) put('products', [['Yarpaq Dolması', 8.5, 'qazan'], ['Lülə Kabab', 10, 'manqal'], ['Ət Döner', 5, 'doner'], ['Mərci Şorbası', 4.5, 'sorba'], ['Çoban Salatı', 5, 'salat'], ['Coca-Cola', 2.5, 'ickiler']].map((p, i) => ({ id: i + 1, name: p[0], price: p[1], category: p[2] })));
if (!localStorage.getItem('rest_tables')) put('tables', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({ id: i, number: 'Masa ' + i, orders: [] })));
// Giriş edən işçi (hər tab üçün ayrı). Silinibsə, null qaytarır.
const me = role => staff(role).find(p => p.id === Number(sessionStorage.getItem('rest_' + role)));
function loginStaff(role) {
  const p = staff(role).find(p => low(p.first) === low($('first').value) && low(p.last) === low($('last').value));
  if (!p) return alert('Bu ad və soyad sistemdə yoxdur. Administratora müraciət edin.');
  sessionStorage.setItem('rest_' + role, p.id);
  if ($('remember')) save('remember_' + role, [...load('remember_' + role).filter(id => id !== p.id), ...($('remember').checked ? [p.id] : [])]);
  render();
}
function logout(role) { sessionStorage.removeItem('rest_' + role); render(); }
// Yeni yeməklər kateqoriyaya görə ayrı sifarişlərə bölünür
function sendTicket(table, waiter, note) {
  const products = load('products'), groups = {};
  table.orders.forEach(o => {
    const n = o.quantity - (o.sent || 0);
    if (n <= 0) return;
    const cat = o.category || (products.find(p => p.id === o.productId) || {}).category;
    (groups[cat] = groups[cat] || []).push({ name: o.name, quantity: n });
    o.sent = o.quantity;
  });
  const list = load('kitchen_orders');
  Object.entries(groups).forEach(([cat, items], i) => {
    // Aşpaz hələ bitirməyibsə, yeni yemək eyni qutuya əlavə olunur
    const old = list.find(k => k.status === 'pending' && k.tableName === table.number && k.cat === cat);
    if (!old) return list.push({ id: Date.now() * 1000 + Math.floor(Math.random() * 1000), time: Date.now(), tableName: table.number, cat, items, waiter, note, status: 'pending' });
    items.forEach(n => { const same = old.items.find(x => x.name === n.name); same ? same.quantity += n.quantity : old.items.push(n); });
    old.waiter = [...new Set([...old.waiter.split(', '), waiter])].join(', ');
    old.note = [old.note, note].filter(Boolean).join('; ');
  });
  save('kitchen_orders', list);
}
function status(table) {
  if (!table.orders.length) return 'Boş';
  const k = load('kitchen_orders').filter(x => x.tableName === table.number);
  const ready = k.filter(x => x.status !== 'pending').length;
  if (k.length > ready) return ready ? `⏳ ${ready}/${k.length} hazır` : '⏳ Hazırlanır';
  if (table.orders.some(o => o.quantity > (o.sent || 0))) return '📝 Göndərilməyib';
  return !k.length ? 'Boş' : k.every(x => x.status === 'served') ? '🍽️ Təhvil verildi' : '✔️ Hazırdır';
}
async function hash(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
}
// Sifarişi olmayan masadan qalmış köhnə mətbəx qeydlərini sil
if (!DB_URL) put('kitchen_orders', load('kitchen_orders').filter(k => load('tables').some(t => t.number === k.tableName && t.orders.length)));
window.addEventListener('storage', () => render());

const ticketsHtml = (table, canServe) => load('kitchen_orders').filter(k => k.tableName === table.number).map(k => `<div class="row"><span>${k.items.map(i => esc(i.name) + ' x ' + i.quantity).join(', ')}</span>${k.status === 'served' ? `<b>🍽️ Təhvil verildi <small>${esc(k.servedBy)} ${esc(k.servedAt)}</small></b>` : k.status !== 'ready' ? '<b>⏳ Hazırlanır</b>' : canServe ? `<button class="main" onclick="serve(${k.id})">Təhvil verdim</button>` : '<b>✔️ Hazır, verilməyib</b>'}</div>`).join('');
// Aşpaz "Hazırdır" basanda bildiriş və səs
let seen;
function notifyReady(waiter) {
  const ready = load('kitchen_orders').filter(k => k.status === 'ready' && (!waiter || k.waiter.split(', ').includes(waiter)));
  const fresh = seen ? ready.filter(k => !seen.has(k.id)) : [];
  seen = new Set(ready.map(k => k.id));
  if (!fresh.length) return;
  const box = document.createElement('div');
  box.className = 'toast';
  box.textContent = '✔️ Hazırdır: ' + fresh.map(k => k.tableName + ' (' + k.items.map(i => i.name).join(', ') + ')').join('; ');
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 8000);
  try { const a = new AudioContext(), o = a.createOscillator(); o.connect(a.destination); o.frequency.value = 880; o.start(); o.stop(a.currentTime + 0.2); } catch (e) {}
}
// Yadda saxlanan işçilər bir kliklə daxil olur
function quickHtml(role) {
  return staff(role).filter(p => load('remember_' + role).includes(p.id)).map(p => `<button class="main" onclick="quick('${role}', ${p.id})">${esc(fullName(p))}</button><button title="Unut" onclick="forget('${role}', ${p.id})">×</button>`).join('');
}
function quick(role, id) { sessionStorage.setItem('rest_' + role, id); render(); }
function forget(role, id) { save('remember_' + role, load('remember_' + role).filter(x => x !== id)); render(); }
