'use strict';
/* 위시리스트 무드보드: iPad Safari(WebKit)에서 CSS 다단(column-count) 안의 카드(둥근 모서리·overflow
   잘림·transform·z-index 배지)가 안 그려져 항목이 안 보였다 → 칸(div)을 직접 나누는 방식으로.
   - 칸 수는 보드 너비 기준(2 / 3 / 4), 정렬 순서는 왼→오, 위→아래로 번갈아 담아 유지.
   - 보기 창 이전/다음은 DOM 순서가 아니라 정렬 순서(_wishBoardOrder)를 쓴다. */
const vm = require('vm');
const { readIndex, sliceBlock, runner } = require('./lib');
const html = readIndex();
const t = runner('위시 무드보드 칸 나누기(iPad Safari)');

const src = sliceBlock(html, 'var _wishCols=0, _wishBoardOrder=[];', 'function renderWishBoard(){');
const ctx = { window: { innerWidth: 1280 }, wishCardHtml: w => '<i data-wishcard="' + w.id + '"></i>' };
vm.createContext(ctx); vm.runInContext(src, ctx);

t.ok('폰 너비 → 2칸', ctx.wishColCount({ clientWidth: 358 }) === 2);
t.ok('패드 세로 → 3칸', ctx.wishColCount({ clientWidth: 690 }) === 3);
t.ok('넓은 화면 → 4칸', ctx.wishColCount({ clientWidth: 1016 }) === 4);
t.ok('보드 너비 없으면 창 너비', ctx.wishColCount({ clientWidth: 0 }) === 4);

vm.runInContext('_wishBoardOrder=[];', ctx);
const out = ctx.wishMasonryHtml([1, 2, 3, 4, 5].map(i => ({ id: 'w' + i })), 3);
const cols = out.split('<div class="wish-col">').slice(1).map(c => (c.match(/data-wishcard="(w\d)"/g) || []).map(x => x.slice(15, 17)));
t.ok('칸 3개', cols.length === 3);
t.ok('번갈아 담기(정렬 순서 유지)', JSON.stringify(cols) === JSON.stringify([['w1', 'w4'], ['w2', 'w5'], ['w3']]), cols);
t.ok('보기 창 순서 기록', vm.runInContext('_wishBoardOrder.join(",")', ctx) === 'w1,w2,w3,w4,w5');

const css = html.slice(html.indexOf('.wish-catgroup{'), html.indexOf('.wish-catgroup{') + 2500);
t.ok('다단(column-count) 안 씀', !/\.wish-masonry\{[^}]*column-count/.test(html));
t.ok('칸은 flex', /\.wish-masonry\{display:flex;align-items:flex-start;gap:var\(--sp-4\)\}/.test(css) && /\.wish-col\{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:var\(--sp-4\)\}/.test(css));
t.ok('떠오르는 hover는 마우스 기기에만', /@media \(hover:hover\)\{\.wish-card:hover\{/.test(html));
t.ok('보기 창 이전/다음은 정렬 순서', /var order=\(_wishBoardOrder&&_wishBoardOrder\.length\)\?_wishBoardOrder\.slice\(\)/.test(html));
t.ok('회전·창 크기 변화 시 칸 다시 나눔', /if\(wishColCount\(b\)!==_wishCols\)renderWishBoard\(\);/.test(html));

t.done();
