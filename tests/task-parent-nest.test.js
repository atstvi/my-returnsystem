'use strict';
/* 상·하위 할일(부모/자식) 모델 — task.parentId 로 진짜 할일끼리의 종속관계를
   만든다. 하위 할일은 최상위 목록/달력에서 숨고 상위 할일 아래에 렌더된다.

   taskSetParent 의 안전장치를 고정한다:
   - 자기 자신을 부모로 지정 금지
   - 순환(자기 자식을 부모로) 방지
   - 한 단계만 — 부모가 되는 할일을 다시 하위로 넣으면 그 자식들은 새 부모로 승격
   - 하위로 넣으면 goalId(목표 그룹)와 상호배타로 비워짐
   - parentId 를 비우면 종속 해제 */

const { readIndex, sliceBlock, runner } = require('./lib');
const vm = require('vm');

const html = readIndex();
const block = sliceBlock(html, 'function _taskById(', 'function syncDeadlineCompletions(');

function makeCtx(taskList) {
  const sb = {
    tasks: taskList,
    Date: Date,
    taskEffectiveDone: (t) => !!(t && t.done),
    orderTaskSubset: (l) => (l || []).slice(),
  };
  const ctx = vm.createContext(sb);
  vm.runInContext(block, ctx);
  return ctx;
}
function T(id, extra){ return Object.assign({ id:id, text:'t'+id, done:false, updatedAt:0 }, extra||{}); }

const r = runner('task parent/child nesting — taskSetParent');

/* 1. 기본 종속 + goalId 상호배타 */
{
  const A=T(1), B=T(2,{goalId:'g9'});
  const ctx=makeCtx([A,B]);
  const ok=vm.runInContext('taskSetParent(_taskById(2),1)',ctx);
  r.ok('setParent returns true', ok===true, ok);
  r.ok('B.parentId === A', String(B.parentId)==='1', B.parentId);
  r.ok('B.goalId cleared (mutually exclusive)', B.goalId==='', JSON.stringify(B.goalId));
  r.ok('taskChildren(1) = [B]', vm.runInContext('taskChildren(1).length',ctx)===1, 'len');
  r.ok('taskIsNested(B) true', vm.runInContext('taskIsNested(_taskById(2))',ctx)===true, 'nested');
  r.ok('taskIsNested(A) false', vm.runInContext('taskIsNested(_taskById(1))',ctx)===false, 'A not nested');
}

/* 2. 자기 자신 금지 */
{
  const A=T(1);
  const ctx=makeCtx([A]);
  const ok=vm.runInContext('taskSetParent(_taskById(1),1)',ctx);
  r.ok('self-parent rejected', ok===false && A.parentId==null, 'ok='+ok+' pid='+A.parentId);
}

/* 3. 순환 방지 — B가 A의 자식일 때 A를 B 아래로 넣기 시도 → 거부 */
{
  const A=T(1), B=T(2);
  const ctx=makeCtx([A,B]);
  vm.runInContext('taskSetParent(_taskById(2),1)',ctx); // B under A
  const ok=vm.runInContext('taskSetParent(_taskById(1),2)',ctx); // try A under B
  r.ok('cycle rejected', ok===false, 'ok='+ok);
  r.ok('A stays top-level', A.parentId==null, 'A.parentId='+A.parentId);
}

/* 4. 깊은 위계 유지 — 부모(A, 자식 B)를 C 아래로 넣으면 B는 A의 하위로 유지(=C의 손자) */
{
  const A=T(1), B=T(2), C=T(3);
  const ctx=makeCtx([A,B,C]);
  vm.runInContext('taskSetParent(_taskById(2),1)',ctx); // B under A
  vm.runInContext('taskSetParent(_taskById(1),3)',ctx); // A under C
  r.ok('A under C', String(A.parentId)==='3', A.parentId);
  r.ok('B stays under A (deep, not flattened)', String(B.parentId)==='1', B.parentId);
  r.ok('taskChildren(C) = [A] only (direct)', vm.runInContext('taskChildren(3).length',ctx)===1, 'len');
  r.ok('taskChildren(A) = [B]', vm.runInContext('taskChildren(1).length',ctx)===1, 'A kids');
  r.ok('descendantRows(C) = 2 (A + B)', vm.runInContext('taskDescendantRows(3).length',ctx)===2, 'desc');
  r.ok('B depth under C is 1', vm.runInContext('(taskDescendantRows(3).find(function(x){return String(x.t.id)==="2";})||{}).depth',ctx)===1, 'depth');
}

/* 5. 하위의 하위 — 자식 위에 놓으면 그 자식의 하위로(깊은 위계) */
{
  const A=T(1), B=T(2), X=T(9);
  const ctx=makeCtx([A,B,X]);
  vm.runInContext('taskSetParent(_taskById(2),1)',ctx);   // B under A
  vm.runInContext('taskSetParent(_taskById(9),2)',ctx);   // X under B (grandchild of A)
  r.ok('X nests under the child (deep)', String(X.parentId)==='2', X.parentId);
  r.ok('chain X→B→A', vm.runInContext('String(taskParentOf(_taskById(9)).id)',ctx)==='2' && vm.runInContext('String(taskParentOf(_taskById(2)).id)',ctx)==='1', 'chain');
}

/* 5b. 후손 아래로 조상 넣기 거부(순환) — A→B→X 에서 A를 X 하위로 */
{
  const A=T(1), B=T(2), X=T(9);
  const ctx=makeCtx([A,B,X]);
  vm.runInContext('taskSetParent(_taskById(2),1)',ctx); // B under A
  vm.runInContext('taskSetParent(_taskById(9),2)',ctx); // X under B
  const ok=vm.runInContext('taskSetParent(_taskById(1),9)',ctx); // A under X(후손) → 거부
  r.ok('nesting under own descendant rejected', ok===false, 'ok='+ok);
  r.ok('A stays top-level', A.parentId==null, 'A.parentId='+A.parentId);
}

/* 6. 종속 해제 */
{
  const A=T(1), B=T(2);
  const ctx=makeCtx([A,B]);
  vm.runInContext('taskSetParent(_taskById(2),1)',ctx);
  vm.runInContext('taskSetParent(_taskById(2),null)',ctx);
  r.ok('unnest clears parentId', B.parentId==null, 'pid='+B.parentId);
  r.ok('taskIsNested false after unnest', vm.runInContext('taskIsNested(_taskById(2))',ctx)===false, 'nested');
}

/* 7. taskChildrenDone 집계 */
{
  const A=T(1), B=T(2,{done:true}), C=T(3);
  const ctx=makeCtx([A,B,C]);
  vm.runInContext('taskSetParent(_taskById(2),1)',ctx);
  vm.runInContext('taskSetParent(_taskById(3),1)',ctx);
  const stat=vm.runInContext('taskChildrenDone(1)',ctx);
  r.ok('children done count 1/2', stat.done===1 && stat.total===2, JSON.stringify(stat));
}

/* 8. 하위 할일·목표 소속 할일은 홈 '오늘 할일' 목록/아이젠하워에서 개별로 안 보인다
      (목록·계획창·타임블록과 동일하게 상위/목표 아래에서만 — 부모와 날짜가 달라도
      그 날짜에 단독으로 안 뜬다). 세 뷰 모두 동일한 제외 규칙을 쓰는지 회귀 확인. */
{
  // renderHomeTasks: today 목록을 nested/goal 제외로 필터
  /* 목표 소속 할일은 홈 목록·아이젠하워엔 보인다(목표 대표가 없어 빼면 사라졌다) — 하위만 제외 */
  r.ok('홈 오늘할일: nested만 제외(목표 할일은 목표 이름과 함께 보임)',
    /var today = homeTodayTasks\(\)\.filter\(function\(t\)\{\s*if \(typeof taskIsNested === 'function' && taskIsNested\(t\)\) return false;[\s\S]{0,260}?return true;/.test(html)
    && !/var today = homeTodayTasks\(\)\.filter\(function\(t\)\{[\s\S]{0,400}?findGoal\(t\.goalId\)\) return false;/.test(html)
    && /eg\.className='home-goal-tag eisen-goal'/.test(html));
  // 목록 뷰(filteredTaskList)는 이미 nested 제외
  r.ok('목록 뷰: nested 제외 유지', /if\(taskIsNested\(t\)\)return false;/.test(html));
  // 홈 타임블록도 nested+goal 제외 유지
  r.ok('홈 타임블록: nested+goal 제외 유지', /if \(typeof taskIsNested === 'function' && taskIsNested\(t\)\) return;\s*if \(t\.goalId && typeof findGoal === 'function' && findGoal\(t\.goalId\)\) return;/.test(html));
  // 계획창(_planWindowBlocks)도 nested+goal 제외 유지
  r.ok('계획창: nested+goal 제외 유지', /if\(typeof taskIsNested==='function' && taskIsNested\(t\)\)return;\s*if\(t\.goalId && typeof findGoal==='function' && findGoal\(t\.goalId\)\)return;/.test(html));
}

r.done();
