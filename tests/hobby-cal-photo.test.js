'use strict';
/* 취미 달력 사진 — 칩 옆 16~20px 썸네일 대신 칸의 글자(항목) 밑에 크게(다꾸: 폴라로이드 테두리·
   마스킹테이프·살짝 기울임). 그날 사진이 여러 장이면 첫 장 + '+N', 누르면 그날 사진 전부.
   + 홈 아이젠하워·오늘 할일에서 목표 소속 할일이 통째로 사라지던 문제(목표 이름 태그로 표시). */
const vm = require('vm');
const { readIndex, sliceBlock, runner } = require('./lib');
const html = readIndex();
const t = runner('취미 달력 큰 사진(다꾸) + 아이젠하워 목표 할일');

function el(tag) { return { tag, className: '', title: '', attrs: {}, innerHTML: '', handlers: {}, type: '',
  setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k, f) { this.handlers[k] = f; } }; }
const opened = [];
const ctx = {
  document: { createElement: el },
  hobImgTag: (ref, cls) => '<img class="' + cls + '" src="' + ref + '">',
  hobResolveMedia: () => {},
  hobOpenPhotos: (a, i) => opened.push([a, i]),
};
vm.createContext(ctx);
vm.runInContext('function hobItemImgs(it){ return Array.isArray(it&&it.imgs)?it.imgs.filter(Boolean):[]; }' +
  sliceBlock(html, 'function hobDayPhoto(list, seed){', 'function hobRenderCal() {'), ctx);

t.ok('사진 없으면 null', ctx.hobDayPhoto([{ text: 'a' }], 3) === null);
const b = ctx.hobDayPhoto([{ imgs: ['A.jpg'] }, { text: 'x' }, { imgs: ['B.jpg', 'C.jpg'] }], 9);
t.ok('큰 사진 버튼 + 기울임 클래스', b.tag === 'button' && /^hob-cell-photo tilt-0$/.test(b.className));
t.ok('첫 장을 크게', /class="hob-cell-img" src="A\.jpg"/.test(b.innerHTML));
t.ok('여러 장이면 +N', /hob-cell-more">\+2</.test(b.innerHTML) && /3장/.test(b.title));
let stopped = false; b.handlers.click({ stopPropagation() { stopped = true; } });
t.ok('누르면 그날 사진 전부(칸 선택은 안 함)', stopped && opened.length === 1 && opened[0][0].join() === 'A.jpg,B.jpg,C.jpg' && opened[0][1] === 0);
t.ok('기울임은 날짜로 고정', ctx.hobDayPhoto([{ imgs: ['A'] }], 10).className === 'hob-cell-photo tilt-1');

/* 배선 */
t.ok('간단히 보기: 링크만 배지, 사진은 크게', /hobMediaBadges\(dayItems,\{cls:'in-cell',noImg:true\}\)/.test(html) && /var _ph=hobDayPhoto\(dayItems,d\); if\(_ph\)cell\.appendChild\(_ph\);/.test(html));
t.ok('풀뷰: 칩 썸네일 없음, 항목 밑에 크게', !/_th\.className='hob-chip-photo'/.test(html) && /cell\.appendChild\(evList\);\s*var _fph=hobDayPhoto\(dayItems,d\); if\(_fph\)cell\.appendChild\(_fph\);/.test(html));
t.ok('noImg 옵션', /if\(opts\.noImg\)img=null;/.test(html));
t.ok('다꾸 스타일(정사각·테이프·기울임)', /\.hob-cell-img\{[^}]*aspect-ratio:1\/1;object-fit:cover/.test(html) && /\.hob-cell-photo::before\{/.test(html) && /\.hob-cell-photo\.tilt-0\{transform:rotate\(-2deg\)\}/.test(html));
t.ok('hover 확대는 마우스 기기만', /@media \(hover:hover\)\{ \.hob-cell-photo:hover\{/.test(html));

/* 아이젠하워: 목표 이름 */
const g = { projects: [{ id: 'p1', goals: [{ id: 'g1', title: '발음 교정' }] }] };
vm.createContext(g);
vm.runInContext(sliceBlock(html, 'function findGoal(goalId){', 'function goalOf(task){') + sliceBlock(html, 'function homeTaskGoalName(t){', 'function homeTaskLabel(t){'), g);
t.ok('목표 이름', g.homeTaskGoalName({ goalId: 'g1' }) === '발음 교정');
t.ok('지워진 목표/없음 → 빈 값', g.homeTaskGoalName({ goalId: 'nope' }) === '' && g.homeTaskGoalName({}) === '');
t.ok('아이젠하워·목록에 목표 태그', /eg\.className='home-goal-tag eisen-goal'/.test(html) && /gtag\.className='home-goal-tag'/.test(html));
t.done();
