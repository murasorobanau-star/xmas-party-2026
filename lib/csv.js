'use strict';
// Eventbrite の参加者CSV（Attendee report）を読み込む。列名は英語・日本語どちらでも拾う。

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
  status: [/attendee\s*status/i, /^status$/i, /ステータス/],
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
  if (col.barcode == null) warnings.push('バーコード列が見つかりません。QRでの照合ができないため、名前か注文番号で受付してください');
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
    records.push(rec);
  }
  const columns = Object.fromEntries(Object.entries(col).map(([k, i]) => [k, header[i]]));
  return { columns, records, warnings };
}

module.exports = { parseCSV, detectColumns, readAttendees, normCode };
