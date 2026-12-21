'use strict';
/* 목표·프로젝트에 연결된 할일을 반복하면, 반복된 날들(생성 회차)이 분류만 '프로젝트'이고
   프로젝트·목표 연결은 '미지정'으로 떴다 — 반복 규칙이 projectId/goalId를 저장하지 않아서.
   - 규칙에 연결을 저장하고, 예전 규칙은 반복 원본(ri_task_<id>)에서 가져온다.
   - 회차에는 '비어 있을 때만' 채운다(한 회차만 옮긴 연결은 덮지 않음).
   - 지워진 프로젝트·목표, 일부러 뺀 목표, 다른 프로젝트로 옮긴 회차는 되살리지 않는다. */
const vm = require('vm');
const { readIndex, sliceBlock, runner } = require('./lib');
const html = readIndex();
const t = runner('반복 할일의 목표·프로젝트 연결');

const links = sliceBlock(html, 'function repeatRuleLinks(rep){', 'function buildRepeatExpected(rep, dkey){');
const apply = sliceBlock(html, 'function applyRepeatLinks(t, links){', 'function buildRuleExpected(rule, occ, sourceTask, sourceTaskId){');
const find = sliceBlock(html, 'function findGoal(goalId){', 'function goalOf(task){');
const ctx = {
  tasks: [{ id: 7, catId: 'project', projectId: 'p1', goalId: 'g1' }, { id: 8, catId: 'etc', goalId: '' }],
  projects: [{ id: 'p1', goals: [{ id: 'g1' }] }, { id: 'p2', goals: [{ id: 'g2' }] }],
};
vm.createContext(ctx); vm.runInContext(links + apply + find, ctx);
const L = (r) => JSON.stringify(ctx.repeatRuleLinks(r));

t.ok('규칙에 연결이 있으면 그대로', L({ id: 'ri_task_7', projectId: 'p2', goalId: 'g2' }) === '{"projectId":"p2","goalId":"g2"}');
t.ok('예전 규칙 → 원본 할일에서', L({ id: 'ri_task_7' }) === '{"projectId":"p1","goalId":"g1"}');
t.ok('원본이 프로젝트 분류가 아니면 프로젝트 없음', L({ id: 'ri_task_8' }) === '{"projectId":"","goalId":""}');
t.ok('원본이 없으면 빈 연결', L({ id: 'ri_x' }) === '{"projectId":"","goalId":""}');

const A = (task, l) => { const r = ctx.applyRepeatLinks(task, l); return [r, task]; };
let [ch, x] = A({ catId: 'project' }, { projectId: 'p1', goalId: 'g1' });
t.ok('빈 회차는 채움', ch === true && x.projectId === 'p1' && x.goalId === 'g1');
[ch, x] = A({ catId: 'project', projectId: 'p2', goalId: 'g2' }, { projectId: 'p1', goalId: 'g1' });
t.ok('이미 다른 연결은 덮지 않음', ch === false && x.projectId === 'p2' && x.goalId === 'g2');
[ch, x] = A({ catId: 'project', projectId: 'p1', goalId: 'g1' }, { projectId: 'p1', goalId: 'g1' });
t.ok('같으면 변경 없음(updatedAt 안 흔듦)', ch === false);
[ch, x] = A({ catId: 'etc' }, { projectId: 'p1', goalId: 'g1' });
t.ok('프로젝트 분류가 아니면 안 채움', ch === false && !x.projectId && !x.goalId);
[ch, x] = A({ catId: 'project' }, { projectId: 'gone', goalId: 'gone-goal' });
t.ok('지워진 프로젝트·목표는 안 되살림', ch === false && !x.projectId && !x.goalId);
[ch, x] = A({ catId: 'project', projectId: 'p2' }, { projectId: 'p1', goalId: 'g1' });
t.ok('다른 프로젝트로 옮긴 회차엔 목표 안 붙임', !x.goalId && x.projectId === 'p2');
[ch, x] = A({ catId: 'project', projectId: 'p1', _goalDetached: 1 }, { projectId: 'p1', goalId: 'g1' });
t.ok('일부러 뺀 목표는 다시 안 채움', ch === false && !x.goalId);
[ch, x] = A({ catId: 'project' }, { projectId: '', goalId: 'g1' });
t.ok('목표만 있으면 목표의 프로젝트도 함께', x.goalId === 'g1' && x.projectId === 'p1');

/* 배선 */
t.ok('규칙에 projectId 저장', /item\.projectId=\(task\.catId==='project'&&task\.projectId\)\?String\(task\.projectId\):'';/.test(html));
t.ok('규칙에 goalId 저장', /item\.goalId=task\.goalId\?String\(task\.goalId\):/.test(html));
t.ok('예상 회차에 links 포함', /links:_links/.test(html) && /var _links=repeatRuleLinks\(rep\)/.test(html));
t.ok('새 회차 만들 때 채움', /if\(exp&&exp\.links\)applyRepeatLinks\(base,exp\.links\);/.test(html));
t.ok('정리(reconcile) 때 기존 회차도 채움', /if\(exp\.links&&applyRepeatLinks\(t,exp\.links\)\)\{ t\.updatedAt=Date\.now\(\); changed\+\+; \}/.test(html));
t.ok('모든 항목/이후 편집에 연결 전파', /if\(fields\.projectId!==undefined\)\{/.test(html) && (html.match(/projectId:\(fields\.catId==='project'&&fields\.projectId\)\?String\(fields\.projectId\):'',goalId:task\.goalId\|\|''/g) || []).length === 2);
t.ok('목표에서 빼면 회차에 표시', /delete t\.goalId; if\(t\._repeatId\|\|t\.repeatRuleId\)t\._goalDetached=1;/.test(html));
t.ok('목표에 다시 담으면 표시 해제', /t\.goalId=g\.goal\.id; t\.projectId=g\.project\.id; delete t\._goalDetached;/.test(html));

t.done();
