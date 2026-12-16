// Detecta en Shodan los paginadores del tipo "67 de 196" con botones "<" y ">" y añade
// un campo "Ir a página" que salta automáticamente.
(() => {
  const LABEL_RE = /^\s*(\d+)\s*(?:de|of|\/)\s*(\d+)\s*$/i;
  const RANGE_RE = /(\d+)\s*[-–]\s*(\d+)\s*(?:de|of)\s*(\d+)/i;
  const MODE_KEY = 'sp-modo-directo';

  const visible = (el) => !!(el && el.getClientRects().length);

  // Elemento "hoja" (sin hijos elemento) cuyo texto es "N de M".
  function findLabels() {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!LABEL_RE.test(n.nodeValue)) continue;
      const el = n.parentElement;
      if (!el || el.closest('.sp-box') || !visible(el)) continue;
      if (!LABEL_RE.test(el.textContent)) continue;
      out.push(el);
    }
    return out;
  }

  const isClickable = (el) =>
    el.matches('button, a, [role="button"], input[type="button"], input[type="submit"]') ||
    /^\s*[<>‹›«»←→]\s*$/.test(el.textContent || '') ||
    getComputedStyle(el).cursor === 'pointer';

  // Busca el botón anterior/siguiente alrededor de la etiqueta.
  function findButtons(label) {
    let scope = label.parentElement;
    for (let i = 0; scope && i < 4; i++, scope = scope.parentElement) {
      const cands = [...scope.querySelectorAll('*')].filter(
        (el) => !el.closest('.sp-box') && !el.contains(label) && !label.contains(el) &&
                visible(el) && isClickable(el) &&
                // quedarnos con el clicable más externo
                !(el.parentElement && el.parentElement !== scope && isClickable(el.parentElement) && !el.parentElement.contains(label))
      );
      const before = cands.filter((el) => label.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
      const after = cands.filter((el) => label.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (before.length && after.length) {
        return { prev: before[before.length - 1], next: after[0], scope };
      }
    }
    return null;
  }

  function pageSize(scope) {
    for (let s = scope, i = 0; s && i < 5; s = s.parentElement, i++) {
      const m = RANGE_RE.exec(s.textContent || '');
      if (m) return Number(m[2]) - Number(m[1]) + 1;
    }
    return 0;
  }

  function readPager() {
    for (const label of findLabels()) {
      const b = findButtons(label);
      if (!b) continue;
      const m = LABEL_RE.exec(label.textContent);
      return { label, cur: Number(m[1]), total: Number(m[2]), ...b, size: pageSize(b.scope) };
    }
    return null;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isDisabled = (el) => el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('disabled');

  async function waitChange(before, timeout = 20000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      await sleep(40);
      const p = readPager();
      if (p && p.cur !== before) return p;
    }
    return null;
  }

  // --- modo directo: arma el interceptor (espera confirmación) ---
  // Devuelve una promesa con el resultado de la reescritura (o null).
  async function armDirect(expected, target, size) {
    const waitMsg = (type, ms) => new Promise((resolve) => {
      const onMsg = (e) => {
        if (!e.data || e.data.__sp !== type) return;
        window.removeEventListener('message', onMsg);
        resolve(e.data);
      };
      window.addEventListener('message', onMsg);
      setTimeout(() => { window.removeEventListener('message', onMsg); resolve(null); }, ms);
    });
    const ack = waitMsg('armed', 1000);
    window.postMessage({ __sp: 'arm', payload: { expected, target, size } }, '*');
    if (!(await ack)) return null;
    return { result: waitMsg('result', 6000) }; // envuelto para no esperar aquí
  }

  let running = false, cancel = false;

  async function jump(target, ui) {
    let p = readPager();
    if (!p) return ui.msg('No encuentro el paginador de Shodan');
    target = Math.max(1, Math.min(p.total, target));
    if (target === p.cur) return ui.msg('Ya estás ahí');
    running = true; cancel = false; ui.busy(true);

    try {
      if (ui.direct()) {
        const forward = target > p.cur;
        const expected = p.cur + (forward ? 1 : -1);
        const res = await armDirect(expected, target, p.size);
        (forward ? p.next : p.prev).click();
        const r = res && (await res.result);
        const after = await waitChange(p.cur);
        if (r && r.ok) {
          console.info('[Salto de páginas Shodan] Petición reescrita:', r.detail);
          const shown = after ? after.cur : '?';
          return ui.msg(shown === target ? `✓ Página ${target}` : `Datos de pág. ${target} (contador: ${shown})`);
        }
        ui.msg('Shodan no admite el salto directo, uso clics…');
        p = after || readPager();
        if (!p) return ui.msg('Se ha perdido el paginador de Shodan');
      }

      while (p.cur !== target && !cancel) {
        const btn = target > p.cur ? p.next : p.prev;
        if (isDisabled(btn)) break;
        const before = p.cur;
        btn.click();
        const np = await waitChange(before);
        if (!np) { ui.msg(`Shodan no responde en pág. ${before}`); return; }
        p = np;
        ui.msg(`${p.cur} → ${target}`);
      }
      ui.msg(cancel ? `Parado en ${p.cur}` : `✓ Página ${p.cur}`);
    } finally {
      running = false; ui.busy(false);
    }
  }

  function buildUI(pager) {
    const box = document.createElement('span');
    box.className = 'sp-box';
    box.innerHTML = `
      <input type="number" min="1" placeholder="Pág." title="Ir a página">
      <button type="button" class="sp-go">Ir</button>
      <label title="Reescribe la petición para saltar de una vez. Si Shodan no lo admite, vuelve a los clics automáticos.">
        <input type="checkbox" class="sp-direct">Directo</label>
      <span class="sp-msg"></span>`;
    const input = box.querySelector('input[type=number]');
    const go = box.querySelector('.sp-go');
    const chk = box.querySelector('.sp-direct');
    const msgEl = box.querySelector('.sp-msg');
    chk.checked = localStorage.getItem(MODE_KEY) === '1';
    chk.addEventListener('change', () => localStorage.setItem(MODE_KEY, chk.checked ? '1' : '0'));

    const ui = {
      msg: (t) => (msgEl.textContent = t),
      busy: (b) => (go.textContent = b ? 'Parar' : 'Ir'),
      direct: () => chk.checked,
    };
    const run = () => {
      if (running) { cancel = true; return; }
      const t = parseInt(input.value, 10);
      if (t > 0) jump(t, ui);
    };
    go.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); run(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); run(); } });
    // Evitar que Shodan capture los eventos de nuestro cuadro
    ['click', 'mousedown', 'keyup', 'keypress', 'submit'].forEach((ev) =>
      box.addEventListener(ev, (e) => e.stopPropagation()));
    return box;
  }

  let box = null;
  function ensureUI() {
    if (box && document.contains(box)) return;
    const p = readPager();
    if (!p) return;
    box = box || buildUI(p);
    p.prev.parentNode.insertBefore(box, p.prev);
  }

  let scheduled = false;
  const obs = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; ensureUI(); }, 300);
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  ensureUI();
})();
