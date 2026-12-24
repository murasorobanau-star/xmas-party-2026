'use strict';
// クリスマスパーティー2026 受付・チーム結成・会場スクリーン用サーバー（依存パッケージは QR 用のブラウザライブラリのみ）
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const core = require('./lib/core');
const { readAttendees } = require('./lib/csv');
const { character } = require('./lib/characters');

const PORT = Number(process.env.PORT) || 3100;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin2026';
const STAFF_PASSWORD = process.env.STAFF_PASSWORD || 'staff2026';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'state.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const PUBLIC_DIR = path.join(__dirname, 'public');

if (!process.env.ADMIN_PASSWORD || !process.env.STAFF_PASSWORD) {
  // Render などインターネット上では、初期パスワードのまま動かさない
  if (process.env.RENDER) {
    console.error('ADMIN_PASSWORD と STAFF_PASSWORD を Render の Environment で設定してください。初期パスワードでは起動しません。');
    process.exit(1);
  }
  console.warn('⚠ ADMIN_PASSWORD / STAFF_PASSWORD が未設定です。初期値で動いています。本番では必ず設定してください。');
}

// ---------- 状態と保存 ----------
let S = core.emptyState();
const DEFAULT_SETTINGS = core.emptyState().settings;
try {
  const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const base = core.emptyState();
  S = { ...base, ...saved, settings: { ...base.settings, ...saved.settings }, screen: { ...base.screen, ...saved.screen } };
  // 以前の保存データでプログラムやスポンサー動画が空なら、用意してある内容を使う
  if (!Array.isArray(S.settings.program) || !S.settings.program.length) S.settings.program = base.settings.program;
  S.settings.sponsorVideos = Array.isArray(S.settings.sponsorVideos) ? core.normVideos(S.settings.sponsorVideos, base.settings.sponsorVideos) : base.settings.sponsorVideos;
  // ゲームショーの本番の場所が変わった（古い場所は転送されるが、転送で名前の受け渡しが消える）ので、保存済みの設定も新しい場所に直す
  for (const g of S.settings.games || []) {
    for (const k of ['url', 'host']) if (g[k]) g[k] = g[k].replace('gc-christmas-game-preview.onrender.com', 'gold-coast-christmas-game.onrender.com');
  }
  console.log(`状態を復元しました（参加者 ${Object.keys(S.attendees).length} 人 / チーム ${Object.keys(S.teams).length}）`);
} catch {}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DATA_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(S));
      fs.renameSync(tmp, DATA_FILE);
    } catch (e) {
      console.error('保存に失敗:', e.message);
    }
  }, 200);
}
// 5分ごとに予備を取る（backup-0〜5 を順に上書き。30分前まで戻れる）
let backupSlot = 0;
setInterval(() => {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(path.join(DATA_DIR, `backup-${backupSlot}.json`), JSON.stringify(S));
    backupSlot = (backupSlot + 1) % 6;
  } catch (e) {
    console.error('予備の保存に失敗:', e.message);
  }
}, 5 * 60 * 1000).unref();

const attempts = new Map(); // 番号入力ミスの回数（メモリのみ）
const loginHits = new Map(); // ip -> [時刻]

// ---------- リアルタイム配信（SSE） ----------
const clients = new Set(); // { res, token, role, lastMe }
let flushTimer = null;
function changed() {
  S.seq++;
  save();
  if (flushTimer) return;
  flushTimer = setTimeout(flush, 300);
}
function send(c, event, data) {
  try {
    c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {}
}
function flush() {
  flushTimer = null;
  const pub = publicView();
  const pubStr = JSON.stringify(pub);
  const byToken = tokenIndex();
  const arr = JSON.stringify(core.arrivals(S));
  for (const c of clients) {
    if (c.lastPub !== pubStr) { send(c, 'public', pub); c.lastPub = pubStr; }
    // 受付済み・未ログインの名前は、会場スクリーンにだけ送る
    if (c.role === 'screen' && c.lastArr !== arr) { c.res.write(`event: arrivals\ndata: ${arr}\n\n`); c.lastArr = arr; }
    if (c.role === 'staff' || c.role === 'admin') send(c, 'changed', { seq: S.seq });
    if (c.token) {
      const a = byToken.get(c.token);
      const me = a ? core.meView(S, a) : null;
      const s = JSON.stringify(me);
      if (s !== c.lastMe) { send(c, 'me', me); c.lastMe = s; }
    }
  }
}
setInterval(() => { for (const c of clients) { try { c.res.write(': ping\n\n'); } catch {} } }, 20000).unref();

function tokenIndex() {
  const m = new Map();
  for (const a of Object.values(S.attendees)) if (a.token) m.set(a.token, a);
  return m;
}

function publicView() {
  const st = S.settings;
  return {
    eventName: st.eventName,
    venue: st.venue,
    date: st.date,
    // 空のときは、作成済みのビンゴのURLを使う
    bingoUrl: st.bingoUrl || DEFAULT_SETTINGS.bingoUrl,
    bingoScreenUrl: st.bingoScreenUrl || DEFAULT_SETTINGS.bingoScreenUrl,
    games: (st.games || []).filter((g) => g.url).map(({ ja, en, url }) => ({ ja, en, url })),
    joinUrl: st.joinUrl || PUBLIC_URL,
    program: st.program,
    sponsors: st.sponsors,
    sponsorVideos: core.normVideos(st.sponsorVideos, DEFAULT_SETTINGS.sponsorVideos),
    stats: core.stats(S),
    screen: S.screen,
  };
}

// ---------- 入出力の小道具 ----------
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJSON(req) {
  const b = await readBody(req);
  if (!b.length) return {};
  return JSON.parse(b.toString('utf8'));
}
function safeEq(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function roleOf(req) {
  const k = req.headers['x-key'];
  if (safeEq(k, ADMIN_PASSWORD)) return 'admin';
  if (safeEq(k, STAFF_PASSWORD)) return 'staff';
  return null;
}
function originOf(req) {
  if (PUBLIC_URL) return PUBLIC_URL;
  const proto = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
  return `${proto}://${req.headers.host}`;
}
function ipOf(req) {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
}

// スタッフ・管理者に見せる参加者の形
function staffAttendee(a, req) {
  const t = S.teams[a.teamId];
  return {
    id: a.id,
    name: core.fullName(a),
    firstName: a.firstName,
    lastName: a.lastName,
    email: a.email,
    orderNo: a.orderNo,
    barcode: a.barcode,
    ticketType: a.ticketType,
    cancelled: a.cancelled,
    inLatestImport: a.inLatestImport,
    source: a.source,
    checkedInAt: a.checkedInAt,
    loggedInAt: a.loggedInAt || null,
    number: a.number,
    teamId: a.teamId,
    character: t ? character(t.charIdx) : null,
    // 同じ注文でまだ受付していない人（同行者）。受付画面で「同じ注文の次の人」を出すため
    pendingMates: core.orderMates(S, a).map((m) => ({ id: m.id, name: core.fullName(m) })),
    loginUrl: a.token && req ? `${originOf(req)}/?t=${a.token}` : null,
  };
}

function adminView(req) {
  const teams = Object.values(S.teams)
    .map((t) => ({
      id: t.id,
      character: character(t.charIdx),
      formedAt: t.formedAt,
      createdAt: t.createdAt,
      members: t.members.map((id) => {
        const a = S.attendees[id];
        return { id, name: core.fullName(a), number: a.number, confirmed: t.confirmed.includes(id), checkedInAt: a.checkedInAt };
      }),
    }))
    .sort((a, b) => a.createdAt - b.createdAt);
  return {
    stats: core.stats(S),
    closed: S.closed,
    settings: S.settings,
    screen: S.screen,
    teams,
    attendees: Object.values(S.attendees).map((a) => staffAttendee(a, req)),
    log: S.log.slice(0, 100),
  };
}

function exportCSV() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['姓', '名', 'メール', '注文番号', 'バーコード', '受付', '受付時刻', 'ログイン', 'ID番号（マイ番号）', 'キャラクター', 'チーム結成', 'チームの相手']];
  for (const a of Object.values(S.attendees)) {
    const t = S.teams[a.teamId];
    const mates = t ? t.members.filter((id) => id !== a.id).map((id) => `${core.fullName(S.attendees[id])} #${S.attendees[id].number}`).join(' / ') : '';
    rows.push([
      a.lastName, a.firstName, a.email, a.orderNo, a.barcode,
      a.checkedInAt ? '済' : '', a.checkedInAt ? new Date(a.checkedInAt).toLocaleString('ja-JP') : '',
      a.loggedInAt ? '済' : '', a.number || '', t ? character(t.charIdx).ja : '', t && t.formedAt ? '済' : '', mates,
    ]);
  }
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

// ---------- ルーティング ----------
const routes = {};
const on = (method, p, role, fn) => { routes[`${method} ${p}`] = { role, fn }; };

on('GET', '/api/public', null, (req, res) => json(res, 200, publicView()));

on('GET', '/api/me', null, (req, res) => {
  const a = tokenIndex().get(req.headers['x-token']);
  if (!a) return json(res, 401, { error: 'invalid_token' });
  // 受付スタッフのQRから入った人も、ここで「ログイン済み」になり、スクリーンの一覧から消える
  if (core.markLoggedIn(S, a)) changed();
  json(res, 200, core.meView(S, a));
});

function tooMany(req) {
  const ip = ipOf(req);
  const now = Date.now();
  const hits = (loginHits.get(ip) || []).filter((t) => now - t < 60000);
  hits.push(now);
  loginHits.set(ip, hits);
  // 会場では200人近くが同じWi-Fi（同じIP）からログインするので、上限は多めにする
  return hits.length > 300;
}

// 会場の共通QR → 参加者ページで、自分で名前を入れて登録する（受付なし）
on('POST', '/api/register', null, async (req, res) => {
  if (tooMany(req)) return json(res, 429, { error: 'too_many' });
  const { name } = await readJSON(req);
  const r = core.selfRegister(S, { name });
  if (!r.ok) return json(res, 400, r);
  changed();
  json(res, 200, { token: r.attendee.token, me: core.meView(S, r.attendee) });
});

// （以前の流れ）受付で伝えたID番号を入れてログインする
on('POST', '/api/login-id', null, async (req, res) => {
  if (tooMany(req)) return json(res, 429, { error: 'too_many' });
  const { number } = await readJSON(req);
  const r = core.loginById(S, number);
  if (!r.ok) return json(res, r.error === 'missing' ? 400 : r.error === 'not_found' ? 404 : 409, r);
  changed();
  json(res, 200, { token: r.attendee.token, me: core.meView(S, r.attendee) });
});

on('POST', '/api/me/confirm', null, async (req, res) => {
  const a = tokenIndex().get(req.headers['x-token']);
  if (!a) return json(res, 401, { error: 'invalid_token' });
  const { number } = await readJSON(req);
  const r = core.confirmPartner(S, a.id, number, { attempts });
  if (r.ok) changed();
  json(res, r.ok ? 200 : 400, r.ok ? { ok: true, formed: r.formed, already: r.already, partner: r.partner ? { firstName: r.partner.firstName, number: r.partner.number } : null, me: core.meView(S, a) } : r);
});

// 端末を変えた・記憶が消えた人向け: 注文番号とメールでログインし直す
on('POST', '/api/login', null, async (req, res) => {
  if (tooMany(req)) return json(res, 429, { error: 'too_many' });
  const { orderNo, email } = await readJSON(req);
  const o = String(orderNo || '').replace(/\s/g, '');
  const e = String(email || '').trim().toLowerCase();
  if (!o || !e) return json(res, 400, { error: 'missing' });
  const list = Object.values(S.attendees).filter((a) => a.orderNo === o && a.email === e);
  if (!list.length) return json(res, 404, { error: 'not_found' });
  const ready = list.filter((a) => a.checkedInAt && a.token);
  if (!ready.length) return json(res, 403, { error: 'not_checked_in' });
  // 同じ注文に複数枚ある場合は、名前で選んでもらう
  if (ready.length > 1) return json(res, 200, { choose: ready.map((a) => ({ firstName: a.firstName, lastName: a.lastName, token: a.token })) });
  json(res, 200, { token: ready[0].token });
});

on('GET', '/api/events', null, (req, res, url) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  // スタッフ・管理者の接続には「変わった」という通知だけを送る（中身は鍵付きのAPIで取り直す）
  const role = ['staff', 'admin', 'screen'].includes(url.searchParams.get('role')) ? url.searchParams.get('role') : null;
  const c = { res, token: url.searchParams.get('t') || null, role, lastPub: null, lastMe: null, lastArr: null };
  clients.add(c);
  const pub = publicView();
  send(c, 'public', pub);
  c.lastPub = JSON.stringify(pub);
  if (role === 'screen') {
    c.lastArr = JSON.stringify(core.arrivals(S));
    c.res.write(`event: arrivals\ndata: ${c.lastArr}\n\n`);
  }
  if (c.token) {
    const a = tokenIndex().get(c.token);
    const me = a ? core.meView(S, a) : null;
    send(c, 'me', me);
    c.lastMe = JSON.stringify(me);
  }
  req.on('close', () => clients.delete(c));
});

// --- スタッフ（受付） ---
on('POST', '/api/staff/auth', 'staff', (req, res) => json(res, 200, { ok: true, role: roleOf(req) }));

on('POST', '/api/staff/lookup', 'staff', async (req, res) => {
  const { code } = await readJSON(req);
  json(res, 200, { results: core.lookupCode(S, code).map((a) => staffAttendee(a, req)) });
});

on('GET', '/api/staff/search', 'staff', (req, res, url) => {
  json(res, 200, { results: core.search(S, url.searchParams.get('q')).map((a) => staffAttendee(a, req)) });
});

on('POST', '/api/staff/checkin', 'staff', async (req, res) => {
  const { attendeeId } = await readJSON(req);
  const r = core.checkIn(S, attendeeId, { by: roleOf(req) });
  if (!r.ok) return json(res, 404, r);
  if (!r.already) changed();
  json(res, 200, { ok: true, already: r.already, attendee: staffAttendee(r.attendee, req) });
});

on('POST', '/api/staff/walkin', 'staff', async (req, res) => {
  const body = await readJSON(req);
  const r = core.addWalkIn(S, body);
  if (!r.ok) return json(res, 400, r);
  const c = core.checkIn(S, r.attendee.id, { by: roleOf(req) });
  changed();
  json(res, 200, { ok: true, already: false, attendee: staffAttendee(c.attendee, req) });
});

// 同行者の名前を入れる（注文CSVの2人目以降は名前が「同伴」になっているため）
on('POST', '/api/staff/rename', 'staff', async (req, res) => {
  const { attendeeId, firstName, lastName } = await readJSON(req);
  const r = core.rename(S, attendeeId, { firstName, lastName });
  if (!r.ok) return json(res, 400, r);
  changed();
  json(res, 200, { ok: true, attendee: staffAttendee(r.attendee, req) });
});

// --- 管理者 ---
on('GET', '/api/admin/state', 'admin', (req, res) => json(res, 200, adminView(req)));

on('POST', '/api/admin/import', 'admin', async (req, res) => {
  const text = (await readBody(req, 10e6)).toString('utf8');
  const parsed = readAttendees(text);
  const url = new URL(req.url, 'http://x');
  if (url.searchParams.get('dry') === '1') {
    return json(res, 200, { preview: true, columns: parsed.columns, count: parsed.records.length, sample: parsed.records.slice(0, 5), warnings: parsed.warnings });
  }
  const r = core.importRecords(S, parsed.records);
  changed();
  json(res, 200, { ok: true, ...r, columns: parsed.columns, warnings: parsed.warnings });
});

on('POST', '/api/admin/close', 'admin', (req, res) => { const r = core.closeOut(S); changed(); json(res, 200, r); });
on('POST', '/api/admin/reopen', 'admin', (req, res) => {
  S.closed = false;
  core.addLog(S, Date.now(), '締め切りを解除しました');
  changed();
  json(res, 200, { ok: true });
});

// テスト用の参加者を作る・消す（受付のカメラなどを本番前に試すため）
on('POST', '/api/admin/test-guests', 'admin', async (req, res) => {
  const b = await readJSON(req);
  const r = b.action === 'clear' ? core.clearTestGuests(S) : core.addTestGuests(S, b.count);
  changed();
  json(res, 200, r);
});

on('POST', '/api/admin/undo-checkin', 'admin', async (req, res) => {
  const { attendeeId } = await readJSON(req);
  const r = core.undoCheckIn(S, attendeeId);
  if (r.ok) changed();
  json(res, r.ok ? 200 : 400, r);
});

on('POST', '/api/admin/reset-login', 'admin', async (req, res) => {
  const { attendeeId } = await readJSON(req);
  const r = core.resetLogin(S, attendeeId);
  if (r.ok) changed();
  json(res, r.ok ? 200 : 400, r);
});

on('POST', '/api/admin/move', 'admin', async (req, res) => {
  const { attendeeId, teamId } = await readJSON(req);
  const r = core.moveMember(S, attendeeId, teamId || null);
  if (r.ok) changed();
  json(res, r.ok ? 200 : 400, { ok: r.ok, error: r.error });
});

on('POST', '/api/admin/team-formed', 'admin', async (req, res) => {
  const { teamId, formed } = await readJSON(req);
  const r = core.setTeamFormed(S, teamId, !!formed);
  if (r.ok) changed();
  json(res, r.ok ? 200 : 400, r);
});

on('POST', '/api/admin/settings', 'admin', async (req, res) => {
  const b = await readJSON(req);
  const st = S.settings;
  for (const k of ['eventName', 'venue', 'date', 'bingoUrl', 'bingoScreenUrl', 'joinUrl']) if (typeof b[k] === 'string') st[k] = b[k].trim();
  if (Array.isArray(b.program)) {
    st.program = b.program.slice(0, 50).map((p) => ({ time: String(p.time || ''), ja: String(p.ja || ''), en: String(p.en || '') }));
  }
  if (Array.isArray(b.games)) {
    st.games = b.games.slice(0, 30).map((g) => ({ ja: String(g.ja || '').trim(), en: String(g.en || '').trim(), url: String(g.url || '').trim(), host: String(g.host || '').trim() })).filter((g) => g.ja || g.en || g.url);
  }
  if (Array.isArray(b.sponsorVideos)) {
    st.sponsorVideos = core.normVideos(b.sponsorVideos, DEFAULT_SETTINGS.sponsorVideos);
  }
  if (Array.isArray(b.sponsors)) {
    st.sponsors = b.sponsors.slice(0, 50).map((s) => ({ name: String(s.name || ''), logo: String(s.logo || ''), url: String(s.url || ''), tier: String(s.tier || '') }));
  }
  core.addLog(S, Date.now(), '設定を保存しました');
  changed();
  json(res, 200, { ok: true, settings: st });
});

on('POST', '/api/admin/screen', 'admin', async (req, res) => {
  const b = await readJSON(req);
  const modes = ['checkin', 'stats', 'program', 'sponsors', 'bingo', 'message', 'welcome'];
  if (modes.includes(b.mode)) S.screen.mode = b.mode;
  if (typeof b.auto === 'boolean') S.screen.auto = b.auto;
  if (typeof b.message === 'string') S.screen.message = b.message.slice(0, 200);
  changed();
  json(res, 200, { ok: true, screen: S.screen });
});

const IMG_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/gif': 'gif' };
on('POST', '/api/admin/upload', 'admin', async (req, res) => {
  const ext = IMG_TYPES[String(req.headers['content-type'] || '').split(';')[0]];
  if (!ext) return json(res, 400, { error: 'unsupported_type' });
  const buf = await readBody(req, 3e6);
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext;
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  json(res, 200, { ok: true, url: '/uploads/' + name });
});

on('GET', '/api/admin/export.csv', 'admin', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="attendees.csv"' });
  res.end(exportCSV());
});

// ---------- 静的ファイル ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const PAGES = { '/': 'index.html', '/staff': 'staff.html', '/admin': 'admin.html', '/screen': 'screen.html' };
const VENDOR = {
  '/vendor/jsQR.js': path.join(__dirname, 'node_modules/jsqr/dist/jsQR.js'),
  '/vendor/qrcode.js': path.join(__dirname, 'node_modules/qrcode-generator/qrcode.js'),
  '/lib/characters.js': path.join(__dirname, 'lib/characters.js'),
};

function serveFile(res, file, extraHeaders = {}) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...extraHeaders });
    res.end(data);
  });
}

// ---------- スポンサー動画を、このサイトから配る ----------
// Google ドライブの動画を一度だけ取りに行ってディスクに保存し、以後はここから配る（Google の画面に移らず、その場で再生できる）。
// 設定に入っている動画だけを扱う（他の動画を取りに行く中継には使わせない）。
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const mediaJobs = new Map();
function driveIdOf(u) { return (String(u).match(/(?:file\/d\/|id=)([\w-]{10,})/) || [])[1]; }
function allowedVideoIds() {
  return new Set(core.normVideos(S.settings.sponsorVideos, DEFAULT_SETTINGS.sponsorVideos).map((v) => driveIdOf(v.url)).filter(Boolean));
}
async function fetchDriveVideo(id) {
  const file = path.join(MEDIA_DIR, id + '.mp4');
  if (fs.existsSync(file)) return file;
  if (mediaJobs.has(id)) return mediaJobs.get(id);
  const job = (async () => {
    const r = await fetch(`https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('video/')) throw new Error('not_video');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 80 * 1024 * 1024) throw new Error('too_big');
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, file);
    return file;
  })().finally(() => mediaJobs.delete(id));
  mediaJobs.set(id, job);
  return job;
}
async function serveSponsorVideo(req, res, id) {
  if (!/^[\w-]{10,}$/.test(id) || !allowedVideoIds().has(id)) { res.writeHead(404); return res.end(); }
  let file;
  try { file = await fetchDriveVideo(id); } catch (e) { console.error('動画の取得に失敗:', id, e.message); res.writeHead(502); return res.end(); }
  const size = fs.statSync(file).size;
  const head = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    let start = m[1] ? +m[1] : size - +m[2];
    let end = m[1] && m[2] ? +m[2] : size - 1;
    if (start < 0 || start >= size || end < start) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    end = Math.min(end, size - 1);
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, 'Content-Length': size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const route = routes[`${req.method} ${p}`];
  if (route) {
    if (route.role) {
      const r = roleOf(req);
      if (!r || (route.role === 'admin' && r !== 'admin')) return json(res, 401, { error: 'unauthorized' });
    }
    try {
      await route.fn(req, res, url);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) json(res, e.message === 'too_large' ? 413 : 400, { error: e.message === 'too_large' ? 'too_large' : 'bad_request' });
    }
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 404, { error: 'not_found' });
  if (p.startsWith('/media/sponsor/')) return serveSponsorVideo(req, res, p.slice('/media/sponsor/'.length).replace(/\.mp4$/, ''));
  if (PAGES[p]) return serveFile(res, path.join(PUBLIC_DIR, PAGES[p]));
  if (VENDOR[p]) return serveFile(res, VENDOR[p]);
  if (p.startsWith('/uploads/')) {
    const f = path.join(UPLOAD_DIR, path.basename(p));
    return serveFile(res, f, { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" });
  }
  const f = path.normalize(path.join(PUBLIC_DIR, p));
  if (!f.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  serveFile(res, f);
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`🎄 http://localhost:${PORT}  （参加者 /  受付 /staff  管理 /admin  スクリーン /screen）`);
  });
}
module.exports = { server };
