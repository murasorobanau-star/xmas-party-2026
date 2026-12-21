'use strict';
const test = require('node:test');
const assert = require('node:assert');
const core = require('../lib/core');
const { readAttendees, parseCSV } = require('../lib/csv');
const { character, BASE } = require('../lib/characters');

function seeded(seed = 1) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}
function makeCSV(n) {
  const rows = ['Order #,Order Date,First Name,Last Name,Email,Quantity,Ticket Type,Attendee #,Barcode #,Attendee Status'];
  for (let i = 0; i < n; i++) {
    rows.push(`${1000000 + Math.floor(i / 2)},2026-11-01,"First${i}","Last, ${i}",user${i}@example.com,1,General,${5000 + i},${9000000000 + i}001,Attending`);
  }
  return rows.join('\n');
}
function setup(n, rng = seeded()) {
  const S = core.emptyState();
  const { records } = readAttendees(makeCSV(n));
  core.importRecords(S, records);
  return { S, ids: Object.keys(S.attendees), rng };
}

test('CSV: 引用符・カンマ入りの列を読める', () => {
  const rows = parseCSV('a,b\n"x, y","He said ""hi"""\n');
  assert.deepStrictEqual(rows, [['a', 'b'], ['x, y', 'He said "hi"']]);
  const r = readAttendees(makeCSV(3));
  assert.strictEqual(r.records.length, 3);
  assert.strictEqual(r.records[0].barcode, '9000000000001');
  assert.strictEqual(r.records[1].lastName, 'Last, 1');
  assert.deepStrictEqual(r.warnings, []);
});

test('CSV: 再取り込みで重複せず、受付済みの情報が残る', () => {
  const { S, ids } = setup(4);
  core.checkIn(S, ids[0]);
  const { records } = readAttendees(makeCSV(3));
  const r = core.importRecords(S, records);
  assert.strictEqual(r.added, 0);
  assert.strictEqual(r.missing, 1);
  assert.ok(S.attendees[ids[0]].checkedInAt);
  assert.strictEqual(Object.keys(S.attendees).length, 4);
});

test('照合: QRの中身（バーコード）で1人に決まる', () => {
  const { S, ids } = setup(5);
  const a = S.attendees[ids[2]];
  assert.deepStrictEqual(core.lookupCode(S, a.barcode).map((x) => x.id), [a.id]);
  assert.strictEqual(core.lookupCode(S, ' ' + a.barcode + ' ').length, 1);
  assert.strictEqual(core.lookupCode(S, '12345').length, 0);
});

test('受付: 番号は重複せず、友人同士（3分以内）は組まない', () => {
  const { S, ids, rng } = setup(4);
  let now = 1e12;
  core.checkIn(S, ids[0], { now, rng });
  core.checkIn(S, ids[1], { now: now + 1000, rng });
  // 1秒差なので別チーム（相手待ち2組）
  assert.notStrictEqual(S.attendees[ids[0]].teamId, S.attendees[ids[1]].teamId);
  // 5分後に来た人は、どちらかと組む
  core.checkIn(S, ids[2], { now: now + 5 * 60e3, rng });
  const t2 = S.attendees[ids[2]].teamId;
  assert.ok([S.attendees[ids[0]].teamId, S.attendees[ids[1]].teamId].includes(t2));
  assert.strictEqual(S.teams[t2].members.length, 2);
  const nums = ids.slice(0, 3).map((id) => S.attendees[id].number);
  assert.strictEqual(new Set(nums).size, 3);
});

test('300人: 全員に相手とキャラが付き、キャラは2人で1つ', () => {
  const { S, ids, rng } = setup(300);
  let now = 1e12;
  for (const id of ids) { now += 9000; core.checkIn(S, id, { now, rng }); }
  core.closeOut(S, { now, rng });
  const teams = Object.values(S.teams);
  assert.ok(teams.every((t) => t.members.length >= 2));
  assert.strictEqual(teams.reduce((n, t) => n + t.members.length, 0), 300);
  assert.strictEqual(new Set(teams.map((t) => t.charIdx)).size, teams.length);
  assert.ok(teams.every((t) => t.charIdx < BASE));
});

test('締め切り: 奇数なら1人を3人チームに入れる', () => {
  const { S, ids, rng } = setup(7);
  let now = 1e12;
  for (const id of ids) { core.checkIn(S, id, { now, rng }); now += 1000; } // 全員1秒差 → ほぼ相手待ち
  const r = core.closeOut(S, { now, rng });
  const sizes = Object.values(S.teams).map((t) => t.members.length).sort();
  assert.deepStrictEqual(sizes, [2, 2, 3]);
  assert.ok(r.joined3);
});

test('チーム結成: 正しい番号で結成、間違いと自分の番号は拒否、続けて間違えるとロック', () => {
  const { S, ids, rng } = setup(2);
  core.checkIn(S, ids[0], { now: 1e12, rng });
  // 相手がまだ来ていない
  assert.strictEqual(core.confirmPartner(S, ids[0], '123').error, 'partner_not_arrived');
  core.checkIn(S, ids[1], { now: 1e12 + 10 * 60e3, rng });
  const [a, b] = ids.map((id) => S.attendees[id]);
  assert.strictEqual(a.teamId, b.teamId);
  assert.strictEqual(core.confirmPartner(S, a.id, String(a.number)).error, 'self');
  const attempts = new Map();
  const wrong = a.number === 999 ? 998 : 999;
  for (let i = 0; i < 5; i++) core.confirmPartner(S, a.id, String(wrong === b.number ? 997 : wrong), { now: 1000, attempts });
  assert.strictEqual(core.confirmPartner(S, a.id, String(b.number), { now: 2000, attempts }).error, 'locked');
  const ok = core.confirmPartner(S, a.id, `#${b.number}`, { now: 70000, attempts });
  assert.ok(ok.ok && ok.formed);
  const v = core.meView(S, b);
  assert.strictEqual(v.team.status, 'formed');
  assert.strictEqual(v.team.partners[0].firstName, a.firstName);
  assert.strictEqual(core.stats(S).formedPct, 100);
});

test('3人チームは全員が確認されて結成になる', () => {
  const { S, ids, rng } = setup(3);
  ids.forEach((id, i) => core.checkIn(S, id, { now: 1e12 + i, rng }));
  core.closeOut(S, { rng });
  const t = Object.values(S.teams)[0];
  assert.strictEqual(t.members.length, 3);
  const [a, b, c] = t.members.map((id) => S.attendees[id]);
  assert.ok(!core.confirmPartner(S, a.id, b.number).formed);
  assert.strictEqual(core.meView(S, c).team.status, 'searching');
  assert.ok(core.confirmPartner(S, c.id, a.number).formed);
});

test('受付取消と移動: チームから外れ、空のチームは片付く', () => {
  const { S, ids, rng } = setup(2);
  core.checkIn(S, ids[0], { now: 1e12, rng });
  core.checkIn(S, ids[1], { now: 1e12 + 10 * 60e3, rng });
  core.undoCheckIn(S, ids[1]);
  assert.strictEqual(S.attendees[ids[1]].token, null);
  assert.strictEqual(Object.values(S.teams)[0].members.length, 1);
  core.moveMember(S, ids[0], null, { rng });
  assert.strictEqual(Object.keys(S.teams).length, 1);
});

test('キャラクター: 150通りが全部ちがう名前', () => {
  const names = new Set();
  for (let i = 0; i < BASE; i++) names.add(character(i).ja);
  assert.strictEqual(names.size, BASE);
  assert.notStrictEqual(character(0).ja, character(BASE).ja);
});

test('テスト用の参加者を作って受付し、消すとチームと集計から消える', () => {
  const core = require('../lib/core');
  const S = core.emptyState();
  core.importRecords(S, [{ barcode: '7700000000001', firstName: 'Real', lastName: 'One', email: 'r@x.com', orderNo: '1' }], 1e12);
  assert.equal(core.addTestGuests(S, 3, 1e12).added, 3);
  assert.equal(core.addTestGuests(S, 2, 1e12).added, 2); // 番号が重ならない
  const t1 = core.lookupCode(S, 'TEST-001');
  assert.equal(t1.length, 1);
  const real = Object.values(S.attendees).find((a) => a.source === 'csv');
  core.checkIn(S, real.id, { now: 1e12 });
  core.checkIn(S, t1[0].id, { now: 1e12 + 10 * 60e3 });
  assert.equal(core.stats(S).checkedIn, 2);
  assert.equal(core.clearTestGuests(S, 1e12).removed, 5);
  assert.equal(Object.keys(S.attendees).length, 1);
  assert.equal(core.stats(S).checkedIn, 1);
  const team = S.teams[real.teamId];
  assert.deepEqual(team.members, [real.id]); // 本物の参加者はチームに残る
});

test('Eventbrite の注文CSV：枚数で分け、合計行を飛ばし、取り込み直しても増えない', () => {
  const csv = [
    'Order ID,Buyer first name,Buyer last name,Buyer email,Ticket quantity,Add-ons quantity,Payment status',
    '16001793903,Cheng,Chu,c@x.com,1,0,Eventbrite Completed',
    '16077093533,晶太,増田,m@x.com,3,0,Eventbrite Completed',
    '16100000000,Ref,Und,r@x.com,1,0,Refunded',
    'TOTALS,,,,5,0,',
  ].join('\n');
  const r = readAttendees(csv);
  assert.equal(r.records.length, 5);
  assert.equal(r.records[2].lastName, '同伴 2/3（増田 晶太）');
  assert.equal(r.records[2].firstName, '');
  assert.equal(r.records[4].cancelled, true);
  const S = core.emptyState();
  core.importRecords(S, r.records, 1e12);
  core.importRecords(S, readAttendees(csv).records, 1e12);
  assert.equal(Object.keys(S.attendees).length, 5);
  // チケットのQR（注文番号から始まる数字）で、その注文の人が出る
  assert.equal(core.lookupCode(S, '160770935331234567890001').length, 3);
  assert.equal(core.lookupCode(S, '16077093533').length, 3);
});

test('ID番号ログイン: 受付済みの人だけ、1回だけ番号で入れる', () => {
  const { S, ids, rng } = setup(3);
  const a = core.checkIn(S, ids[0], { rng }).attendee;
  assert.strictEqual(core.loginById(S, '999').error, 'not_found');
  assert.strictEqual(core.arrivals(S).length, 1);
  const r = core.loginById(S, ` ${a.number} `);
  assert.ok(r.ok);
  assert.strictEqual(r.attendee.id, a.id);
  assert.strictEqual(core.arrivals(S).length, 0, 'ログインしたらスクリーンの一覧から消える');
  assert.strictEqual(core.loginById(S, a.number).error, 'already_logged_in');
  assert.strictEqual(core.stats(S).loggedIn, 1);
  core.resetLogin(S, a.id);
  assert.strictEqual(core.arrivals(S).length, 1);
  assert.ok(core.loginById(S, a.number).ok);
  core.undoCheckIn(S, a.id);
  assert.strictEqual(S.attendees[a.id].loggedInAt, null);
});

test('同行者: 注文CSVの2人目以降を個別に受付し、名前を入れられる', () => {
  const S = core.emptyState();
  const { records } = readAttendees('Order #,First Name,Last Name,Email,Quantity\n555000111,Hana,Sato,h@example.com,3\n');
  core.importRecords(S, records);
  const list = Object.values(S.attendees);
  assert.strictEqual(list.length, 3);
  const buyer = list.find((a) => a.attendeeNo === '555000111-1');
  assert.strictEqual(core.orderMates(S, buyer).length, 2);
  core.checkIn(S, buyer.id);
  const mate = core.orderMates(S, buyer)[0];
  core.checkIn(S, mate.id);
  assert.strictEqual(core.orderMates(S, buyer).length, 1);
  assert.notStrictEqual(mate.number, buyer.number, '1人ずつ別のID番号');
  assert.strictEqual(core.rename(S, mate.id, {}).error, 'name_required');
  core.rename(S, mate.id, { firstName: 'Ken', lastName: 'Sato' });
  assert.deepStrictEqual(core.arrivals(S).map((x) => x.name).sort(), ['Hana Sato', 'Ken Sato']);
});

test('同行者の名前は、CSVを取り込み直しても消えない', () => {
  const S = core.emptyState();
  const csv = 'Order #,First Name,Last Name,Email,Quantity\n555000111,晶太,増田,m@x.com,2\n';
  core.importRecords(S, readAttendees(csv).records);
  const mate = Object.values(S.attendees).find((a) => a.attendeeNo === '555000111-2');
  core.rename(S, mate.id, { firstName: '花', lastName: '増田' });
  core.importRecords(S, readAttendees(csv).records);
  assert.strictEqual(core.fullName(S.attendees[mate.id]), '増田 花');
});

test('ログイン解除：前のスマホのログインは使えなくなり、ID番号で入り直せる', () => {
  const S = core.emptyState();
  core.importRecords(S, [{ barcode: 'R1', firstName: 'Rae', lastName: 'R', email: 'r@x.com', orderNo: '7' }], 1e12);
  const [a] = Object.values(S.attendees);
  core.checkIn(S, a.id, { now: 1e12 });
  assert.equal(core.loginById(S, String(a.number)).ok, true);
  const old = a.token;
  core.resetLogin(S, a.id);
  assert.notEqual(a.token, old);
  assert.equal(a.loggedInAt, null);
  assert.equal(core.loginById(S, String(a.number)).ok, true);
});

test('セルフ登録：名前だけで登録でき、ID番号・キャラクター・ログイン済みになる', () => {
  const S = core.emptyState();
  const r = core.selfRegister(S, { name: '  山田\n太郎  ' }, { now: 1e12 });
  assert.equal(r.ok, true);
  const a = r.attendee;
  assert.equal(a.firstName, '山田 太郎');
  assert.ok(a.number && a.token && a.teamId && a.checkedInAt && a.loggedInAt);
  assert.equal(a.source, 'self');
  assert.equal(core.stats(S).loggedIn, 1);
  assert.equal(core.selfRegister(S, { name: '   ' }).ok, false);
  // 200人登録しても、ID番号が重ならない
  for (let i = 0; i < 200; i++) core.selfRegister(S, { name: 'Guest ' + i });
  const nums = Object.values(S.attendees).map((x) => x.number);
  assert.equal(new Set(nums).size, nums.length);
  assert.equal(core.stats(S).loggedIn, 201);
});
