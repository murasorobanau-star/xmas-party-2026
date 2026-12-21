'use strict';
(function () {
  const { store, live, snow, esc, $, safeUrl, qrSVG } = App;
  snow(40);
  let pub = null;
  try { pub = JSON.parse(store.get('screenPub') || 'null'); } catch {}
  let local = null; // キーボードで選んだ画面（管理画面から指示が来たら解除）
  let autoIdx = 0;
  let shown = '';
  const ROTATE = ['checkin', 'welcome', 'stats', 'program', 'sponsors'];
  let arrivals = [];
  let seenNums = null; // 新しく出た名前を光らせるため

  function mode() {
    if (local) return local;
    if (!pub) return 'welcome';
    if (pub.screen.auto) return ROTATE[autoIdx % ROTATE.length];
    return pub.screen.mode;
  }

  function render(force) {
    if (!pub) return;
    const m = mode();
    const key = m + '|' + (m === 'stats' ? '' : JSON.stringify([pub.program, pub.sponsors, pub.screen.message, pub.bingoScreenUrl, pub.eventName, pub.joinUrl]));
    if (m === 'stats' && shown.startsWith('stats') && !force) return updateStats();
    if (m === 'checkin' && shown.startsWith('checkin|') && key === shown && !force) return updateArrivals();
    if (key === shown && !force) return;
    shown = key;
    const strip = false; // 受付案内の下のスポンサーの帯は出さない（スポンサーは「スポンサー」の画面で映す）
    $('#foot').textContent = m === 'bingo' || m === 'checkin' || m === 'program' || strip ? '' : `${pub.venue}  ·  ${pub.date.split('-').reverse().join('.')}`;
    $('#spstrip').classList.toggle('hidden', !strip);
    if (strip) {
      $('#spstrip').innerHTML = '<span class="lbl">Sponsored by</span>' + pub.sponsors.slice(0, 8).map((s) => `<div class="s">${s.logo ? `<img src="${esc(s.logo)}" alt="${esc(s.name)}">` : esc(s.name)}</div>`).join('');
    }
    const st = $('#stage');
    const title = esc(pub.eventName.replace(/\s*2026\s*$/, ''));
    const rule = '<div class="rule"><span>✦</span></div>';
    if (m === 'checkin') {
      const url = joinUrl();
      st.innerHTML = `<section><div class="ck${strip ? ' withsp' : ''}">
        <div class="qrside">
          <div class="kick">Scan to join<span class="jk">参加はこちら</span></div>
          <div class="qrw" style="margin-top:2.5vh">${qrSVG(url)}</div>
          <div class="url">${esc(url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</div>
          <ol class="steps">
            <li><b>1</b>Scan the QR code<small>QRコードを読み取る</small></li>
            <li><b>2</b>Enter your name and tap “Join”<small>お名前を入れて「登録する」</small></li>
          </ol>
        </div>
        <div class="listside regside">
          <div class="kick">Registered<span class="jk">登録済み</span></div>
          <div class="regnum"><b id="ckCnt">0</b></div>
          <div class="regsub">guests have joined<small>登録したお客さまの人数</small></div>
        </div>
      </div></section>`;
      seenNums = null;
      updateArrivals();
    } else if (m === 'welcome') {
      const pick = ['koala', 'kangaroo', 'quokka', 'wombat', 'platypus', 'cockatoo', 'fairy-penguin'];
      const names = Object.fromEntries((window.Characters ? Characters.ANIMALS : []).map((a) => [a.id, a.en]));
      st.innerHTML = `<section><div class="kick">Merry Christmas<span class="jk">メリークリスマス</span></div>
        <h1 class="ttl goldtext">${title}<small>2026</small></h1>${rule}
        <div class="animals">${pick.map((id) => `<div class="m"><img src="/img/animals/${id}.jpg" alt="" onerror="this.outerHTML='<span>${esc(names[id] || id)}</span>'"></div>`).join('')}</div>
        <p class="sub">Find the 10 guests who share your character<small>同じキャラクターの仲間10人を探してください</small></p></section>`;
    } else if (m === 'stats') {
      st.innerHTML = `<section><div class="kick">Live</div><h2 class="h">Tonight So Far<small>いまの状況</small></h2>
        <div class="big2">
          <div class="panel"><div class="lbl">Guests joined<small>登録したお客さま</small></div><div class="num goldtext" id="sIn"></div><div class="pbar"><i id="bIn"></i></div></div>
          <div class="panel"><div class="lbl">Groups complete<small>完成したグループ</small></div><div class="num goldtext" id="sForm"></div><div class="pbar"><i id="bForm"></i></div><div class="sub" id="sTeams"></div></div>
        </div></section>`;
      updateStats();
    } else if (m === 'program') {
      const pl = pub.program || [];
      st.innerHTML = `<section class="agsec"><div class="kick">${esc(pub.venue || '')} · Tonight’s Agenda</div><h1 class="ttl goldtext agttl">Tonight<small>プログラム</small></h1>
        <ol class="agx">${pl.map((p, i) => { const a = agendaItem(p); return `<li class="${i === pl.length - 1 ? 'finale' : ''}">
          <div class="t">${esc(a.time)}</div>
          <div class="b"><div class="tt">${esc(a.enTitle || a.jaTitle)}${a.jaTitle && a.jaTitle !== a.enTitle ? `<small>${esc(a.jaTitle)}</small>` : ''}</div>
            ${a.items.length ? `<div class="it">${a.items.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div></li>`; }).join('')}</ol>
        <ul class="prog" style="display:none">${pl.map((p) => `<li><span class="tm">${esc(p.time)}</span><span>${esc(p.en || p.ja)}</span></li>`).join('') || '<li>Coming soon</li>'}</ul></section>`;
    } else if (m === 'sponsors') {
      const sp = pub.sponsors || [];
      const vids = (pub.sponsorVideos || []).filter((v) => v && v.name);
      const thumb = (u) => { const m = String(u).match(/(?:file\/d\/|id=)([\w-]{10,})/); return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w480` : ''; };
      const cards = sp.length
        ? sp.map((s) => `<div class="s">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : ''}<b>${esc(s.name)}</b></div>`).join('')
        : vids.map((v) => `<div class="s v">${thumb(v.url) ? `<img src="${esc(thumb(v.url))}" alt="" referrerpolicy="no-referrer">` : ''}<b>${esc(v.name)}</b></div>`).join('');
      st.innerHTML = `<section><div class="kick">With Gratitude</div><h2 class="h">Our Sponsors<small>ご協賛いただいた皆さま</small></h2>
        <div class="spg${sp.length ? '' : ' many'}">${cards || '<p class="sub">Coming soon</p>'}</div></section>`;
    } else if (m === 'bingo') {
      const u = safeUrl(pub.bingoScreenUrl);
      st.innerHTML = u
        ? `<iframe class="bingo" src="${esc(u)}" allow="autoplay; fullscreen" title="Bingo"></iframe>`
        : `<section><div class="kick">Christmas Games</div><h1 class="ttl goldtext">Games</h1>${rule}<p class="sub">Starting soon<small>まもなく開始いたします</small></p></section>`;
    } else if (m === 'message') {
      st.innerHTML = `<section><div class="msgtxt">${esc(pub.screen.message || '')}</div></section>`;
    }
    fitStage();
  }

  // 中身が画面に入りきらないとき（長いお知らせ・多いプログラムやスポンサー・横長の画面）は、全体を縮めて収める
  function fitStage() {
    const sec = $('#stage') && $('#stage').firstElementChild;
    if (!sec || sec.tagName !== 'SECTION') return;
    sec.style.scale = '';
    const st = getComputedStyle($('#stage'));
    const availH = innerHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom);
    const availW = $('#stage').clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
    const k = Math.min(1, availH / sec.scrollHeight, availW / sec.scrollWidth);
    if (k < 0.999) { sec.style.transformOrigin = 'center center'; sec.style.scale = String(k); }
  }
  addEventListener('resize', () => fitStage());

  // プログラムの1行を「時間（6 – 7 PM）・見出し・中身」に分ける（例：'Mingle — Meet new friends · Find Your Tribe'）
  function agendaItem(p) {
    const hm = [...String(p.time || '').matchAll(/(\d{1,2}):(\d{2})/g)].map((m) => [+m[1], +m[2]]);
    const f = ([h, mi]) => `${h % 12 || 12}${mi ? ':' + String(mi).padStart(2, '0') : ''}`;
    const ap = (h) => (h >= 12 ? 'PM' : 'AM');
    let time = p.time || '';
    if (hm.length >= 2) time = ap(hm[0][0]) === ap(hm[1][0]) ? `${f(hm[0])} – ${f(hm[1])} ${ap(hm[1][0])}` : `${f(hm[0])} ${ap(hm[0][0])} – ${f(hm[1])} ${ap(hm[1][0])}`;
    else if (hm.length === 1) time = `${f(hm[0])} ${ap(hm[0][0])}`;
    const en = String(p.en || '');
    const ja = String(p.ja || '');
    const [enTitle, enRest] = en.includes(' — ') ? en.split(' — ') : [en, ''];
    const [jaTitle, jaRest] = ja.includes('：') ? ja.split('：') : [ja, ''];
    return { time, enTitle: enTitle.trim(), items: enRest ? enRest.split(/\s*·\s*/).filter(Boolean) : [], jaTitle: jaTitle.trim(), jaRest: (jaRest || '').trim() };
  }

  function joinUrl() {
    const u = pub.joinUrl ? safeUrl(pub.joinUrl) : '';
    return u || location.origin + '/';
  }

  // 受付なしの流れ：スクリーンには「何人登録したか」だけを出す
  function updateArrivals() {
    const cnt = document.getElementById('ckCnt');
    if (cnt && pub && pub.stats) cnt.textContent = pub.stats.loggedIn;
    const box = document.getElementById('ckNames');
    if (!box) return;
    const prev = seenNums;
    seenNums = new Set(arrivals.map((a) => a.number));
    $('#ckCnt').textContent = arrivals.length;
    box.innerHTML = arrivals.length
      ? arrivals.map((a) => `<div class="nm${prev && !prev.has(a.number) ? ' new' : ''}"><span>${esc(a.name)}</span><b>#${esc(a.number)}</b></div>`).join('')
      : '';
    if (!arrivals.length) box.innerHTML = '<div class="empty" style="grid-column:1/-1">受付が済むと、ここにお名前とID番号が表示されます<br><i style="font-family:var(--serif-en)">Your name and ID will appear here after check-in</i></div>';
    const sc = $('#ckScroll');
    const vp = $('#ckView');
    const over = sc.scrollHeight - vp.clientHeight;
    sc.classList.toggle('moving', over > 4);
    if (over > 4) {
      sc.style.setProperty('--dist', -over + 'px');
      sc.style.animationDuration = Math.max(12, over / 25) + 's';
      sc.style.animationDirection = 'alternate';
    } else sc.style.removeProperty('--dist');
  }

  function updateStats() {
    const s = pub.stats;
    const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
    set('sIn', `${s.loggedIn}`); // 受付なしの流れ：登録した人数
    set('sForm', `${s.formedPct}<small>%</small>`);
    set('sTeams', `${s.formedTeams} / ${s.teams} groups complete<small>グループ完成</small>`);
    const bi = document.getElementById('bIn');
    if (bi) bi.style.width = (s.teams ? Math.min(100, (s.loggedIn / (s.teams * 10)) * 100) : 0) + '%';
    const bf = document.getElementById('bForm');
    if (bf) bf.style.width = s.formedPct + '%';
  }

  live({ role: 'screen' }, {
    arrivals: (list) => { arrivals = Array.isArray(list) ? list : []; if (mode() === 'checkin') updateArrivals(); },
    public: (p) => {
      const before = pub && JSON.stringify(pub.screen);
      pub = p;
      store.set('screenPub', JSON.stringify(p));
      if (before !== JSON.stringify(p.screen)) local = null; // 管理画面から指示が来たらそちらを優先
      render();
    },
  }, (ok) => { document.title = (ok ? '' : '⚠ ') + 'Screen | Christmas Party 2026'; });

  setInterval(() => { if (pub && pub.screen.auto && !local) { autoIdx++; render(); } }, 15000);

  const KEYS = { 1: 'welcome', 2: 'stats', 3: 'program', 4: 'sponsors', 5: 'bingo', 6: 'message', 7: 'checkin' };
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
