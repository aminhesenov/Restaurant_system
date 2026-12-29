// Admin və ofisiant üçün ortaq mətbəx məntiqi
function getKitchenOrders() { return JSON.parse(localStorage.getItem('rest_kitchen_orders')) || []; }
function saveKitchenOrders(list) { localStorage.setItem('rest_kitchen_orders', JSON.stringify(list)); }
function kitchenStatus(tableName) {
    const list = getKitchenOrders().filter(k => k.tableName === tableName);
    if (!list.length) return null;
    return list.some(k => k.status === 'pending') ? 'pending' : 'ready';
}
// Yalnız hələ göndərilməmiş miqdarı aşbaza göndərir
function sendTicket(table, waiter, note) {
    const items = table.orders.filter(o => o.quantity > (o.sent || 0))
        .map(o => ({ productId: o.productId, name: o.name, quantity: o.quantity - (o.sent || 0) }));
    if (!items.length) return false;
    const list = getKitchenOrders();
    list.push({ id: Date.now(), tableName: table.number, waiter: waiter || '', note: note || '',
        time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        status: 'pending', alerted: false, items });
    saveKitchenOrders(list);
    table.orders.forEach(o => o.sent = o.quantity);
    return true;
}
// Göndərilmiş yemək ləğv ediləndə gözləyən sifarişdən çıxır
function cancelFromKitchen(tableName, productId, count) {
    const list = getKitchenOrders();
    for (let i = list.length - 1; i >= 0 && count > 0; i--) {
        const k = list[i];
        if (k.tableName !== tableName || k.status !== 'pending') continue;
        const item = k.items.find(x => x.productId === productId);
        if (!item) continue;
        const n = Math.min(count, item.quantity);
        item.quantity -= n; count -= n;
        k.items = k.items.filter(x => x.quantity > 0);
    }
    saveKitchenOrders(list.filter(k => k.items.length));
}

function waitersOf(table) { return [...new Set(table.orders.flatMap(o => o.waiters || []))].join(', '); }
function escapeHtml(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
