'use strict';
(function () {
  const { store, api, live, netBar, snow, esc, $, $$, charHTML, safeUrl, icon } = App;
  $$('#tabs button').forEach((b) => b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon)));
  snow();

  const T = {
    ja: {
      welcomeTitle: 'ようこそ！',
      welcomeBody: '上の欄にお名前を入れて登録すると、あなたのキャラクターとID番号が決まります。同じキャラクターの仲間10人を会場で探しましょう！',
      regTitle: 'お名前を入力してください',
      regBody: '入力したお名前は、ゲームの発表などでスクリーンに表示されます。ニックネームでもかまいません。',
      regLabel: 'お名前',
      regPh: '例：山田 太郎',
      regBtn: '登録する',
      eNameReq: 'お名前を入れてください。',
      idTitle: 'ID番号を入力してください',
      idBody: '受付で伝えられた番号（スクリーンの、あなたの名前の横の番号）を入れて「入る」を押してください。',
      idLabel: 'ID番号',
      eIdNotFound: 'そのID番号は見つかりません。スクリーンでご自分の名前と番号をもう一度確かめてください。',
      eIdUsed: 'このID番号はすでにログインに使われています。下の「注文番号とメールアドレス」で入り直すか、受付スタッフに声をかけてください。',
      relogin: 'もう受付は済んでいますか？',
      reloginBody: 'スマホを変えた、ページが消えてしまった場合は、Eventbriteの注文番号とメールアドレスで入り直せます（同行の方は、購入した方の注文番号とメールアドレスで入れます）。',
      orderNo: '注文番号（Order #）',
      email: 'メールアドレス',
      loginBtn: '入る',
      yourChar: 'あなたのキャラクター',
      myNumber: 'ID番号',
      program: 'プログラム',
      sponsors: 'スポンサー',
      sponsorsThanks: 'ご協賛ありがとうございます！',
      gamesTitle: 'ゲーム',
      gamesBody: '遊びたいゲームを選んでください。上から順に行います。',
      gamesOpen: '参加する',
      gamesSoon: 'ゲームは準備中です。始まる前にお知らせします。',
      tHome: 'マイページ', tProgram: 'プログラム', tSponsors: 'スポンサー', tGames: 'GAMES',
      hello: () => 'Merry Christmas',
      myName: (n) => `${n} 様`,
      waitingTitle: 'パートナーを待っています',
      waitingBody: 'あなたのパートナーはまだ受付していません。到着したら、ここに表示されます。そのまま待っていてください。',
      searchTitle: 'お相手を探しましょう',
      searchBody: '会場で、あなたと同じキャラクターの画面を持っている人を探してください。見つけたら、その人の「ID番号」を入力します。',
      searchBody3: 'あなたのチームは3人です。2人とも見つけて、それぞれの番号を入力してください。',
      partnerNum: 'パートナーのID番号',
      check: '確認',
      formedTitle: 'チーム結成おめでとうございます',
      formedBody: (names) => `${names} さんとチームになりました。パーティーを楽しんでください！`,
      partialBody: (names) => `${names} さんと確認できました。残りのメンバーも探しましょう！`,
      eWrong: '番号が違います。相手のID番号をもう一度確認してください。',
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
      spVideos: 'スポンサー動画',
      spPlay: '再生する',
      gTitle: '仲間を集めましょう',
      gBody: (n) => `あなたと同じキャラクターの人が、あなたを含めて${n}人います。会場で同じキャラクターの画面を持っている人を探して、その人の「ID番号」を入力してください。`,
      gProgress: (a, n) => `${a} / ${n} 人 集まりました`,
      gFound: '見つけた仲間',
      gNum: '仲間のID番号',
      gAdded: (n) => `${n} さんを仲間に加えました！`,
      gAlready: (n) => `${n} さんはもう仲間に入っています。`,
      gDoneTitle: 'グループ完成！',
      gDoneBody: (n) => `${n}人の仲間がそろいました。パーティーを楽しんでください！`,
      gMembers: 'グループのメンバー',
      eWrongG: '番号が違うか、別のグループの人です。相手のキャラクターとID番号をもう一度確かめてください。',
      eSelfG: 'それはあなたの番号です。仲間の番号を入力してください。',
      eAlone: 'まだほかの仲間が登録していません。少し待ってから探してください。',
    },
    en: {
      welcomeTitle: 'Welcome!',
      welcomeBody: 'Enter your name above to join. You will get your own character and ID number — then find the 10 guests who share your character!',
      regTitle: 'Enter your name',
      regBody: 'Your name will appear on the big screen, for example when game winners are announced. A nickname is fine.',
      regLabel: 'Your name',
      regPh: 'e.g. Taro',
      regBtn: 'Join',
      eNameReq: 'Please enter your name.',
      idTitle: 'Enter your ID number',
      idBody: 'Enter the number given at reception (shown next to your name on the screen), then tap “Enter”.',
      idLabel: 'ID number',
      eIdNotFound: 'We couldn’t find that ID number. Please check your name and number on the screen again.',
      eIdUsed: 'This ID number has already been used to sign in. Sign in below with your order number and email, or ask a reception staff member.',
      relogin: 'Already checked in?',
      reloginBody: 'If you changed phones or lost the page, sign in again with your Eventbrite order number and email (guests can use the buyer’s order number and email).',
      orderNo: 'Order #',
      email: 'Email',
      loginBtn: 'Enter',
      yourChar: 'Your character',
      myNumber: 'ID number',
      program: 'Program',
      sponsors: 'Sponsors',
      sponsorsThanks: 'Thank you to our sponsors!',
      gamesTitle: 'Games',
      gamesBody: 'Choose a game to play. They run in order from the top.',
      gamesOpen: 'Join',
      gamesSoon: 'Games are coming soon. We will let you know before they start.',
      tHome: 'My page', tProgram: 'Program', tSponsors: 'Sponsors', tGames: 'GAMES',
      hello: () => 'Merry Christmas',
      myName: (n) => n,
      waitingTitle: 'Waiting for your partner',
      waitingBody: 'Your partner has not checked in yet. They will show up here when they arrive. Please hold on.',
      searchTitle: 'Find your match',
      searchBody: 'Look around the venue for someone with the same character on their screen. When you find them, enter their ID number.',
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
      spVideos: 'Sponsor videos',
      spPlay: 'Play',
      gTitle: 'Gather your group',
      gBody: (n) => `There are ${n} people (including you) with the same character as you. Find people showing the same character on their phone and enter their ID number.`,
      gProgress: (a, n) => `${a} / ${n} gathered`,
      gFound: 'Members you found',
      gNum: 'Member’s ID number',
      gAdded: (n) => `${n} joined your group!`,
      gAlready: (n) => `${n} is already in your group.`,
      gDoneTitle: 'Your group is complete!',
      gDoneBody: (n) => `All ${n} members are together. Enjoy the party!`,
      gMembers: 'Your group',
      eWrongG: 'That number doesn’t match, or they are in another group. Check their character and ID number again.',
      eSelfG: 'That is your own number. Please enter a group member’s number.',
      eAlone: 'No other members have joined yet. Please wait a little and try again.',
    },
  };
  let lang = store.get('lang2') || 'en';
  if (!T[lang]) lang = 'en';
  const t = (k, ...a) => { const v = T[lang][k]; return typeof v === 'function' ? v(...a) : v; };
  // 英語表示のときは、下に日本語を小さく添える（HTMLとして返す）
  const tt = (k, ...a) => {
    const v = (L, key) => { const x = T[L][key]; return typeof x === 'function' ? x(...a) : x; };
    const main = v(lang, k);
    if (main == null) return '';
    const ja = lang === 'en' ? v('ja', k) : null;
    return esc(main) + (ja && ja !== main ? `<small class="jsub">${esc(ja)}</small>` : '');
  };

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
  if (tab === 'bingo') tab = 'games'; // 以前の「ビンゴ」タブを開いていた人
  let msg = null; // チーム欄のメッセージ

  function safeParse(s) { try { return s ? JSON.parse(s) : null; } catch { return null; } }

  function applyLang() {
    document.documentElement.lang = lang;
    $$('[data-t]').forEach((el) => { el.innerHTML = tt(el.dataset.t); });
    $$('[data-t-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.tAria)); });
    $$('[data-t-ph]').forEach((el) => { el.placeholder = t(el.dataset.tPh); });
    $('#langBtn').textContent = lang === 'ja' ? 'English' : '日本語';
    render();
  }
  $('#langBtn').onclick = () => { lang = lang === 'ja' ? 'en' : 'ja'; store.set('lang2', lang); applyLang(); };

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
    $('#hello').textContent = t('hello');
    const nm = lang === 'ja' && /[^\x00-\x7F]/.test((me.lastName || '') + (me.firstName || ''))
      ? `${me.lastName || ''} ${me.firstName || ''}`.trim()
      : `${me.firstName || ''} ${me.lastName || ''}`.trim();
    $('#myName').innerHTML = `${esc(t('myName', nm))}<small>ID #${esc(me.number)}</small>`;
    $('#myChar').innerHTML = charHTML(me.character, lang);
    $('#myNum').innerHTML = `<small>Your ID · <b>${esc(t('myNumber'))}</b></small>${esc(me.number)}`;
    const tm = me.team;
    const box = $('#teamCard');
    if (!tm) { box.innerHTML = ''; return; }
    const m = msg ? `<div class="msg ${msg.cls}">${msg.html}</div>` : '';
    const list = tm.partners.length
      ? `<ul class="glist">${tm.partners.map((p) => `<li>${esc(p.firstName)}<b>#${esc(p.number)}</b></li>`).join('')}</ul>` : '';
    if (tm.status === 'formed') {
      box.innerHTML = `<div class="formed"><div class="seal">${icon('star')}</div><p class="kicker">Group Complete</p><h2>${tt('gDoneTitle')}</h2><p>${tt('gDoneBody', tm.size)}</p>
        <p class="kicker" style="margin-top:14px">${tt('gMembers')}</p>${list}</div>`;
      return;
    }
    const got = Math.max(1, tm.gathered); // 自分も1人に数える
    const pct = Math.round((Math.min(got, tm.target) / tm.target) * 100);
    box.innerHTML = `<p class="kicker">Find Your Group</p><h2>${tt('gTitle')}</h2>
      <p>${tt('gBody', tm.target)}</p>
      <div class="gprog"><div class="gbar"><i style="width:${pct}%"></i></div><b>${tt('gProgress', got, tm.target)}</b></div>
      ${tm.partners.length ? `<p class="kicker" style="margin-top:10px">${tt('gFound')}</p>${list}` : ''}
      <label for="pNum">${tt('gNum')}</label>
      <form class="partner-form" id="pForm">
        <input id="pNum" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="000" aria-label="${esc(t('gNum'))}" autocomplete="off">
        <button class="btn green">${tt('check')}</button>
      </form>${m}`;
    $('#pForm').onsubmit = submitPartner;
  }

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

  function renderPub() {
    if (!pub) return;
    const pl = pub.program || [];
    $('#progList').innerHTML = pl.length
      ? `<ol class="agenda">${pl.map((p, i) => {
          const a = agendaItem(p);
          const title = lang === 'en' ? a.enTitle || a.jaTitle : a.jaTitle || a.enTitle;
          const sub = lang === 'en' ? a.jaTitle : a.enTitle;
          const chips = lang === 'en' || !a.jaRest ? a.items : a.jaRest.split(/[・\/]/).map((x) => x.trim()).filter(Boolean);
          return `<li class="ag${i === pl.length - 1 ? ' finale' : ''}">
            <div class="ag-time">${esc(a.time)}</div>
            <div class="ag-body"><h3>${esc(title)}${sub && sub !== title ? `<small>${esc(sub)}</small>` : ''}</h3>
              ${chips.length ? `<div class="ag-chips">${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : ''}
              ${lang === 'en' && /[^\x00-\x7F]/.test(a.jaRest) ? `<p class="ag-ja">${esc(a.jaRest)}</p>` : ''}</div>
          </li>`;
        }).join('')}</ol>`
      : `<p class="muted">${tt('noProgram')}</p>`;
    const sp = pub.sponsors || [];
    $('#spList').innerHTML = sp.length
      ? sp.map((s) => {
          const href = safeUrl(s.url);
          const inner = `${s.logo ? `<img src="${esc(s.logo)}" alt="" loading="lazy">` : `<span class="ph">${esc((s.name || '?').slice(0, 1))}</span>`}<b>${esc(s.name)}</b>`;
          return href ? `<a class="sponsor" href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="sponsor">${inner}</div>`;
        }).join('')
      : (pub.sponsorVideos || []).length ? '' : `<p class="muted">${tt('noSponsors')}</p>`;
    // スポンサー動画：最初は「再生する」ボタンだけ並べ、押した動画だけ読み込む（18本を一度に読み込まない）
    const vids = (pub.sponsorVideos || []).map((v) => {
      const u = typeof v === 'string' ? v : v.url;
      const name = typeof v === 'string' ? '' : v.name || '';
      const m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{10,})/);
      // Google ドライブの動画は、サムネイル（ロゴ入りの1コマ）を表紙にする
      return m ? { kind: 'drive', name, src: `/media/sponsor/${m[1]}.mp4`, preview: `https://drive.google.com/file/d/${m[1]}/preview`, thumb: `https://drive.google.com/thumbnail?id=${m[1]}&sz=w640` }
        : safeUrl(u) ? { kind: 'mp4', name, src: safeUrl(u), thumb: '' } : null;
    }).filter(Boolean);
    $('#spVidCard').classList.toggle('hidden', !vids.length);
    const vkey = JSON.stringify(vids);
    if ($('#spVids').dataset.key !== vkey) {
      $('#spVids').dataset.key = vkey;
      $('#spVids').innerHTML = vids.map((v, i) => `<figure class="spitem">
          <div class="spv"><button class="spcover" data-v="${i}" aria-label="${esc((v.name || 'Sponsor ' + (i + 1)) + ' — ' + t('spPlay'))}">
            ${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
            <span class="spplay">▶</span></button></div>
          ${v.name ? `<figcaption>${esc(v.name)}</figcaption>` : ''}</figure>`).join('');
      $$('#spVids [data-v]').forEach((b) => (b.onclick = () => {
        const v = vids[+b.dataset.v];
        // サイトの中の動画プレーヤーで、その場で再生する（Google ドライブの画面には移らない）
        const box = b.parentElement;
        box.innerHTML = `<video src="${esc(v.src)}" ${v.thumb ? `poster="${esc(v.thumb)}"` : ''} controls autoplay playsinline preload="auto"></video>`;
        const vid = box.querySelector('video');
        // 他の動画が再生中なら止める
        $$('#spVids video').forEach((o) => { if (o !== vid) o.pause(); });
        // 直接再生できないとき（混雑など）は、Google ドライブの再生画面に切り替える
        if (v.preview) vid.onerror = () => { box.innerHTML = `<iframe src="${esc(v.preview)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`; };
        vid.play().catch(() => {});
      }));
    }
    const games = (pub.games || []).map((g) => ({ ...g, href: safeUrl(g.url) })).filter((g) => g.href);
    $('#gameList').innerHTML = games.length
      ? games.map((g, i) => {
          const main = lang === 'en' ? g.en || g.ja : g.ja || g.en;
          const sub = lang === 'en' ? (g.en && g.ja !== g.en ? g.ja : '') : (g.ja && g.en !== g.ja ? g.en : '');
          return `<li><a href="${esc(g.href)}" data-base="${esc(g.href)}" target="_blank" rel="noopener"><span class="no">${i + 1}</span><span class="nm">${esc(main)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="go">${tt('gamesOpen')} ›</span></a></li>`;
        }).join('')
      : `<li><div class="msg warn">${tt('gamesSoon')}</div></li>`;
  }

  // GAMES：開くときに名前とID番号をゲームへ渡す（#name=…&id=… の形。サーバーのログには残らない）
  function gameHref(u) {
    if (!me) return u;
    const nm = /[^\x00-\x7F]/.test((me.lastName || '') + (me.firstName || ''))
      ? `${me.lastName || ''} ${me.firstName || ''}`.trim()
      : `${me.firstName || ''} ${me.lastName || ''}`.trim();
    const q = new URLSearchParams();
    if (nm) q.set('name', nm);
    if (me.number != null && me.number !== '') q.set('id', String(me.number));
    return u.split('#')[0] + '#' + q.toString();
  }
  $('#gameList').addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (a && a.dataset.base) a.href = gameHref(a.dataset.base);
  });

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
      const p = r.partner ? r.partner.firstName : v;
      msg = r.formed ? null : { cls: 'ok', html: tt(r.already ? 'gAlready' : 'gAdded', p) };
      setMe(r.me);
    } catch (err) {
      const map = { wrong: 'eWrongG', self: 'eSelfG', partner_not_arrived: 'eAlone' };
      if (err.status === 401) return logout();
      if (err.data && err.data.error === 'locked') msg = { cls: 'err', html: tt('eLocked', err.data.retryInSec) };
      else msg = { cls: 'err', html: tt(map[err.data && err.data.error] || 'eNet') };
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

  $('#regForm').onsubmit = async (e) => {
    e.preventDefault();
    const box = $('#regMsg');
    box.innerHTML = '';
    const v = $('#regName').value.trim();
    if (!v) { box.innerHTML = `<div class="msg err">${tt('eNameReq')}</div>`; return; }
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('/api/register', { method: 'POST', body: { name: v } });
      login(r.token);
    } catch (err) {
      const map = { name_required: 'eNameReq', too_many: 'eTooMany' };
      box.innerHTML = `<div class="msg err">${tt(map[err.data && err.data.error] || 'eNet')}</div>`;
    }
    btn.disabled = false;
  };

  if ($('#idForm')) $('#idForm').onsubmit = async (e) => {
    e.preventDefault();
    const box = $('#idMsg');
    box.innerHTML = '';
    const v = $('#idNum').value.trim();
    if (!v) return;
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('/api/login-id', { method: 'POST', body: { number: v } });
      login(r.token);
    } catch (err) {
      const map = { not_found: 'eIdNotFound', missing: 'eIdNotFound', already_logged_in: 'eIdUsed', too_many: 'eTooMany' };
      box.innerHTML = `<div class="msg err">${tt(map[err.data && err.data.error] || 'eNet')}</div>`;
      btn.disabled = false;
    }
  };

  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const box = $('#loginMsg');
    box.innerHTML = '';
    try {
      const r = await api('/api/login', { method: 'POST', body: { orderNo: $('#lOrder').value, email: $('#lEmail').value } });
      if (r.choose) {
        box.innerHTML = `<p><b>${tt('choose')}</b></p>` + r.choose.map((c, i) => `<button class="btn ghost block" style="margin:4px 0" data-i="${i}">${esc(c.firstName)} ${esc(c.lastName)}</button>`).join('');
        box.querySelectorAll('button').forEach((b) => (b.onclick = () => login(r.choose[b.dataset.i].token)));
      } else login(r.token);
    } catch (err) {
      const map = { not_found: 'eNotFound', not_checked_in: 'eNotChecked', too_many: 'eTooMany' };
      box.innerHTML = `<div class="msg err">${tt(map[err.data && err.data.error] || 'eNet')}</div>`;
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
