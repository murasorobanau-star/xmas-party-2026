'use strict';
// 300人の通しテスト: CSV取り込み → 受付 → 相手の番号入力 → 締め切り → 集計。
// 使い方: node tests/e2e.js   （一時フォルダを作ってサーバーを起動し、終わったら止める）
const { spawn } = require('child_process');
const os = require('os');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const N = Number(process.env.N) || 300;
const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://localhost:${PORT}`;
const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'xmas-e2e-'));
const ADMIN = { 'X-Key': 'a-test' };
const STAFF = { 'X-Key': 's-test' };

async function call(p, { method = 'GET', headers = {}, body, raw } = {}) {
  const h = { ...headers };
  let b = body;
  if (body && typeof body !== 'string') { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(BASE + p, { method, headers: h, body: b });
  const data = raw ? await r.text() : await r.json();
  return { status: r.status, data };
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT, DATA_DIR: dir, ADMIN_PASSWORD: 'a-test', STAFF_PASSWORD: 's-test' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((res) => srv.stdout.on('data', (d) => String(d).includes('http://') && res()));
  const t0 = Date.now();
  try {
    // 権限
    assert.strictEqual((await call('/api/admin/state', { headers: STAFF })).status, 401, 'スタッフは管理APIを使えない');
    assert.strictEqual((await call('/api/staff/auth', { method: 'POST' })).status, 401);

    // CSV取り込み
    const rows = ['Order #,First Name,Last Name,Email,Ticket Type,Attendee #,Barcode #,Attendee Status'];
    for (let i = 0; i < N; i++) rows.push(`${700000 + i},Guest${i},Test,g${i}@example.com,General,${8000 + i},${4400000000 + i}001,Attending`);
    const imp = await call('/api/admin/import', { method: 'POST', headers: { ...ADMIN, 'Content-Type': 'text/csv' }, body: rows.join('\n') });
    assert.strictEqual(imp.data.added, N);

    // SSE で自分宛ての通知が届くか（1人目）
    const sseEvents = [];
    const ctrl = new AbortController();

    // 受付（10人ずつ並行）
    const people = [];
    for (let i = 0; i < N; i += 10) {
      const batch = await Promise.all(
        Array.from({ length: Math.min(10, N - i) }, async (_, j) => {
          const code = `${4400000000 + i + j}001`;
          const lk = await call('/api/staff/lookup', { method: 'POST', headers: STAFF, body: { code } });
          assert.strictEqual(lk.data.results.length, 1, 'QRで1人に決まる');
          const ci = await call('/api/staff/checkin', { method: 'POST', headers: STAFF, body: { attendeeId: lk.data.results[0].id } });
          assert.ok(ci.data.attendee.loginUrl.includes('/?t='));
          return { token: new URL(ci.data.attendee.loginUrl).searchParams.get('t'), number: ci.data.attendee.number };
        })
      );
      people.push(...batch);
      if (i === 0) {
        // 1人目のSSEを開く
        fetch(`${BASE}/api/events?t=${people[0].token}`, { signal: ctrl.signal }).then(async (r) => {
          const rd = r.body.getReader();
          const dec = new TextDecoder();
          for (;;) {
            const { value, done } = await rd.read();
            if (done) break;
            sseEvents.push(dec.decode(value));
          }
        }).catch(() => {});
      }
    }
    // 二重受付
    const again = await call('/api/staff/lookup', { method: 'POST', headers: STAFF, body: { code: '4400000000001' } });
    const dup = await call('/api/staff/checkin', { method: 'POST', headers: STAFF, body: { attendeeId: again.data.results[0].id } });
    assert.strictEqual(dup.data.already, true, '二重受付は「受付済み」になる');

    // 締め切り（テストでは全員ほぼ同時刻なので相手待ちが多い）
    const close = await call('/api/admin/close', { method: 'POST', headers: ADMIN });
    assert.ok(close.data.ok);

    // 各自がチームの相手を知る（実際は会場で探す）。管理APIから答えを取る
    const st = (await call('/api/admin/state', { headers: ADMIN })).data;
    assert.ok(st.teams.every((t) => t.members.length >= 2), '締め切り後は全員に相手がいる');
    const byNumber = new Map(people.map((p) => [p.number, p]));
    const me0 = await call('/api/me', { headers: { 'X-Token': people[0].token } });
    assert.ok(me0.data.character && me0.data.team.status === 'searching');

    // 間違った番号
    const wrong = await call('/api/me/confirm', { method: 'POST', headers: { 'X-Token': people[0].token }, body: { number: people[0].number } });
    assert.strictEqual(wrong.data.error, 'self');

    // 全チームを結成させる
    for (const t of st.teams) {
      const [a, ...rest] = t.members;
      for (const b of rest) {
        const r = await call('/api/me/confirm', { method: 'POST', headers: { 'X-Token': byNumber.get(b.number).token }, body: { number: String(a.number) } });
        assert.ok(r.data.ok, 'チーム結成');
      }
    }
    const pub = (await call('/api/public')).data;
    assert.strictEqual(pub.stats.checkedIn, N);
    assert.strictEqual(pub.stats.formedPct, 100);
    assert.ok(!JSON.stringify(pub).includes('example.com'), '公開APIに個人情報が出ない');

    // 再ログイン（注文番号＋メール）
    const lg = await call('/api/login', { method: 'POST', body: { orderNo: '700005', email: 'G5@example.com ' } });
    assert.ok(lg.data.token);

    // 共通QR → ID番号でログイン（受付済み・未ログインの人だけ、1回だけ）
    const wi = await call('/api/staff/walkin', { method: 'POST', headers: STAFF, body: { firstName: 'Walk', lastName: 'In' } });
    const wNum = wi.data.attendee.number;
    const before = (await call('/api/admin/state', { headers: ADMIN })).data.stats.loggedIn;
    await call('/api/me', { headers: { 'X-Token': lg.data.token } });
    const after = (await call('/api/admin/state', { headers: ADMIN })).data.stats.loggedIn;
    assert.ok(after >= before && after >= 1, 'スタッフのQR・再ログインで入った人はログイン済み');
    const li = await call('/api/login-id', { method: 'POST', body: { number: String(wNum) } });
    assert.ok(li.data.token && li.data.me.firstName === 'Walk');
    const li2 = await call('/api/login-id', { method: 'POST', body: { number: String(wNum) } });
    assert.strictEqual(li2.status, 409, '同じ番号で2回目は入れない');

    // 書き出し
    const csv = await call('/api/admin/export.csv', { headers: ADMIN, raw: true });
    assert.strictEqual(csv.data.trim().split("\r\n").length, N + 2);

    await new Promise((r) => setTimeout(r, 600));
    ctrl.abort();
    const sse = sseEvents.join('');
    assert.ok(sse.includes('event: me') && sse.includes('"status":"formed"'), 'SSEで結成の通知が届く');

    // 再起動しても状態が残る
    srv.kill();
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(fs.existsSync(path.join(dir, 'state.json')));
    console.log(`✅ e2e OK: ${N}人 / ${st.teams.length}チーム / ${Date.now() - t0}ms`);
  } catch (e) {
    console.error('❌ e2e 失敗:', e);
    process.exitCode = 1;
  } finally {
    srv.kill();
  }
})();
