'use strict';
(function () {
  const { store, live, snow, esc, $, safeUrl } = App;
  snow(40);
  let pub = null;
  try { pub = JSON.parse(store.get('screenPub') || 'null'); } catch {}
  let local = null; // キーボードで選んだ画面（管理画面から指示が来たら解除）
  let autoIdx = 0;
  let shown = '';
  const ROTATE = ['welcome', 'stats', 'program', 'sponsors'];

  function mode() {
    if (local) return local;
    if (!pub) return 'welcome';
    if (pub.screen.auto) return ROTATE[autoIdx % ROTATE.length];
    return pub.screen.mode;
  }

  function render(force) {
    if (!pub) return;
    const m = mode();
    const key = m + '|' + (m === 'stats' ? '' : JSON.stringify([pub.program, pub.sponsors, pub.screen.message, pub.bingoScreenUrl, pub.eventName]));
    if (m === 'stats' && shown.startsWith('stats') && !force) return updateStats();
    if (key === shown && !force) return;
    shown = key;
    $('#foot').textContent = m === 'bingo' ? '' : `${pub.venue}  ·  ${pub.date.split('-').reverse().join('.')}`;
    const st = $('#stage');
    const title = esc(pub.eventName.replace(/\s*2026\s*$/, ''));
    const rule = '<div class="rule"><span>✦</span></div>';
    if (m === 'welcome') {
      const pick = ['koala', 'kangaroo', 'quokka', 'wombat', 'platypus', 'cockatoo', 'fairy-penguin'];
      const names = Object.fromEntries((window.Characters ? Characters.ANIMALS : []).map((a) => [a.id, a.en]));
      st.innerHTML = `<section><div class="kick">Merry Christmas · メリークリスマス</div>
        <h1 class="ttl goldtext">${title}<small>2026</small></h1>${rule}
        <div class="animals">${pick.map((id) => `<div class="m"><img src="/img/animals/${id}.jpg" alt="" onerror="this.outerHTML='<span>${esc(names[id] || id)}</span>'"></div>`).join('')}</div>
        <p class="sub">同じキャラクターの方を探してください ／ <i style="font-family:var(--serif-en)">Find your matching companion</i></p></section>`;
    } else if (m === 'stats') {
      st.innerHTML = `<section><div class="kick">Live Status</div><h2 class="h">いまの状況</h2>
        <div class="big2">
          <div class="panel"><div class="lbl"><small>Checked in</small>受付</div><div class="num goldtext" id="sIn"></div><div class="pbar"><i id="bIn"></i></div></div>
          <div class="panel"><div class="lbl"><small>Teams matched</small>チーム結成</div><div class="num goldtext" id="sForm"></div><div class="pbar"><i id="bForm"></i></div><div class="sub" id="sTeams"></div></div>
        </div></section>`;
      updateStats();
    } else if (m === 'program') {
      const pl = pub.program || [];
      st.innerHTML = `<section><div class="kick">Programme</div><h2 class="h">プログラム</h2>
        <ul class="prog">${pl.map((p) => `<li><span class="tm">${esc(p.time)}</span><span>${esc(p.ja)}<span class="en">${esc(p.en)}</span></span></li>`).join('') || '<li>Coming soon</li>'}</ul></section>`;
    } else if (m === 'sponsors') {
      const sp = pub.sponsors || [];
      st.innerHTML = `<section><div class="kick">With Gratitude</div><h2 class="h">ご協賛いただいた皆さま</h2>
        <div class="spg">${sp.map((s) => `<div class="s">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : ''}<b>${esc(s.name)}</b></div>`).join('') || '<p class="sub">Coming soon</p>'}</div></section>`;
    } else if (m === 'bingo') {
      const u = safeUrl(pub.bingoScreenUrl);
      st.innerHTML = u
        ? `<iframe class="bingo" src="${esc(u)}" allow="autoplay; fullscreen" title="Bingo"></iframe>`
        : `<section><div class="kick">Christmas Bingo</div><h1 class="ttl goldtext">Bingo</h1>${rule}<p class="sub">まもなく開始いたします ／ Starting soon</p></section>`;
    } else if (m === 'message') {
      st.innerHTML = `<section><div class="msgtxt">${esc(pub.screen.message || '')}</div></section>`;
    }
  }

  function updateStats() {
    const s = pub.stats;
    const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
    set('sIn', `${s.checkedIn}<small> / ${s.total}</small>`);
    set('sForm', `${s.formedPct}<small>%</small>`);
    set('sTeams', `${s.formedTeams} チーム結成 / teams matched`);
    const bi = document.getElementById('bIn');
    if (bi) bi.style.width = (s.total ? (s.checkedIn / s.total) * 100 : 0) + '%';
    const bf = document.getElementById('bForm');
    if (bf) bf.style.width = s.formedPct + '%';
  }

  live({}, {
    public: (p) => {
      const before = pub && JSON.stringify(pub.screen);
      pub = p;
      store.set('screenPub', JSON.stringify(p));
      if (before !== JSON.stringify(p.screen)) local = null; // 管理画面から指示が来たらそちらを優先
      render();
    },
  }, (ok) => { document.title = (ok ? '' : '⚠ ') + 'Screen | Christmas Party 2026'; });

  setInterval(() => { if (pub && pub.screen.auto && !local) { autoIdx++; render(); } }, 15000);

  const KEYS = { 1: 'welcome', 2: 'stats', 3: 'program', 4: 'sponsors', 5: 'bingo', 6: 'message' };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'f' || e.key === 'F') {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
    } else if (KEYS[e.key]) { local = KEYS[e.key]; render(true); }
    else if (e.key === '0') { local = null; render(true); }
    else if (e.key === 'h' || e.key === 'H') $('#help').classList.toggle('hidden');
  });
  let mt = null;
  document.addEventListener('mousemove', () => { document.body.classList.add('cursor'); clearTimeout(mt); mt = setTimeout(() => document.body.classList.remove('cursor'), 2500); });
  render(true);
})();
