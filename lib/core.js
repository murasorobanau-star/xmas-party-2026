'use strict';
// 受付・キャラクター割り当て・チーム結成のロジック（サーバーから呼ぶ。入出力は state オブジェクトのみ）
const crypto = require('crypto');
const { character, BASE } = require('./characters');
const { normCode } = require('./csv');

const FRIEND_GAP_MS = 3 * 60 * 1000; // 一緒に受付した友人同士を組ませないため、3分以上前に受付した人を優先して相手にする
const MAX_OPEN = 6; // 相手待ちがこれ以上いたら、待ち時間に関係なく組ませる
const WRONG_LIMIT = 5; // 番号の入力ミスがこの回数を超えたら
const LOCK_MS = 60 * 1000; // この時間だけ入力をロックする
const TEAM_SIZE = 10; // 登録した順に、この人数で1つのグループ（同じキャラクター）にする

function emptyState() {
  return {
    attendees: {}, // id -> attendee
    teams: {}, // id -> { id, charIdx, members: [attendeeId], confirmed: [attendeeId], formedAt, createdAt }
    closed: false, // 締め切り後は、10人に満たないグループもそのままの人数で「完成」にできる
    fillTeamId: null, // いま人を入れているグループ（10人になったら次のグループへ）
    seq: 0,
    settings: {
      eventName: 'Christmas Party 2026',
      venue: 'The Cavill Hotel, QLD',
      date: '2026-12-24',
      // 作成済みのビンゴアプリ（Render の xmas-bingo）。管理画面の「設定」で変えられる
      bingoUrl: 'https://xmas-bingo-0jdf.onrender.com/',
      bingoScreenUrl: 'https://xmas-bingo-0jdf.onrender.com/screen',
      // 参加者ページの「GAMES」に、上から順に並べるゲーム（管理画面の「設定」で追加・並べ替えできる）
      games: [
        { ja: 'ゲームショー', en: 'Game Show', url: 'https://gc-christmas-game-preview.onrender.com/' },
        { ja: 'クリスマスビンゴ', en: 'Christmas Bingo', url: 'https://xmas-bingo-0jdf.onrender.com/' },
      ],
      // スクリーンに出す共通QRのURL（空なら、スクリーンを開いているURLのトップページ）
      joinUrl: '',
      // 当日のプログラム（Christmas_Game_Show_2026_Screen_Agenda.pdf より）。管理画面の「設定」で変えられる
      program: [
        { time: '18:00–19:00', ja: 'ミングル：新しい仲間と交流・Find Your Tribe（10人の仲間を集める）・スポンサー動画', en: 'Mingle — Meet new friends · Find Your Tribe · Sponsor videos' },
        { time: '19:00–21:00', ja: 'ゲームショー：Name That Song / Reverse Bingo / Cheer Them On / Lucky Ladder / Rock Paper Scissors', en: 'Game Show — Name That Song · Reverse Bingo · Cheer Them On · Lucky Ladder · Rock Paper Scissors' },
        { time: '21:00〜', ja: 'アフターパーティー：XS Club', en: 'After Party — XS Club' },
      ],
      sponsors: [],
      // スポンサー動画（参加者ページの「スポンサー」に並ぶ）。Google ドライブは「リンクを知っている全員が閲覧可」にしておくこと
      sponsorVideos: [
        { name: 'Tweed Eco Cruises', url: 'https://drive.google.com/file/d/1xTEkIk5zKMBHtl48absnoGCnuynBjMrg/view' },
        { name: 'Fox in a Box', url: 'https://drive.google.com/file/d/1-Ap3pUsANluCiRz4b61WWRiqILXOjHv0/view' },
        { name: 'Madame Flavour', url: 'https://drive.google.com/file/d/1un4COFva5UwToclzoTLrwfRS2Z5jTFy-/view' },
        { name: 'Escape Manor', url: 'https://drive.google.com/file/d/10qtTC927jU4Y0JhBFyiu59yZxAfLmPlH/view' },
        { name: 'Macro Mike', url: 'https://drive.google.com/file/d/14FWSSRMmE_17nWHxiL6fMW491bi4gIEi/view' },
        { name: 'Paradise Jet Boating', url: 'https://drive.google.com/file/d/15eqYBJ7N2BZOL0vV_6pTYGeJbMgMMWB2/view' },
        { name: 'Smelly Balls', url: 'https://drive.google.com/file/d/151cUnt06Xs4mzwbLY19Ca_znsTmjt54P/view' },
        { name: 'Southern Cross Tours', url: 'https://drive.google.com/file/d/1rXgyMLd41oRbtMK5NOobMrcugWbBUknE/view' },
        { name: 'Holey Moley Golf Club', url: 'https://drive.google.com/file/d/123yGIDQI1Tmhp-iZATcJDbKSG06MfovD/view' },
        { name: 'Aquaduck Gold Coast', url: 'https://drive.google.com/file/d/1USbFl1la5fskhpT0yvE3CwLmanLJ5Qrm/view' },
        { name: 'GoBoat', url: 'https://drive.google.com/file/d/1vmNA0HqtJ9Eg_oRLNHO0j8RVQtCNyFWR/view' },
        { name: 'Get Wet Surf School', url: 'https://drive.google.com/file/d/1nGg7vfve3Ba7k8cvcfD8QvbuZCLatjCK/view' },
        { name: 'Gelato Messina', url: 'https://drive.google.com/file/d/1ZEObs2E2uC0obXJd0T_N_fOv6iEwOYwY/view' },
        { name: 'Pineapple Tours', url: 'https://drive.google.com/file/d/1C5Ni6Yh7uBXH76XhN6yWUNPGM1pgXqDt/view' },
        { name: 'GCLC', url: 'https://drive.google.com/file/d/1tuS8y7EQ_9_bCubofulZWhP6p0I9Jr4g/view' },
        { name: 'Gold Coast Aqua Park', url: 'https://drive.google.com/file/d/1LRZK0X1frbqYqTyIGMRAaDlmFY7lu251/view' },
        { name: 'Lost Locks', url: 'https://drive.google.com/file/d/1XBo1xw7OuLjpHwLqzfH7eDZYmCSa7b4O/view' },
        { name: 'Ezy Tax Solutions', url: 'https://drive.google.com/file/d/1xjkhKiCD-3yOIlww89GVwRriWto1a7wz/view' },
      ],
    },
    screen: { mode: 'checkin', auto: false, message: '' },
    log: [],
  };
}

// スポンサー動画を {name, url} にそろえる（昔の「URLだけ」の形式や「会社名 | URL」の行も受け付ける）
function normVideos(list, defaults = []) {
  const idOf = (u) => (String(u).match(/(?:file\/d\/|id=)([\w-]{10,})/) || [])[1];
  const byId = new Map(defaults.map((d) => [idOf(d.url), d.name]));
  return (Array.isArray(list) ? list : []).map((x) => {
    if (x && typeof x === 'object') return { name: String(x.name || '').trim().slice(0, 80), url: String(x.url || '').trim() };
    const str = String(x || '').trim();
    const m = str.match(/^(.*?)\s*\|\s*(https:\/\/\S+)$/);
    if (m) return { name: m[1].trim().slice(0, 80), url: m[2] };
    return { name: byId.get(idOf(str)) || '', url: str };
  }).filter((v) => /^https:\/\//.test(v.url)).slice(0, 60);
}

const newId = (p) => p + crypto.randomBytes(5).toString('hex');
const newToken = () => crypto.randomBytes(18).toString('base64url');

function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

function addLog(S, now, text) {
  S.log.unshift({ at: now, text });
  if (S.log.length > 300) S.log.length = 300;
}

function fullName(a) {
  // 日本語の名前は「姓 名」、英語の名前は「First Last」の順
  const ja = /[^\x00-\x7F]/.test(a.firstName || '') && /[^\x00-\x7F]/.test(a.lastName || '');
  return (ja ? [a.lastName, a.firstName] : [a.firstName, a.lastName]).filter(Boolean).join(' ') || '(名前なし)';
}

// ---------- 取り込み ----------
function importRecords(S, records, now = Date.now()) {
  const byKey = new Map();
  for (const a of Object.values(S.attendees)) {
    if (a.barcode) byKey.set('b:' + a.barcode, a);
    if (a.attendeeNo) byKey.set('n:' + a.attendeeNo, a);
  }
  let added = 0;
  let updated = 0;
  const seen = new Set();
  for (const r of records) {
    const hit = (r.barcode && byKey.get('b:' + r.barcode)) || (r.attendeeNo && byKey.get('n:' + r.attendeeNo));
    if (hit) {
      for (const k of ['barcode', 'attendeeNo', 'orderNo', 'firstName', 'lastName', 'email', 'ticketType']) {
        if (hit.renamed && (k === 'firstName' || k === 'lastName')) continue; // 受付で入れた同行者の名前は残す
        if (r[k]) hit[k] = r[k];
      }
      hit.cancelled = !!r.cancelled;
      hit.inLatestImport = true;
      seen.add(hit.id);
      updated++;
    } else {
      const a = {
        id: newId('a'),
        ...r,
        cancelled: !!r.cancelled,
        source: 'csv',
        inLatestImport: true,
        checkedInAt: null,
        loggedInAt: null,
        token: null,
        number: null,
        teamId: null,
      };
      S.attendees[a.id] = a;
      if (a.barcode) byKey.set('b:' + a.barcode, a);
      if (a.attendeeNo) byKey.set('n:' + a.attendeeNo, a);
      seen.add(a.id);
      added++;
    }
  }
  // 前回あって今回のCSVに無い人は消さずに印だけ付ける（払い戻しなどの確認用）
  let missing = 0;
  for (const a of Object.values(S.attendees)) {
    if (a.source === 'csv' && !seen.has(a.id)) {
      a.inLatestImport = false;
      missing++;
    }
  }
  addLog(S, now, `CSVを取り込みました（追加 ${added} / 更新 ${updated} / 今回のCSVに無い ${missing}）`);
  return { added, updated, missing, total: Object.keys(S.attendees).length };
}

// ---------- 照合 ----------
// QRの中身（またはスタッフが打った番号）から参加者を探す
function lookupCode(S, code) {
  const c = normCode(code);
  if (!c) return [];
  const list = Object.values(S.attendees);
  const exact = list.filter((a) => a.barcode === c || a.attendeeNo === c);
  if (exact.length) return exact;
  const digits = c.replace(/\D/g, '');
  if (digits.length >= 8) {
    const part = list.filter(
      (a) => (a.barcode && (digits.includes(a.barcode) || a.barcode.includes(digits))) || (a.attendeeNo && digits.includes(a.attendeeNo))
    );
    if (part.length) return part;
  }
  const byOrder = list.filter((a) => a.orderNo && (a.orderNo === c || (digits && a.orderNo === digits)));
  if (byOrder.length) return byOrder;
  // 注文CSVで取り込んだときは、チケットのQRの数字が注文番号から始まるので、その注文の人を返す
  if (digits.length >= 10) return list.filter((a) => a.orderNo && a.orderNo.length >= 8 && /^\d+$/.test(a.orderNo) && digits.startsWith(a.orderNo));
  return [];
}

function search(S, q) {
  const s = String(q || '').trim().toLowerCase();
  if (s.length < 2) return [];
  return Object.values(S.attendees)
    .filter((a) =>
      [fullName(a), a.lastName + ' ' + a.firstName, a.email, a.orderNo, a.barcode, a.number ? String(a.number) : '']
        .some((v) => String(v || '').toLowerCase().includes(s))
    )
    .slice(0, 30);
}

// ---------- 受付 ----------
function usedNumbers(S) {
  return new Set(Object.values(S.attendees).map((a) => a.number).filter(Boolean));
}

function freeNumber(S, rng) {
  const used = usedNumbers(S);
  if (used.size >= 900) {
    let n = 1000;
    while (used.has(n)) n++;
    return n;
  }
  for (;;) {
    const n = 100 + Math.floor(rng() * 900);
    if (!used.has(n)) return n;
  }
}

function freeCharIdx(S, rng) {
  const used = new Set(Object.values(S.teams).map((t) => t.charIdx));
  const free = [];
  for (let i = 0; i < BASE; i++) if (!used.has(i)) free.push(i);
  if (free.length) return pick(free, rng);
  let i = BASE;
  while (used.has(i)) i++;
  return i;
}

function openTeams(S) {
  return Object.values(S.teams).filter((t) => t.members.length === 1);
}

function newTeam(S, now, rng, members = []) {
  const t = { id: newId('t'), charIdx: freeCharIdx(S, rng), members, confirmed: [], formedAt: null, createdAt: now };
  S.teams[t.id] = t;
  return t;
}

// 相手を決める。友人同士で並んだ人が組まないよう、少し前に受付した人を優先する
function chooseTeamFor(S, now, rng) {
  const open = openTeams(S);
  if (!open.length) return null;
  if (S.closed || open.length >= MAX_OPEN) return pick(open, rng);
  const old = open.filter((t) => {
    const m = S.attendees[t.members[0]];
    return m && now - m.checkedInAt >= FRIEND_GAP_MS;
  });
  return old.length ? pick(old, rng) : null;
}

function checkIn(S, attendeeId, { now = Date.now(), rng = Math.random, by = '' } = {}) {
  const a = S.attendees[attendeeId];
  if (!a) return { ok: false, error: 'not_found' };
  if (a.checkedInAt) return { ok: true, already: true, attendee: a };
  a.checkedInAt = now;
  a.checkedInBy = by;
  a.token = a.token || newToken();
  a.number = a.number || freeNumber(S, rng);
  // 登録（受付）した順に、10人ずつ同じグループに入れる
  let team = S.teams[S.fillTeamId];
  if (!team || team.members.length >= TEAM_SIZE) {
    team = newTeam(S, now, rng);
    S.fillTeamId = team.id;
  }
  team.members.push(a.id);
  team.formedAt = null;
  a.teamId = team.id;
  a.found = [];
  addLog(S, now, `受付: ${fullName(a)} #${a.number}${a.cancelled ? '（キャンセル扱いのチケット）' : ''}`);
  return { ok: true, already: false, attendee: a };
}

function addWalkIn(S, { firstName, lastName, email = '', note = '' }, now = Date.now()) {
  const a = {
    id: newId('a'),
    barcode: '',
    attendeeNo: '',
    orderNo: '',
    firstName: String(firstName || '').trim(),
    lastName: String(lastName || '').trim(),
    email: String(email || '').trim().toLowerCase(),
    ticketType: note ? `当日追加: ${note}` : '当日追加',
    cancelled: false,
    source: 'manual',
    inLatestImport: true,
    checkedInAt: null,
    loggedInAt: null,
    token: null,
    number: null,
    teamId: null,
  };
  if (!a.firstName && !a.lastName) return { ok: false, error: 'name_required' };
  S.attendees[a.id] = a;
  addLog(S, now, `手動で追加: ${fullName(a)}`);
  return { ok: true, attendee: a };
}

// ---------- テスト用の参加者（管理画面の「テスト」から作る。本番前に消す）----------
const TEST_PREFIX = 'TEST-';
function addTestGuests(S, count = 10, now = Date.now()) {
  const n = Math.max(1, Math.min(50, Number(count) || 10));
  const used = new Set(Object.values(S.attendees).filter((a) => a.source === 'test').map((a) => a.barcode));
  const added = [];
  for (let i = 1; added.length < n && i < 1000; i++) {
    const no = String(i).padStart(3, '0');
    const barcode = TEST_PREFIX + no;
    if (used.has(barcode)) continue;
    const a = {
      id: newId('a'),
      barcode,
      attendeeNo: '',
      orderNo: 'TEST' + no,
      firstName: 'Test',
      lastName: 'Guest ' + no,
      email: `test${no}@example.com`,
      ticketType: 'テスト用',
      cancelled: false,
      source: 'test',
      inLatestImport: true,
      checkedInAt: null,
      loggedInAt: null,
      token: null,
      number: null,
      teamId: null,
    };
    S.attendees[a.id] = a;
    added.push(a);
  }
  addLog(S, now, `テスト用の参加者を ${added.length} 人追加しました`);
  return { ok: true, added: added.length };
}
function clearTestGuests(S, now = Date.now()) {
  let removed = 0;
  for (const a of Object.values(S.attendees)) {
    if (a.source !== 'test') continue;
    removeFromTeam(S, a);
    delete S.attendees[a.id];
    removed++;
  }
  addLog(S, now, `テスト用の参加者を ${removed} 人消しました`);
  return { ok: true, removed };
}

function undoCheckIn(S, attendeeId, now = Date.now()) {
  const a = S.attendees[attendeeId];
  if (!a || !a.checkedInAt) return { ok: false, error: 'not_checked_in' };
  removeFromTeam(S, a);
  a.checkedInAt = null;
  a.loggedInAt = null;
  a.token = null; // 渡したQRは使えなくなる
  a.number = null;
  addLog(S, now, `受付を取り消し: ${fullName(a)}`);
  return { ok: true };
}

function removeFromTeam(S, a) {
  const t = S.teams[a.teamId];
  a.teamId = null;
  if (!t) return;
  t.members = t.members.filter((id) => id !== a.id);
  t.confirmed = t.confirmed.filter((id) => id !== a.id);
  for (const id of t.members) { const m = S.attendees[id]; if (m && m.found) m.found = m.found.filter((x) => x !== a.id); }
  a.found = [];
  t.formedAt = null;
  if (!t.members.length) { delete S.teams[t.id]; if (S.fillTeamId === t.id) S.fillTeamId = null; } // 空になったチーム（データ上の枠）だけを片付ける
}

// 管理者による移動。teamId を省くと新しいチームを作る
function moveMember(S, attendeeId, teamId, { now = Date.now(), rng = Math.random } = {}) {
  const a = S.attendees[attendeeId];
  if (!a || !a.checkedInAt) return { ok: false, error: 'not_checked_in' };
  if (teamId && !S.teams[teamId]) return { ok: false, error: 'team_not_found' };
  if (teamId && teamId === a.teamId) return { ok: true };
  removeFromTeam(S, a);
  const t = teamId ? S.teams[teamId] : newTeam(S, now, rng);
  t.members.push(a.id);
  t.formedAt = null;
  a.teamId = t.id;
  addLog(S, now, `チーム移動: ${fullName(a)} → ${character(t.charIdx).ja}`);
  return { ok: true, team: t };
}

// 締め切り: これ以上はグループの人数を待たない。10人に満たないグループも、いまの人数で集まれば完成にする
function closeOut(S, { now = Date.now() } = {}) {
  S.closed = true;
  const small = Object.values(S.teams).filter((t) => t.members.length < TEAM_SIZE).length;
  for (const t of Object.values(S.teams)) updateFormed(S, t, now);
  addLog(S, now, `締め切り処理: 10人に満たないグループ ${small} 組は、いまの人数で完成できるようにしました`);
  return { ok: true, small };
}

// グループの目標人数：ふつうは10人。締め切り後や、もう次のグループに移った後は、いまの人数
function teamTarget(S, t) {
  if (S.closed || (S.fillTeamId && S.fillTeamId !== t.id)) return Math.max(2, Math.min(TEAM_SIZE, t.members.length));
  return TEAM_SIZE;
}
function updateFormed(S, t, now) {
  const done = t.members.length >= 2 && t.members.length >= teamTarget(S, t) && t.members.every((id) => t.confirmed.includes(id));
  const was = !!t.formedAt;
  t.formedAt = done ? t.formedAt || now : null;
  if (t.formedAt && !was) addLog(S, now, `グループ完成: ${character(t.charIdx).ja}（${t.members.length}人）`);
}

// ---------- チーム結成（参加者が相手の番号を入力） ----------
function confirmPartner(S, attendeeId, numberInput, { now = Date.now(), attempts } = {}) {
  const a = S.attendees[attendeeId];
  if (!a || !a.checkedInAt) return { ok: false, error: 'not_checked_in' };
  const t = S.teams[a.teamId];
  if (!t) return { ok: false, error: 'no_team' };
  const rec = attempts ? attempts.get(a.id) || { wrong: 0, until: 0 } : null;
  if (rec && rec.until > now) return { ok: false, error: 'locked', retryInSec: Math.ceil((rec.until - now) / 1000) };
  const n = parseInt(String(numberInput).replace(/\D/g, ''), 10);
  if (n === a.number) return { ok: false, error: 'self' };
  const partner = t.members.map((id) => S.attendees[id]).find((m) => m && m.id !== a.id && m.number === n);
  if (!partner) {
    if (rec) {
      rec.wrong++;
      if (rec.wrong >= WRONG_LIMIT) { rec.until = now + LOCK_MS; rec.wrong = 0; }
      attempts.set(a.id, rec);
    }
    return { ok: false, error: t.members.length < 2 ? 'partner_not_arrived' : 'wrong' };
  }
  if (rec) attempts.delete(a.id);
  for (const id of [a.id, partner.id]) if (!t.confirmed.includes(id)) t.confirmed.push(id);
  // 誰と誰が見つけ合ったか（本人の画面には、自分が見つけた人だけを出す）
  a.found = a.found || [];
  partner.found = partner.found || [];
  const already = a.found.includes(partner.id);
  if (!a.found.includes(partner.id)) a.found.push(partner.id);
  if (!partner.found.includes(a.id)) partner.found.push(a.id);
  updateFormed(S, t, now);
  return { ok: true, formed: !!t.formedAt, already, partner, team: t };
}

function setTeamFormed(S, teamId, formed, now = Date.now()) {
  const t = S.teams[teamId];
  if (!t) return { ok: false, error: 'team_not_found' };
  t.confirmed = formed ? [...t.members] : [];
  t.formedAt = formed ? now : null;
  addLog(S, now, `管理者が結成状態を変更: ${character(t.charIdx).ja} → ${formed ? '結成' : '未結成'}`);
  return { ok: true };
}

// ---------- ID番号でのログイン（会場の共通QR → 参加者ページで番号を入力） ----------
// ID番号は受付で決まる番号（チームの相手探しにも使う）。スクリーンに名前と番号が出ているので、
// 番号だけで入れるのは「まだ一度もログインしていない人」に限る（ログイン済みの人は注文番号とメールで入り直す）
function loginById(S, input, now = Date.now()) {
  const n = parseInt(String(input || '').replace(/\D/g, ''), 10);
  if (!n) return { ok: false, error: 'missing' };
  const a = Object.values(S.attendees).find((x) => x.checkedInAt && x.number === n);
  if (!a) return { ok: false, error: 'not_found' };
  if (a.loggedInAt) return { ok: false, error: 'already_logged_in' };
  markLoggedIn(S, a, now);
  return { ok: true, attendee: a };
}

// 受付なし：参加者が共通QRから自分で名前を入れて登録する（その場でID番号・キャラクターが決まり、ログイン済みになる）
function selfRegister(S, { name } = {}, { now = Date.now(), rng = Math.random } = {}) {
  const nm = String(name || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!nm) return { ok: false, error: 'name_required' };
  const w = addWalkIn(S, { firstName: nm, lastName: '' }, now);
  if (!w.ok) return w;
  w.attendee.ticketType = 'セルフ登録';
  w.attendee.source = 'self';
  const c = checkIn(S, w.attendee.id, { now, rng, by: 'self' });
  markLoggedIn(S, c.attendee, now);
  return { ok: true, attendee: c.attendee };
}

function markLoggedIn(S, a, now = Date.now()) {
  if (!a || a.loggedInAt) return false;
  a.loggedInAt = now;
  return true;
}

// 管理者が「未ログイン」に戻す（スマホを変えた人が、もう一度ID番号で入れるように）
function resetLogin(S, attendeeId, now = Date.now()) {
  const a = S.attendees[attendeeId];
  if (!a || !a.checkedInAt) return { ok: false, error: 'not_checked_in' };
  a.loggedInAt = null;
  // 前のスマホのログインは使えなくする（残っていると、すぐにまたログイン済みに戻ってしまう）
  a.token = newToken();
  addLog(S, now, `ログイン状態を戻しました: ${fullName(a)} #${a.number}`);
  return { ok: true };
}

// 受付は済んだが、まだログインしていない人（会場スクリーンに出す。新しく受付した人が上）
function arrivals(S) {
  return Object.values(S.attendees)
    .filter((a) => a.checkedInAt && !a.loggedInAt)
    .sort((x, y) => y.checkedInAt - x.checkedInAt)
    .map((a) => ({ name: fullName(a), number: a.number }));
}

// 同行者の名前を受付で入れる（注文CSVでは2人目以降の名前が無いため）
function rename(S, attendeeId, { firstName, lastName } = {}, now = Date.now()) {
  const a = S.attendees[attendeeId];
  if (!a) return { ok: false, error: 'not_found' };
  const f = String(firstName || '').trim().slice(0, 60);
  const l = String(lastName || '').trim().slice(0, 60);
  if (!f && !l) return { ok: false, error: 'name_required' };
  const before = fullName(a);
  a.firstName = f;
  a.lastName = l;
  a.renamed = true;
  addLog(S, now, `名前を変更: ${before} → ${fullName(a)}`);
  return { ok: true, attendee: a };
}

// 同じ注文で、まだ受付していない人
function orderMates(S, a) {
  if (!a.orderNo) return [];
  return Object.values(S.attendees).filter((x) => x.id !== a.id && x.orderNo === a.orderNo && !x.cancelled && !x.checkedInAt);
}

// ---------- 集計 ----------
function stats(S) {
  const all = Object.values(S.attendees);
  const valid = all.filter((a) => !a.cancelled || a.checkedInAt);
  const checkedIn = all.filter((a) => a.checkedInAt).length;
  const loggedIn = all.filter((a) => a.checkedInAt && a.loggedInAt).length;
  const teams = Object.values(S.teams);
  const full = teams.filter((t) => t.members.length >= 2);
  const formed = teams.filter((t) => t.formedAt);
  const formedPeople = formed.reduce((n, t) => n + t.members.length, 0);
  return {
    total: valid.length,
    checkedIn,
    loggedIn,
    teams: teams.length,
    fullTeams: full.length,
    waiting: teams.filter((t) => !t.formedAt).length,
    formedTeams: formed.length,
    formedPeople,
    formedPct: checkedIn ? Math.round((formedPeople / checkedIn) * 100) : 0,
    closed: S.closed,
  };
}

// 参加者本人に見せる情報（他の人の個人情報は、結成後の相手の名前だけ）
function meView(S, a) {
  const t = S.teams[a.teamId];
  const ch = t ? character(t.charIdx) : null;
  let status = 'none';
  let partners = [];
  if (t) {
    // メンバーが誰かは見せない。自分が見つけた人（番号を入れ合った人）だけ表示し、完成したら全員を表示する
    const others = t.members.filter((id) => id !== a.id).map((id) => S.attendees[id]).filter(Boolean);
    status = t.formedAt ? 'formed' : 'gathering';
    const shown = t.formedAt ? others : others.filter((o) => (a.found || []).includes(o.id));
    partners = shown.map((o) => ({ firstName: o.firstName, number: o.number }));
  }
  return {
    firstName: a.firstName,
    lastName: a.lastName,
    number: a.number,
    character: ch,
    team: t ? { status, size: t.members.length, target: teamTarget(S, t), gathered: t.confirmed.length, partners } : null,
  };
}

module.exports = {
  emptyState,
  importRecords,
  lookupCode,
  search,
  checkIn,
  addWalkIn,
  selfRegister,
  undoCheckIn,
  addTestGuests,
  clearTestGuests,
  moveMember,
  closeOut,
  confirmPartner,
  setTeamFormed,
  stats,
  meView,
  TEAM_SIZE,
  normVideos,
  loginById,
  markLoggedIn,
  resetLogin,
  arrivals,
  rename,
  orderMates,
  fullName,
  addLog,
  FRIEND_GAP_MS,
};
