'use strict';
/* 계획 취소(Todoist류 '안 하기로 함') — 할일을 삭제하지 않고 '해결됨(미완료로 닫음)'.
   설계: canceled=true와 함께 done=true로 둬서, 기존의 모든 '미완료·밀림·마감 알림'
   로직(!t.done)이 자동으로 취소된 할일을 제외한다(수십 곳을 안 건드림). 표시(취소선·
   🚫 배지)와 토글 의미만 다르고, 되돌리면 미완료 계획으로 복귀. */
const { readIndex, sliceBlock, runner } = require('./lib');
const vm = require('vm');

const html = readIndex();
const t = runner('계획 취소(안 하기로 함)');

// ── setTaskCanceled / toggle 로직(순수) ──
const block = sliceBlock(html, 'function taskIsCanceled(t){', 'window.taskIsCanceled=taskIsCanceled;');
const ctx = { Date, saveTaskData(){}, renderList(){}, renderCal(){}, renderHomeTasks(){}, window: {} };
vm.createContext(ctx);
vm.runInContext(block, ctx);
const { taskIsCanceled, setTaskCanceled, toggleTaskCanceled } = ctx;

var task = { id: 1, text: '스터디', done: false };
setTaskCanceled(task, true);
t.ok('취소하면 canceled=true', task.canceled === true);
t.ok('취소는 done=true로 닫음(모든 !t.done 로직이 자동 제외)', task.done === true);
t.ok('canceledAt 기록', typeof task.canceledAt === 'number' && task.canceledAt > 0);
t.ok('taskIsCanceled 참', taskIsCanceled(task) === true);

setTaskCanceled(task, false);
t.ok('되돌리면 canceled=false', task.canceled === false);
t.ok('되돌리면 done=false(다시 미완료 계획)', task.done === false);
t.ok('되돌리면 canceledAt 제거', !task.canceledAt);

toggleTaskCanceled(task);
t.ok('toggle로 취소', task.canceled === true && task.done === true);
toggleTaskCanceled(task);
t.ok('toggle로 복귀', task.canceled === false && task.done === false);

// ── taskCheckToggle: 홈·타임라인·주간뷰 체크 공통 동작(취소 불변식 보호) ──
const { taskCheckToggle } = ctx;
t.ok('taskCheckToggle 존재', typeof taskCheckToggle === 'function');
var ct1 = { id: 9, done: false };
t.ok('일반 할일 체크 → 완료', taskCheckToggle(ct1) === 'done' && ct1.done === true);
t.ok('다시 체크 → 미완료', taskCheckToggle(ct1) === 'undone' && ct1.done === false);
var ct2 = { id: 10, done: false };
setTaskCanceled(ct2, true);                 // canceled=true, done=true
var r = taskCheckToggle(ct2);
t.ok('취소된 할일 체크 → 되돌리기', r === 'reverted');
t.ok('되돌린 뒤 canceled/done 모두 해제', ct2.canceled === false && ct2.done === false);
// 불변식: taskCheckToggle는 절대 canceled=true && done=false를 만들지 않는다
setTaskCanceled(ct2, true); taskCheckToggle(ct2);
t.ok('불변식 유지(취소면 done)', !(ct2.canceled === true && ct2.done === false));

// ── 소스 배선 ──
// 모달 버튼
t.ok('모달에 상태 버튼(완료·못함·계획 취소)', /id="modal-status-seg"/.test(html) && /data-st="done"/.test(html) && /data-st="missed"/.test(html) && /data-st="canceled"[^>]*>[\s\S]{0,200}?<span>계획 취소<\/span>/.test(html));
t.ok('모달 상태 버튼: 지금 상태 강조 + 새 할일엔 숨김', /b\.classList\.toggle\('on',on\); b\.setAttribute\('aria-pressed',on\?'true':'false'\);/.test(html) && /_stSeg0\.hidden=true; _stSeg0\.onclick=null;/.test(html));
// 행 렌더: canceled 클래스 + 배지 + 체크 복원
t.ok('행에 canceled 클래스', /\(task\.canceled\?' canceled':''\)/.test(html));
t.ok('취소 행은 done 클래스 대신 canceled(_shownDone이 canceled 제외)', /var _shownDone=\(!!task\.done\|\|_dayQuotaDone\)&&!task\.canceled;/.test(html) && /el\.className='task-item pri-'\+\(task\.priority\|\|'none'\)\+\(_shownDone\?' done':''\)\+\(task\.canceled\?' canceled':''\)/.test(html));
t.ok('🚫 취소됨 배지(못함은 못함 배지)', /if\(task\.canceled\)\{ if\(task\.missed\)mkBadge\('b-missed','못함'\); else mkBadge\('b-canceled','🚫 취소됨'\); \}/.test(html));
t.ok('취소된 할일 체크 클릭은 되돌리기', /if\(task\.canceled\)\{setTaskCanceled\(task,false\);return;\}toggleDone/.test(html));
// 복제는 취소 상태 안 물려줌
t.ok('복제 시 canceled 해제', /delete copy\.canceled; delete copy\.canceledAt;/.test(html));
// 완료 정리에서 취소 항목 제외
t.ok('완료 정리가 취소 항목 보존(공용 판정 _isClearableDone)', /function _isClearableDone\(t\)\{ return !!\(t&&t\.done&&!t\.canceled\); \}/.test(html) && /\.filter\(_isClearableDone\), 'cleared'\);/.test(html));
// CSS
t.ok('취소 행 스타일(취소선+흐림)', /\.task-item\.canceled\{opacity/.test(html));
t.ok('취소 체크 대각선 표시', /\.task-check\.canceled::after/.test(html));

// ── 홈·타임라인·하위 체크가 taskCheckToggle로 취소 불변식 보호 ──
// (할일탭 주간뷰(twv)는 계획창으로 대체되어 제거됨)
t.ok('홈 빠른목록 체크 → taskCheckToggle', /if \(taskCheckToggle\(t\) === 'reverted'\) return;[\s\S]{0,80}renderHomeTasks\(\);/.test(html));
t.ok('홈 빠른목록 canceled 클래스', /'task-item ti-' \+ \(t\.priority \|\| 'none'\) \+ \(t\.done&&!t\.canceled \? ' done' : ''\) \+ \(t\.canceled\?' canceled':''\)/.test(html));
t.ok('나탭 타임라인 블록 canceled 클래스', /el\.className='htb-vblock ' \+ cls \+ \(t\.done&&!t\.canceled \? ' done' : ''\) \+ \(t\.canceled\?' htb-canceled':''\)/.test(html));
t.ok('나탭 타임라인 체크 → taskCheckToggle', /e\.stopPropagation\(\); taskCheckToggle\(t\); renderHomeTimeBlocks\(\); renderHomeTasks\(\);/.test(html));
t.ok('목표 하위 체크 → taskCheckToggle', /gti-subcheck'\)\.addEventListener\('click',function\(e\)\{ e\.stopPropagation\(\); if\(selMode\)\{toggleSel\(t\.id\);return;\} if\(taskCheckToggle\(t\)==='reverted'\)return;/.test(html));
t.ok('칸반 하위 체크 → taskCheckToggle', /kck\.addEventListener\('click',function\(e\)\{e\.stopPropagation\(\);if\(taskCheckToggle\(ct\)==='reverted'\)return;/.test(html));
t.ok('나탭 타임라인 취소 CSS', /\.htb-vblock\.htb-canceled\{opacity/.test(html));
t.ok('홈 .task-title도 취소선', /\.task-item\.canceled \.task-text,\.task-item\.canceled \.task-title\{text-decoration:line-through/.test(html));

// ── 계획창(플래너)에도 취소가 즉시 반영 + 취소 전용 표시 ──
t.ok('setTaskCanceled가 계획창도 다시 그림', /typeof renderPlanner==='function' && document\.getElementById\('plan-grid'\)\)renderPlanner\(\);/.test(html));
t.ok('setTaskCanceled가 나탭 타임블록도 다시 그림', /if\(typeof renderHomeTimeBlocks==='function'\)renderHomeTimeBlocks\(\);/.test(html) && /계획 취소가 계획창·나탭 타임블록에도 즉시 반영/.test(html));
t.ok('플래너 블록에 canceled 클래스', /el\.className='plan-block'\+\(done\?' done':''\)\+\(canceled\?' canceled':''\)/.test(html));
t.ok('플래너 취소 블록 제목에 🚫 표시(못함은 ✕)', /title\.textContent=\(isGoalRep\?'🎯 ':\(canceled\?\(t\.missed\?'✕ ':'🚫 '\):''\)\)\+\(t\.text\|\|'일정'\)/.test(html));
t.ok('플래너 컨텍스트 메뉴에 계획 취소/되돌리기 + 못함', /data-act="cancelplan">'\+\(t\.canceled&&!t\.missed\?'↩ 계획 되돌리기':'🚫 계획 취소'\)/.test(html) && /data-act="missed">'\+\(t\.canceled&&t\.missed\?'↩ 못함 취소':'✕ 못함'\)/.test(html));
t.ok('플래너 메뉴 취소·못함 동작 → taskSetStatus', /else if\(a==='cancelplan'\|\|a==='missed'\)\{ if\(typeof taskSetStatus==='function'\)taskSetStatus\(t, a==='missed'\?'missed':'canceled'\); \}/.test(html));
t.ok('플래너 취소 CSS(취소선+점선)', /\.plan-block\.canceled\{opacity[\s\S]*?\.plan-block\.canceled \.plan-block-title\{text-decoration:line-through/.test(html));

t.done();
