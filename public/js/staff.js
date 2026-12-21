'use strict';
(function () {
  const { store, api, live, netBar, snow, qrSVG, esc, $, $$, charHTML } = App;
  snow(14);
  // 入力不要のリンク：/staff#key=スタッフ用パスワード（読み取ったらアドレスバーから消す）
  {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get('key')) { store.set('staffKey', p.get('key').trim()); history.replaceState(null, '', location.pathname + location.search); }
  }
  let key = store.get('staffKey');
  const H = () => ({ 'X-Key': key });

  // ---------- ログイン ----------
  async function tryLogin(k) {
    try {
      await api('/api/staff/auth', { method: 'POST', headers: { 'X-Key': k } });
      key = k;
      store.set('staffKey', k);
      $('#login').classList.add('hidden');
      $('#main').classList.remove('hidden');
      return true;
    } catch (e) {
      if (e.status === 401) store.del('staffKey');
      $('#login').classList.remove('hidden');
      $('#main').classList.add('hidden');
      if (e.status === 401) $('#loginMsg').innerHTML = '<div class="msg err">パスワードが違います</div>';
      else $('#loginMsg').innerHTML = '<div class="msg warn">サーバーにつながりません。通信を確認してください</div>';
      return false;
    }
  }
  $('#loginForm').onsubmit = (e) => { e.preventDefault(); tryLogin($('#pw').value.trim()); };
  $('#logoutBtn').onclick = () => { store.del('staffKey'); location.reload(); };
  if (key) tryLogin(key); else $('#login').classList.remove('hidden');

  live({ role: 'staff' }, {
    public: (p) => {
      $('#ev').textContent = p.eventName;
      $('#cIn').textContent = p.stats.checkedIn;
      $('#cAll').textContent = p.stats.total;
    },
  }, (ok) => netBar(ok, '⚠ 通信が不安定です。つながり直すまで待つか、番号で受付してください'));

  // ---------- カメラ ----------
  const video = $('#video');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let stream = null;
  let scanning = false;
  let busy = false;
  let lastCode = '';
  let lastAt = 0;

  async function startCam() {
    $('#camMsg').innerHTML = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $('#camMsg').innerHTML = '<div class="msg warn">この画面ではカメラを使えません（https で開く必要があります）。下の「番号・名前で探す」を使ってください</div>';
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video.srcObject = stream;
      await video.play();
      scanning = true;
      $('#camBtn').textContent = '⏸ カメラを止める';
      requestAnimationFrame(tick);
    } catch (e) {
      $('#camMsg').innerHTML = `<div class="msg err">カメラを起動できません（${esc(e.name)}）。ブラウザの設定でカメラを許可してください</div>`;
    }
  }
  function stopCam() {
    scanning = false;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    $('#camBtn').textContent = '📷 カメラを起動';
  }
  $('#camBtn').onclick = () => (scanning ? stopCam() : startCam());
  // 画面ロックから戻るとカメラが止まっていることがあるので、つけ直す
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && scanning) { stopCam(); store.set('camWasOn', '1'); }
    else if (document.visibilityState === 'visible' && store.get('camWasOn') === '1') { store.del('camWasOn'); if ($('#resultCard').classList.contains('hidden')) startCam(); }
  });

  function tick() {
    if (!scanning) return;
    if (!busy && video.readyState >= 2) {
      const w = 480;
      const h = Math.round((video.videoHeight / video.videoWidth) * w) || w;
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(video, 0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      const r = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
      if (r && r.data) {
        const now = Date.now();
        if (r.data !== lastCode || now - lastAt > 4000) {
          lastCode = r.data;
          lastAt = now;
          if (navigator.vibrate) navigator.vibrate(80);
          lookup(r.data);
        }
      }
    }
    requestAnimationFrame(tick);
  }

  // ---------- 照合と受付 ----------
  function showCandidates(list, emptyText) {
    const box = $('#candidates');
    if (!list.length) { box.innerHTML = `<div class="msg err">${esc(emptyText)}</div>`; return; }
    box.innerHTML = '<p class="muted">該当する人を選んでください</p>' + list.map((a) => `
      <button class="pick" data-id="${esc(a.id)}">
        <b>${esc(a.name)}</b> ${a.checkedInAt ? '<span class="status formed">受付済</span>' : ''} ${a.cancelled ? '<span class="status waiting">キャンセル</span>' : ''}<br>
        <span class="muted">${esc(a.email || '')} ${a.orderNo ? '・注文 ' + esc(a.orderNo) : ''} ${a.ticketType ? '・' + esc(a.ticketType) : ''}</span>
      </button>`).join('');
    box.querySelectorAll('.pick').forEach((b) => (b.onclick = () => checkin(b.dataset.id)));
  }

  async function lookup(code) {
    busy = true;
    $('#scanHint').textContent = '照合中…';
    try {
      const { results } = await api('/api/staff/lookup', { method: 'POST', headers: H(), body: { code } });
      // 同じ注文の複数枚（注文CSVで取り込んだとき）は、まだ受付していない人から順に受付する
      const sameOrder = results.length > 1 && results.every((a) => a.orderNo && a.orderNo === results[0].orderNo && !a.cancelled);
      const next = sameOrder ? results.find((a) => !a.checkedInAt) || results[0] : null;
      if (results.length === 1 && !results[0].cancelled) await checkin(results[0].id);
      else if (next) await checkin(next.id);
      else showCandidates(results, `一致するチケットがありません（${code}）。名前で検索してください`);
    } catch (e) {
      handleErr(e);
    } finally {
      busy = false;
      $('#scanHint').textContent = 'QRを枠の中に';
    }
  }

  async function checkin(id) {
    try {
      const r = await api('/api/staff/checkin', { method: 'POST', headers: H(), body: { attendeeId: id } });
      showResult(r);
    } catch (e) { handleErr(e); }
  }

  let current = null;
  function showResult(r) {
    const a = r.attendee;
    current = a;
    stopCam();
    $('#candidates').innerHTML = '';
    $('#scanCard').classList.add('hidden');
    $('#resultCard').classList.remove('hidden');
    let msg = '<div class="msg ok">✅ 受付しました</div>';
    if (r.already) msg = `<div class="msg warn">⚠ すでに受付済みです（${new Date(a.checkedInAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}）。本人か確認してから、同じQRを見せてください</div>`;
    if (a.cancelled) msg += '<div class="msg err">このチケットはキャンセル扱いです。運営代表者に確認してください</div>';
    $('#resultMsg').innerHTML = msg;
    $('#rName').textContent = a.name + ' 様';
    // 注文CSVの2人目以降（名前が「同伴」）は、その場で名前を聞いて入れる
    const companion = /同伴/.test(a.lastName || '') || (!a.firstName && !a.lastName);
    $('#renameForm').classList.toggle('hidden', !companion);
    if (companion) { $('#rnFirst').value = ''; $('#rnLast').value = ''; }
    $('#rChar').innerHTML = charHTML(a.character);
    $('#rNum').innerHTML = `<small>ID番号</small>#${a.number}`;
    $('#rQR').innerHTML = qrSVG(a.loginUrl);
    $('#rUrl').textContent = a.loginUrl;
    const mates = a.pendingMates || [];
    $('#mates').innerHTML = mates.length
      ? `<div class="msg warn">同じ注文で、まだ受付していない方が ${mates.length} 人います。一緒に来ていれば、続けて受付してください。</div>` +
        mates.map((m) => `<button class="pick" data-mate="${esc(m.id)}"><b>${esc(m.name)}</b> を受付する ▶</button>`).join('')
      : '';
    $$('#mates [data-mate]').forEach((b) => (b.onclick = () => checkin(b.dataset.mate)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleErr(e) {
    if (e.status === 401) { store.del('staffKey'); location.reload(); return; }
    const t = e.status === 0 ? '通信できませんでした。もう一度試してください' : 'エラー: ' + e.message;
    $('#candidates').innerHTML = `<div class="msg err">${esc(t)}</div>`;
  }

  $('#nextBtn').onclick = () => {
    $('#resultCard').classList.add('hidden');
    $('#scanCard').classList.remove('hidden');
    $('#code').value = '';
    $('#q').value = '';
    lastCode = '';
    startCam();
  };
  $('#renameForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!current) return;
    const firstName = $('#rnFirst').value.trim();
    const lastName = $('#rnLast').value.trim();
    if (!firstName && !lastName) return;
    try {
      const r = await api('/api/staff/rename', { method: 'POST', headers: H(), body: { attendeeId: current.id, firstName, lastName } });
      current = r.attendee;
      $('#rName').textContent = r.attendee.name + ' 様';
      $('#renameForm').classList.add('hidden');
    } catch (err) {
      if (err.status === 401) return handleErr(err);
      alert('名前を保存できませんでした。もう一度試してください');
    }
  };
  $('#codeForm').onsubmit = (e) => { e.preventDefault(); const v = $('#code').value.trim(); if (v) lookup(v); };
  $('#searchForm').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('#q').value.trim();
    if (q.length < 2) return;
    try {
      const { results } = await api('/api/staff/search?q=' + encodeURIComponent(q), { headers: H() });
      showCandidates(results, '見つかりません');
    } catch (err) { handleErr(err); }
  };
  $('#walkBtn').onclick = () => $('#walkForm').classList.toggle('hidden');
  $('#walkForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!confirm('チケットのリストに無い人として追加します。運営代表者の許可は取りましたか？')) return;
    try {
      const r = await api('/api/staff/walkin', { method: 'POST', headers: H(), body: { firstName: $('#wFirst').value, lastName: $('#wLast').value, email: $('#wEmail').value, note: $('#wNote').value } });
      e.target.reset();
      e.target.classList.add('hidden');
      showResult(r);
    } catch (err) { handleErr(err); }
  };
})();
