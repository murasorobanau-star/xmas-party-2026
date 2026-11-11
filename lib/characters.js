'use strict';
// キャラクター = オーストラリアの動物 × クリスマスの小物（15 × 10 = 150 通り）
// 動物のイラストは public/img/animals/<id>.jpg に置く（無い間は名前の飾り文字で表示する）。
// 150 を超えたら variant（②③…）を付けて区別する。ブラウザからも読み込む。
(function (root) {
  const ANIMALS = [
    { id: 'koala', ja: 'コアラ', en: 'Koala', emoji: '🐨' },
    { id: 'kangaroo', ja: 'カンガルー', en: 'Kangaroo', emoji: '🦘' },
    { id: 'wombat', ja: 'ウォンバット', en: 'Wombat', emoji: '🐻' },
    { id: 'quokka', ja: 'クオッカ', en: 'Quokka', emoji: '🐹' },
    { id: 'platypus', ja: 'カモノハシ', en: 'Platypus', emoji: '🦆' },
    { id: 'echidna', ja: 'ハリモグラ', en: 'Echidna', emoji: '🦔' },
    { id: 'emu', ja: 'エミュー', en: 'Emu', emoji: '🐦' },
    { id: 'kookaburra', ja: 'ワライカワセミ', en: 'Kookaburra', emoji: '🐦' },
    { id: 'cockatoo', ja: 'キバタン', en: 'Cockatoo', emoji: '🦜' },
    { id: 'fairy-penguin', ja: 'フェアリーペンギン', en: 'Fairy Penguin', emoji: '🐧' },
    { id: 'tasmanian-devil', ja: 'タスマニアデビル', en: 'Tasmanian Devil', emoji: '🐾' },
    { id: 'dingo', ja: 'ディンゴ', en: 'Dingo', emoji: '🐕' },
    { id: 'frilled-lizard', ja: 'エリマキトカゲ', en: 'Frilled Lizard', emoji: '🦎' },
    { id: 'sugar-glider', ja: 'フクロモモンガ', en: 'Sugar Glider', emoji: '🐿️' },
    { id: 'crocodile', ja: 'イリエワニ', en: 'Saltwater Crocodile', emoji: '🐊' },
  ];
  // color は宝石のような深い色（カードの背景に使う）
  const ITEMS = [
    { id: 'hat', ja: 'サンタ帽の', en: 'Santa Hat', color: '#7d1a2a', emoji: '🎅' },
    { id: 'antler', ja: 'トナカイの角の', en: 'Reindeer Antler', color: '#6e4a2a', emoji: '🦌' },
    { id: 'tree', ja: 'もみの木を持った', en: 'Evergreen', color: '#1c4a35', emoji: '🎄' },
    { id: 'snowman', ja: '雪だるまと', en: 'Snowman', color: '#25405f', emoji: '⛄' },
    { id: 'bell', ja: 'ベルを鳴らす', en: 'Golden Bell', color: '#7a5c22', emoji: '🔔' },
    { id: 'gift', ja: 'プレゼントを抱えた', en: 'Gift Box', color: '#5a2448', emoji: '🎁' },
    { id: 'star', ja: '星をつけた', en: 'Northern Star', color: '#2e2c5c', emoji: '⭐' },
    { id: 'gingerbread', ja: 'クッキーを食べる', en: 'Gingerbread', color: '#6b3418', emoji: '🍪' },
    { id: 'candle', ja: 'キャンドルを灯す', en: 'Candlelight', color: '#7a4a14', emoji: '🕯️' },
    { id: 'stocking', ja: '靴下をはいた', en: 'Stocking', color: '#3f2f63', emoji: '🧦' },
  ];
  const BASE = ANIMALS.length * ITEMS.length; // 150
  const VARIANT = ['', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'];

  function character(idx) {
    const a = ANIMALS[idx % ANIMALS.length];
    const it = ITEMS[Math.floor(idx / ANIMALS.length) % ITEMS.length];
    const round = Math.floor(idx / BASE);
    const v = round < VARIANT.length ? VARIANT[round] : '#' + (round + 1);
    return {
      idx,
      animalId: a.id,
      itemId: it.id,
      animalJa: a.ja,
      animalEn: a.en,
      itemJa: it.ja,
      itemEn: it.en,
      animal: a.emoji, // 管理画面の小さな一覧用
      item: it.emoji,
      color: it.color,
      ja: `${it.ja}${a.ja}${v}`,
      en: `${it.en} ${a.en}${v ? ' ' + v : ''}`,
    };
  }

  const api = { ANIMALS, ITEMS, BASE, character };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Characters = api;
})(typeof self !== 'undefined' ? self : this);
