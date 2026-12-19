'use strict';
/* 할일 '언젠가'(날짜 미정): date===''인 할일을 달력 아래 칸에 모으고, 달력 날짜로 끌어 놓아
   일정을 정한다. 편집창 날짜 줄의 '언젠가' 버튼으로 날짜를 비울 수 있다.
   - 반복·시간표·규칙에서 생긴 할일은 날짜가 정체성이라 언젠가로 못 보낸다.
   - 날짜를 비우면 이미 올라간 Google 캘린더 일정은 지운다(마감일이 있으면 유지).
   - 편집창 저장은 taskModalDateValue로 날짜를 읽는다(언젠가면 '', 아니면 입력값). */
const vm = require('vm');
const { readIndex, sliceBlock, runner } = require('./lib');
const html = readIndex();
const t = runner('할일 언젠가(날짜 미정)');

const src = sliceBlock(html, 'function taskSomedayAllowed(t){', 'var _TSD_ICO=');

function makeCtx(list, extra) {
  const ctx = Object.assign({
    TK: '2026-12-19', Date, tasks: list, activeCat: 'all', hideDoneTasks: false,
    calYear: 2026, calMonth: 11, selDate: '2026-12-19',
    _taskCatMatch: (x, c) => c === 'all' || x.catId === c,
    taskIsNested: x => !!x.parentId,
    _taskById: id => list.find(x => String(x.id) === String(id)) || null,
    saved: 0, refreshed: 0, toasts: [], moved: [], gq: [],
    saveTaskData() { ctx.saved++; }, _taskRefreshViews() { ctx.refreshed++; },
    showToast(m) { ctx.toasts.push(m); },
    _taskMoveDate(x, k) { ctx.moved.push([x.id, k]); x.date = k; },
    _gcalCfg: { eventIds: { '5': 'ev5' } },
    gcalQueueTaskEventDeletion(x) { ctx.gq.push(x.id); },
    document: { getElementById: () => null },
  }, extra || {});
  vm.createContext(ctx); vm.runInContext(src, ctx);
  return ctx;
}

// 허용 규칙
{
  const c = makeCtx([]);
  t.ok('보통 할일은 언젠가 가능', c.taskSomedayAllowed({ id: 1, date: '2026-12-19' }) === true);
  t.ok('반복 회차는 불가', c.taskSomedayAllowed({ id: 2, _repeatId: 'r1' }) === false);
  t.ok('반복 원본(_repeat)은 불가', c.taskSomedayAllowed({ id: 3, _repeat: { kind: 'weekly' } }) === false);
  t.ok('시간표 할일은 불가', c.taskSomedayAllowed({ id: 4, _isTt: true }) === false);
  t.ok('활성 규칙 생성은 불가', c.taskSomedayAllowed({ id: 5, _ruleGen: true }) === false && c.taskSomedayAllowed({ id: 6, sourceType: 'activeRule' }) === false);
  t.ok('isGeneratedTask가 참이면 불가', makeCtx([], { isGeneratedTask: () => true }).taskSomedayAllowed({ id: 7 }) === false);
}

// 언젠가 칸 목록
{
  const now = new Date('2026-12-19T10:00').getTime(), old = new Date('2026-12-10T10:00').getTime();
  const list = [
    { id: 1, text: '날짜 있음', date: '2026-12-19', catId: 'etc' },
    { id: 2, text: '언젠가', date: '', catId: 'etc' },
    { id: 3, text: '오늘 완료', date: '', catId: 'etc', done: true, updatedAt: now },
    { id: 4, text: '예전 완료', date: '', catId: 'etc', done: true, updatedAt: old },
    { id: 5, text: '하위', date: '', catId: 'etc', parentId: 2 },
    { id: 6, text: '계획 취소', date: '', catId: 'etc', canceled: true },
    { id: 7, text: '다른 분류', date: '', catId: 'life' },
    { id: 8, text: 'date 필드 없음', catId: 'etc' },
  ];
  const c = makeCtx(list);
  const ids = c.taskSomedayItems().map(x => x.id);
  t.ok('날짜 없는 할일만 · 하위/취소 제외 · 오늘 완료만 뒤에', JSON.stringify(ids) === JSON.stringify([2, 7, 8, 3]), ids);
  c.activeCat = 'life';
  t.ok('분류 필터를 따름', JSON.stringify(c.taskSomedayItems().map(x => x.id)) === '[7]');
  c.activeCat = 'all'; c.hideDoneTasks = true;
  t.ok('완료 숨김이면 완료는 안 보임', c.taskSomedayItems().every(x => !x.done));
}

// 언젠가로 옮기기
{
  const list = [
    { id: 5, text: '캘린더에 올라간 할일', date: '2026-12-20' },
    { id: 6, text: '반복', date: '2026-12-20', _repeatId: 'r' },
    { id: 7, text: '마감 있음', date: '2026-12-20', deadlineDate: '2026-12-30', google_event_id: 'ev7' },
  ];
  const c = makeCtx(list);
  t.ok('언젠가로: 날짜 비움 + 저장 + 다시 그림', c.taskMoveSomeday(list[0]) === true && list[0].date === '' && c.saved === 1 && c.refreshed === 1 && list[0].updatedAt > 0);
  t.ok('Google 캘린더 일정 삭제 대기열', JSON.stringify(c.gq) === '[5]' && list[0].google_event_id === '');
  t.ok('반복 회차는 거절(날짜 유지·저장 안 함)', c.taskMoveSomeday(list[1]) === false && list[1].date === '2026-12-20' && c.saved === 1);
  t.ok('마감일 있으면 캘린더 일정은 유지', c.taskMoveSomeday(list[2]) === true && list[2].date === '' && c.gq.indexOf(7) < 0 && list[2].google_event_id === 'ev7');
  t.ok('이미 날짜 없으면 아무 일도 안 함', c.taskMoveSomeday(list[0]) === false && c.saved === 2);
}

// 날짜로 정하기(끌어 놓기 결과)
{
  const list = [{ id: 1, text: 'a', date: '' }];
  const c = makeCtx(list);
  t.ok('날짜로 옮기고 그날을 고름', c.taskSomedaySchedule(list[0], '2027-01-05') === true && list[0].date === '2027-01-05' && c.selDate === '2027-01-05' && c.calYear === 2027 && c.calMonth === 0);
  t.ok('잘못된 날짜 키는 무시', c.taskSomedaySchedule(list[0], 'x') === false && c.moved.length === 1);
}

// 편집창 날짜 값
{
  const els = { 'modal-someday-btn': { classList: { contains: k => k === 'on' }, hidden: false }, 'modal-date-input': { value: '2026-12-25' } };
  const c = makeCtx([], { document: { getElementById: id => els[id] || null } });
  t.ok('언젠가 켜짐 → 빈 날짜', c.taskModalDateValue('2026-12-19') === '');
  els['modal-someday-btn'].classList = { contains: () => false };
  t.ok('꺼짐 → 입력값', c.taskModalDateValue('2026-12-19') === '2026-12-25');
  els['modal-date-input'].value = '';
  t.ok('꺼짐 + 빈 입력 → 대체값', c.taskModalDateValue('2026-12-19') === '2026-12-19');
}

// 연결(배선)
t.ok('편집창 날짜 줄에 언젠가 버튼', /id="modal-someday-btn"[^>]*onclick="taskModalToggleSomeday\(\)"/.test(html));
t.ok('기존 할일 열 때 언젠가 상태 반영', /document\.getElementById\('modal-date-input'\)\.value=task\.date\|\|'';\n  taskModalSetSomeday\(!task\.date, taskSomedayAllowed\(task\)\);/.test(html));
t.ok('새 할일 seed.someday', /date:seed\.someday\?'':\(seed\.date\|\|selDate\|\|TK\)/.test(html));
t.ok('저장(일반·새 할일)이 taskModalDateValue 사용', /date:taskModalDateValue\(task\.date\|\|selDate\|\|TK\)/.test(html) && /taskModalDraft\.date=taskModalDateValue\(taskModalDraft\.date\|\|selDate\|\|TK\);/.test(html));
t.ok('편집창에서 날짜 비우면 캘린더 일정 정리', /if\(_oldTaskDate&&!fields\.date&&typeof _taskGcalForget==='function'\)_taskGcalForget\(task\);/.test(html));
t.ok('달력 그릴 때 언젠가 칸도', /try\{ rdsRenderWeekStrip\(\); \}catch\(_e\)\{\}\n  try\{ taskSomedayRender\(\); \}catch\(_e\)\{\}/.test(html));
t.ok('빠른 메뉴에 "언젠가로"', /label:'언젠가로 \(날짜 비우기\)',onClick:function\(\)\{ taskMoveSomeday\(t\); \}/.test(html));
t.ok('언젠가 칸 끌기는 기존 할일 끌기(dragSrcId)와 분리', /_tsdDragId=t\.id; if\(typeof dragSrcId!=='undefined'\)dragSrcId=null;/.test(html));
t.ok('손가락: 길게 눌러 끌기 · 그냥 떼면 메뉴', /if\(s\.drag\)\{ if\(tg\)taskSomedaySchedule\(t,tg\.key\); return; \}\n    taskActionMenu\(t,null\);/.test(html));

t.done();
