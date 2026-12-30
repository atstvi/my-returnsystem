'use strict';
/* (1) 할일 탭(사이드바·하단 탭)을 누르면 늘 오늘로 — 들어올 때도, 이미 할일 탭에서 다시 누를 때도.
       특정 날짜로 보내는 링크(goPage만)는 그 날짜 유지.
   (2) 계획창 트레이에 '언젠가'(날짜 없는 할일) 제안 칸 — 정리할 것 개수엔 안 넣고, 몇 개만 + 더 보기. */
const { readIndex, sliceBlock, runner } = require('./lib');
const vm = require('vm');
const html = readIndex();
const t = runner('할일 탭 오늘 · 계획창 언젠가 제안');

// ── (1) 배선 ──
t.ok('사이드바 할일 탭 → 오늘', /if\(btn\.dataset\.page==='tasks'&&typeof tasksNavToday==='function'\)tasksNavToday\(\); if\(btn\.dataset\.page==='planner'&&typeof planNavToday==='function'\)planNavToday\(\); goPage\(btn\.dataset\.page\);/.test(html));
t.ok('하단 탭(mNavGo) 할일 → 오늘', /function mNavGo\(slug\)\{\s*mMoreClose\(\);\s*if\(slug==='tasks'&&typeof tasksNavToday==='function'\)tasksNavToday\(\);/.test(html));
const navSrc = sliceBlock(html, 'function tasksNavToday(){', "document.getElementById('btn-cal-view')");
function mk(cur){
  const c = { TODAY: new Date('2026-12-29T00:00'), TK: '2026-12-29', selDate: '2027-03-05', calYear: 2027, calMonth: 2, _currentPage: cur, rendered: 0,
    renderCal(){ c.rendered++; }, renderList(){ c.rendered++; }, document: { querySelector(){ return null; } } };
  vm.createContext(c); vm.runInContext(navSrc, c); return c;
}
let c = mk('home'); c.tasksNavToday();
t.ok('다른 탭에서 → 오늘 날짜·달로', c.selDate === '2026-12-29' && c.calYear === 2026 && c.calMonth === 11 && c.rendered === 0);
c = mk('tasks'); c.tasksNavToday();
t.ok('할일 탭에서 다시 누름 → 오늘 + 바로 다시 그림', c.selDate === '2026-12-29' && c.rendered === 2);

// ── (2) 언젠가 제안 ──
const sdSrc = sliceBlock(html, 'function planSomedaySuggestions(){', 'var PLAN_SOMEDAY_LIMIT=5;');
const ctx = { tasks: [
  { id: 1, text: '날짜 있음', date: '2026-12-29' },
  { id: 2, text: '오래된 것', date: '', createdAt: 100 },
  { id: 3, text: '새 것', date: '', createdAt: 300 },
  { id: 4, text: '중요', date: '', priority: 'high', createdAt: 400 },
  { id: 5, text: '마감 있음', date: '', deadlineDate: '2027-01-05', createdAt: 500 },
  { id: 6, text: '완료', date: '', done: true },
  { id: 7, text: '취소', date: '', done: true, canceled: true },
  { id: 8, text: '하위', date: '', parentId: 2 },
], taskIsNested: (x) => !!x.parentId, Number, Array };
vm.createContext(ctx); vm.runInContext(sdSrc, ctx);
const ids = ctx.planSomedaySuggestions().map(x => x.id).join(',');
t.ok('날짜 없음·미완료·하위 아님만, 중요→마감→오래된 순', ids === '4,5,2,3', ids);
t.ok('트레이: 개수칩(sug) + 한 줄 안내 + 몇 개만', /class="cnt sug">'\+someday\.length/.test(html) && /someday\.slice\(0,PLAN_SOMEDAY_LIMIT\)/.test(html) && /data-plan-someday/.test(html));
t.ok('트레이 행은 할일(task) 종류 → 끌어서 배치·탭 빠른 처리 그대로', /item2\('task',t\.id,sdIco,/.test(html));
t.ok('정리할 것 개수에 안 들어감', /var remain=inbox\.length\+unlinked\.length\+overdue\.length;/.test(html));
t.ok('비어 있으면 칸 숨김', /if\(someday\.length\)\{/.test(html));
t.done();
