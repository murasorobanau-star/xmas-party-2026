'use strict';
(function () {
  const { store, api, live, netBar, qrSVG, esc, $, $$ } = App;
  // 入力不要のリンク：/admin#key=管理パスワード&bingo=ビンゴの管理パスワード
  // （# の後ろはサーバーに送られない。読み取ったらアドレスバーから消す）
  {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get('key')) store.set('adminKey', p.get('key').trim());
    if (p.get('bingo')) store.set('bingoKey', p.get('bingo').trim());
    if (p.has('key') || p.has('bingo')) history.replaceState(null, '', location.pathname + location.search);
  }
  let key = store.get('adminKey');
  const H = () => ({ 'X-Key': key });
  let D = null; // /api/admin/state
  let view = store.get('adminView') || 'dash';
  let settingsDirty = false;

  // ---------- ログイン ----------
  async function load() {
    try {
      D = await api('/api/admin/state', { headers: H() });
      $('#login').classList.add('hidden');
      $('#main').classList.remove('hidden');
      render();
    } catch (e) {
      if (e.status === 401) {
        store.del('adminKey');
        $('#login').classList.remove('hidden');
        $('#main').classList.add('hidden');
        if (key) $('#loginMsg').innerHTML = '<div class="msg err">パスワードが違います</div>';
      } else netBar(false, '⚠ サーバーにつながりません');
    }
  }
  $('#loginForm').onsubmit = (e) => { e.preventDefault(); key = $('#pw').value.trim(); store.set('adminKey', key); load(); };
  $('#logoutBtn').onclick = () => { store.del('adminKey'); location.reload(); };
  if (key) load(); else $('#login').classList.remove('hidden');

  let reloadTimer = null;
  live({ role: 'admin' }, {
    changed: () => { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => key && load(), 600); },
  }, (ok) => { netBar(ok, '⚠ 通信が途切れています。表示が古い可能性があります'); if (ok && key) load(); });

  // ---------- 画面切り替え ----------
  $$('#nav button').forEach((b) => (b.onclick = () => { view = b.dataset.v; store.set('adminView', view); render(); }));

  function render() {
    if (!D) return;
    $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === view));
    $$('[data-view]').forEach((s) => s.classList.toggle('hidden', s.dataset.view !== view));
    $('#ev').textContent = `${D.settings.eventName}　${D.settings.date}　${D.settings.venue}`;
    renderDash();
    renderTeams();
    renderPeople();
    renderScreen();
    renderGamesTab();
    renderTest();
    if (!settingsDirty) renderSettings();
    $('#logList').innerHTML = D.log.map((l) => `<li><span class="muted">${new Date(l.at).toLocaleTimeString('ja-JP')}</span>　${esc(l.text)}</li>`).join('') || '<li class="muted">まだありません</li>';
  }

  function renderDash() {
    const s = D.stats;
    const flagged = D.attendees.filter((a) => a.cancelled || a.inLatestImport === false).length;
    const k = [
      ['受付済み', `${s.checkedIn} / ${s.total}`],
      ['ログイン済み', `${s.loggedIn} / ${s.checkedIn}`],
      ['完成したグループ', `${s.formedTeams} / ${s.teams}`],
      ['完成した人の割合', `${s.formedPct}%`],
      ['集合中のグループ', `${s.waiting}`],
      ['要確認のチケット', `${flagged}`],
    ];
    $('#kpis').innerHTML = k.map(([l, v]) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
    $('#barIn').style.width = (s.total ? (s.checkedIn / s.total) * 100 : 0) + '%';
    $('#barForm').style.width = s.formedPct + '%';
    $('#closedState').textContent = D.closed ? '締め切り済み' : '受付中';
    $('#closedState').className = 'status ' + (D.closed ? 'formed' : 'waiting');
  }

  function teamState(t) {
    if (t.formedAt) return 'formed';
    return 'searching';
  }
  const LABEL = { formed: '完成', waiting: '集合中', searching: '集合中' };

  function renderTeams() {
    const f = $('#teamFilter').value;
    const q = $('#teamQ').value.trim().toLowerCase();
    const list = D.teams.filter((t) => (f === 'all' || teamState(t) === f) && (!q || [t.character.ja, t.character.en, ...t.members.map((m) => m.name + ' ' + m.number)].join(' ').toLowerCase().includes(q)));
    $('#teamCount').textContent = `${list.length} チーム表示中（全 ${D.teams.length}）`;
    const options = D.teams.map((t) => `<option value="${esc(t.id)}">${esc(t.character.ja)}（${t.members.length}人）</option>`).join('');
    $('#teamList').innerHTML = list.map((t) => {
      const st = teamState(t);
      return `<div class="team">
        <div class="ico" style="--c:${esc(t.character.color)}"><img src="/img/animals/${esc(t.character.animalId)}.jpg" alt="" loading="lazy"><span class="badge">${App.icon(t.character.itemId)}</span></div>
        <div><b>${esc(t.character.ja)}</b> <span class="status ${st}">${LABEL[st]}（${t.members.filter((m) => m.confirmed).length}/${t.members.length}人）</span><div class="mem">
          ${t.members.map((m) => `<span class="chip ${m.confirmed ? 'ok' : ''}">${esc(m.name)} #${m.number}${m.confirmed ? ' ✓' : ''}
            <a href="#" data-move="${esc(m.id)}" title="別のチームへ移動">⇄</a></span>`).join('')}
        </div></div>
        <div>${t.members.length >= 2 ? (t.formedAt ? `<button class="btn ghost small" data-unform="${esc(t.id)}">集合中に戻す</button>` : `<button class="btn green small" data-form="${esc(t.id)}">完成にする</button>`) : ''}</div>
      </div>`;
    }).join('') || '<p class="muted">該当なし</p>';
    $$('#teamList [data-form]').forEach((b) => (b.onclick = () => post('/api/admin/team-formed', { teamId: b.dataset.form, formed: true })));
    $$('#teamList [data-unform]').forEach((b) => (b.onclick = () => confirm('このグループを集合中に戻しますか？') && post('/api/admin/team-formed', { teamId: b.dataset.unform, formed: false })));
    $$('#teamList [data-move]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); openMove(a.dataset.move, options); }));
  }

  function openMove(attendeeId, options) {
    const p = D.attendees.find((a) => a.id === attendeeId);
    const box = document.createElement('div');
    box.className = 'card';
    box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:20;width:min(92vw,460px)';
    box.innerHTML = `<h2>${esc(p.name)} #${p.number} を移動</h2>
      <select id="mvSel"><option value="">（新しいチームを作る）</option>${options}</select>
      <div class="row" style="margin-top:10px"><button class="btn" id="mvOk">移動する</button><button class="btn ghost" id="mvNo">やめる</button></div>`;
    document.body.appendChild(box);
    box.querySelector('#mvNo').onclick = () => box.remove();
    box.querySelector('#mvOk').onclick = async () => { await post('/api/admin/move', { attendeeId, teamId: box.querySelector('#mvSel').value }); box.remove(); };
  }

  function renderPeople() {
    const f = $('#pplFilter').value;
    const q = $('#pplQ').value.trim().toLowerCase();
    const list = D.attendees
      .filter((a) => f === 'all' || (f === 'in' && a.checkedInAt) || (f === 'notin' && !a.checkedInAt) || (f === 'flag' && (a.cancelled || a.inLatestImport === false)))
      .filter((a) => !q || [a.name, a.email, a.orderNo, a.barcode, a.number, a.number ? '#' + a.number : ''].join(' ').toLowerCase().includes(q))
      .sort((a, b) => (b.checkedInAt || 0) - (a.checkedInAt || 0) || a.name.localeCompare(b.name));
    $('#pplList').innerHTML = list.slice(0, 400).map((a) => `<tr>
      <td><b>${esc(a.name)}</b><br><span class="muted">${esc(a.email)} ${a.orderNo ? '・' + esc(a.orderNo) : ''}</span>
        ${a.cancelled ? '<span class="status waiting">キャンセル</span>' : ''}${a.inLatestImport === false ? '<span class="status waiting">最新CSVに無い</span>' : ''}${a.source === 'manual' ? '<span class="chip">当日追加</span>' : ''}${a.source === 'self' ? '<span class="chip">セルフ登録</span>' : ''}</td>
      <td>${a.checkedInAt ? new Date(a.checkedInAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
      <td>${a.loggedInAt ? '<span class="status formed">済</span>' : a.checkedInAt ? '<span class="status waiting">まだ</span>' : '—'}</td>
      <td>${a.number ? '#' + a.number : ''}</td>
      <td>${a.character ? a.character.animal + a.character.item + ' ' + esc(a.character.ja) : ''}</td>
      <td>${a.checkedInAt
        ? `<button class="btn ghost small" data-qr="${esc(a.id)}">QR</button> <button class="btn ghost small" data-ren="${esc(a.id)}">名前</button> ${a.loggedInAt ? `<button class="btn ghost small" data-relog="${esc(a.id)}" title="もう一度ID番号でログインできるようにする">ログイン解除</button> ` : ''}<button class="btn ghost small" data-undo="${esc(a.id)}">受付取消</button>`
        : `<button class="btn green small" data-in="${esc(a.id)}">受付する</button>`}</td>
    </tr>`).join('') || '<tr><td colspan="6" class="muted">該当なし</td></tr>';
    $$('#pplList [data-relog]').forEach((b) => (b.onclick = () => confirm('ログイン状態を戻しますか？スクリーンの一覧にもう一度表示され、ID番号でログインし直せるようになります。') && post('/api/admin/reset-login', { attendeeId: b.dataset.relog })));
    $$('#pplList [data-ren]').forEach((b) => (b.onclick = () => {
      const a = D.attendees.find((x) => x.id === b.dataset.ren);
      const v = prompt('新しい名前（スクリーンやゲームに出る名前）', a.name);
      if (v && v.trim() && v.trim() !== a.name) post('/api/staff/rename', { attendeeId: a.id, firstName: v.trim(), lastName: '' });
    }));
    $$('#pplList [data-in]').forEach((b) => (b.onclick = () => post('/api/staff/checkin', { attendeeId: b.dataset.in })));
    $$('#pplList [data-undo]').forEach((b) => (b.onclick = () => confirm('受付を取り消しますか？渡したQRは使えなくなり、チームからも外れます。') && post('/api/admin/undo-checkin', { attendeeId: b.dataset.undo })));
    $$('#pplList [data-qr]').forEach((b) => (b.onclick = () => {
      const a = D.attendees.find((x) => x.id === b.dataset.qr);
      $('#qrName').textContent = `${a.name} #${a.number}`;
      $('#qrBox').innerHTML = qrSVG(a.loginUrl);
      $('#qrUrl').textContent = a.loginUrl;
      $('#qrCard').classList.remove('hidden');
      $('#qrCard').scrollIntoView({ behavior: 'smooth' });
    }));
  }
  $('#qrClose').onclick = () => $('#qrCard').classList.add('hidden');
  ['#teamFilter', '#teamQ'].forEach((s) => ($(s).oninput = renderTeams));
  ['#pplFilter', '#pplQ'].forEach((s) => ($(s).oninput = renderPeople));

  // ---------- テスト用の参加者 ----------
  function renderTest() {
    const list = D.attendees.filter((a) => a.source === 'test').sort((a, b) => a.barcode.localeCompare(b.barcode));
    $('#testList').innerHTML = list.length
      ? list.map((a) => `<div class="ticket"><div class="hd">TEST TICKET</div><div class="qrbox">${qrSVG(a.barcode)}</div>
          <b>${esc(a.name)}</b><small>${esc(a.orderNo)} / ${esc(a.email)}</small>
          <small>${a.checkedInAt ? `受付済み・#${esc(a.number)}${a.character ? '・' + esc(a.character.ja) : ''}` : '未受付'}</small></div>`).join('')
      : '<p class="muted">まだありません。上のボタンで作れます。</p>';
  }
  $('#testAdd').onclick = () => post('/api/admin/test-guests', { action: 'add', count: 10 });
  $('#testClear').onclick = () => confirm('テスト用の参加者をすべて消しますか？受付済みのテスト用の人も、チームから外れて消えます。') && post('/api/admin/test-guests', { action: 'clear' });

  // ---------- スクリーン ----------
  // ---------- ゲーム進行 ----------
  const trimSlash = (u) => String(u || '').trim().replace(/\/+$/, '');
  function hostOf(g) {
    if (g.host) return g.host;
    const u = trimSlash(g.url);
    if (!u) return '';
    if (u === trimSlash(D.settings.bingoUrl)) return u + '/admin';
    if (/gc-christmas-game/.test(u)) return u + '/?view=host';
    return '';
  }
  function renderGamesTab() {
    const bingoAdmin = trimSlash(D.settings.bingoUrl) ? trimSlash(D.settings.bingoUrl) + '/admin' : '';
    const bingoKey = store.get('bingoKey');
    const bingoFrameUrl = bingoAdmin && bingoKey ? bingoAdmin + '#key=' + encodeURIComponent(bingoKey) : bingoAdmin;
    $('#gBingoOpen').href = bingoAdmin || '#';
    $('#gBingoScr').classList.toggle('on', D.screen.mode === 'bingo');
    const fr = $('#gBingoFrame');
    // 開いたときだけ読み込む（毎回読み込み直すと操作が途切れるので、URLが変わったときだけ）
    if (view === 'games' && bingoAdmin && fr.dataset.src !== bingoFrameUrl) { fr.dataset.src = bingoFrameUrl; fr.src = bingoFrameUrl; }
    // ほかのゲーム（ゲームショーなど）の司会画面も、ここに埋め込む。並びや中身が変わったときだけ作り直す
    const others = (D.settings.games || []).filter((g) => trimSlash(g.url) !== trimSlash(D.settings.bingoUrl))
      .map((g) => ({ name: g.ja || g.en || g.url, host: hostOf(g) }));
    const key = JSON.stringify(others);
    const box = $('#gHostList');
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.innerHTML = others.map((g, i) => `<div class="card">
        <h2>🎮 ${esc(g.name)} の進行</h2>
        ${g.host ? `<p class="muted">下の画面で、このゲームの司会・進行ができます。</p>
        <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn ghost" href="${esc(g.host)}" target="_blank" rel="noopener">別のタブで開く ↗</a></div>
        <iframe data-host="${i}" data-url="${esc(g.host)}" title="${esc(g.name)} の司会画面" allow="autoplay; fullscreen; clipboard-write" style="width:100%;height:1100px;border:1px solid var(--line);border-radius:12px;margin-top:12px;background:#0b1a14"></iframe>`
        : '<p class="muted">司会用のURLが未設定です（設定 → GAMES の「司会・管理用のURL」）</p>'}
      </div>`).join('');
    }
    if (view === 'games') $$('#gHostList iframe').forEach((f) => { if (!f.getAttribute('src')) f.src = f.dataset.url; });
  }
  $('#gBingoScr').onclick = () => post('/api/admin/screen', { mode: 'bingo', auto: false });

  function renderScreen() {
    $('#scrUrl').textContent = location.origin + '/screen';
    const join = joinUrl();
    if ($('#joinUrlText').textContent !== join) { $('#joinUrlText').textContent = join; $('#joinQR').innerHTML = qrSVG(join); }
    $$('#scrBtns .btn').forEach((b) => b.classList.toggle('on', b.dataset.m === D.screen.mode));
    $('#scrAuto').checked = !!D.screen.auto;
    if (document.activeElement !== $('#scrMsg')) $('#scrMsg').value = D.screen.message || '';
  }
  $$('#scrBtns .btn').forEach((b) => (b.onclick = () => post('/api/admin/screen', { mode: b.dataset.m, auto: false })));
  function joinUrl() { return (D.settings.joinUrl || '').trim() || location.origin + '/'; }
  // 掲示用の共通QRを、A4 1枚に大きく印刷する
  $('#joinPrint').onclick = () => {
    const u = joinUrl();
    const w = window.open('', '_blank');
    if (!w) return alert('ポップアップが止められました。ブラウザの設定で許可してください');
    w.document.write(`<!doctype html><meta charset="utf-8"><title>参加者用QR</title>
      <style>body{font-family:sans-serif;text-align:center;margin:40px}h1{font-size:34px;margin:0 0 6px}p{font-size:20px;margin:4px 0}.q svg{width:420px;height:420px;margin:24px auto;display:block}ol{display:inline-block;text-align:left;font-size:22px;line-height:1.8}small{color:#555}</style>
      <h1>${esc(D.settings.eventName || 'Christmas Party 2026')}</h1><p>参加者のページ / Guest page</p>
      <div class="q">${qrSVG(u, 10)}</div>
      <ol><li>QRコードを読み取る <small>Scan the QR code</small></li><li>スクリーンの、自分の名前の横のID番号を入力 <small>Enter the ID number next to your name on the screen</small></li></ol>
      <p><small>${esc(u)}</small></p><script>setTimeout(()=>print(),300)<\/script>`);
    w.document.close();
  };
  $('#scrAuto').onchange = (e) => post('/api/admin/screen', { auto: e.target.checked });
  $('#scrMsgBtn').onclick = () => post('/api/admin/screen', { mode: 'message', message: $('#scrMsg').value, auto: false });

  // ---------- 締め切り・書き出し ----------
  $('#closeBtn').onclick = async () => {
    if (!confirm('締め切り処理をしますか？10人に満たないグループも、いまの人数が集まれば完成になります。')) return;
    const r = await post('/api/admin/close');
    if (r) alert(`締め切りました。10人に満たないグループ：${r.small} 組（いまの人数で完成できます）`);
  };
  $('#reopenBtn').onclick = () => post('/api/admin/reopen');
  $('#exportBtn').onclick = async () => {
    const r = await api('/api/admin/export.csv', { headers: H(), raw: true });
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `参加者一覧_${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.csv`;
    a.click();
  };

  // ---------- CSV ----------
  let csvText = '';
  $('#csvFile').onchange = async (e) => {
    const f = e.target.files[0];
    csvText = f ? await f.text() : '';
    $('#csvImport').disabled = true;
    $('#csvResult').innerHTML = '';
  };
  $('#csvPreview').onclick = async () => {
    if (!csvText) return alert('CSVファイルを選んでください');
    try {
      const r = await api('/api/admin/import?dry=1', { method: 'POST', headers: { ...H(), 'Content-Type': 'text/csv' }, body: csvText });
      const cols = Object.entries(r.columns).map(([k, v]) => `<span class="chip">${esc(k)} ← 「${esc(v)}」</span>`).join('');
      $('#csvResult').innerHTML = `<div class="msg ${r.warnings.length ? 'warn' : 'ok'}">${r.count} 人分を読み取りました${r.warnings.map((w) => '<br>⚠ ' + esc(w)).join('')}</div>
        <p><b>読み取った列:</b><br>${cols}</p>
        <table><tr><th>名前</th><th>メール</th><th>注文</th><th>バーコード</th></tr>${r.sample.map((s) => `<tr><td>${esc(s.firstName)} ${esc(s.lastName)}</td><td>${esc(s.email)}</td><td>${esc(s.orderNo)}</td><td>${esc(s.barcode)}</td></tr>`).join('')}</table>`;
      $('#csvImport').disabled = false;
    } catch (e) { $('#csvResult').innerHTML = `<div class="msg err">読み取れませんでした: ${esc(e.message)}</div>`; }
  };
  $('#csvImport').onclick = async () => {
    try {
      const r = await api('/api/admin/import', { method: 'POST', headers: { ...H(), 'Content-Type': 'text/csv' }, body: csvText });
      $('#csvResult').innerHTML = `<div class="msg ok">取り込みました：追加 ${r.added} / 更新 ${r.updated} / 今回のCSVに無い ${r.missing}（合計 ${r.total} 人）</div>`;
      $('#csvImport').disabled = true;
      load();
    } catch (e) { $('#csvResult').innerHTML = `<div class="msg err">失敗しました: ${esc(e.message)}</div>`; }
  };

  // ---------- 設定 ----------
  let prog = [];
  let sps = [];
  let games = [];
  function renderSettings() {
    const s = D.settings;
    $('#sName').value = s.eventName;
    $('#sDate').value = s.date;
    $('#sVenue').value = s.venue;
    $('#sBingo').value = s.bingoUrl;
    $('#sBingoScr').value = s.bingoScreenUrl;
    $('#sJoin').value = s.joinUrl || '';
    games = JSON.parse(JSON.stringify(s.games || []));
    drawGames();
    prog = JSON.parse(JSON.stringify(s.program));
    sps = JSON.parse(JSON.stringify(s.sponsors));
    $('#sVideos').value = (s.sponsorVideos || []).map((v) => (typeof v === 'string' ? v : (v.name ? v.name + ' | ' : '') + v.url)).join('\n');
    drawProg();
    drawSp();
  }
  function drawProg() {
    $('#progEd').innerHTML = prog.map((p, i) => `<div class="ed-row">
      <input data-i="${i}" data-k="time" value="${esc(p.time)}" placeholder="18:00">
      <input data-i="${i}" data-k="ja" value="${esc(p.ja)}" placeholder="日本語（例：開場・受付）">
      <input data-i="${i}" data-k="en" value="${esc(p.en)}" placeholder="English (e.g. Doors open)">
      <button class="btn ghost small" data-del="${i}" title="この行を外す">✕</button></div>`).join('');
    $$('#progEd input').forEach((el) => (el.oninput = () => { prog[el.dataset.i][el.dataset.k] = el.value; settingsDirty = true; }));
    $$('#progEd [data-del]').forEach((b) => (b.onclick = () => { prog.splice(+b.dataset.del, 1); settingsDirty = true; drawProg(); }));
  }
  function drawGames() {
    $('#gameEd').innerHTML = games.map((g, i) => `<div class="game-row">
      <span class="no">${i + 1}</span>
      <input data-i="${i}" data-k="ja" value="${esc(g.ja)}" placeholder="名前（例：クリスマスビンゴ）">
      <input data-i="${i}" data-k="en" value="${esc(g.en)}" placeholder="English (e.g. Christmas Bingo)">
      <input data-i="${i}" data-k="url" value="${esc(g.url)}" placeholder="https://（参加者用のURL）">
      <input data-i="${i}" data-k="host" value="${esc(g.host || '')}" placeholder="司会・管理用のURL（空なら自動）">
      <button class="btn ghost small" data-up="${i}" title="上へ" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="btn ghost small" data-down="${i}" title="下へ" ${i === games.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="btn ghost small" data-del="${i}" title="このゲームを外す">✕</button></div>`).join('') || '<p class="muted">まだありません</p>';
    $$('#gameEd input').forEach((el) => (el.oninput = () => { games[el.dataset.i][el.dataset.k] = el.value; settingsDirty = true; }));
    const swap = (i, j) => { [games[i], games[j]] = [games[j], games[i]]; settingsDirty = true; drawGames(); };
    $$('#gameEd [data-up]').forEach((b) => (b.onclick = () => swap(+b.dataset.up, +b.dataset.up - 1)));
    $$('#gameEd [data-down]').forEach((b) => (b.onclick = () => swap(+b.dataset.down, +b.dataset.down + 1)));
    $$('#gameEd [data-del]').forEach((b) => (b.onclick = () => { games.splice(+b.dataset.del, 1); settingsDirty = true; drawGames(); }));
  }
  $('#gameAdd').onclick = () => { games.push({ ja: '', en: '', url: '', host: '' }); settingsDirty = true; drawGames(); };
  function drawSp() {
    $('#spEd').innerHTML = sps.map((s, i) => `<div class="sp-row">
      <input data-i="${i}" data-k="name" value="${esc(s.name)}" placeholder="社名">
      <input data-i="${i}" data-k="url" value="${esc(s.url)}" placeholder="リンク https://">
      <div class="row"><input data-i="${i}" data-k="logo" value="${esc(s.logo)}" placeholder="ロゴのURL" class="grow"><input type="file" accept="image/*" data-up="${i}" style="width:110px;padding:4px"></div>
      ${s.logo ? `<img src="${esc(s.logo)}" alt="">` : '<span></span>'}
      <button class="btn ghost small" data-del="${i}" title="このスポンサーを外す">✕</button></div>`).join('');
    $$('#spEd input[data-k]').forEach((el) => (el.oninput = () => { sps[el.dataset.i][el.dataset.k] = el.value; settingsDirty = true; }));
    $$('#spEd [data-del]').forEach((b) => (b.onclick = () => { sps.splice(+b.dataset.del, 1); settingsDirty = true; drawSp(); }));
    $$('#spEd [data-up]').forEach((el) => (el.onchange = async () => {
      const f = el.files[0];
      if (!f) return;
      try {
        const r = await api('/api/admin/upload', { method: 'POST', headers: { ...H(), 'Content-Type': f.type }, body: f });
        sps[el.dataset.up].logo = r.url;
        settingsDirty = true;
        drawSp();
      } catch (e) { alert('ロゴを送れませんでした（PNG・JPEG・WebP・SVG、3MBまで）'); }
    }));
  }
  ['#sName', '#sDate', '#sVenue', '#sBingoScr', '#sJoin'].forEach((s) => ($(s).oninput = () => (settingsDirty = true)));
  $('#progAdd').onclick = () => { prog.push({ time: '', ja: '', en: '' }); settingsDirty = true; drawProg(); };
  $('#spAdd').onclick = () => { sps.push({ name: '', url: '', logo: '' }); settingsDirty = true; drawSp(); };
  $('#saveSettings').onclick = async () => {
    const r = await post('/api/admin/settings', {
      eventName: $('#sName').value, date: $('#sDate').value, venue: $('#sVenue').value,
      bingoUrl: $('#sBingo').value, bingoScreenUrl: $('#sBingoScr').value, joinUrl: $('#sJoin').value, games, program: prog, sponsors: sps, sponsorVideos: $('#sVideos').value.split('\n').map((x) => x.trim()).filter(Boolean),
    });
    if (r) { settingsDirty = false; $('#settingsMsg').innerHTML = '<div class="msg ok">保存しました。参加者の画面にもすぐ反映されます</div>'; }
  };
  window.addEventListener('beforeunload', (e) => { if (settingsDirty) { e.preventDefault(); e.returnValue = ''; } });

  async function post(path, body = {}) {
    try {
      const r = await api(path, { method: 'POST', headers: H(), body });
      load();
      return r;
    } catch (e) {
      if (e.status === 401) { store.del('adminKey'); location.reload(); return null; }
      alert('失敗しました: ' + (e.data && e.data.error ? e.data.error : e.message));
      return null;
    }
  }
})();
