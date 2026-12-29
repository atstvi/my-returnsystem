'use strict';
/* 할일 상태 바로 바꾸기 — 편집창에 들어가지 않고 길게 누르기/우클릭 메뉴 맨 위에서
   완료 · 못함 · 계획 취소. 못함은 계획 취소와 같은 '미완료로 닫음'(canceled+done) 불변식 위에
   missed 표시만 더한다(밀림·알림·정리 로직이 그대로 제외). 지금 상태를 다시 고르면 '할 일'로. */
const vm = require('vm');
const { readIndex, sliceBlock, runner } = require('./lib');
const html = readIndex();
const t = runner('할일 상태 바로 바꾸기(완료·못함·계획 취소)');

const src = sliceBlock(html, 'function taskIsCanceled(t){', '/* 체크 동그라미 공통 동작');
const ctx = { toasts: [], saves: 0, document: { getElementById: () => null } };
ctx.showToast = m => ctx.toasts.push(m);
ctx.saveTaskData = () => { ctx.saves++; };
ctx._taskToggleDone = x => { if (x.canceled) { ctx.setTaskCanceled(x, false); return; } x.done = !x.done; };
vm.createContext(ctx); vm.runInContext(src, ctx);
const S = x => ctx.taskStatusOf(x);

const a = { id: 1, text: 'a', done: false };
t.ok('처음은 할 일', S(a) === 'todo');
ctx.taskSetStatus(a, 'missed');
t.ok('못함 → canceled+done+missed', a.canceled === true && a.done === true && a.missed === true && S(a) === 'missed');
t.ok('못함 안내', /못함으로 표시/.test(ctx.toasts.pop()));
ctx.taskSetStatus(a, 'canceled');
t.ok('못함 → 계획 취소(missed 지움)', S(a) === 'canceled' && !('missed' in a) && a.done === true);
ctx.taskSetStatus(a, 'done');
t.ok('계획 취소 → 완료', S(a) === 'done' && a.done === true && !a.canceled);
ctx.taskSetStatus(a, 'missed');
t.ok('완료 → 못함', S(a) === 'missed');
ctx.taskSetStatus(a, 'missed');
t.ok('지금 상태 다시 고르면 할 일로', S(a) === 'todo' && !a.done && !a.canceled && !('missed' in a) && !('canceledAt' in a));
t.ok('되돌림 안내', ctx.toasts.pop() === '할 일로 되돌렸어요');
ctx.taskSetStatus(a, 'done'); ctx.taskSetStatus(a, 'done');
t.ok('완료 다시 → 할 일', S(a) === 'todo' && !a.done);
t.ok('저장됨', ctx.saves > 0);
t.ok('기존 setTaskCanceled(값) 호출은 그대로 계획 취소', (() => { const b = { done: false }; ctx.setTaskCanceled(b, true); return b.canceled && !b.missed && S(b) === 'canceled'; })());

/* 배선 */
t.ok('메뉴 맨 위 상태 3개(각자 아이콘 고정·색 구분)', /\{icon:'stdone',cls:'st-done',label:stt==='done'\?'완료 취소':'완료',on:stt==='done'/.test(html)
  && /\{icon:'missed',cls:'st-missed',label:stt==='missed'\?'못함 취소':'못함',on:stt==='missed'/.test(html)
  && /\{icon:'cancelplan',cls:'st-canceled',label:stt==='canceled'\?'취소 되돌리기':'계획 취소',on:stt==='canceled'/.test(html));
t.ok('지금 상태 강조(on) + 상태 색', /class="rds-qa-btn'\+\(q\.cls\?' '\+q\.cls:''\)\+\(q\.on\?' on':''\)/.test(html) && /\.rds-qa-btn\.st-missed\.on\{color:var\(--danger\)/.test(html) && /\.rds-qa-btn\.st-done svg\{color:var\(--success\)\}/.test(html));
t.ok('날짜·작업대는 아래 목록으로', /label:'날짜 바꾸기…'/.test(html) && /label:'작업대에서 열기'/.test(html));
t.ok('목록 줄: 못함 배지·✕ 동그라미', /mkBadge\('b-missed','못함'\)/.test(html) && /\.task-check\.canceled\.missed::before/.test(html));
t.ok('못함은 취소선 없음', /\.task-item\.canceled\.missed \.task-text,\.task-item\.canceled\.missed \.task-title\{text-decoration:none\}/.test(html));
t.ok('복제본은 못함 물려받지 않음', /delete copy\.missed;/.test(html));
t.ok('동그라미 탭은 그대로 완료', /ck\.addEventListener\('click',function\(e\)\{e\.stopPropagation\(\);if\(task\.canceled\)\{setTaskCanceled\(task,false\);return;\}toggleDone\(task,el,ck\);\}\);/.test(html));

/* 모든 체크 동그라미: 완료=체크 · 못함=✕ · 계획 취소=사선 */
const ckSrc = sliceBlock(html, 'function taskCkCls(t, shownDone){', '/* 편집창 상태 버튼·체크 동그라미 그리기 */');
const c2 = {}; vm.createContext(c2); vm.runInContext(ckSrc, c2);
t.ok('상태 클래스', c2.taskCkCls({ done: true }, true) === ' done' && c2.taskCkCls({ done: true, canceled: true }, true) === ' canceled' && c2.taskCkCls({ done: true, canceled: true, missed: true }, true) === ' canceled missed' && c2.taskCkCls({}, false) === '');
t.ok('줄 클래스', c2.taskRowStCls({ canceled: true, missed: true }) === ' canceled missed' && c2.taskRowStCls({ done: true }) === '');
t.ok('아이젠하워·계획창·하위·목표·프로젝트 보드에 적용',
  /ck\.className = 'eisen-check' \+ taskCkCls\(t, t\.done\)/.test(html) && /'plan-block-check plan-block-ctl'\+taskCkCls\(t,done\)/.test(html)
  && /'pbs-check plan-block-ctl'\+taskCkCls\(ch,kd\)/.test(html) && /class="gti-subcheck'\+taskCkCls\(t,done\)/.test(html)
  && /'task-child-check'\+taskCkCls\(ct,kdone\)/.test(html) && /pjt-row'\+\(dn\?' done':''\)\+\(typeof taskRowStCls/.test(html));
t.ok('✕·사선 모양 공통(그라디언트)', /--st-line-a:linear-gradient\(45deg/.test(html) && /\.eisen-check\.missed::after,[^{]*\{background:var\(--st-line-a\),var\(--st-line-b\)\}/.test(html));
t.ok('편집창 체크: 못함·취소면 할 일로 되돌림', /if\(task\.canceled\)\{ taskModalSetStatus\(task,'todo'\); return; \}/.test(html));
t.ok('편집창 상태 버튼 한 줄 가득', /#taskModal \.task-status-seg\{order:-1;display:flex;width:100%\}/.test(html));
t.ok('프로젝트 할일: 완료는 체크(점 아님)', /\.pjt-row\.done:not\(\.canceled\) \.pjt-ck::after\{content:''/.test(html) && !/\.pjt-row\.done \.pjt-ck::before\{[^}]*inset 0 0 0 3px/.test(html));
t.ok('타임라인 막대에 상태 클래스(프로젝트·전체)', /class="pj-bar2'\+\(cls==='pj-goal-sub'\?' pj-subbar':''\)\+\(done\?' done':''\)\+\(typeof taskRowStCls/.test(html) && /class="pj-bar2'\+\(done\?' done':''\)\+\(!g\.hobby&&typeof taskRowStCls/.test(html));
t.ok('막대 상태별 모양(못함 ✕ · 계획 취소 점선)', /\.pj-bar2\.canceled\.missed\{opacity:\.6;text-decoration:none\}/.test(html) && /\.pj-bar2\.canceled:not\(\.missed\)\{background:transparent!important;[^}]*outline:1\.5px dashed/.test(html));
t.done();
