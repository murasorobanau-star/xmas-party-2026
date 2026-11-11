'use strict';
(function () {
  const { store, api, live, netBar, snow, esc, $, $$, charHTML, safeUrl, icon } = App;
  $$('#tabs button').forEach((b) => b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon)));
  snow();

  const T = {
    ja: {
      welcomeTitle: 'ようこそ！',
      welcomeBody: '受付でチケットのQRコードを見せてください。スタッフのスマホに出るQRを読み取ると、あなた専用のページが開きます。',
      relogin: 'もう受付は済んでいますか？',
      reloginBody: 'スマホを変えた、ページが消えてしまった場合は、Eventbriteの注文番号とメールアドレスで入り直せます。',
      orderNo: '注文番号（Order #）',
      email: 'メールアドレス',
      loginBtn: '入る',
      yourChar: 'あなたのキャラクター',
      myNumber: 'マイ番号',
      program: 'プログラム',
      sponsors: 'スポンサー',
      sponsorsThanks: 'ご協賛ありがとうございます！',
      bingoBody: 'ビンゴは専用のページで遊びます。ボタンを押して参加してください。',
      bingoOpen: 'ビンゴに参加する',
      bingoSoon: 'ビンゴのページは準備中です。始まる前にお知らせします。',
      tHome: 'マイページ', tProgram: 'プログラム', tSponsors: 'スポンサー', tBingo: 'ビンゴ',
      hello: (n) => `${n} 様　Merry Christmas`,
      waitingTitle: 'パートナーを待っています',
      waitingBody: 'あなたのパートナーはまだ受付していません。到着したら、ここに表示されます。そのまま待っていてください。',
      searchTitle: 'お相手を探しましょう',
      searchBody: '会場で、あなたと同じキャラクターの画面を持っている人を探してください。見つけたら、その人の「マイ番号」を入力します。',
      searchBody3: 'あなたのチームは3人です。2人とも見つけて、それぞれの番号を入力してください。',
      partnerNum: 'パートナーのマイ番号',
      check: '確認',
      formedTitle: 'チーム結成おめでとうございます',
      formedBody: (names) => `${names} さんとチームになりました。パーティーを楽しんでください！`,
      partialBody: (names) => `${names} さんと確認できました。残りのメンバーも探しましょう！`,
      eWrong: '番号が違います。相手のマイ番号をもう一度確認してください。',
      eSelf: 'それはあなたの番号です。パートナーの番号を入力してください。',
      eNotArrived: 'あなたのパートナーはまだ到着していません。',
      eLocked: (s) => `間違いが続いたので、${s}秒後にもう一度試してください。`,
      eNet: '通信できませんでした。少し待ってからもう一度試してください。',
      eNotFound: '注文番号とメールアドレスが一致しません。',
      eNotChecked: 'まだ受付が済んでいません。受付でチケットのQRを見せてください。',
      eTooMany: 'しばらく待ってから試してください。',
      choose: 'どなたですか？',
      offline: '⚠ 通信が途切れています。最後に受け取った内容を表示しています',
      noProgram: 'プログラムは近日公開します。',
      noSponsors: 'スポンサー情報は近日公開します。',
      teamOf: (n) => `${n}人チーム`,
    },
    en: {
      welcomeTitle: 'Welcome!',
      welcomeBody: 'Show your ticket QR code at reception. Scan the QR code on the staff member’s phone to open your personal page.',
      relogin: 'Already checked in?',
      reloginBody: 'If you changed phones or lost the page, sign in again with your Eventbrite order number and email.',
      orderNo: 'Order #',
      email: 'Email',
      loginBtn: 'Enter',
      yourChar: 'Your character',
      myNumber: 'My number',
      program: 'Program',
      sponsors: 'Sponsors',
      sponsorsThanks: 'Thank you to our sponsors!',
      bingoBody: 'Bingo is played on its own page. Tap the button to join.',
      bingoOpen: 'Join Bingo',
      bingoSoon: 'The bingo page is coming soon. We will let you know before it starts.',
      tHome: 'My page', tProgram: 'Program', tSponsors: 'Sponsors', tBingo: 'Bingo',
      hello: (n) => `Merry Christmas, ${n}`,
      waitingTitle: 'Waiting for your partner',
      waitingBody: 'Your partner has not checked in yet. They will show up here when they arrive. Please hold on.',
      searchTitle: 'Find your match',
      searchBody: 'Look around the venue for someone with the same character on their screen. When you find them, enter their “My number”.',
      searchBody3: 'Your team has 3 members. Find both of them and enter each of their numbers.',
      partnerNum: 'Partner’s number',
      check: 'Check',
      formedTitle: 'Your team is complete',
      formedBody: (names) => `You are now a team with ${names}. Enjoy the party!`,
      partialBody: (names) => `Matched with ${names}. Now find the rest of your team!`,
      eWrong: 'That number doesn’t match. Please check your partner’s number again.',
      eSelf: 'That is your own number. Please enter your partner’s number.',
      eNotArrived: 'Your partner hasn’t arrived yet.',
      eLocked: (s) => `Too many tries. Please wait ${s} seconds.`,
      eNet: 'Connection problem. Please try again in a moment.',
      eNotFound: 'Order number and email do not match.',
      eNotChecked: 'You haven’t checked in yet. Please show your ticket QR at reception.',
      eTooMany: 'Please wait a moment and try again.',
      choose: 'Who are you?',
      offline: '⚠ Offline. Showing the last information received',
      noProgram: 'The program will be announced soon.',
      noSponsors: 'Sponsor information coming soon.',
      teamOf: (n) => `Team of ${n}`,
    },
  };
  let lang = store.get('lang') || ((navigator.language || '').startsWith('ja') ? 'ja' : 'en');
  if (!T[lang]) lang = 'ja';
  const t = (k, ...a) => { const v = T[lang][k]; return typeof v === 'function' ? v(...a) : v; };

  // ?t= で来たらトークンを保存し、URLからは消す（スクショ等で漏れないように）
  const u = new URL(location.href);
  if (u.searchParams.get('t')) {
    store.set('token', u.searchParams.get('t'));
    u.searchParams.delete('t');
    history.replaceState(null, '', u.pathname + u.search);
  }
  let token = store.get('token');
  let me = safeParse(store.get('me'));
  let pub = safeParse(store.get('pub'));
  let tab = store.get('tab') || 'home';
  let msg = null; // チーム欄のメッセージ

  function safeParse(s) { try { return s ? JSON.parse(s) : null; } catch { return null; } }

  function applyLang() {
    document.documentElement.lang = lang;
    $$('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
    $('#langBtn').textContent = lang === 'ja' ? 'English' : '日本語';
    render();
  }
  $('#langBtn').onclick = () => { lang = lang === 'ja' ? 'en' : 'ja'; store.set('lang', lang); applyLang(); };

  // ---------- 表示 ----------
  function render() {
    const logged = !!token;
    $('#welcome').classList.toggle('hidden', logged);
    $('#app').classList.toggle('hidden', !logged);
    $('#tabs').classList.toggle('hidden', !logged);
    if (pub) {
      $('#evName').textContent = pub.eventName.replace(/\s*2026\s*$/, '');
      $('#evSub').textContent = `${pub.venue.replace(/, ?QLD$/, '')} · ${pub.date.split('-').reverse().join('.')}`;
    }
    if (!logged) return;
    $$('[data-tab]').forEach((el) => el.classList.toggle('hidden', el.dataset.tab !== tab));
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === tab));
    renderMe();
    renderPub();
  }

  function renderMe() {
    if (!me) return;
    $('#hello').textContent = t('hello', me.firstName || '');
    $('#myChar').innerHTML = charHTML(me.character, lang);
    $('#myNum').innerHTML = `<small>My Number · <b>${esc(t('myNumber'))}</b></small>${esc(me.number)}`;
    const tm = me.team;
    const box = $('#teamCard');
    if (!tm) { box.innerHTML = ''; return; }
    const names = tm.partners.map((p) => `${p.firstName} (#${p.number})`).join(' / ');
    const m = msg ? `<div class="msg ${msg.cls}">${esc(msg.text)}</div>` : '';
    const form = `<form class="partner-form" id="pForm">
        <input id="pNum" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="000" aria-label="${esc(t('partnerNum'))}" autocomplete="off">
        <button class="btn green">${esc(t('check'))}</button>
      </form>`;
    if (tm.status === 'formed') {
      box.innerHTML = `<div class="formed"><div class="seal">${icon('star')}</div><p class="kicker">Team Complete</p><h2>${esc(t('formedTitle'))}</h2><p>${esc(t('formedBody', names))}</p></div>`;
    } else if (tm.status === 'waiting') {
      box.innerHTML = `<p class="kicker">Your Partner</p><h2>${esc(t('waitingTitle'))}</h2><p class="center"><span class="status waiting">Waiting</span></p><p>${esc(t('waitingBody'))}</p>`;
    } else {
      const body = tm.size >= 3 ? t('searchBody3') : t('searchBody');
      box.innerHTML = `<p class="kicker">Find Your Match</p><h2>${esc(t('searchTitle'))}</h2>
        ${tm.size >= 3 ? `<p class="center"><span class="status partial">${esc(t('teamOf', tm.size))}</span></p>` : ''}
        <p>${esc(body)}</p>
        ${tm.status === 'partial' && names ? `<div class="msg ok">${esc(t('partialBody', names))}</div>` : ''}
        <label for="pNum">${esc(t('partnerNum'))}</label>${form}${m}`;
      $('#pForm').onsubmit = submitPartner;
    }
  }

  function renderPub() {
    if (!pub) return;
    const pl = pub.program || [];
    $('#progList').innerHTML = pl.length
      ? pl.map((p) => `<li><span class="prog-time">${esc(p.time)}</span> ${esc(lang === 'en' ? p.en || p.ja : p.ja || p.en)}</li>`).join('')
      : `<li class="muted">${esc(t('noProgram'))}</li>`;
    const sp = pub.sponsors || [];
    $('#spList').innerHTML = sp.length
      ? sp.map((s) => {
          const href = safeUrl(s.url);
          const inner = `${s.logo ? `<img src="${esc(s.logo)}" alt="" loading="lazy">` : `<span class="ph">${esc((s.name || '?').slice(0, 1))}</span>`}<b>${esc(s.name)}</b>`;
          return href ? `<a class="sponsor" href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="sponsor">${inner}</div>`;
        }).join('')
      : `<p class="muted">${esc(t('noSponsors'))}</p>`;
    const b = safeUrl(pub.bingoUrl);
    $('#bingoBox').innerHTML = b
      ? `<a class="btn block bigbtn" href="${esc(b)}" target="_blank" rel="noopener">${icon('bingo')}${esc(t('bingoOpen'))}</a>`
      : `<div class="msg warn">${esc(t('bingoSoon'))}</div>`;
  }

  $$('#tabs button').forEach((b) => (b.onclick = () => { tab = b.dataset.go; store.set('tab', tab); render(); window.scrollTo(0, 0); }));

  // ---------- 操作 ----------
  async function submitPartner(e) {
    e.preventDefault();
    const v = $('#pNum').value.trim();
    if (!v) return;
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('/api/me/confirm', { method: 'POST', headers: { 'X-Token': token }, body: { number: v } });
      msg = null;
      setMe(r.me);
    } catch (err) {
      const map = { wrong: 'eWrong', self: 'eSelf', partner_not_arrived: 'eNotArrived' };
      if (err.status === 401) return logout();
      if (err.data && err.data.error === 'locked') msg = { cls: 'err', text: t('eLocked', err.data.retryInSec) };
      else msg = { cls: 'err', text: t(map[err.data && err.data.error] || 'eNet') };
      renderMe();
    }
  }

  function setMe(m) {
    if (!m) return logout();
    me = m;
    store.set('me', JSON.stringify(m));
    renderMe();
  }

  function logout() {
    store.del('token');
    store.del('me');
    token = null;
    me = null;
    render();
  }

  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const box = $('#loginMsg');
    box.innerHTML = '';
    try {
      const r = await api('/api/login', { method: 'POST', body: { orderNo: $('#lOrder').value, email: $('#lEmail').value } });
      if (r.choose) {
        box.innerHTML = `<p><b>${esc(t('choose'))}</b></p>` + r.choose.map((c, i) => `<button class="btn ghost block" style="margin:4px 0" data-i="${i}">${esc(c.firstName)} ${esc(c.lastName)}</button>`).join('');
        box.querySelectorAll('button').forEach((b) => (b.onclick = () => login(r.choose[b.dataset.i].token)));
      } else login(r.token);
    } catch (err) {
      const map = { not_found: 'eNotFound', not_checked_in: 'eNotChecked', too_many: 'eTooMany' };
      box.innerHTML = `<div class="msg err">${esc(t(map[err.data && err.data.error] || 'eNet'))}</div>`;
    }
  };
  function login(tk) {
    store.set('token', tk);
    location.reload(); // 自分宛ての通知を受け取れるよう、つなぎ直す
  }

  // ---------- 通信 ----------
  let conn = null;
  async function refreshMe() {
    if (!token) return;
    try { setMe(await api('/api/me', { headers: { 'X-Token': token } })); }
    catch (e) { if (e.status === 401) logout(); }
  }
  function start() {
    render();
    refreshMe();
    if (conn) return;
    conn = live(token ? { t: token } : {}, {
      public: (p) => { pub = p; store.set('pub', JSON.stringify(p)); render(); },
      me: (m) => { if (token) setMe(m); },
    }, (ok) => netBar(ok, t('offline')));
  }
  // 通信が切れていても30秒ごとに取りにいく（SSEが使えない回線向け）
  setInterval(() => { if (document.visibilityState === 'visible' && conn && !conn.alive) refreshMe(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshMe(); });

  applyLang();
  start();
})();
