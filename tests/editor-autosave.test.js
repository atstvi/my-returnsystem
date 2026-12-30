'use strict';
/* 할일·위시 편집창: 저장/취소 버튼 없이 항상 자동 저장.
   - 손댄 것만 저장(그냥 열었다 닫으면 저장 안 함 → 다른 기기 변경을 덮지 않음)
   - 단발 할일은 0.7초 뒤 바로 저장, 반복·시간표·규칙은 닫을 때(어디까지 묻기)
   - 새 할일·위시는 닫을 때(위시는 이름이 생기면 바로) 추가, 제목/이름 없이 쓴 게 있으면 묻기
   - 바탕·닫기·Esc = 저장하고 닫기, 앱이 백그라운드로 가면 저장
   - 계획 탭 다시 누르면 오늘 */
const { readIndex, sliceBlock, runner } = require('./lib');
const vm = require('vm');
const html = readIndex();
const t = runner('편집창 자동 저장');

// ── 할일 편집창 배선 ──
t.ok('저장·취소 버튼 없음, 닫기(추가) 하나', !/onclick="saveModal\(\)">저장<\/button>/.test(html) && !/modal-confirm" onclick="tasksCloseModal\(\)">취소/.test(html) && /id="modal-done-btn" type="button" onclick="tasksDismissModal\(\)">닫기<\/button>/.test(html));
t.ok('자동 저장 창 표시(data-autosave) → 바탕 경고 안 띄움', /id="taskModal"[^>]*data-autosave>/.test(html) && /if\(bd&&bd\.hasAttribute&&bd\.hasAttribute\('data-autosave'\)\)return null;/.test(html));
t.ok('바탕 → 저장하고 닫기', /taskModalEl\.addEventListener\('click',function\(e\)\{if\(e\.target===taskModalEl\)tasksDismissModal\(\);\}\);/.test(html));
t.ok('Esc → 저장하고 닫기(위에 다른 창이면 그 창 몫)', /if\(_tmOpen\(\)\)\{ if\(document\.getElementById\('repeat-scope-dialog'\)\|\|document\.querySelector\('\.overlay\.open:not\(#taskModal\),\.rds-sheet-dim'\)\)return; tasksDismissModal\(\); \}/.test(html));
t.ok('옛 Esc(closeModal)가 되돌리고 닫지 않음', /function closeModal\(\)\{[\s\S]{0,300}?if\(taskModalEl && taskModalEl\.classList\.contains\('open'\)\) return;/.test(html));
t.ok('열 때 기준 찍기(두 경로)', (html.match(/taskModalEl\.classList\.add\('open'\);\n  taskModalAutoBegin\(\);/g) || []).length === 2);
t.ok('복제·작업대 전에 먼저 저장', /_dupBtn\.onclick=function\(\)\{ taskModalAutoSaveNow\(\); tasksCloseModal\(\); duplicateTask\(task\); \}/.test(html) && /taskModalAutoSaveNow\(\);\n    tasksCloseModal\(\);\n    openTaskWorkstation/.test(html));
t.ok('백그라운드 → 저장', /document\.addEventListener\('visibilitychange',function\(\)\{ if\(document\.visibilityState==='hidden'\)rdsAutosaveFlushAll\(\); \}\);/.test(html) && /window\.addEventListener\('pagehide',rdsAutosaveFlushAll\);/.test(html));

// ── 런타임: 바뀜 판단 키와 반복 판정 ──
const src = sliceBlock(html, 'var TM_AUTO_KEYS=', 'function _tmNote(state){');
const c = { taskModalSnapshot: null, editId: null, tasks: [], JSON, String, document: { getElementById(){ return null; } }, editPrio: '' };
vm.createContext(c); vm.runInContext(src, c);
t.ok('행 편집 필드 변화 감지', c._tmObjSig({ travelMin: 10 }) !== c._tmObjSig({ travelMin: 20 }) && c._tmObjSig({ _repeat: { kind: 'daily' } }) !== c._tmObjSig({}));
t.ok('상태·updatedAt·글자 변경은 행 서명에 안 들어감(다른 기기 변경으로 오탐 안 함)', c._tmObjSig({ text: 'a', done: true, updatedAt: 1 }) === c._tmObjSig({ text: 'b', done: false, updatedAt: 2 }));
c.taskModalSnapshot = { _repeat: { kind: 'weekly' } };
t.ok('반복 할일 → 닫을 때 저장', c._tmIsRecurring() === true);
c.taskModalSnapshot = { _ruleId: 'r1' };
t.ok('규칙 할일 → 닫을 때 저장', c._tmIsRecurring() === true);
c.taskModalSnapshot = { text: '단발' };
t.ok('단발 할일 → 바로 저장', c._tmIsRecurring() === false);

// ── 닫기 판단 ──
const dm = sliceBlock(html, 'function tasksDismissModal(){', '/* 앱이 백그라운드로 가거나 닫힐 때');
t.ok('새 할일: 제목+바뀜이면 추가, 제목 없이 쓴 게 있으면 묻기, 아니면 그냥 닫기', /if\(title&&dirty\)\{ saveModal\(\); return; \}/.test(dm) && /title:'제목이 없어요'/.test(dm) && /tasksCloseModal\(\); return;/.test(dm));
t.ok('기존 할일: 바뀐 게 있으면 saveModal(반복이면 범위 묻기), 없으면 닫기', /if\(taskModalIsDirty\(\)\)\{ saveModal\(\); return; \}\s*\/\*[^*]*\*\/\s*tasksCloseModal\(\);/.test(dm));

// ── 위시 편집창 ──
t.ok('위시: 저장·취소 대신 닫기(추가) + 자동 저장 표시', !/id="wish-save"/.test(html) && !/id="wish-cancel"/.test(html) && /id="wish-done" type="button">'\+\(editing\?'닫기':'추가'\)/.test(html) && /id="wish-autosave"/.test(html));
t.ok('위시: 바탕·닫기 → 저장하고 닫기', /ov\.addEventListener\('click',function\(e\)\{if\(e\.target===ov\)dismiss\(\);\}\);/.test(html) && /ov\.querySelector\('#wish-done'\)\.addEventListener\('click',function\(\)\{ dismiss\(\); \}\);/.test(html));
t.ok('위시: 저장은 순서대로 + 매번 id로 지금 항목을 찾음(목록 다시 그리면 객체가 바뀜)', /chain=chain\.then\(doCommit\)/.test(html) && /var _cur=\(wishlist\|\|\[\]\)\.find\(function\(x\)\{ return x&&String\(x\.id\)===String\(item\.id\); \}\); if\(!_cur\)return false; item=_cur;/.test(html));
t.ok('위시: 새 항목은 처음 저장 때 담고 그다음부터는 그 항목 고침', /if\(added\)\{ wishlist\.push\(rec\); item=rec; \}/.test(html));
t.ok('위시: 이름 없이 쓴 게 있으면 묻기', /title:'이름이 없어요'/.test(html));

// ── 계획 탭 → 오늘 ──
t.ok('계획 탭 누르면 오늘(사이드바·하단 탭)', /function planNavToday\(\)\{\s*_planDate=_planToday\(\);/.test(html) && /if\(btn\.dataset\.page==='planner'&&typeof planNavToday==='function'\)planNavToday\(\);/.test(html) && /if\(slug==='planner'&&typeof planNavToday==='function'\)planNavToday\(\);/.test(html));
t.done();
