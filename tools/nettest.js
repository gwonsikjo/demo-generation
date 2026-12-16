// 온라인(ntfy.sh) 통합 테스트: 실제 공개 토픽(테스트용 임시 토픽)으로 발행/구독이 서로 전달되는지 확인한다.
// 실행: node tools/nettest.js   (인터넷 필요)
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const js = html.match(/<script>([\s\S]*)<\/script>/)[1].replace('//__EXPORT__', 'return {NET,G,boardList,planMatches,CREEP0,COLS,resetGame,startCombat,gameOver,aliveAIs};');
const mock = () => new Proxy(function () {}, { get: (t, k) => (k === 'style' ? {} : k === 'classList' ? { add() {}, remove() {}, toggle() {} } : k === 'getBoundingClientRect' ? () => ({ left: 0, top: 0 }) : k === 'querySelectorAll' ? () => [] : k === Symbol.toPrimitive ? () => 0 : mock()), set: () => true, apply: () => mock() });
// 최소 EventSource (fetch 스트리밍). ntfy 의 SSE 형식을 읽는다
class ES {
  constructor(url) { this.url = url; this.ac = new AbortController(); this.run(); }
  async run() {
    try {
      const r = await fetch(this.url, { signal: this.ac.signal }); this.onopen && this.onopen();
      const dec = new TextDecoder(); let buf = '';
      for await (const ch of r.body) { buf += dec.decode(ch, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /^event: (.*)$/m.exec(blk), d = /^data: (.*)$/m.exec(blk); if (d && (!ev || ev[1] === 'message')) this.onmessage && this.onmessage({ data: d[1] }); } }
    } catch (e) { if (!this.ac.signal.aborted) this.onerror && this.onerror(e); }
  }
  close() { this.ac.abort(); }
}
function make() {
  return new Function('document', 'window', 'performance', 'requestAnimationFrame', 'setTimeout', 'clearTimeout', 'EventSource', 'location', 'fetch', js)(
    { getElementById: () => mock(), createElement: () => mock(), querySelectorAll: () => [] }, { addEventListener() {}, innerWidth: 1280, innerHeight: 800 },
    { now: () => 0 }, () => {}, setTimeout, clearTimeout, ES, { protocol: 'file:' }, fetch);
}
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const topic = 'https://ntfy.sh/ta-test-' + Math.random().toString(36).slice(2, 10);
  const A = make(), B = make();
  for (const X of [A, B]) { X.NET.base = topic; X.NET.enabled = true; }
  A.NET.nick = '플레이어A'; B.NET.nick = '플레이어B';
  A.G.round = 6; A.G.hp = 77; A.G.level = 5; A.G.board[30] = { id: 1, c: 3, star: 2 }; A.G.board[31] = { id: 2, c: 10, star: 1 };
  B.NET.start(); await wait(1500);
  A.NET.publishLive();
  // 악의적 메시지도 보내 본다 (검증에서 걸러져야 함)
  await fetch(topic + '-live', { method: 'POST', body: JSON.stringify({ k: 'live', id: 'evil1234', nick: '<img src=x onerror=alert(1)>', round: 5, hp: 50, alive: true, units: [[0, 999, 9], [30, 3, 1], 'x', [30, 4, 1]] }) });
  await fetch(topic + '-live', { method: 'POST', body: '이건 JSON 이 아님' });
  await wait(4000);
  const on = B.NET.online();
  const live0 = on.find((e) => e.nick === '플레이어A');
  const a = live0;
  ok(!!a && a.round === 6 && a.hp === 77 && a.units.length === 2, 'B 가 A 의 실시간 상태/배치를 수신: ' + JSON.stringify(a));
  A.NET.submitHall(2, 9); await wait(3000);
  const fin = B.NET.online().find((e) => e.nick === '플레이어A');
  ok(fin && !fin.alive && fin.place === 2, '게임 종료 상태 수신');
  ok(B.NET.hall.some((h) => h.n === '플레이어A' && h.p === 2 && h.r === 9), '명예의 전당 기록 수신');
  const ev = on.find((e) => e.id === 'evil1234');
  ok(ev && !/[<>]/.test(ev.nick) && ev.units.length === 1 && ev.units[0][0] === 30, '악성 입력 정화 (닉네임 태그 제거, 잘못된 유닛 무시): ' + JSON.stringify(ev));
  ok(!on.some((e) => e.id === B.NET.id), '내 데이터는 목록에 중복 포함 안 됨');
  // 상대 선택 -> 실제 전투 가능한 목록
  B.G.round = 6; let got = null; for (let i = 0; i < 40 && !got; i++) got = B.NET.pickOpponent(6);
  ok(!!got, '라운드가 비슷한 접속자를 상대로 선택');
  const board = B.NET.toBoard(got.units), list = B.boardList(board, true);
  ok(list.length >= 1 && list.every((e) => e.s.c < B.CREEP0), '상대 배치를 전투 목록으로 변환');
  // planMatches 에서 실제 플레이어 상대 적용
  B.resetGame(); B.G.round = 6; B.NET.enabled = true; let used = 0; for (let i = 0; i < 40; i++) { B.planMatches(); if (B.G.opp === -3) { used++; if (!/🌐/.test(B.G.enemy.name) || !B.G.enemy.list.length) used = -999; } }
  ok(used > 10, `planMatches: 실제 플레이어 상대 ${used}/40회`);
  process.exit(fail ? 1 : 0);
})();
