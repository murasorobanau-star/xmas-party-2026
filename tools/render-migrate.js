'use strict';
// 有料の Render ワークスペースに、パーティーのアプリとビンゴの2つを作る（Render API を使う）
//
// 使い方（自分のターミナルで）:
//   RENDER_API_KEY=（Render で作ったAPIキー） node tools/render-migrate.js
//
// - APIキーとパスワードは、このスクリプトの中にも画面にも残しません（パスワードは入力しても表示しません）
// - 作る前に、作るものと料金を表示して「yes」と入力するまで何もしません
// - 同じ名前のサービスがすでにあれば、作らずにスキップします
const readline = require('readline');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
// 文字を打てない場所（Claude の入力欄の ! など）で動かすときの、入力のいらないモード
//   1. Render の APIキーをコピーしておく
//   2. node tools/render-migrate.js --auto        → 作る内容と料金を表示するだけ
//   3. node tools/render-migrate.js --auto --yes  → 実際に作る
// キーはクリップボードから読み、パスワードは自動で作ってデスクトップのファイルに保存する（画面には出さない）
const AUTO = process.argv.includes('--auto') || !process.stdin.isTTY;
const YES = process.argv.includes('--yes');
const PW_FILE = path.join(os.homedir(), 'Desktop', 'クリスマスパーティー2026_パスワード.txt');

const API = 'https://api.render.com/v1';
let KEY = process.env.RENDER_API_KEY;
const GITHUB = 'https://github.com/murasorobanau-star';

const SERVICES = [
  {
    label: 'パーティーのアプリ',
    name: 'xmas-party-2026',
    repo: `${GITHUB}/xmas-party-2026`,
    build: 'npm ci',
    start: 'npm start',
    health: '/api/public',
    env: (pw) => [
      { key: 'ADMIN_PASSWORD', value: pw.admin },
      { key: 'STAFF_PASSWORD', value: pw.staff },
      { key: 'DATA_DIR', value: '/var/data' },
      { key: 'NODE_VERSION', value: '24' },
    ],
  },
  {
    label: 'ビンゴ',
    name: 'xmas-bingo',
    repo: `${GITHUB}/xmas-bingo`,
    build: 'echo no build',
    start: 'node server.js',
    health: '/',
    env: (pw) => [
      { key: 'ADMIN_PASSWORD', value: pw.bingo },
      { key: 'DATA_FILE', value: '/var/data/state.json' },
      { key: 'NODE_VERSION', value: '24' },
    ],
  },
];

async function api(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) {
    const msg = data && data.message ? data.message : text.slice(0, 300);
    throw new Error(`${method} ${path} → ${r.status} ${msg}`);
  }
  return data;
}

const rl = AUTO ? null : readline.createInterface({ input: process.stdin, output: process.stdout });
function makePassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'; // 読み間違えやすい文字（l, 1, o, 0, i）は使わない
  return Array.from(crypto.randomBytes(10), (b) => abc[b % abc.length]).join('');
}
let muted = false;
if (rl) rl._writeToOutput = function (s) { if (!muted || /[\r\n]/.test(s)) rl.output.write(muted ? s.replace(/[^\r\n]/g, '') : s); };
const ask = (q) => new Promise((res) => rl.question(q, res));
async function askSecret(q) {
  for (;;) {
    console.log(q.replace(/:\s*$/, '') + '（入力しても表示されません。入れたら Enter）');
    muted = true;
    const a = await ask('');
    muted = false;
    process.stdout.write('\n');
    if (a.trim().length >= 6) { console.log(`  受け取りました（${a.trim().length}文字）`); return a.trim(); }
    console.log('  6文字以上にしてください');
  }
}

(async () => {
  // キーはコマンドに書かず、ここで貼り付けてもらう（画面にも履歴にも残らない）
  if (AUTO && (!KEY || !/^rnd_/.test(KEY))) {
    let clip = '';
    try { clip = execFileSync('pbpaste', { encoding: 'utf8' }); } catch {}
    const m = clip.match(/rnd_[A-Za-z0-9]+/);
    if (!m) {
      console.log('クリップボードに Render の APIキー（rnd_ で始まる文字）がありません。');
      console.log('Render の Account Settings → API Keys でキーをコピーしてから、もう一度動かしてください。');
      process.exit(1);
    }
    KEY = m[0];
    console.log(`クリップボードから APIキー（${KEY.length}文字）を読み込みました`);
  }
  if (!KEY || !/^[\x21-\x7e]+$/.test(KEY)) {
    if (KEY) console.log('RENDER_API_KEY の値がキーの形ではありません（例の文字のまま？）。ここで貼り付けてください。');
    for (;;) {
      const raw = await askSecret('Render の APIキーを貼り付けてください: ');
      // 余計な文字ごと貼り付けても、rnd_ で始まるキーの部分だけを使う
      const m = raw.match(/rnd_[A-Za-z0-9]+/g);
      if (m && m.length > 1 && new Set(m).size > 1) { console.log('  キーが2つ以上入っています。1つだけ貼り付けてください'); continue; }
      KEY = m ? m[0] : raw.replace(/\s/g, '');
      if (m) console.log(`  rnd_ で始まるキー（${KEY.length}文字）を使います`);
      else console.log('  rnd_ で始まるキーが見つかりません。Render の API Keys の画面でコピーしたキーか確かめてください');
      if (/^[\x21-\x7e]+$/.test(KEY)) break;
      console.log('  キーの形ではありません。もう一度貼り付けてください');
    }
  }

  // 1. どのワークスペースに作るか
  const owners = (await api('GET', '/owners?limit=20')).map((x) => x.owner);
  console.log('\nこのAPIキーで使えるワークスペース:');
  owners.forEach((o, i) => console.log(`  ${i + 1}. ${o.name}（${o.type}）`));
  const guess = owners.findIndex((o) => /kunihiro/i.test(o.name));
  if (AUTO && guess < 0) { console.log('Kunihiro のワークスペースが見つかりません。そのワークスペースに入れるアカウントでキーを作ってください'); process.exit(1); }
  const pick = AUTO ? String(guess + 1) : await ask(`作る先の番号を入れてください${guess >= 0 ? `（Enter で ${guess + 1}）` : ''}: `);
  const owner = owners[(pick.trim() ? Number(pick) : guess + 1) - 1];
  if (!owner) { console.log('番号が正しくありません'); process.exit(1); }

  // 2. 同じ名前がすでにないか
  const existing = (await api('GET', `/services?ownerId=${owner.id}&limit=100`)).map((x) => x.service);
  const todo = SERVICES.filter((s) => {
    const hit = existing.find((e) => e.name === s.name);
    if (hit) console.log(`  ${s.label}（${s.name}）はすでにあるので作りません: ${hit.serviceDetails && hit.serviceDetails.url}`);
    return !hit;
  });
  if (!todo.length) { console.log('作るものはありません'); process.exit(0); }

  // 3. パスワード（画面には出しません）
  const pw = {};
  if (AUTO) {
    pw.admin = makePassword(); pw.staff = makePassword(); pw.bingo = makePassword();
  } else if (todo.some((s) => s.name === 'xmas-party-2026')) {
    pw.admin = await askSecret('パーティーの管理画面のパスワード: ');
    pw.staff = await askSecret('受付スタッフのパスワード: ');
  }
  if (!AUTO && todo.some((s) => s.name === 'xmas-bingo')) pw.bingo = await askSecret('ビンゴの管理画面のパスワード: ');

  // 4. 確認
  console.log(`\n「${owner.name}」に、次のサービスを作ります（費用は、このワークスペースの契約に請求されます）:`);
  for (const s of todo) console.log(`  ・${s.label}（${s.name}）: Starter（月7ドル）＋ ディスク1GB（月0.25ドル）、シンガポール、秒単位の日割り`);
  console.log(`  合計：月 ${(todo.length * 7.25).toFixed(2)} ドルの日割り（使った分だけ。止めると請求も止まります）`);
  if (AUTO && !YES) {
    console.log('\nまだ何も作っていません。この内容で作るときは、次を動かしてください:\n  node tools/render-migrate.js --auto --yes');
    process.exit(0);
  }
  const ok = AUTO ? 'yes' : await ask('作ってよければ yes と入力してください: ');
  if (ok.trim().toLowerCase() !== 'yes') { console.log('やめました。何も作っていません'); process.exit(0); }

  // 5. 作る
  if (AUTO) {
    const lines = ['クリスマスパーティー2026 のパスワード（Render に設定済み。人に見せる場所には置かないこと）', ''];
    if (todo.some((s) => s.name === 'xmas-party-2026')) lines.push(`パーティーの管理画面（/admin）: ${pw.admin}`, `受付スタッフ（/staff）: ${pw.staff}`);
    if (todo.some((s) => s.name === 'xmas-bingo')) lines.push(`ビンゴの管理画面（/admin）: ${pw.bingo}`);
    fs.writeFileSync(PW_FILE, lines.join('\n') + '\n', { mode: 0o600 });
    console.log(`\nパスワードは、次のファイルに保存しました（画面には出しません）:\n  ${PW_FILE}`);
  }
  for (const s of todo) {
    process.stdout.write(`\n${s.label} を作っています… `);
    const body = {
      type: 'web_service',
      name: s.name,
      ownerId: owner.id,
      repo: s.repo,
      branch: 'main',
      autoDeployTrigger: 'commit', // GitHub に送ると自動で反映
      envVars: s.env(pw),
      serviceDetails: {
        runtime: 'node',
        plan: 'starter',
        region: 'singapore',
        healthCheckPath: s.health,
        numInstances: 1,
        disk: { name: 'data', mountPath: '/var/data', sizeGB: 1 },
        envSpecificDetails: { buildCommand: s.build, startCommand: s.start },
      },
    };
    try {
      const r = await api('POST', '/services', body);
      const svc = r.service || r;
      console.log('OK');
      console.log(`  URL: ${svc.serviceDetails && svc.serviceDetails.url}`);
      console.log(`  管理: https://dashboard.render.com/web/${svc.id}`);
    } catch (e) {
      console.log('失敗しました');
      console.log('  ' + e.message);
      if (/repo|github|access|not found/i.test(e.message)) {
        console.log('  → このワークスペースの Render が、GitHub の非公開リポジトリを読めない可能性があります。');
        console.log('    Render の画面で「New → Web Service」を開き、GitHub の murasorobanau-star に xmas-party-2026 と xmas-bingo へのアクセスを許可してから、もう一度動かしてください。');
      }
    }
  }
  console.log('\n数分でサイトが立ち上がります。上の2つのURLを Claude に伝えてください。');
  if (rl) rl.close();
})().catch((e) => { console.error('\nエラー: ' + e.message); process.exit(1); });
