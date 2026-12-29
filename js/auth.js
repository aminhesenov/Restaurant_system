// Admin girişi (yalnız bu brauzer üçün sadə qoruma)
(function () {
    if (sessionStorage.getItem('rest_admin_ok')) return;
    const saved = JSON.parse(localStorage.getItem('rest_admin'));
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#1e272e;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px';
    box.innerHTML = `<h2>${saved ? 'Administrator girişi' : 'İstifadəçi adı və PIN təyin edin'}</h2>
        <input id="authUser" placeholder="İstifadəçi adı" style="padding:10px;width:240px">
        <input id="authPin" type="password" inputmode="numeric" placeholder="PIN (4-8 rəqəm)" style="padding:10px;width:240px">
        <button id="authBtn" style="padding:10px;width:240px">${saved ? 'Daxil ol' : 'Yadda saxla'}</button>
        <div id="authErr" style="color:#ff7675"></div><a href="index.html" style="color:#fff">Ana səhifə</a>`;
    document.body.appendChild(box);
    const $ = id => document.getElementById(id);
    async function hash(text) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
    }
    async function submit() {
        const user = $('authUser').value.trim(), pin = $('authPin').value;
        if (!user || !/^\d{4,8}$/.test(pin)) { $('authErr').textContent = 'Ad və 4-8 rəqəmli PIN yazın.'; return; }
        const h = await hash(user + ':' + pin);
        if (saved && saved.hash !== h) { $('authErr').textContent = 'Ad və ya PIN səhvdir.'; return; }
        if (!saved) localStorage.setItem('rest_admin', JSON.stringify({ hash: h }));
        sessionStorage.setItem('rest_admin_ok', '1');
        box.remove();
    }
    $('authBtn').onclick = submit;
    $('authPin').onkeydown = e => { if (e.key === 'Enter') submit(); };
})();
function logoutAdmin() { sessionStorage.removeItem('rest_admin_ok'); location.reload(); }
