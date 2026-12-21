'use strict';
/* 패드에서 위시리스트가 '비어 있음'으로 남던 문제 — 위시(사진 미리보기 포함)가 커서 저장공간이 작은
   기기에선 동기화로 받은 값을 쓰지 못하거나(IDB 넘침 준비 전), IDB로 넘친 값이 부팅 뒤에야 읽혔다.
   - 비어 있으면 클라우드 문서(나뉜 조각 포함)를 직접 읽어 id 단위로 합치고 넘침 가능한 경로로 저장.
   - 저장이 안 되면 이번 화면엔 메모리로 보여 주고, 결과 문구로 원인을 알린다.
   - IDB 넘침이 늦게 준비되면 열린 위시 화면을 다시 그린다. */
const vm = require('vm');
const { readIndex, sliceBlock, runner } = require('./lib');
const html = readIndex();
const t = runner('위시 클라우드에서 다시 불러오기');

const src = sliceBlock(html, 'var _wishCloudTried=false', 'function wishActive(){');
const load = sliceBlock(html, 'function wishLoad(){', 'function wishSave(){');
const active = 'function wishActive(){return (wishlist||[]).filter(function(w){return w&&!w.deletedAt;});}';

function mk({ docs, saveOk = true, fail = null }) {
  const store = {};
  const ctx = {
    WISH_KEY: 'hobby_wishlist_v1', wishlist: [], toasts: [], renders: 0, Promise,
    localStorage: { getItem: k => (k in store ? store[k] : null) },
    window: {}, document: { getElementById: () => ({ hidden: false }) },
    wishEsc: s => String(s), showToast: m => ctx.toasts.push(m), renderWishlist: () => { ctx.renders++; },
    wishSave: () => { if (saveOk) store.hobby_wishlist_v1 = JSON.stringify(ctx.wishlist); return saveOk; },
    fbUser: { uid: 'u1' },
    fbDb: { collection: () => ({ doc: () => ({ collection: () => ({ where: (f, o, v) => ({ get: () => fail ? Promise.reject(fail) : Promise.resolve({ forEach: cb => docs.filter(d => d.key === v).forEach(d => cb({ data: () => d })) }) }) }) }) }) },
  };
  vm.createContext(ctx); vm.runInContext(load + active + src, ctx);
  return { ctx, store };
}
const W = (n, extra = {}) => Array.from({ length: n }, (_, i) => Object.assign({ id: 'w' + i, title: '위시' + i, createdAt: 1000 + i }, extra));

(async () => {
  /* 순수 합치기 */
  const { ctx: c0 } = mk({ docs: [] });
  let m = c0.wishMergeCloud([{ id: 'a', updatedAt: 5, v: 'L' }, { id: 'b', updatedAt: 9, v: 'L' }], [{ id: 'a', updatedAt: 7, v: 'C' }, { id: 'b', updatedAt: 3, v: 'C' }, { id: 'c', v: 'C' }, { id: 'd', deletedAt: 1 }]);
  t.ok('id 합집합', m.list.map(x => x.id).join() === 'a,b,c,d');
  t.ok('더 최신이 이김(양방향)', m.list[0].v === 'C' && m.list[1].v === 'L');
  t.ok('지운 표시는 새로 불러온 수에서 제외', m.added === 1 && m.updated === 1);

  /* 나뉜 조각(순서 뒤바뀜)도 이어 붙여 복구 */
  const raw = JSON.stringify(W(4)), h = Math.ceil(raw.length / 2);
  let { ctx, store } = mk({ docs: [{ key: 'hobby_wishlist_v1', part: 1, value: raw.slice(h) }, { key: 'hobby_wishlist_v1', part: 0, value: raw.slice(0, h) }, { key: 'other', value: '[]' }] });
  let ok = await ctx.wishCloudRecover(false);
  t.ok('조각 복구 + 저장', ok === true && JSON.parse(store.hobby_wishlist_v1).length === 4);
  t.ok('결과 문구', ctx._wishCloudMsg === '클라우드에서 위시 4개를 불러왔어요' && ctx.toasts.length === 1);
  t.ok('다시 그림', ctx.renders >= 1 && ctx._wishCloudBusy === false);
  ok = await ctx.wishCloudRecover(true);
  t.ok('이미 같으면 그대로', ok === false && /같아요\(4개\)/.test(ctx._wishCloudMsg));

  /* 저장공간 부족 → 메모리로 보여 줌 */
  ({ ctx, store } = mk({ docs: [{ key: 'hobby_wishlist_v1', value: JSON.stringify(W(3)) }], saveOk: false }));
  await ctx.wishCloudRecover(false);
  t.ok('저장 실패 문구', /저장공간이 부족/.test(ctx._wishCloudMsg) && !store.hobby_wishlist_v1);
  ctx.wishlist = []; ctx.wishLoad();
  t.ok('저장 못 해도 이번 화면엔 보임', ctx.wishlist.length === 3);

  /* 클라우드 없음 / 비어 있음 / 오류 */
  ({ ctx } = mk({ docs: [] })); await ctx.wishCloudRecover(true);
  t.ok('클라우드에도 없음 안내', /클라우드에도 위시가 없어요/.test(ctx._wishCloudMsg));
  ({ ctx } = mk({ docs: [{ key: 'hobby_wishlist_v1', value: JSON.stringify(W(2, { deletedAt: 1 })) }] })); await ctx.wishCloudRecover(true);
  t.ok('지운 것뿐이면 비어 있음 안내', ctx._wishCloudMsg === '클라우드 위시도 비어 있어요');
  ({ ctx } = mk({ docs: [], fail: { code: 'permission-denied' } })); await ctx.wishCloudRecover(true);
  t.ok('오류 코드 표시', ctx._wishCloudMsg === '클라우드에서 불러오지 못했어요 (permission-denied)');

  /* 로그인 안 했으면 아무것도 안 함 */
  ({ ctx } = mk({ docs: [] })); ctx.fbUser = null;
  t.ok('로그인 전엔 버튼·조회 없음', ctx.wishCloudEmptyHtml() === '' && (await ctx.wishCloudRecover(true)) === null);
  ({ ctx } = mk({ docs: [] }));
  t.ok('빈 화면 버튼', /data-wishcloud/.test(ctx.wishCloudEmptyHtml()) && /클라우드에서 다시 불러오기/.test(ctx.wishCloudEmptyHtml()));

  /* 배선 */
  t.ok('빈 화면에서 세션당 한 번 자동 확인', /if\(!_wishFilter&&!_wishCloudTried&&wishCloudAvailable\(\)\)\{ _wishCloudTried=true; wishCloudRecover\(false\); \}/.test(html));
  t.ok('IDB 넘침 준비되면 열린 위시 다시 그림', /hasOwnProperty\.call\(_idbCache,'hobby_wishlist_v1'\)&&typeof renderWishlist==='function'/.test(html));
  t.ok('버튼 높이 토큰', /\.wish-cloud-btn\{min-height:var\(--ctl-h-sm\)\}/.test(html));
  t.done();
})().catch(e => { console.error(e); process.exit(1); });
