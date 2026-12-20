'use strict';
// 使い方マニュアル動画を録る。
//   node tools/manual-video/record.js [participant|staff|admin|screen|test ...]
// このMacの中だけで、練習用のサーバーとサンプルの参加者（架空の40人）を使って実際に操作し、
// Chrome 自身の録画機能で docs/動画/ に保存する。本番（Render）のデータには触れない。
const { spawn, execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { readAttendees } = require('../../lib/csv.js');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', '動画');
const WORK = process.env.WORK || fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-video-'));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const APP_PORT = 3110;
const STAGE_PORT = 3111;
const CDP_PORT = 9333;
const SITE = 'https://xmas-party-2026-rtr1.onrender.com'; // 画面に出るURLを本番と同じにする
const ADMIN_KEY = 'admin2026'; // 練習用サーバーの初期値（本番では使えない）
const STAFF_KEY = 'staff2026';
const CSV = fs.readFileSync(path.join(ROOT, 'samples', 'eventbrite_sample.csv'), 'utf8');
const PEOPLE = readAttendees(CSV).records;
// 読み上げの声（Mac に入っている声。`say -v '?'` で一覧が出る）。VOICE=none で音声なし
const VOICE = process.env.VOICE || 'Kyoko';
// 機械音声が読み間違えやすい言葉を、読みやすい形に直す（画面の文字はそのまま）
const READ = [
  [/（…\/staff）/g, ''], [/…\/admin/g, '管理画面のURL'], [/…\/screen/g, 'スクリーン用のURL'],
  [/QR/g, 'キューアール'], [/CSV/g, 'シーエスブイ'], [/URL/g, 'ユーアールエル'], [/Eventbrite/g, 'イベントブライト'], [/PC/g, 'パソコン'],
  [/F キー/g, 'エフキー'], [/H キー/g, 'エイチキー'], [/1〜6/g, '1から6'], [/0 で/g, 'ゼロで'],
  [/3けた/g, '3桁'], [/1人/g, 'ひとり'], [/2人/g, 'ふたり'], [/3人/g, 'さんにん'], [/15秒/g, '15秒'],
  [/ID番号/g, 'アイディー番号'], [/ID/g, 'アイディー'], [/GAMES/g, 'ゲームズ'], [/7 が/g, 'ななが'], [/5 が/g, 'ごが'],
  [/「|」/g, '、'], [/・/g, '、'],
];
function voiceFile(text) {
  if (VOICE === 'none') return null;
  let t = text;
  for (const [a, b] of READ) t = t.replace(a, b);
  const name = 'v-' + crypto.createHash('md5').update(VOICE + t).digest('hex').slice(0, 12) + '.m4a';
  const f = path.join(WORK, name);
  if (!fs.existsSync(f)) execFileSync('say', ['-v', VOICE, '-o', f, '--data-format=aac', t]);
  return '/__audio/' + name;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = Date.now();

// ---------- 練習用のアプリ ----------
let appProc = null;
async function startApp(name) {
  if (appProc) { appProc.kill(); await sleep(400); }
  const dataDir = path.join(WORK, `data-${name}-${stamp}`);
  appProc = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(APP_PORT), DATA_DIR: dataDir, PUBLIC_URL: SITE, ADMIN_PASSWORD: '', STAFF_PASSWORD: '', RENDER: '' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try { await api('/api/public'); return; } catch (e) { await sleep(100); }
  }
  throw new Error('app did not start');
}
async function api(p, { method = 'GET', body, key, token, raw } = {}) {
  const headers = {};
  if (key) headers['X-Key'] = key;
  if (token) headers['X-Token'] = token;
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json';
  const r = await fetch(`http://127.0.0.1:${APP_PORT}${p}`, { method, headers, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch (e) { j = t; }
  if (!r.ok) throw Object.assign(new Error(`${p} ${r.status} ${t.slice(0, 200)}`), { status: r.status, data: j });
  return j;
}
const adm = (p, body) => api(p, { method: 'POST', body: body || {}, key: ADMIN_KEY });
const importCsv = () => api('/api/admin/import', { method: 'POST', body: CSV, raw: true, key: ADMIN_KEY });
async function checkin(i) {
  const { results } = await api('/api/staff/lookup', { method: 'POST', body: { code: PEOPLE[i].barcode }, key: STAFF_KEY });
  const r = await api('/api/staff/checkin', { method: 'POST', body: { attendeeId: results[0].id }, key: STAFF_KEY });
  const a = r.attendee;
  a.token = new URL(a.loginUrl).searchParams.get('t');
  return a;
}
async function seedSettings() {
  await adm('/api/admin/settings', {
    joinUrl: SITE + '/', // 共通QRに本番と同じURLを出す
    program: [
      { time: '18:00', ja: '開場・受付', en: 'Doors open' },
      { time: '18:30', ja: '開会のあいさつ・乾杯', en: 'Welcome & toast' },
      { time: '19:00', ja: 'お食事・歓談', en: 'Dinner' },
      { time: '20:00', ja: 'ビンゴ大会', en: 'Christmas bingo' },
      { time: '21:15', ja: '閉会のあいさつ', en: 'Closing' },
    ],
    sponsors: [
      { name: 'Sample Sponsor A', logo: '', url: '', tier: '' },
      { name: 'Sample Sponsor B', logo: '', url: '', tier: '' },
      { name: 'Sample Sponsor C', logo: '', url: '', tier: '' },
    ],
  });
}
// 2人以上のチームのうち n 組を「結成」にする
async function formTeams(n) {
  const st = await api('/api/admin/state', { key: ADMIN_KEY });
  const teams = (st.teams || []).filter((t) => t.members.length >= 2 && !t.formedAt).slice(0, n);
  for (const t of teams) await adm('/api/admin/team-formed', { teamId: t.id, formed: true });
  return teams.length;
}

// ---------- 録画用の舞台（アプリを枠の中に映し、説明を添える）----------
let stageServer = null;
function startStage() {
  stageServer = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/__stage') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(fs.readFileSync(path.join(__dirname, 'stage.html')));
    }
    if (u.pathname.startsWith('/__audio/')) {
      res.writeHead(200, { 'Content-Type': 'audio/mp4' });
      return res.end(fs.readFileSync(path.join(WORK, path.basename(u.pathname))));
    }
    if (u.pathname === '/__save' && req.method === 'POST') {
      const f = path.join(WORK, path.basename(u.searchParams.get('name')));
      const ws = fs.createWriteStream(f);
      req.pipe(ws);
      ws.on('finish', () => { res.writeHead(200); res.end('ok'); });
      return;
    }
    const p = http.request({ host: '127.0.0.1', port: APP_PORT, path: req.url, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    p.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(p);
  });
  return new Promise((r) => stageServer.listen(STAGE_PORT, '127.0.0.1', r));
}

// ---------- Chrome（画面には出さない）----------
let chromeProc = null;
let ws = null;
let seq = 0;
const pending = new Map();
async function startChrome() {
  const args = [
    '--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${path.join(WORK, 'chrome-' + stamp + '-' + seq)}`,
    '--window-size=1280,720', '--force-device-scale-factor=1.5', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check',
    '--auto-accept-this-tab-capture',
    '--autoplay-policy=no-user-gesture-required', '--lang=ja',
  ];
  args.push('about:blank');
  chromeProc = spawn(CHROME, args, { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 80 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json();
      target = list.find((t) => t.type === 'page');
    } catch (e) {}
    if (!target) await sleep(150);
  }
  if (!target) throw new Error('chrome did not start');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
  };
  await cdp('Page.enable');
  await fitWindow();
}
// 録画の途中で画面の大きさが変わると動画が壊れるので、表示部分をちょうど 1280x720 に合わせる
async function fitWindow() {
  const { windowId } = await cdp('Browser.getWindowForTarget');
  for (let i = 0; i < 4; i++) {
    const [w, h, ow, oh] = await ev('[innerWidth, innerHeight, outerWidth, outerHeight]');
    if (w === 1280 && h === 720) return;
    await cdp('Browser.setWindowBounds', { windowId, bounds: { width: 1280 + (ow - w), height: 720 + (oh - h) } });
    await sleep(300);
  }
  console.log('  view:', await ev('[innerWidth, innerHeight, outerWidth, outerHeight].join(" ")'));
}
function cdp(method, params) {
  const id = ++seq;
  return new Promise((res, rej) => { pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
}
async function ev(expr) {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, userGesture: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
  return r.result.value;
}
// 舞台の中の操作：S('tap', '#btn') のように呼ぶ
const S = (fn, ...args) => {
  if (fn === 'cap') args[3] = voiceFile(`${args[1]}。${args[2]}`); // 説明文を読み上げる
  return ev(`S.${fn}(...${JSON.stringify(args)})`);
};
async function stopChrome() {
  try { ws.close(); } catch (e) {}
  if (chromeProc) chromeProc.kill();
  await sleep(600);
}

async function film(name, { layout, title, sub, kick }, run) {
  console.log(`▶ ${name}`);
  await startChrome();
  const q = new URLSearchParams({ layout, title, sub, kick });
  await cdp('Page.navigate', { url: `http://localhost:${STAGE_PORT}/__stage?${q}` });
  for (let i = 0; i < 50; i++) { if (await ev('!!window.S').catch(() => false)) break; await sleep(100); }
  await ev('document.fonts.ready.then(() => true)');
  await sleep(500);
  if (VOICE !== 'none') await S('audioInit');
  await S('capStart'); // 録画の許可を出すと表示部分の高さが変わるので、合わせ直してから録り始める
  await sleep(600);
  await fitWindow();
  await sleep(600);
  console.log('  rec:', await S('recStart'));
  // 表紙
  if (VOICE !== 'none') { await sleep(500); await S('say', voiceFile(`${title}。${sub}`)); await sleep(500); } else await sleep(2600);
  let err = null;
  try { await run(); } catch (e) { err = e; console.error('  ✖', e.message); }
  await sleep(1200);
  const tmp = `${name}-${stamp}.mp4`;
  console.log('  saved:', await S('recStop', tmp));
  await stopChrome();
  fs.mkdirSync(OUT, { recursive: true });
  const dst = path.join(OUT, `${name}.mp4`);
  fs.copyFileSync(path.join(WORK, tmp), dst);
  console.log('  →', dst, (fs.statSync(dst).size / 1e6).toFixed(1) + 'MB');
  if (err) throw err;
}

// ================= 4本の台本（2026-12-20：共通QR → ID番号でログインする流れ）=================
// 2枚以上の注文がある、注文ごとのCSV（同伴の受付を見せるため。架空の人）
const ORDERS_CSV = [
  'Order ID,Order date,Buyer first name,Buyer last name,Buyer email,Ticket quantity,Add-ons quantity,Payment status',
  '90000000001,2026-12-01,Taro,Yamada,taro@example.com,2,0,Eventbrite Completed',
  '90000000002,2026-12-01,Hanako,Suzuki,hanako@example.com,1,0,Eventbrite Completed',
  'TOTALS,,,,,3,0,',
].join('\n');
const loginId = (n) => api('/api/login-id', { method: 'POST', body: { number: String(n) } });

const scenarios = {
  // 動くかどうかだけを確かめる短い録画
  async test() {
    await startApp('test');
    await importCsv();
    await film('test', { layout: 'phone', title: 'テスト', sub: 'test', kick: 'Test' }, async () => {
      await S('cover', false);
      await S('go', '/');
      await S('cap', '1', 'テスト', '録画できるかを確かめています。');
    });
  },

  async participant() {
    await startApp('participant');
    await importCsv();
    await seedSettings();
    await adm('/api/admin/close'); // 次に受付した2人が、同じチームになるようにする
    const emma = await checkin(0);
    let liam = null;
    await film('1_参加者の使い方', { layout: 'phone', title: '参加者の使い方', sub: '共通のQRを読み取って、ID番号で入る', kick: 'For Guests · 参加者' }, async () => {
      await S('go', '/');
      await S('cover', false);
      await S('cap', '1', '受付をする', '受付でチケットのQRを見せます。受付が済むと、会場のスクリーンに、あなたの名前とID番号が出ます。');
      await S('cap', '2', '共通のQRを読み取る', 'スクリーンや受付に貼ってある共通のQRを、スマホのカメラで読み取ります。このページが開きます。アプリを入れる必要はありません。');
      await S('cap', '3', 'ID番号を入れる', 'スクリーンで、自分の名前の横に出ている番号を入れて、入るを押します。');
      await S('type', '#idNum', String(emma.number));
      await S('tap', '#idForm button');
      await S('wait', '#myNum');
      await S('hideDot');
      await sleep(1200);
      await S('cap', '4', 'あなたのページ', '上に、あなたの名前とID番号が出ます。ログインすると、スクリーンの一覧からあなたの名前は消えます。');
      await S('cap', '5', 'キャラクター', 'あなたのキャラクターです。同じキャラクターの人が、会場にもう1人います。その人があなたのお相手です。');
      await S('show', '#teamCard');
      await S('cap', '6', 'お相手を待つ', 'お相手がまだ受付していない間は、お待ちくださいと出ます。お相手が受付すると、画面が自動で切り替わります。');
      liam = await checkin(1);
      await S('wait', '#pNum');
      await S('show', '#teamCard');
      await sleep(1500);
      await S('cap', '7', 'お相手のID番号を入れる', '会場で同じキャラクターの人を見つけたら、お相手のID番号を入れて、確認を押します。');
      await S('type', '#pNum', String(liam.number));
      await S('tap', '#pForm button');
      await sleep(1000);
      await S('cap', '8', 'お相手にも入れてもらう', 'お相手にも、あなたのID番号を入れてもらいます。2人とも入れると、チーム結成です。');
      await api('/api/me/confirm', { method: 'POST', body: { number: String(emma.number) }, token: liam.token });
      await S('wait', '.formed');
      await S('show', '.formed');
      await S('hideDot');
      await sleep(1500);
      await S('cap', '9', 'GAMES', '右下のGAMESを押すと、ゲームが上から順に並んでいます。司会の案内に合わせて、参加するを押します。');
      await S('tap', '#tabs [data-go="games"]');
      await S('hideDot');
      await sleep(2500);
      await S('cap', '10', 'プログラムとスポンサー', '下のボタンで、当日のプログラムやスポンサーの紹介も見られます。右上のボタンで英語に切り替えられます。');
      await S('tap', '#tabs [data-go="program"]'); await sleep(1800);
      await S('tap', '#tabs [data-go="sponsors"]'); await sleep(1800);
      await S('tap', '#tabs [data-go="home"]');
      await S('top');
      await S('cap', '', '以上です', '困ったときは、受付のスタッフに声をかけてください。');
    });
  },

  async staff() {
    await startApp('staff');
    await importCsv();
    await api('/api/admin/import', { method: 'POST', body: ORDERS_CSV, raw: true, key: ADMIN_KEY });
    await seedSettings();
    for (let i = 8; i < 19; i++) await checkin(i); // すでに何人か受付済みの状態から始める
    await film('2_受付スタッフの使い方', { layout: 'phone', title: '受付スタッフの使い方', sub: 'チケットを読み取って、ID番号を伝える', kick: 'For Staff · 受付' }, async () => {
      await S('fakeCam', PEOPLE[0].barcode); // カメラには、にせのチケット（QR）を映す
      await S('go', '/staff');
      await S('cover', false);
      await S('cap', '1', '受付の画面を開く', '受付用のURLを自分のスマホで開き、配られたスタッフ用パスワードを入れます。');
      await S('type', '#pw', STAFF_KEY);
      await S('tap', '#loginForm button');
      await S('wait', '#camBtn');
      await S('cap', '2', 'チケットのQRを読み取る', 'カメラを起動を押し、参加者のチケットのQRを枠の中に入れます。読み取れると、自動で受付されます。');
      await S('tap', '#camBtn');
      await S('hideDot');
      await S('wait', '#rName', null, 20000);
      await sleep(1000);
      await S('cap', '3', 'ID番号を伝える', '画面に大きく出るのが、その人のID番号です。スクリーンのQRを読み取って、この番号を入れてください、と伝えます。');
      await S('show', '#rNum');
      await sleep(800);
      await S('cap', '4', 'キャラクター', 'その人のキャラクターも出ます。終わったら、次の人へを押します。');
      await S('tap', '#nextBtn');
      await S('click', '#camBtn'); // カメラを止める
      await S('top');
      await S('cap', '5', '2枚以上の注文と同伴の方', '2枚以上買った人のチケットは、同じQRをもう一度読み取ると、2人目が同伴として受付されます。お名前を聞いて入れ、名前を保存を押します。');
      await S('js', `document.querySelector('details') && (document.querySelector('details').open = true)`);
      await S('type', '#code', '90000000001');
      await S('tap', '#codeForm button');
      await S('wait', '#rName');
      await S('tap', '#nextBtn');
      await S('click', '#camBtn');
      await S('js', `document.querySelector('details') && (document.querySelector('details').open = true)`);
      await S('type', '#code', '90000000001');
      await S('tap', '#codeForm button');
      await S('wait', '#renameForm:not(.hidden)');
      await S('type', '#rnFirst', 'Jiro');
      await S('type', '#rnLast', 'Yamada');
      await S('tap', '#renameForm button');
      await S('hideDot');
      await sleep(2200);
      await S('tap', '#nextBtn');
      await S('click', '#camBtn');
      await S('cap', '6', 'QRが読めないとき', 'QRが読めないときを開くと、名前やメール、注文番号で探せます。出てきた人を押すと受付されます。');
      await S('js', `document.querySelector('details') && (document.querySelector('details').open = true)`);
      await S('type', '#q', 'Liam');
      await S('tap', '#searchForm button');
      await S('tap', '.pick');
      await S('wait', '#rName');
      await S('hideDot');
      await sleep(2000);
      await S('tap', '#nextBtn');
      await S('click', '#camBtn');
      await S('cap', '7', 'IDで入れない人がいたら', '受付画面の、うまくいかない人にはこのQR、を開いて、そのQRを読み取ってもらうと、すぐに本人のページが開きます。');
      await S('cap', '8', 'リストに無い人が来たとき', '当日券や招待の人は、必ず運営代表者の許可をもらってから、リストに無い人を追加で受付します。');
      await S('js', `document.querySelector('details') && (document.querySelector('details').open = true)`);
      await S('tap', '#walkBtn');
      await S('type', '#wFirst', 'Hana');
      await S('type', '#wLast', 'Guest');
      await S('tap', '#walkForm button');
      await S('wait', '#rName');
      await S('hideDot');
      await sleep(2500);
      await S('tap', '#nextBtn');
      await S('click', '#camBtn');
      await S('top');
      await S('cap', '', '以上です', '受付済みの人数は、画面の上にいつも出ています。困ったときは、運営代表者に声をかけてください。');
    });
  },

  async admin() {
    await startApp('admin');
    await seedSettings();
    await film('3_管理画面の使い方', { layout: 'wide', title: '管理画面の使い方', sub: '当日の状況を見て、全体を動かす', kick: 'For|Organiser|管理画面' }, async () => {
      await S('go', '/admin');
      await S('cover', false);
      await S('cap', '1', '管理画面を開く', 'パソコンで管理画面のURLを開き、管理者パスワードでログインします。');
      await S('type', '#pw', ADMIN_KEY);
      await S('tap', '#loginForm button');
      await S('wait', '#nav');
      await S('cap', '2', '参加者のCSVを取り込む', 'Eventbrite から書き出したCSVを選び、確認で人数を見てから、取り込むを押します。注文ごとのCSVでも、参加者ごとのCSVでも取り込めます。');
      await S('tap', '#nav button', 'CSV取り込み');
      await S('file', '#csvFile', 'eventbrite_attendees.csv', CSV);
      await S('tap', '#csvPreview');
      await sleep(1800);
      await S('tap', '#csvImport');
      await sleep(1800);
      for (let i = 0; i < 22; i++) { const a = await checkin(i); if (i < 12) await loginId(a.number); }
      await formTeams(5);
      await S('cap', '3', '受付とチーム結成の状況', '状況では、受付した人数とチームの結成の様子が分かります。数字は自動で更新されます。');
      await S('tap', '#nav button', '状況');
      for (let i = 22; i < 26; i++) { await checkin(i); await sleep(600); }
      await sleep(1200);
      await S('cap', '4', '参加者とログイン状況', '参加者では、名前で探して、受付や、ログインしたかどうかが分かります。');
      await S('tap', '#nav button', '参加者');
      await S('type', '#pplQ', 'Sample1');
      await sleep(1500);
      await S('cap', '5', 'ログイン解除', 'スマホを変えた人や、すでにログイン済みと出て入れない人は、ログイン解除を押すと、ID番号でもう一度入れます。');
      await S('show', '#pplList [data-relog]');
      await sleep(1500);
      await S('cap', '6', 'チームを確認する', 'チームでは、相手待ちの人やまだ結成していないチームを絞り込めます。うまくいかないチームは、結成にするで結成にできます。');
      await S('tap', '#nav button', 'チーム');
      await S('select', '#teamFilter', 'searching');
      await sleep(1500);
      await S('cap', '7', 'スクリーンと共通QR', 'スクリーンでは、会場の画面を切り替えます。開場中は受付案内を映します。参加者用の共通QRは、ここから印刷して掲示できます。');
      await S('tap', '#nav button', 'スクリーン');
      await S('tap', '#scrBtns [data-m="checkin"]');
      await sleep(1500);
      await S('cap', '8', 'GAMESとプログラム', '設定では、参加者のGAMESに並ぶゲームや、プログラム、スポンサーを変えられます。変えたら設定を保存を押します。');
      await S('tap', '#nav button', '設定');
      await S('show', '#gameEd');
      await sleep(2200);
      await S('cap', '9', '締め切り処理', '受付がほぼ終わったら、状況の締め切り処理をするを押します。相手待ちの人どうしを自動で組ませます。');
      await S('tap', '#nav button', '状況');
      await S('tap', '#closeBtn');
      await sleep(2800);
      await S('cap', '10', 'テスト用の参加者', '練習のときは、テストで架空の参加者を作れます。本番の前に、必ずすべて消すを押してください。');
      await S('tap', '#nav button', 'テスト');
      await S('hideDot');
      await sleep(2200);
      await S('cap', '', '以上です', '管理画面を使うのは、開発者と運営代表者の2人だけです。パスワードは他の人に伝えないでください。');
    });
  },

  async screen() {
    await startApp('screen');
    await importCsv();
    await seedSettings();
    const people = [];
    for (let i = 0; i < 14; i++) people.push(await checkin(i));
    await adm('/api/admin/screen', { mode: 'checkin', auto: false });
    await film('4_会場スクリーンの使い方', { layout: 'wide', title: '会場スクリーンの使い方', sub: 'プロジェクターに映す画面', kick: 'Venue|Screen|スクリーン' }, async () => {
      await S('go', '/screen');
      await S('cover', false);
      await S('cap', '1', 'スクリーン用の画面を開く', 'プロジェクターにつないだパソコンで、スクリーン用のURLを開きます。パスワードはいりません。F キーで全画面になります。');
      await S('cap', '2', '受付案内', '開場中はこの画面です。左が参加者用の共通QR、右が、受付が済んでまだログインしていない人の名前とID番号です。');
      for (let i = 14; i < 18; i++) { people.push(await checkin(i)); await sleep(700); }
      await S('cap', '3', '受付するとすぐ出る', '受付をすると、名前とID番号がすぐに増えます。人数が多いときは、自動で流れます。');
      for (const a of people.slice(0, 6)) { await loginId(a.number); await sleep(500); }
      await S('cap', '4', 'ログインすると消える', '参加者がID番号でログインすると、その人は一覧から自動で消えます。残っている人だけが表示されるので、自分の名前を見つけやすくなります。');
      await adm('/api/admin/screen', { mode: 'stats' });
      await sleep(1200);
      await S('cap', '5', '管理画面から切り替える', '映す内容は、管理画面のスクリーンのボタンで切り替えます。これは受付と結成の状況です。');
      await adm('/api/admin/screen', { mode: 'program' });
      await sleep(1200);
      await S('cap', '6', 'プログラムとスポンサー', '当日のプログラムや、スポンサーの紹介も映せます。');
      await adm('/api/admin/screen', { mode: 'sponsors' }); await sleep(3000);
      await adm('/api/admin/screen', { mode: 'message', message: 'まもなく乾杯です！\nToast in 5 minutes!' });
      await sleep(1200);
      await S('cap', '7', 'お知らせ', '管理画面で入力した文章を、大きく映せます。');
      await S('cap', '8', '手元のキーで切り替える', '管理画面が使えないときは、スクリーンのパソコンで数字キーを押して切り替えられます。7 が受付案内、5 がビンゴ、0 で管理画面の指示に戻ります。');
      await S('key', '7'); await sleep(2500);
      await S('key', '3'); await sleep(2000);
      await S('key', '0'); await sleep(1500);
      await adm('/api/admin/screen', { mode: 'checkin' });
      await sleep(1500);
      await S('cap', '', '以上です', '開場前に、全画面にして受付案内を映しておきましょう。');
    });
  },
};

(async () => {
  const names = process.argv.slice(2);
  const todo = names.length ? names : ['participant', 'staff', 'admin', 'screen'];
  await startStage();
  let failed = false;
  for (const n of todo) {
    try { await scenarios[n](); } catch (e) { failed = true; console.error(`✖ ${n}:`, e.message); await stopChrome().catch(() => {}); }
  }
  if (appProc) appProc.kill();
  stageServer.close();
  process.exit(failed ? 1 : 0);
})();
