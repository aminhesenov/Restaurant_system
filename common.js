const CATS = { qazan: 'Qazan yeməkləri', manqal: 'Manqal', doner: 'Dönər', salat: 'Salatlar', sorba: 'Şorbalar', meyve: 'Fast food', ickiler: 'İçkilər' };
const $ = id => document.getElementById(id);
const load = (k, d = []) => JSON.parse(localStorage.getItem('rest_' + k)) || d;
const save = (k, v) => localStorage.setItem('rest_' + k, JSON.stringify(v));
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const sum = list => list.reduce((s, o) => s + o.price * o.quantity, 0);
const fullName = p => p.first + ' ' + p.last;
const low = s => s.trim().toLocaleLowerCase('az');
const staff = role => load('staff').filter(p => p.role === role);
const waitersOf = t => [...new Set(t.orders.flatMap(o => o.waiters || []))].join(', ');
if (!localStorage.getItem('rest_products')) save('products', [['Yarpaq Dolması', 8.5, 'qazan'], ['Lülə Kabab', 10, 'manqal'], ['Ət Döner', 5, 'doner'], ['Mərci Şorbası', 4.5, 'sorba'], ['Çoban Salatı', 5, 'salat'], ['Coca-Cola', 2.5, 'ickiler']].map((p, i) => ({ id: i + 1, name: p[0], price: p[1], category: p[2] })));
if (!localStorage.getItem('rest_tables')) save('tables', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({ id: i, number: 'Masa ' + i, orders: [] })));
// Giriş edən işçi (hər tab üçün ayrı). Silinibsə, null qaytarır.
const me = role => staff(role).find(p => p.id === Number(sessionStorage.getItem('rest_' + role)));
function loginStaff(role) {
  const p = staff(role).find(p => low(p.first) === low($('first').value) && low(p.last) === low($('last').value));
  if (!p) return alert('Bu ad və soyad sistemdə yoxdur. Administratora müraciət edin.');
  sessionStorage.setItem('rest_' + role, p.id); render();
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
  Object.entries(groups).forEach(([cat, items], i) => list.push({ id: Date.now() + i, tableName: table.number, cat, items, waiter, note, status: 'pending' }));
  save('kitchen_orders', list);
}
function status(table) {
  const k = load('kitchen_orders').filter(x => x.tableName === table.number);
  return k.some(x => x.status === 'pending') ? '⏳ Hazırlanır' : k.length ? '✔️ Hazırdır' : table.orders.length ? '📝 Göndərilməyib' : 'Boş';
}
async function hash(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
}
window.addEventListener('storage', () => render());
