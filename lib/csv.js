'use strict';
// Eventbrite の参加者CSV（Attendee report）または注文CSV（Orders report）を読み込む。列名は英語・日本語どちらでも拾う。
// 注文CSVは1行が1注文なので、Ticket quantity の枚数だけ参加者に分ける（2枚目以降は「同伴」）。

function parseCSV(text) {
  text = String(text).replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== '')) rows.push(row);
  return rows;
}

// 列名の候補（先に書いたものほど優先）
const COLS = {
  barcode: [/^barcode\s*#?$/i, /barcode/i, /バーコード/, /qr/i],
  attendeeNo: [/^attendee\s*#$/i, /attendee\s*(id|no|#)/i, /参加者\s*(id|番号)/i],
  orderNo: [/^order\s*#$/i, /order\s*(id|no|number|#)/i, /注文\s*(番号|#|id)/i],
  firstName: [/^first\s*name$/i, /first/i, /^名$/, /名（名）/],
  lastName: [/^last\s*name$/i, /surname/i, /last/i, /^姓$/],
  name: [/^name$/i, /full\s*name/i, /氏名/, /名前/],
  email: [/^email$/i, /e-?mail/i, /メール/],
  ticketType: [/ticket\s*type/i, /チケット(の)?種類/],
  status: [/attendee\s*status/i, /payment\s*status/i, /^status$/i, /ステータス/],
  quantity: [/^ticket\s*quantity$/i, /^quantity$/i, /^枚数$/, /チケット\s*数/],
};

function detectColumns(header) {
  const map = {};
  const used = new Set();
  for (const [key, pats] of Object.entries(COLS)) {
    for (const p of pats) {
      const i = header.findIndex((h, j) => !used.has(j) && p.test(String(h).trim()));
      if (i >= 0) { map[key] = i; used.add(i); break; }
    }
  }
  return map;
}

function normCode(s) {
  return String(s || '').trim().replace(/\s+/g, '');
}

// 戻り値: { columns, records: [{barcode, attendeeNo, orderNo, firstName, lastName, email, ticketType, cancelled}], warnings }
function readAttendees(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return { columns: {}, records: [], warnings: ['データ行がありません'] };
  const header = rows[0];
  const col = detectColumns(header);
  const warnings = [];
  const ordersMode = col.barcode == null && col.attendeeNo == null && col.orderNo != null;
  if (col.barcode == null && !ordersMode) warnings.push('バーコード列が見つかりません。QRでの照合ができないため、名前か注文番号で受付してください');
  if (ordersMode) warnings.push('注文ごとのCSVとして読み込みます（枚数の分だけ参加者に分けます）。チケットのQRは注文番号で照合します。同じ注文の2人目以降は「同伴」と表示されます');
  if (col.firstName == null && col.name == null) warnings.push('名前の列が見つかりません');
  const get = (r, k) => (col[k] == null ? '' : String(r[col[k]] ?? '').trim());
  const records = [];
  for (const r of rows.slice(1)) {
    let firstName = get(r, 'firstName');
    let lastName = get(r, 'lastName');
    if (!firstName && !lastName && col.name != null) {
      const parts = get(r, 'name').split(/\s+/);
      firstName = parts.shift() || '';
      lastName = parts.join(' ');
    }
    const rec = {
      barcode: normCode(get(r, 'barcode')),
      attendeeNo: normCode(get(r, 'attendeeNo')),
      orderNo: normCode(get(r, 'orderNo')),
      firstName,
      lastName,
      email: get(r, 'email').toLowerCase(),
      ticketType: get(r, 'ticketType'),
      cancelled: /cancel|refund|キャンセル|払い戻/i.test(get(r, 'status')),
    };
    if (!rec.barcode && !rec.attendeeNo && !rec.orderNo && !firstName && !lastName) continue;
    if (/^totals?$/i.test(rec.orderNo) || /^(合計|総計)$/.test(rec.orderNo)) continue; // 最後の合計行
    if (!ordersMode) { records.push(rec); continue; }
    // 注文CSV：枚数ぶんに分ける。attendeeNo に「注文番号-何枚目」を入れて、取り込み直しても重ならないようにする
    const qty = Math.max(1, Math.min(50, parseInt(get(r, 'quantity'), 10) || 1));
    for (let k = 1; k <= qty; k++) {
      records.push({
        ...rec,
        attendeeNo: `${rec.orderNo}-${k}`,
        // 2人目以降は名前が分からないので「同伴 2/3（購入者の名前）」とし、受付で本人の名前に書き換える
        firstName: k === 1 ? rec.firstName : '',
        lastName: k === 1 ? rec.lastName : `同伴 ${k}/${qty}（${[rec.lastName, rec.firstName].filter(Boolean).join(' ')}）`,
        ticketType: rec.ticketType || (qty > 1 ? `${qty}枚の注文` : ''),
      });
    }
  }
  const columns = Object.fromEntries(Object.entries(col).map(([k, i]) => [k, header[i]]));
  return { columns, records, warnings };
}

module.exports = { parseCSV, detectColumns, readAttendees, normCode };
