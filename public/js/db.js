// Makes the app's existing localStorage calls save to the server database instead.
// Load this FIRST in <head> on every page that uses srss_* data.
(function () {
    // srss_session/theme stay per-browser; srss_users (old logins list) is replaced by the server's users table
    const SKIP = ['srss_session', 'srss_theme', 'srss_users'];
    const synced = (k) => typeof k === 'string' && k.indexOf('srss_') === 0 && SKIP.indexOf(k) === -1;

    const origSet = Storage.prototype.setItem;
    const origGet = Storage.prototype.getItem;
    const origRemove = Storage.prototype.removeItem;
    const fetchedAt = {};

    function request(method, url, body) {
        const x = new XMLHttpRequest();
        x.open(method, url, false);                          // synchronous so the old code keeps working
        x.setRequestHeader('Content-Type', 'application/json');
        try { x.send(body ? JSON.stringify(body) : null); } catch (e) { return null; }
        if (x.status < 200 || x.status >= 300) return null;
        try { return JSON.parse(x.responseText); } catch (e) { return {}; }
    }

    // First load: make the server the source of truth
    const all = request('GET', '/api/data');
    if (all) {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (synced(k) && !(k in all)) origRemove.call(localStorage, k);
        }
        Object.keys(all).forEach((k) => { origSet.call(localStorage, k, all[k]); fetchedAt[k] = Date.now(); });
    }

    // Reads: refresh from the server if the cached copy is more than 1s old
    Storage.prototype.getItem = function (k) {
        if (this === localStorage && synced(k) && Date.now() - (fetchedAt[k] || 0) > 1000) {
            const r = request('GET', '/api/data/' + encodeURIComponent(k));
            if (r) {
                if (r.value === null) origRemove.call(this, k); else origSet.call(this, k, r.value);
                fetchedAt[k] = Date.now();
            }
        }
        return origGet.call(this, k);
    };

    // Writes: save locally and to the server
    Storage.prototype.setItem = function (k, v) {
        origSet.call(this, k, v);
        if (this === localStorage && synced(k)) {
            const r = request('PUT', '/api/data/' + encodeURIComponent(k), { value: String(v) });
            if (r) fetchedAt[k] = Date.now();
            else console.error('Could not save "' + k + '" to the server.');
        }
    };

    Storage.prototype.removeItem = function (k) {
        origRemove.call(this, k);
        if (this === localStorage && synced(k)) { request('DELETE', '/api/data/' + encodeURIComponent(k)); delete fetchedAt[k]; }
    };
})();
