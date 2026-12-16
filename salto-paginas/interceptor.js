// Se ejecuta en el contexto de la propia página de Shodan (world: MAIN).
// Modo "salto directo": cuando content.js lo arma, la siguiente petición de
// paginación que haga Shodan (al pulsar ">" una vez) se reescribe para pedir
// directamente la página destino en lugar de la siguiente.
(() => {
  if (window.__spInterceptor) return;
  window.__spInterceptor = true;

  let armed = null; // { expected, target, size, until }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.__sp !== 'arm') return;
    armed = { ...e.data.payload, until: Date.now() + 8000 };
    window.postMessage({ __sp: 'armed' }, '*');
  });

  const report = (ok, detail) =>
    window.postMessage({ __sp: 'result', ok, detail }, '*');

  const PAGE_RE = /^(page|pagina|página|pagenumber|pageindex|pagenum|pageno|currentpage|p|pg|npage)$/i;
  const OFFSET_RE = /^(offset|start|skip|from|first|desde|inicio|startindex|startrow|firstresult|iDisplayStart)$/i;

  // Devuelve el nuevo valor para un parámetro o undefined si no aplica.
  function rewriteValue(name, value) {
    const { expected, target, size } = armed;
    const n = Number(value);
    if (value === '' || value === null || !Number.isFinite(n)) return undefined;
    const key = String(name).split(/[.\[\]]/).filter(Boolean).pop() || '';
    if (PAGE_RE.test(key)) {
      if (n === expected) return target;          // paginación base 1
      if (n === expected - 1) return target - 1;  // paginación base 0
    }
    if (OFFSET_RE.test(key) && size) {
      if (n === (expected - 1) * size) return (target - 1) * size; // offset
    }
    return undefined;
  }

  function rewriteParams(params) {
    let changed = [];
    for (const [k, v] of [...params.entries()]) {
      const nv = rewriteValue(k, v);
      if (nv !== undefined) { params.set(k, String(nv)); changed.push(`${k}: ${v} → ${nv}`); }
    }
    return changed;
  }

  function rewriteJson(obj, changed, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 6) return;
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v))) {
        const nv = rewriteValue(k, v);
        if (nv !== undefined) {
          obj[k] = typeof v === 'number' ? nv : String(nv);
          changed.push(`${k}: ${v} → ${nv}`);
        }
      } else if (typeof v === 'object') rewriteJson(v, changed, depth + 1);
    }
  }

  // Intenta reescribir url + body. Devuelve { url, body } o null si nada cambió.
  function tryRewrite(url, body) {
    if (!armed) return null;
    if (Date.now() > armed.until) { armed = null; return null; }
    const changed = [];
    let newUrl = url, newBody = body;

    try {
      const u = new URL(url, location.href);
      const c = rewriteParams(u.searchParams);
      if (c.length) { newUrl = u.toString(); changed.push(...c); }
    } catch (_) {}

    if (typeof body === 'string' && body) {
      const t = body.trim();
      if (t.startsWith('{') || t.startsWith('[')) {
        try {
          const j = JSON.parse(t); const c = [];
          rewriteJson(j, c);
          if (c.length) { newBody = JSON.stringify(j); changed.push(...c); }
        } catch (_) {}
      } else if (t.includes('=')) {
        const p = new URLSearchParams(t);
        const c = rewriteParams(p);
        if (c.length) { newBody = p.toString(); changed.push(...c); }
      }
    } else if (body instanceof URLSearchParams) {
      const c = rewriteParams(body);
      if (c.length) changed.push(...c);
    } else if (body instanceof FormData) {
      for (const [k, v] of [...body.entries()]) {
        if (typeof v !== 'string') continue;
        const nv = rewriteValue(k, v);
        if (nv !== undefined) { body.set(k, String(nv)); changed.push(`${k}: ${v} → ${nv}`); }
      }
    }

    if (!changed.length) return null;
    armed = null;
    report(true, changed.join(', '));
    return { url: newUrl, body: newBody };
  }

  // --- fetch ---
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    try {
      if (armed) {
        const isReq = input instanceof Request;
        const url = isReq ? input.url : String(input);
        const body = init && 'body' in init ? init.body : undefined;
        const r = tryRewrite(url, body);
        if (r) {
          if (isReq) input = new Request(r.url, input);
          else input = r.url;
          if (init && 'body' in init) init = { ...init, body: r.body };
        }
      }
    } catch (_) {}
    return origFetch.call(this, input, init);
  };

  // --- XMLHttpRequest ---
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__sp = { method, url: String(url), rest, headers: [] };
    return origOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
    if (this.__sp) this.__sp.headers.push([k, v]);
    return origSetHeader.call(this, k, v);
  };
  XMLHttpRequest.prototype.send = function (body) {
    try {
      if (armed && this.__sp) {
        const r = tryRewrite(this.__sp.url, body);
        if (r) {
          if (r.url !== this.__sp.url) {
            // Reabrir con la nueva URL y volver a poner las cabeceras.
            origOpen.call(this, this.__sp.method, r.url, ...this.__sp.rest);
            for (const [k, v] of this.__sp.headers) origSetHeader.call(this, k, v);
          }
          body = r.body;
        }
      }
    } catch (_) {}
    return origSend.call(this, body);
  };
})();
