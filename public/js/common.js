'use strict';
// 全画面で共通: API呼び出し、リアルタイム接続（自動で再接続）、雪、QR、文字のエスケープ
(function () {
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  async function api(path, { method = 'GET', body, headers = {}, raw = false, timeout = 12000 } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    const h = { ...headers };
    let b = body;
    if (body !== undefined && !(body instanceof Blob) && typeof body !== 'string') {
      h['Content-Type'] = 'application/json';
      b = JSON.stringify(body);
    }
    try {
      const r = await fetch(path, { method, body: b, headers: h, signal: ctrl.signal, cache: 'no-store' });
      if (raw) return r;
      let data = {};
      try { data = await r.json(); } catch {}
      if (!r.ok) { const e = new Error(data.error || 'http_' + r.status); e.status = r.status; e.data = data; throw e; }
      return data;
    } catch (e) {
      if (e.name === 'AbortError') { const x = new Error('timeout'); x.status = 0; throw x; }
      if (e.status === undefined) e.status = 0;
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  // SSE。画面ロックやWi-Fiの切り替えで切れても、戻ってきたら自動でつなぎ直す
  function live(params, handlers, onNet) {
    let es = null;
    let retry = null;
    let alive = false;
    const qs = new URLSearchParams(params).toString();
    function open() {
      clearTimeout(retry);
      if (es) es.close();
      es = new EventSource('/api/events' + (qs ? '?' + qs : ''));
      es.onopen = () => { alive = true; onNet && onNet(true); };
      es.onerror = () => {
        alive = false;
        onNet && onNet(false);
        if (es.readyState === EventSource.CLOSED) retry = setTimeout(open, 3000);
      };
      for (const [ev, fn] of Object.entries(handlers)) {
        es.addEventListener(ev, (m) => { try { fn(JSON.parse(m.data)); } catch (e) { console.error(e); } });
      }
    }
    open();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !alive) open(); });
    window.addEventListener('online', open);
    window.addEventListener('pageshow', (e) => { if (e.persisted) open(); });
    return { reconnect: open, get alive() { return alive; } };
  }

  function netBar(ok, text) {
    let el = document.getElementById('netbar');
    if (!el) {
      el = document.createElement('div');
      el.id = 'netbar';
      el.className = 'netbar hidden';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.toggle('hidden', ok);
  }

  // 金の粒がゆっくり舞う背景
  function snow(n = 22) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div');
    box.className = 'dust';
    box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      const size = 1.5 + Math.random() * 2.5;
      s.style.left = Math.random() * 100 + 'vw';
      s.style.width = s.style.height = size + 'px';
      s.style.animationDuration = 14 + Math.random() * 16 + 's';
      s.style.animationDelay = -Math.random() * 30 + 's';
      box.appendChild(s);
    }
    document.body.prepend(box);
  }

  // 細い線のアイコン（小物とタブ用）
  const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    hat: P('<path d="M4 18.5h16v2.5H4z"/><path d="M5.5 18.5C6.5 11 10 7 15 7c2.3 0 3.6 1.6 3.1 4.4"/><circle cx="18" cy="13.5" r="1.8"/>'),
    antler: P('<path d="M12 21v-9"/><path d="M12 12c-3-1-5-3.6-5.4-8"/><path d="M7.2 6.5 4.3 4.6"/><path d="M8.6 9.2 5 9.6"/><path d="M12 12c3-1 5-3.6 5.4-8"/><path d="m16.8 6.5 2.9-1.9"/><path d="m15.4 9.2 3.6.4"/>'),
    tree: P('<path d="M12 2.5 16.5 9h-2.8l3.8 5.5h-3.2L17.5 20h-11l3.2-5.5H6.5L10.3 9H7.5z"/><path d="M11 20h2v2h-2z"/>'),
    snowman: P('<circle cx="12" cy="7" r="3.2"/><circle cx="12" cy="16" r="5"/><path d="M10.8 6.5h0M13.2 6.5h0M12 14.5h0M12 17h0"/><path d="M7 13 4.5 11M17 13l2.5-2"/>'),
    bell: P('<path d="M6.5 16.5c1-1 1-3 1-6.2a4.5 4.5 0 0 1 9 0c0 3.2 0 5.2 1 6.2z"/><path d="M4.5 16.5h15"/><path d="M10 19a2 2 0 0 0 4 0"/><path d="M12 3.5v2.3"/>'),
    gift: P('<rect x="3.5" y="10" width="17" height="11"/><rect x="2.5" y="7" width="19" height="3"/><path d="M12 7v14"/><path d="M12 7c-1.5-3.6-5.5-3.8-5.5-1.4C6.5 6.8 8.3 7 12 7zM12 7c1.5-3.6 5.5-3.8 5.5-1.4 0 1.2-1.8 1.4-5.5 1.4z"/>'),
    star: P('<path d="m12 2.8 2.6 6 6.4.5-4.9 4.2 1.5 6.3L12 16.4l-5.6 3.4 1.5-6.3L3 9.3l6.4-.5z"/>'),
    gingerbread: P('<circle cx="12" cy="5.5" r="2.8"/><path d="M9 9h6l3.8 3.3-1.6 1.8-2.2-1.6v3.2l2 5-2 1-3-3.8-3 3.8-2-1 2-5v-3.2l-2.2 1.6-1.6-1.8z"/>'),
    candle: P('<rect x="9" y="10.5" width="6" height="10.5" rx=".5"/><path d="M12 3c2.2 2 2.2 4 0 5.4C9.8 7 9.8 5 12 3z"/><path d="M12 8.4v2.1"/><path d="M6.5 21h11"/>'),
    stocking: P('<path d="M9 3h7v9.5l-1 .8c0 4.3-3 7.7-7.5 7.7-3 0-4.2-3.1-2-5.2L9 12.3z"/><path d="M9 6.2h7"/>'),
    home: P('<circle cx="12" cy="8" r="4"/><path d="M4.5 21c1.2-4.2 4.2-6.3 7.5-6.3s6.3 2.1 7.5 6.3"/>'),
    program: P('<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4.5"/>'),
    sponsors: P('<path d="M12 3.5 14 8l5 .6-3.7 3.4 1 5L12 14.6 7.7 17l1-5L5 8.6 10 8z"/><path d="M8 21h8"/>'),
    games: P('<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.5" cy="11.3" r=".9"/><circle cx="17.8" cy="13.7" r=".9"/>'),
    bingo: P('<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/><circle cx="12" cy="12" r="1.3"/>'),
  };
  const icon = (k) => ICONS[k] || '';

  function charHTML(ch, lang = 'ja') {
    if (!ch) return '';
    const name = lang === 'en' ? ch.en : ch.ja;
    const sub = lang === 'en' ? ch.ja : ch.en;
    return `<div class="char">
      <div class="medal" style="--c:${esc(ch.color)}">
        <img src="/img/animals/${esc(ch.animalId)}.jpg" alt="" onerror="var p=this.parentNode;this.remove();p.querySelector('.ph').hidden=false">
        <div class="ph" hidden>${esc(ch.animalEn)}</div>
        <span class="badge" title="${esc(ch.itemEn)}">${icon(ch.itemId)}</span>
      </div>
      <div class="nm">${esc(name)}</div>
      <div class="en">${esc(sub)}</div>
    </div>`;
  }

  function qrSVG(text, cell = 6) {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // 外部URLだけをリンクにする（javascript: などは無効）
  function safeUrl(u) {
    try {
      const x = new URL(u, location.href);
      return ['http:', 'https:'].includes(x.protocol) ? x.href : '';
    } catch { return ''; }
  }

  window.App = { store, api, live, netBar, snow, qrSVG, esc, $, $$, charHTML, safeUrl, icon };
})();
