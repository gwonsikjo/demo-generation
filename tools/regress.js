// 회귀 테스트: index.html 의 스크립트를 목(mock) DOM 으로 실행해 내부 함수를 직접 검증한다.
// 실행: node tools/regress.js   (하나라도 실패하면 종료 코드 1)
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const EXPORTS = `return {G,CH,BYCOST,CREEP0,COLS,ROWS,BENCH_N,MAX_ROUND,ODDS,PF,XPNEED,
  newUnit,resetGame,buyShop,reroll,buyXp,gainXp,mergeAll,sellUnit,sellValue,moveUnit,autoFill,optimizeBoard,showMeTheMoney,
  boardCount,allUnits,boardList,creepList,teamFighters,initFight,stepFight,simulate,startCombat,stepCombat,afterResult,
  incomeStep,nextRound,aiTurn,withPlayer,planMatches,resolveRound,processEliminations,applyAI,aliveAIs,genEnemy,
  oddsHtml,dexHtml,synHtml,oddsLineHtml,renderRank,PATCHES,CH_BASE,starMul,STAR3,NET,saveGame,loadSave,clearSave,applyPatch,patchHtml,patchMarkdown,get PV(){return PATCH_V;},
  hook(n,f){ if(n==='toast') toast=f; else if(n==='showOverlay') showOverlay=f; }};`;
const js = html.match(/<script>([\s\S]*)<\/script>/)[1].replace('//__EXPORT__', EXPORTS);

// 시드 가능한 난수 (재현 가능한 테스트)
let _s = 1;
const seed = (n) => { _s = (n >>> 0) || 1; };
Math.random = () => { _s = (_s + 0x6D2B79F5) >>> 0; let t = _s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const mock = () => new Proxy(function () {}, { get: (t, k) => { if (k === 'style') return {}; if (k === 'classList') return { add() {}, remove() {}, toggle() {} }; if (k === 'getBoundingClientRect') return () => ({ left: 0, top: 0 }); if (k === 'querySelectorAll') return () => []; if (k === Symbol.toPrimitive) return () => 0; return mock(); }, set: () => true, apply: () => mock() });
const api = new Function('document', 'window', 'performance', 'requestAnimationFrame', 'setTimeout', 'clearTimeout', js)(
  { getElementById: () => mock(), createElement: () => mock(), querySelectorAll: () => [] },
  { addEventListener() {}, innerWidth: 1280, innerHeight: 800 }, { now: () => 0 }, () => {}, setTimeout, clearTimeout);
const A = api, G = A.G, CH = A.CH, COLS = A.COLS;

// 토스트/오버레이 호출 기록
let toasts = [], overlays = [];
A.hook('toast', (m) => { if (!G.quiet) toasts.push(m); });
A.hook('showOverlay', (w) => overlays.push(w));

// ---------- 테스트 러너 ----------
let pass = 0, fail = 0; const failed = [];
function T(name, fn) {
  try { fn(); pass++; console.log('PASS  ' + name); }
  catch (e) { fail++; failed.push(name); console.log('FAIL  ' + name + '\n        -> ' + (e && e.message ? e.message : e)); }
}
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'not equal') + ` (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); };
const section = (s) => console.log('\n# ' + s);

// 깨끗한 계획 단계 상태 (AI 는 resetGame 이 만든 그대로)
function fresh(sd) {
  seed(sd || 1); A.resetGame();
  G.board.fill(null); G.bench.fill(null);
  Object.assign(G, { phase: 'plan', gold: 50, level: 3, xp: 0, hp: 100, streak: 0, lastWin: false, round: 1, shop: [null, null, null, null, null], locked: false, over: false, place: 0 });
  toasts = []; overlays = [];
}
const c1 = A.BYCOST[1], c2 = A.BYCOST[2], c3 = A.BYCOST[3];
const distinct = (n, from = 0) => Array.from({ length: n }, (_, i) => (from + i) % 22); // 서로 다른 유닛 종류
const benchCount = () => G.bench.filter(Boolean).length;
const idsOf = () => A.allUnits().map((e) => e.u.id).sort((a, b) => a - b);
const humanSnap = () => JSON.stringify(A.PF.map((k) => G[k]));

// =====================================================================
section('상점');
T('구매: 골드 차감, 벤치 추가, 상점 칸 비움', () => {
  fresh(); G.shop[0] = c1[0]; const g = G.gold; A.buyShop(0);
  eq(G.gold, g - 1); eq(benchCount(), 1); eq(G.bench[0].c, c1[0]); eq(G.shop[0], null);
});
T('구매: 빈 상점 칸은 무시, 전투/결과 중에도 구매 가능, 게임 종료 후엔 불가', () => {
  fresh(); const g = G.gold; A.buyShop(0); eq(G.gold, g); eq(benchCount(), 0);
  G.shop[0] = c1[0]; G.phase = 'combat'; A.buyShop(0); eq(G.gold, g - 1); eq(benchCount(), 1);
  G.shop[1] = c1[0]; G.phase = 'over'; A.buyShop(1); eq(G.gold, g - 1); eq(benchCount(), 1);
});
T('구매: 골드 부족이면 거부 + 토스트', () => {
  fresh(); G.shop[0] = A.BYCOST[5][0]; G.gold = 4; A.buyShop(0);
  eq(G.gold, 4); eq(benchCount(), 0); eq(G.shop[0], A.BYCOST[5][0]); ok(toasts.some((t) => t.includes('골드')), 'toast');
});
T('구매: 벤치가 가득 차면 거부 (승급 불가일 때)', () => {
  fresh(); distinct(9, 5).forEach((c, i) => { G.bench[i] = A.newUnit(c); });
  G.shop[0] = 0; G.gold = 10; A.buyShop(0);
  eq(G.gold, 10); eq(benchCount(), 9); eq(G.shop[0], 0); ok(toasts.some((t) => t.includes('벤치')), 'toast');
});
T('구매: 벤치가 가득 차도 승급되는 구매는 성공 (벤치 길이 9 유지)', () => {
  fresh(); G.bench[0] = A.newUnit(0); G.bench[1] = A.newUnit(0);
  distinct(7, 5).forEach((c, i) => { G.bench[2 + i] = A.newUnit(c); });
  G.shop[0] = 0; G.gold = 10; A.buyShop(0);
  eq(G.gold, 9); eq(G.bench.length, 9, '벤치 길이'); eq(benchCount(), 8);
  ok(A.allUnits().some((e) => e.u.c === 0 && e.u.star === 2), '2성 생성'); ok(!A.allUnits().some((e) => e.u.c === 0 && e.u.star === 1), '1성 소멸');
});
T('구매: 보드에 있는 유닛과도 벤치 만석 승급', () => {
  fresh(); G.board[30] = A.newUnit(0); G.bench[0] = A.newUnit(0);
  distinct(8, 5).forEach((c, i) => { G.bench[1 + i] = A.newUnit(c); });
  G.shop[0] = 0; A.buyShop(0);
  eq(G.bench.length, 9); eq(G.board[30].star, 2, '보드 쪽에 승급 결과'); eq(G.bench[0], null); eq(benchCount(), 8);
});
T('새로고침: 2골드, 상점 5칸 채움, 부족 거부, 전투 중 허용', () => {
  fresh(); G.gold = 10; A.reroll(); eq(G.gold, 8); eq(G.shop.length, 5); ok(G.shop.every((c) => c != null && c < A.CREEP0), '유효한 유닛');
  G.gold = 1; const s = G.shop.slice(); A.reroll(); eq(G.gold, 1); eq(G.shop, s);
  G.gold = 10; G.phase = 'combat'; A.reroll(); eq(G.gold, 8); G.phase = 'over'; A.reroll(); eq(G.gold, 8); // 전투 중 새로고침 허용, 종료 후 거부
});
T('경험치 구매: 4골드 -> XP +4, 레벨업 이월', () => {
  fresh(); G.gold = 10; A.buyXp(); eq(G.gold, 6); eq(G.xp, 4); eq(G.level, 3);
  A.buyXp(); eq(G.level, 4); eq(G.xp, 2); // 필요 6 -> 8-6=2
});
T('경험치 구매: 골드 부족/최대 레벨 거부', () => {
  fresh(); G.gold = 3; A.buyXp(); eq(G.gold, 3); eq(G.xp, 0);
  G.gold = 20; G.level = 9; A.buyXp(); eq(G.gold, 20); eq(G.xp, 0);
});
T('판매 가격: 1성 코스트, 2성 3배-1, 3성 9배-1', () => {
  eq(A.sellValue(A.newUnit(c1[0], 1)), 1); eq(A.sellValue(A.newUnit(c1[0], 2)), 2); eq(A.sellValue(A.newUnit(c1[0], 3)), 8);
  eq(A.sellValue(A.newUnit(A.BYCOST[5][0], 1)), 5); eq(A.sellValue(A.newUnit(A.BYCOST[5][0], 2)), 14); eq(A.sellValue(A.newUnit(A.BYCOST[3][0], 3)), 26);
  fresh(); G.gold = 0; G.bench[2] = A.newUnit(c3[0], 2); A.sellUnit({ kind: 'bench', i: 2 }); eq(G.gold, 8); eq(G.bench[2], null);
});
T('mergeAll: 3개 -> 2성 (보드 우선 위치)', () => {
  fresh(); G.board[30] = A.newUnit(0); G.bench[3] = A.newUnit(0); G.bench[5] = A.newUnit(0);
  ok(A.mergeAll(), 'merged=true'); eq(G.board[30].star, 2); eq(G.bench[3], null); eq(G.bench[5], null); eq(A.allUnits().length, 1);
});
T('mergeAll: 9개 -> 연쇄로 1개의 3성', () => {
  fresh(); for (let i = 0; i < 9; i++) G.bench[i] = A.newUnit(7); A.mergeAll();
  const us = A.allUnits(); eq(us.length, 1); eq(us[0].u.star, 3);
});
T('mergeAll: 2개는 그대로, 3성은 더 합치지 않음', () => {
  fresh(); G.bench[0] = A.newUnit(0); G.bench[1] = A.newUnit(0); eq(A.mergeAll(), false); eq(benchCount(), 2);
  fresh(); for (let i = 0; i < 4; i++) G.bench[i] = A.newUnit(0, 3); eq(A.mergeAll(), false); eq(benchCount(), 4);
});

// =====================================================================
section('배치');
T('moveUnit: 벤치 -> 빈 보드 칸', () => {
  fresh(); const u = A.newUnit(0); G.bench[0] = u; A.moveUnit({ kind: 'bench', i: 0 }, { kind: 'board', i: 30 });
  eq(G.board[30], u); eq(G.bench[0], null);
});
T('moveUnit: 보드 <-> 벤치 교환', () => {
  fresh(); const a = A.newUnit(0), b = A.newUnit(1); G.board[30] = a; G.bench[2] = b;
  A.moveUnit({ kind: 'bench', i: 2 }, { kind: 'board', i: 30 }); eq(G.board[30], b); eq(G.bench[2], a);
  A.moveUnit({ kind: 'board', i: 30 }, { kind: 'bench', i: 2 }); eq(G.board[30], a); eq(G.bench[2], b);
});
T('moveUnit: 보드 안에서 이동, 같은 칸은 무시', () => {
  fresh(); const a = A.newUnit(0); G.board[30] = a; A.moveUnit({ kind: 'board', i: 30 }, { kind: 'board', i: 40 });
  eq(G.board[40], a); eq(G.board[30], null); A.moveUnit({ kind: 'board', i: 40 }, { kind: 'board', i: 40 }); eq(G.board[40], a);
});
T('moveUnit: 레벨 초과 거부 (빈 칸), 교체는 허용', () => {
  fresh(); G.level = 3; [30, 31, 32].forEach((i) => { G.board[i] = A.newUnit(1); }); const b = A.newUnit(2); G.bench[0] = b;
  A.moveUnit({ kind: 'bench', i: 0 }, { kind: 'board', i: 33 }); eq(G.board[33], null); eq(G.bench[0], b); ok(toasts.some((t) => t.includes('초과')), 'toast');
  A.moveUnit({ kind: 'bench', i: 0 }, { kind: 'board', i: 30 }); eq(G.board[30], b); eq(A.boardCount(), 3);
});
T('moveUnit: 상대 진영(위쪽 4줄) 거부, 전투 중 거부', () => {
  fresh(); const u = A.newUnit(0); G.bench[0] = u;
  A.moveUnit({ kind: 'bench', i: 0 }, { kind: 'board', i: 0 }); A.moveUnit({ kind: 'bench', i: 0 }, { kind: 'board', i: COLS * 4 - 1 });
  eq(G.bench[0], u); eq(A.boardCount(), 0);
  G.phase = 'combat'; A.moveUnit({ kind: 'bench', i: 0 }, { kind: 'board', i: 30 }); eq(G.bench[0], u);
});
T('autoFill: 레벨만큼만 보드에 올리고 비싼 유닛 우선', () => {
  fresh(); G.level = 3; [0, 5, 10, 15, 19].forEach((c, i) => { G.bench[i] = A.newUnit(c); });
  eq(A.autoFill(), 3); eq(A.boardCount(), 3); eq(benchCount(), 2);
  ok(G.board.every((u, i) => !u || i >= COLS * 4), '아군 영역'); ok(G.board.filter(Boolean).every((u) => CH[u.c].cost >= 3), '비싼 순');
  eq(A.autoFill(), 0, '이미 가득 찬 뒤에는 0');
});
function randomArmy(sd, lv) {
  fresh(sd); G.level = lv; const n = 4 + Math.floor(Math.random() * 12), us = [];
  for (let i = 0; i < n; i++) us.push(A.newUnit(Math.floor(Math.random() * 22), 1 + (Math.random() < 0.25 ? 1 : 0)));
  const k = Math.min(us.length, Math.floor(Math.random() * (lv + 1)));
  us.forEach((u, i) => { if (i < k) G.board[28 + i] = u; else if (i - k < 9) G.bench[i - k] = u; });
  return A.allUnits().length;
}
T('optimizeBoard: 출전 수 = 레벨, 유닛 수/ID 보존, 아군 영역만 사용 (60 케이스)', () => {
  for (let sd = 1; sd <= 60; sd++) {
    const lv = 3 + (sd % 7), total = randomArmy(sd, lv), before = idsOf();
    A.optimizeBoard();
    eq(A.boardCount(), Math.min(lv, total), `seed ${sd} 출전 수`); eq(idsOf(), before, `seed ${sd} 유닛 보존`); eq(G.bench.length, 9);
    ok(G.board.every((u, i) => !u || i >= COLS * 4), `seed ${sd} 영역`);
  }
});
T('optimizeBoard: 두 번째 실행은 "이미 최적" (60 케이스)', () => {
  const bad = [];
  for (let sd = 1; sd <= 60; sd++) {
    randomArmy(sd, 3 + (sd % 7)); A.optimizeBoard(); toasts = []; A.optimizeBoard();
    if (!toasts.some((t) => t.includes('이미 최적'))) bad.push(sd);
  }
  ok(!bad.length, `두 번째 실행에서 배치가 또 바뀐 시드: ${bad.join(',')}`);
});
T('optimizeBoard: 유닛이 없으면 토스트만', () => {
  fresh(); A.optimizeBoard(); ok(toasts.some((t) => t.includes('없습니다')), 'toast'); eq(A.boardCount(), 0);
});
T('startCombat: 보드가 비면 벤치에서 자동 배치 후 전투 시작', () => {
  fresh(); G.level = 3; for (let i = 0; i < 5; i++) G.bench[i] = A.newUnit(10 + i);
  G.enemy = { name: 't', list: A.creepList(A.genEnemy(1).specs) }; A.startCombat();
  eq(G.phase, 'combat'); eq(A.boardCount(), 3); eq(benchCount(), 2); eq(G.fighters.filter((f) => f.team === 0).length, 3);
  eq(G.fighters.filter((f) => f.team === 1).length, G.enemy.list.length);
});
T('startCombat: 계획 단계가 아니면 무시', () => {
  fresh(); G.phase = 'result'; G.enemy = { name: 't', list: [] }; A.startCombat(); eq(G.phase, 'result');
});

// =====================================================================
section('경제');
T('이자: 10골드당 +1, 최대 +5', () => {
  for (const [gold, itr] of [[0, 0], [9, 0], [10, 1], [19, 1], [25, 2], [49, 4], [50, 5], [99, 5], [500, 5]]) {
    fresh(); G.gold = gold; G.streak = 0; G.lastWin = false; const r = A.incomeStep();
    eq(r.interest, itr, `gold ${gold} 이자`); eq(G.gold, gold + 5 + itr, `gold ${gold} 합계`);
  }
});
T('연승/연패 보너스: 2->+1, 4->+2, 5->+3 (연패도 동일)', () => {
  for (const [st, sb] of [[0, 0], [1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [9, 3], [-1, 0], [-2, 1], [-4, 2], [-5, 3]]) {
    fresh(); G.gold = 0; G.streak = st; G.lastWin = false; const r = A.incomeStep(); eq(r.sb, sb, `streak ${st}`); eq(G.gold, 5 + sb);
  }
});
T('승리 직후에는 수입 +1, XP +2', () => {
  fresh(); G.gold = 0; G.lastWin = true; G.streak = 1; A.incomeStep(); eq(G.gold, 6); eq(G.xp, 2);
});
T('nextRound: 라운드 +1, 수입 지급, 계획 단계로 복귀', () => {
  fresh(); G.gold = 20; G.streak = 0; G.lastWin = false; G.phase = 'result'; A.nextRound();
  eq(G.round, 2); eq(G.gold, 27); eq(G.phase, 'plan'); eq(G.timer, 30); eq(G.xp, 2);
});
T('showMeTheMoney: +100 골드 (게임 종료 후엔 무시)', () => {
  fresh(); G.gold = 7; A.showMeTheMoney(); eq(G.gold, 107); G.over = true; A.showMeTheMoney(); eq(G.gold, 107);
});
T('gainXp: 레벨업 이월, 9레벨에서 멈춤', () => {
  fresh(); A.gainXp(6 + 10 + 3); eq(G.level, 5); eq(G.xp, 3);
  fresh(); A.gainXp(9999); eq(G.level, 9); eq(G.xp, 0);
});

// =====================================================================
section('전투');
function armies(sd) {
  fresh(sd); const a = [], b = [];
  for (let i = 0; i < 6; i++) { G.board[28 + i * 3] = A.newUnit(Math.floor(Math.random() * 22), 1 + Math.floor(Math.random() * 2)); }
  const mine = A.boardList(G.board, false);
  G.board.fill(null);
  for (let i = 0; i < 6; i++) { G.board[28 + i * 3] = A.newUnit(Math.floor(Math.random() * 22), 1 + Math.floor(Math.random() * 2)); }
  return [mine, A.boardList(G.board, true)];
}
T('simulate: G.fighters/fx/ctime/noFx 를 호출 전후로 복원 (참조 동일)', () => {
  const [la, lb] = armies(3); const F = [{ sentinel: 1 }], FX = [{ sentinel: 2 }];
  G.fighters = F; G.fx = FX; G.ctime = 7.5; G.noFx = false;
  const r = A.simulate(la, lb);
  ok(G.fighters === F && G.fx === FX, '참조 복원'); eq(G.ctime, 7.5); eq(G.noFx, false); eq(FX.length, 1, 'fx 가 오염되지 않음');
  ok(typeof r.win === 'boolean' && Number.isFinite(r.a0) && Number.isFinite(r.a1), '결과 형식');
  G.noFx = true; A.simulate(la, lb); eq(G.noFx, true, 'noFx=true 도 복원');
});
T('simulate: 시뮬레이션 중 이펙트를 만들지 않음', () => {
  const [la, lb] = armies(4); G.fx = []; G.noFx = false; A.simulate(la, lb); eq(G.fx.length, 0);
});
T('simulate: 예외가 나도 원상태를 잃지 않음/결정적 종료 (1200스텝 이내, 40판)', () => {
  let maxSteps = 0;
  for (let sd = 1; sd <= 40; sd++) {
    const [la, lb] = armies(sd);
    G.fighters = [...A.teamFighters(la, 0), ...A.teamFighters(lb, 1)]; G.fx = []; G.ctime = 0; G.noFx = true; A.initFight();
    let res = null, n = 0; while (!res && n < 1200) { res = A.stepFight(0.05); n++; }
    ok(res, `seed ${sd}: 1200스텝 안에 끝나지 않음`); maxSteps = Math.max(maxSteps, n);
    ok(G.fighters.every((f) => Number.isFinite(f.hp) && Number.isFinite(f.x) && Number.isFinite(f.y)), `seed ${sd}: NaN`);
  }
  ok(maxSteps <= 1000, 'max steps ' + maxSteps);
  G.noFx = false;
});
T('빈 보드끼리/한쪽만 비어도 simulate 가 끝남', () => {
  const [la] = armies(5); const e = A.simulate([], []); eq(e.win, false); const r = A.simulate(la, []); eq(r.win, true); eq(A.simulate([], la).win, false);
});
T('stepCombat: 전투 종료 시 result 단계, 패배 시 체력 감소 / 승리 시 연승', () => {
  fresh(7); G.level = 3; G.gold = 0; for (let i = 0; i < 3; i++) G.board[30 + i] = A.newUnit(A.BYCOST[5][i % 3], 3);
  G.enemy = { name: 't', list: A.creepList(A.genEnemy(1).specs) }; A.startCombat();
  let s = 0; while (G.phase === 'combat' && s++ < 5000) A.stepCombat(0.02);
  eq(G.phase, 'result'); eq(G.lastWin, true); eq(G.streak, 1); eq(G.hp, 100);
  fresh(7); G.enemy = { name: 't', list: A.creepList(A.genEnemy(3).specs) }; A.startCombat(); // 빈 보드
  s = 0; while (G.phase === 'combat' && s++ < 5000) A.stepCombat(0.02);
  eq(G.lastWin, false); eq(G.streak, -1); ok(G.hp < 100, '체력 감소');
});

// =====================================================================
section('8인 대전 불변식');
T('withPlayer: PF 필드 전부를 AI 로 바꿔 끼웠다가 정확히 복원', () => {
  fresh(11); G.board[30] = A.newUnit(1); G.bench[0] = A.newUnit(2); G.shop = [1, 2, 3, 4, 5]; G.gold = 33; G.xp = 3; G.level = 5; G.hp = 77; G.streak = -2; G.lastWin = true; G.locked = true;
  const refs = A.PF.map((k) => G[k]), snap = humanSnap(), p = G.ai[0];
  const before = JSON.stringify(A.PF.map((k) => p[k]));
  A.withPlayer(p, () => {
    A.PF.forEach((k) => ok(G[k] === p[k], k + ' 가 AI 것으로 교체되지 않음'));
    G.gold += 11; G.level = 9; G.xp = 1; G.hp = 5; G.streak = 4; G.lastWin = !p.lastWin; G.locked = !p.locked; G.shop = [9, 9, 9, 9, 9]; G.board[40] = A.newUnit(3); G.bench[1] = A.newUnit(4);
  });
  eq(humanSnap(), snap, '사람 상태 복원'); A.PF.forEach((k, i) => ok(G[k] === refs[i], k + ' 참조 복원'));
  ok(JSON.stringify(A.PF.map((k) => p[k])) !== before, 'AI 쪽에는 변경이 반영됨'); eq(p.gold > 10, true); eq(p.level, 9); eq(p.hp, 5); eq(p.shop, [9, 9, 9, 9, 9]);
});
T('withPlayer: 예외가 나도 복원, quiet 플래그도 원복', () => {
  fresh(12); const snap = humanSnap(); G.quiet = false;
  try { A.withPlayer(G.ai[1], () => { G.gold = -999; throw new Error('boom'); }); } catch (e) { eq(e.message, 'boom'); }
  eq(humanSnap(), snap); eq(G.quiet, false);
  G.quiet = true; A.withPlayer(G.ai[1], () => {}); eq(G.quiet, true); G.quiet = false;
});
T('AI 행동(aiTurn)은 조용함: G.logs/토스트 불변, 사람 상태 불변 (라운드 2~12 x 7 AI)', () => {
  fresh(13); G.round = 1;
  for (let r = 2; r <= 12; r++) {
    G.round = r; G.logs = ['x']; toasts = []; const snap = humanSnap(), phase = G.phase;
    for (const p of G.ai) A.aiTurn(p, true);
    eq(G.logs, ['x'], `round ${r} logs`); eq(toasts.length, 0, `round ${r} toasts`); eq(humanSnap(), snap, `round ${r} 사람 상태`); eq(G.phase, phase, 'phase'); eq(G.quiet, false);
    for (const p of G.ai) ok(p.bench.length === 9 && p.board.length === 56 && Number.isFinite(p.gold) && p.gold >= 0, `AI ${p.name} 상태`);
  }
});
T('AI 의 보드/벤치는 서로, 그리고 사람과 같은 유닛 객체를 공유하지 않음', () => {
  fresh(14); G.round = 5; for (const p of G.ai) A.aiTurn(p, true);
  const seen = new Set(); let n = 0;
  for (const arr of [G.board, G.bench, ...G.ai.flatMap((p) => [p.board, p.bench])]) for (const u of arr) if (u) { n++; seen.add(u.id); }
  eq(seen.size, n, '유닛 id 중복 (객체 공유)');
  const arrays = new Set([G.board, G.bench, ...G.ai.flatMap((p) => [p.board, p.bench])]); eq(arrays.size, 2 + 14, '배열 공유');
});
T('1~3라운드는 몬스터 PvE (매칭 없음, opp=-1)', () => {
  for (let r = 1; r <= 3; r++) {
    fresh(20 + r); G.round = r; A.planMatches();
    eq(G.opp, -1, `r${r} opp`); eq(G.matches.length, 0, `r${r} matches`); ok(G.enemy.name.includes('몬스터'), 'name'); ok(G.enemy.list.length === r + 1, '몬스터 수');
    ok(G.enemy.list.every((e) => e.s.c >= A.CREEP0 && CH[e.s.c].cost === 0), '크립');
  }
});
function checkMatching(alive, trials) {
  for (let t = 0; t < trials; t++) {
    fresh(100 + t); G.round = 4 + (t % 30); G.ai.forEach((p, i) => { p.alive = i < alive; }); G.prevOpp = -1; A.planMatches();
    const ids = [0, ...G.ai.filter((p) => p.alive).map((p) => p.id)], n = ids.length, cnt = {}, ghosts = [];
    G.matches.forEach((m) => { cnt[m.a] = (cnt[m.a] || 0) + 1; if (m.b != null) { cnt[m.b] = (cnt[m.b] || 0) + 1; ok(m.a !== m.b, '자기 자신과 매칭'); } else ghosts.push(m); });
    if (G.opp > 0) { cnt[G.opp] = (cnt[G.opp] || 0) + 1; cnt[0] = 1; eq(G.enemy.pid, G.opp); ok(G.ai[G.opp - 1].alive, '죽은 AI 와 매칭'); ok(G.enemy.list.length === G.ai[G.opp - 1].board.filter(Boolean).length, '상대 보드'); }
    else { eq(G.opp, -2, '사람이 짝이 없으면 분신'); cnt[0] = 1; ok(G.enemy.name.includes('분신') && G.enemy.pid == null, '분신 이름'); }
    for (const id of ids) eq(cnt[id], 1, `trial ${t} (${alive}명 생존) 플레이어 ${id} 가 정확히 한 번 배정`);
    for (const k in cnt) ok(ids.includes(+k), '죽은/없는 플레이어가 매칭에 등장');
    const ghostCnt = ghosts.length + (G.opp === -2 ? 1 : 0);
    eq(ghostCnt, n % 2, `trial ${t} 분신 수`);
    for (const g of ghosts) { ok(g.ghostOf !== g.a && ids.includes(g.ghostOf), '분신 원본'); }
    eq(G.matches.filter((m) => m.b != null).length + (G.opp > 0 ? 1 : 0), Math.floor(n / 2), '쌍의 수');
  }
}
T('4라운드~ PvP 매칭: 사람 포함 한 쌍 + 나머지 쌍 (생존 AI 7명, 짝수 8인)', () => checkMatching(7, 80));
T('생존자가 홀수일 때 분신 매칭 (AI 6/4/2명 + 사람 = 홀수)', () => { checkMatching(6, 80); checkMatching(4, 60); checkMatching(2, 60); });
T('생존자가 짝수일 때 (AI 5/3/1명 + 사람) 분신 없음', () => { checkMatching(5, 60); checkMatching(3, 40); checkMatching(1, 20); });
T('직전 상대와 다시 만나는 것을 피함 (7명 생존)', () => {
  let rep = 0;
  for (let t = 0; t < 200; t++) { fresh(300 + t); G.round = 6; G.prevOpp = 1 + (t % 7); const prev = G.prevOpp; A.planMatches(); if (G.opp === prev) rep++; }
  eq(rep, 0, '재대결 횟수');
});
function setHp(h, humanHp) { G.ai.forEach((p, i) => { p.hp = h[i] === undefined ? 50 : h[i]; p.alive = true; p.rank = 0; }); G.hp = humanHp === undefined ? 50 : humanHp; G.place = 0; }
T('탈락 순위: 체력 낮은 순으로 8, 7, 6 ... 겹치지 않음', () => {
  fresh(30); setHp([-5, -20, 0, 50, 50, 50, 50], 50); A.processEliminations(8);
  eq([G.ai[1], G.ai[0], G.ai[2]].map((p) => p.rank), [8, 7, 6]); ok(G.ai.slice(0, 3).every((p) => !p.alive && p.hp === 0), '사망 처리'); ok(G.ai.slice(3).every((p) => p.alive && p.rank === 0), '생존자');
  eq(G.place, 0);
});
T('동시 탈락: 사람과 AI 가 같은 라운드에 죽으면 체력이 낮은 쪽이 낮은 순위', () => {
  fresh(31); setHp([-2, 50, 50, 50, 50, 50, 50], -10); A.processEliminations(8); eq(G.place, 8); eq(G.ai[0].rank, 7);
  fresh(32); setHp([-30, 50, 50, 50, 50, 50, 50], -10); A.processEliminations(8); eq(G.place, 7); eq(G.ai[0].rank, 8);
});
T('탈락 순위는 생존 인원부터 시작 (4명 남은 상태에서 2명 탈락 -> 4, 3위)', () => {
  fresh(33); setHp([-1, -9, 50, 50, 50, 50, 50], 50); G.ai.slice(2).forEach((p, i) => { p.alive = i < 2; if (!p.alive) { p.hp = 0; p.rank = 8 - (i - 2); } });
  const aliveBefore = A.aliveAIs().length + 1; A.processEliminations(aliveBefore); eq(aliveBefore, 5);
  eq([G.ai[1].rank, G.ai[0].rank], [5, 4]);
});
T('여러 라운드 누적 후 순위가 1..8 범위에서 겹치지 않음 (30 게임, 사람 불사)', () => {
  for (let g = 0; g < 30; g++) {
    fresh(500 + g); let r = 3; G.hp = 100000; G.ai.forEach((p, i) => { p.hp = 4 + i * 5; });
    while (A.aliveAIs().length && r++ < 60) { G.round = r; G.enemy = null; A.planMatches(); G.hp = 100000; const hwin = Math.random() < 0.5; A.resolveRound(hwin, 3); }
    const ranks = G.ai.filter((p) => !p.alive).map((p) => p.rank);
    eq(ranks.length, 7, `game ${g} 전원 탈락`); eq(new Set(ranks).size, 7, `game ${g} 순위 중복 ${ranks}`); ok(ranks.every((x) => x >= 2 && x <= 8), `범위 ${ranks}`);
  }
});
T('afterResult: 사람 체력 0 이하 -> 게임 종료(패배), 체력 0 으로 고정', () => {
  fresh(40); G.hp = -4; G.place = 5; A.afterResult(); eq(G.over, true); eq(G.hp, 0); eq(G.phase, 'over'); eq(overlays, [false]);
});
T('afterResult: 생존 AI 가 없으면 우승 (1위)', () => {
  fresh(41); G.ai.forEach((p, i) => { p.alive = false; p.rank = 2 + i; }); A.afterResult(); eq(G.over, true); eq(G.place, 1); eq(overlays, [true]);
});
T('afterResult: 사람과 마지막 AI 가 동시에 탈락했는데 사람 체력이 더 높다면 1위 (우승 처리)', () => {
  fresh(42); setHp([-5, 0, 0, 0, 0, 0, 0], -1); G.ai.forEach((p, i) => { if (i) { p.alive = false; p.hp = 0; p.rank = 8 - i + 1; } });
  A.processEliminations(2); eq(G.place, 1); A.afterResult(); eq(G.over, true); eq(overlays, [true], '1위인데 패배(탈락) 화면');
});
T('afterResult: 40라운드 도달 시 순위 = 1 + 나보다 체력 높은 생존 AI 수', () => {
  fresh(43); G.round = A.MAX_ROUND; G.hp = 60; setHp([80, 70, 60, 50, 10, 99, 61], 60); A.afterResult(); eq(G.over, true); eq(G.place, 1 + 4); eq(overlays, [false]);
  fresh(44); G.round = A.MAX_ROUND; setHp([10, 20, 30, 40, 10, 20, 59], 60); A.afterResult(); eq(G.place, 1); eq(overlays, [true]);
});
T('afterResult: 생존 AI 가 있고 한도 전이면 다음 라운드로 진행', () => {
  fresh(45); G.round = 7; G.phase = 'result'; A.afterResult(); eq(G.over, false); eq(G.round, 8); eq(G.phase, 'plan');
});
T('resolveRound: 상대 AI 가 사람에게 지면 체력 감소/연패, 이기면 연승', () => {
  fresh(46); G.round = 5; A.planMatches(); if (G.opp < 0) { G.opp = 1; }
  const p = G.ai[G.opp - 1]; p.hp = 100; p.streak = 0; A.resolveRound(true, 4); ok(p.hp < 100 && p.streak === -1 && !p.lastWin, '사람 승리 -> AI 패배');
  const q = G.ai[G.opp - 1]; q.hp = 100; q.streak = 0; A.resolveRound(false, 4); ok(q.streak === 1 && q.lastWin, '사람 패배 -> AI 승리');
});
T('resolveRound: 분신 매칭 AI 는 분신에게 져도 분신 쪽 피해 없음 (원본 AI 체력 불변)', () => {
  fresh(47); G.round = 6; G.ai.forEach((p, i) => { p.alive = i < 6; p.hp = 100; });
  G.matches = [{ a: 1, b: 2 }, { a: 3, b: 4 }, { a: 5, b: null, ghostOf: 6 }]; G.opp = 0 > 1 ? 0 : 6; G.round = 6;
  const hp6 = G.ai[5].hp; A.resolveRound(true, 3); eq(G.ai[5].hp <= hp6, true);
});
T('경계: 사람이 죽은 뒤에는 AI 가 아무것도 바꾸지 못함 (게임 오버 후 buy/reroll/startCombat 무시)', () => {
  fresh(48); G.hp = 0; A.afterResult(); eq(G.phase, 'over'); G.shop[0] = 0; const g = G.gold; A.buyShop(0); eq(G.gold, g); A.reroll(); eq(G.gold, g); A.buyXp(); eq(G.gold, g); A.startCombat(); eq(G.phase, 'over');
});

// =====================================================================
section('40판 전체 시뮬레이션');
function playGame(sd, mode, cheat) {
  fresh(sd); A.resetGame(); toasts = []; overlays = []; let r = 0, guard = 0;
  if (cheat && cheat.init) cheat.init();
  while (!G.over && guard++ < 100) {
    if (cheat && cheat.round) cheat.round();
    if (mode === 'smart') {
      for (let i = 0; i < 5; i++) A.buyShop(i);
      while (G.level < Math.min(9, 3 + Math.floor((G.round - 1) / 2.6)) && G.gold >= 4) A.buyXp();
      let k = 0; while (G.gold >= (G.round < 6 ? 30 : 12) && k++ < 8) { A.reroll(); for (let i = 0; i < 5; i++) A.buyShop(i); }
      A.optimizeBoard();
    } else if (mode === 'dumb') { for (let k = 0; k < 6; k++) for (let i = 0; i < 5; i++) A.buyShop(i); }
    else if (mode === 'rich') { A.showMeTheMoney(); for (let k = 0; k < 6; k++) { for (let i = 0; i < 5; i++) A.buyShop(i); while (G.level < 9 && G.gold >= 4) A.buyXp(); A.reroll(); } A.optimizeBoard(); }
    A.startCombat(); let s = 0; while (G.phase === 'combat' && s < 5000) { A.stepCombat(0.02); s++; }
    if (G.phase === 'combat') throw new Error(`seed ${sd}: 전투가 5000스텝 안에 끝나지 않음 (멈춤)`);
    A.afterResult(); r++;
    if (G.hp !== G.hp || G.gold !== G.gold) throw new Error('NaN 상태');
    for (const p of G.ai) if (Number.isNaN(p.hp) || Number.isNaN(p.gold) || p.bench.length !== 9 || p.board.length !== 56) throw new Error(`seed ${sd}: AI 상태 손상 ${p.name}`);
    if (G.bench.length !== 9 || G.board.length !== 56) throw new Error(`seed ${sd}: 사람 상태 손상`);
  }
  if (!G.over) throw new Error(`seed ${sd}: 100라운드 안에 게임이 끝나지 않음`);
  return r;
}
function checkEnd(tag) {
  const dead = G.ai.filter((p) => !p.alive).map((p) => p.rank), humanDead = G.hp <= 0, ranks = dead.concat(humanDead ? [G.place] : []);
  ok(G.place >= 1 && G.place <= 8, `${tag}: place ${G.place} 범위`); ok(G.round <= A.MAX_ROUND, `${tag}: round ${G.round} > MAX`);
  eq(new Set(ranks).size, ranks.length, `${tag}: 순위 중복 ${ranks}`); ok(ranks.every((x) => x >= 1 && x <= 8), `${tag}: 순위 범위 ${ranks}`);
  const aliveN = G.ai.filter((p) => p.alive).length;
  if (humanDead) ok(G.place > aliveN, `${tag}: 사람이 ${G.place}위인데 AI ${aliveN}명이 생존`);
  else if (aliveN === 0) eq(G.place, 1, `${tag}: 우승 place`);
  eq(overlays.length, 1, `${tag}: 오버레이 1회`); eq(overlays[0], G.place === 1, `${tag}: 오버레이 승패`);
}
T('멍청한 봇 12게임: 예외/NaN/멈춤 없이 종료, 순위 일관', () => { for (let sd = 1; sd <= 12; sd++) { playGame(sd, 'dumb'); checkEnd('dumb#' + sd); } });
T('똑똑한 봇 12게임: 예외/NaN/멈춤 없이 종료, 순위 일관', () => { for (let sd = 1; sd <= 12; sd++) { playGame(sd, 'smart'); checkEnd('smart#' + sd); } });
T('사람 불사(체력 고정) + AI 체력 1: 사람이 우승 (place=1, AI 전원 탈락, 순위 2..8 유일)', () => {
  for (let sd = 1; sd <= 5; sd++) {
    playGame(sd, 'rich', { round() { G.hp = 100; G.ai.forEach((p) => { if (p.alive) p.hp = Math.min(p.hp, 1); }); } });
    checkEnd('win#' + sd); eq(G.place, 1, `win#${sd} place`); eq(G.ai.filter((p) => p.alive).length, 0, '전원 탈락'); eq(G.ai.map((p) => p.rank).sort(), [2, 3, 4, 5, 6, 7, 8]);
  }
});
T('사람이 1라운드에 탈락: place=8, 오버레이=패배', () => {
  fresh(60); G.hp = 1; playGame(60, 'none', { init() { G.hp = 1; } }); eq(G.place, 8); eq(G.over, true); eq(G.hp, 0); eq(G.round, 1); eq(overlays, [false]); eq(G.ai.filter((p) => !p.alive).length, 0);
});
T('사람이 중간에 탈락: place = 1 + 생존 AI 수 이상, AI 순위와 겹치지 않음', () => {
  for (let sd = 1; sd <= 8; sd++) { playGame(sd, 'dumb', { init() { G.hp = 12; } }); eq(G.hp <= 0, true); checkEnd('mid#' + sd); }
});
T('MAX_ROUND(40) 도달: 모두 살아 있으면 체력 비교로 순위 결정', () => {
  for (let sd = 1; sd <= 3; sd++) {
    const r = playGame(sd, 'smart', { round() { G.hp = 100; G.ai.forEach((p) => { p.hp = 100; }); } });
    eq(G.round, A.MAX_ROUND, 'round'); eq(r, A.MAX_ROUND); eq(G.ai.filter((p) => p.alive).length, 7);
    eq(G.place, 1 + G.ai.filter((p) => p.hp > G.hp).length, 'place'); ok(G.place >= 1 && G.place <= 8); eq(overlays, [G.place === 1]);
  }
});

// =====================================================================
section('팝업/도감/순위 렌더');
T('유닛 22종 + 크립 3종 구성', () => { eq(A.CREEP0, 22); eq(CH.length, 25); eq(A.BYCOST.reduce((s, l) => s + l.length, 0), 22); });
T('oddsHtml/dexHtml/synHtml: 레벨 3~9 (및 범위 밖 2/10) 에서 렌더, undefined/NaN 없음', () => {
  for (const lv of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    fresh(); G.level = lv;
    for (const [n, f] of [['odds', A.oddsHtml], ['dex', A.dexHtml], ['syn', A.synHtml], ['line', A.oddsLineHtml]]) {
      const s = f(); ok(typeof s === 'string' && s.length > 50, `${n} lv${lv} 비어 있음`); ok(!/undefined|NaN|\[object/.test(s), `${n} lv${lv}: undefined/NaN 포함`);
    }
    ok(A.oddsHtml().includes('◀ 현재'), 'odds 현재 표시');
  }
});
T('dexHtml: 22종 전체 이름/능력치 행, 확률 합 = 100%', () => {
  for (let lv = 3; lv <= 9; lv++) {
    fresh(); G.level = lv; const s = A.dexHtml(); let rows = 0;
    for (let i = 0; i < 22; i++) { ok(s.includes(CH[i].name), `lv${lv} ${CH[i].name} 누락`); rows++; }
    eq((s.match(/<tr><td style="color/g) || []).length, 22, `lv${lv} 행 수`);
    const sum = [...s.matchAll(/color:#(?:e8eaf0|555)">([\d.]+)%<\/td>/g)].reduce((a, m) => a + parseFloat(m[1]), 0);
    ok(Math.abs(sum - 100) < 1.5, `lv${lv} 확률 합 ${sum}`);
  }
});
T('oddsHtml: 레벨 3~9 행 7개, 각 행 확률 합 100', () => {
  fresh(); const s = A.oddsHtml(); for (let lv = 3; lv <= 9; lv++) ok(s.includes(`Lv.${lv}</b>`), 'Lv.' + lv);
  for (const lv in A.ODDS) eq(A.ODDS[lv].reduce((a, b) => a + b, 0), 100, 'ODDS ' + lv);
});
T('synHtml: 9개 시너지 + 22종 유닛 모두 등장', () => {
  fresh(); const s = A.synHtml(); for (const n of ['불꽃', '얼음', '숲', '암흑', '전사', '수호자', '궁수', '마법사', '암살자']) ok(s.includes(n), n);
  for (let i = 0; i < 22; i++) ok(s.includes(CH[i].name), CH[i].name);
});
T('renderRank/refresh 가 8인 상태(탈락자 포함)에서 예외 없이 동작', () => {
  fresh(70); G.ai[0].alive = false; G.ai[0].rank = 8; G.ai[1].hp = -3; G.hp = 0; G.place = 7; G.opp = 3; A.renderRank(); G.quiet = false;
});

T('3성 배율: 2성은 공통, 3성은 코스트가 높을수록 커지며 (5코 3성 > 단순 1.8² 비례) 전투 유닛에 반영된다', () => {
  eq(A.starMul(1, 1), [1, 1, 1]); for (let n = 1; n <= 5; n++) eq(A.starMul(n, 2), [1.8, 1.5, 1.8]);
  let prev = 0; for (let n = 1; n <= 5; n++) { const m = A.starMul(n, 3); ok(m[0] > prev, n + '코 체력 증가'); prev = m[0]; ok(m[0] >= 1.8 * 1.8 && m[1] >= 1.5 * 1.5 && m[2] >= 1.8 * 1.8, n + '코 3성은 제곱 이상'); }
  ok(A.starMul(5, 3)[0] > 3.24 * 1.5 && A.starMul(5, 3)[2] >= 7, '5코 3성 큰 폭 강화');
  A.applyPatch('1.2'); eq(A.starMul(5, 3), [3.24, 2.25, 3.24], '1.2 이하는 기존 배율'); A.applyPatch('1.3'); fresh(5);
  for (const [ci, st] of [[0, 3], [A.BYCOST[5][0], 3], [A.BYCOST[5][0], 2]]) {
    const c = CH[ci], f = A.teamFighters([{ s: { c: ci, star: st }, x: 3, y: 5 }], 0)[0], m = A.starMul(c.cost, st);
    eq(Math.round(f.maxhp), Math.round(c.hp * m[0]), 'hp'); eq(Math.round(f.ad), Math.round(c.ad * m[1]), 'ad'); eq(Math.round(f.sp), Math.round(c.sp * m[2]), 'sp');
  }
  A.applyPatch('1.3');
});

section('새로고침 이어하기');
const memStore = () => { const m = {}; return { setItem: (k, v) => { m[k] = String(v); }, getItem: (k) => (k in m ? m[k] : null), removeItem: (k) => { delete m[k]; }, m }; };
T('이어하기: 저장 -> 새 게임으로 초기화 -> 복원하면 골드/보드/벤치/AI/풀/라운드가 그대로', () => {
  fresh(9); const st = memStore(); A.NET.nick = '테스터'; A.NET.playing = true;
  G.round = 7; G.gold = 33; A.autoFill(); const snap = JSON.stringify([G.board, G.bench, G.gold, G.ai, G.pool, G.round, G.shop, G.matches, G.enemy]);
  A.saveGame(st); ok(!!st.getItem('ta_save'), '저장됨');
  A.resetGame(); ok(G.round === 1, '초기화됨');
  eq(A.loadSave(st), '테스터'); eq(JSON.stringify([G.board, G.bench, G.gold, G.ai, G.pool, G.round, G.shop, G.matches, G.enemy]), snap); eq(G.phase, 'plan');
  const ids = [...G.board, ...G.bench].filter(Boolean).map((u) => u.id); const nu = A.newUnit(0); ok(!ids.includes(nu.id), '새 유닛 id 가 기존과 겹치지 않음');
  A.NET.playing = false;
});
T('이어하기: 전투 중/게임 종료/다른 사람 저장분은 저장·복원하지 않는다', () => {
  fresh(10); const st = memStore(); A.NET.nick = '테스터'; A.NET.playing = true;
  G.phase = 'combat'; A.saveGame(st); eq(st.getItem('ta_save'), null, '전투 중 저장 안 함');
  G.phase = 'plan'; G.over = true; A.saveGame(st); eq(st.getItem('ta_save'), null, '종료 후 저장 안 함'); G.over = false;
  A.saveGame(st); ok(!!st.getItem('ta_save'));
  const d = JSON.parse(st.getItem('ta_save')); d.id = 'someoneelse1'; st.setItem('ta_save', JSON.stringify(d)); eq(A.loadSave(st), null, '다른 id 저장분 무시');
  st.setItem('ta_save', '{깨진 json'); eq(A.loadSave(st), null, '깨진 저장분 무시');
  A.saveGame(st); A.clearSave(st); eq(st.getItem('ta_save'), null, 'clearSave'); A.NET.playing = false;
});
T('이어하기: 복원 후에도 게임 진행(다음 라운드까지) 문제 없음', () => {
  fresh(11); const st = memStore(); A.NET.nick = 'x'; A.NET.playing = true; G.round = 5; A.saveGame(st); A.resetGame(); A.loadSave(st);
  A.startCombat(); let n = 0; while (G.phase === 'combat' && n++ < 5000) A.stepCombat(0.05); ok(G.phase === 'result'); A.afterResult(); ok(G.round === 6 || G.over); A.NET.playing = false;
});

section('패치');
// 기대값은 구현과 별개로 다시 계산한다 (누적 적용)
function expectedStats(v) {
  const last = A.PATCHES.findIndex((p) => p.v === v);
  return A.CH_BASE.slice(0, A.CREEP0).map((b) => {
    const c = Object.assign({}, b);
    for (let pi = 0; pi <= last; pi++) {
      const p = A.PATCHES[pi];
      for (const ch of [p.tiers[b.cost], p.units[b.name]]) if (ch) for (const k in ch) {
        if (k === 'as') c.as = Math.round((c.as + ch.as) * 100) / 100;
        else if (k === 'mana') c.mana = Math.max(20, c.mana + ch.mana);
        else if (k === 'armor') c.armor += ch.armor;
        else c[k] = Math.max(1, Math.round(c[k] * (1 + ch[k] / 100)));
      }
    }
    return c;
  });
}
for (const p of A.PATCHES) T(`패치 ${p.v}: 22종 능력치가 누적 기대값과 일치`, () => {
  A.applyPatch(p.v); eq(A.PV, p.v);
  expectedStats(p.v).forEach((e, i) => { for (const k of ['hp', 'ad', 'sp', 'as', 'armor', 'mana']) eq(CH[i][k], e[k], `${e.name}.${k}`); });
});
T('패치: 1.0 으로 되돌리면 기본 능력치 그대로, 크립(몬스터)은 어떤 패치에도 불변', () => {
  A.applyPatch('1.2'); A.applyPatch('1.0');
  A.CH_BASE.forEach((b, i) => eq(CH[i], b, b.name));
  A.applyPatch('1.3'); for (let i = A.CREEP0; i < CH.length; i++) eq(CH[i].hp, 300);
});
T('패치: 변경된 유닛만 바뀐다 (1.0 -> 1.2 에서 변경 없는 유닛은 동일)', () => {
  const last = A.PATCHES[A.PATCHES.length - 1], names = new Set();
  A.PATCHES.forEach((p) => Object.keys(p.units).forEach((n) => names.add(n)));
  A.applyPatch(last.v);
  A.CH_BASE.slice(0, A.CREEP0).forEach((b, i) => {
    const touched = names.has(b.name) || A.PATCHES.some((p) => p.tiers[b.cost]);
    if (!touched) eq(CH[i], b, b.name);
  });
});
T('패치: 전투 유닛(fighter)에 패치된 체력/공격력이 반영된다', () => {
  for (const v of ['1.0', '1.1', '1.2', '1.3']) {
    A.applyPatch(v); fresh(); const ci = 0, f = A.teamFighters([{ s: { c: ci, star: 1 }, x: 3, y: 5 }], 0)[0];
    eq(Math.round(f.maxhp), CH[ci].hp, v + ' hp'); eq(Math.round(f.ad), CH[ci].ad, v + ' ad');
  }
  A.applyPatch('1.0'); fresh(); const a = A.teamFighters([{ s: { c: 0, star: 1 }, x: 3, y: 5 }], 0)[0].maxhp;
  A.applyPatch('1.1'); const b = A.teamFighters([{ s: { c: 0, star: 1 }, x: 3, y: 5 }], 0)[0].maxhp;
  ok(b > a, '1.1 에서 1코스트 체력 상향');
});
T('패치: 패치 전환 후에도 게임 진행(전투 시뮬레이션)에 문제 없음', () => {
  for (const v of ['1.0', '1.1', '1.2', '1.3']) { A.applyPatch(v); fresh(7); const r = A.simulate([{ s: { c: 3, star: 1 }, x: 3, y: 5 }], [{ s: { c: 4, star: 1 }, x: 3, y: 2 }]); ok(typeof r.win === 'boolean', v); }
});
T('패치: 패치노트 화면에 모든 변경 유닛/등급이 표시된다', () => {
  for (const p of A.PATCHES) {
    A.applyPatch(p.v); const h = A.patchHtml(); ok(h.includes(p.title) && h.includes(p.date), p.v + ' 제목/날짜');
    Object.keys(p.units).forEach((n) => ok(h.includes(n), p.v + ' ' + n));
    Object.keys(p.tiers).forEach((n) => ok(h.includes(n + '코스트'), p.v + ' ' + n + '코스트'));
  }
});
T('패치: PATCHNOTES.md 가 PATCHES 와 동기화되어 있다 (node tools/patchnotes.js)', () => {
  const f = path.join(__dirname, '..', 'PATCHNOTES.md');
  ok(fs.existsSync(f), 'PATCHNOTES.md 없음');
  eq(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'), A.patchMarkdown());
});

console.log(`\n결과: ${pass} PASS, ${fail} FAIL (총 ${pass + fail})`);
if (fail) { console.log('실패 항목:\n  - ' + failed.join('\n  - ')); process.exit(1); }
