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
const waitFor = async (f, ms = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (f()) return true; } catch (_) {} await wait(250); } return false; };
const realFetch = fetch; let bad = 0; global.fetch = async (...a) => { const r = await realFetch(...a); if (!r.ok) { bad++; console.log('  (HTTP ' + r.status + ' ' + String(a[0]).slice(-12) + ')'); } return r; };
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

  // ===== 방장 기능 (서명된 명령) =====
  const { webcrypto: wc } = require('crypto');
  const kp = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privJ = JSON.stringify(await wc.subtle.exportKey('jwk', kp.privateKey)), pubJ = await wc.subtle.exportKey('jwk', kp.publicKey);
  const topic2 = 'https://ntfy.sh/ta-test-' + Math.random().toString(36).slice(2, 10);
  const mk = (nick) => { const X = make(); X.NET.base = topic2; X.NET.enabled = true; X.NET.hostPub = { kty: pubJ.kty, crv: pubJ.crv, x: pubJ.x, y: pubJ.y }; X.NET.pubKey = null; X.NET.nick = nick; return X; };
  const H = mk('방장'), U1 = mk('유저1'), U2 = mk('유저2'); H.NET.id = 'hostid0001'; U1.NET.id = 'userid0001'; U2.NET.id = 'userid0002';
  ok(!(await U1.NET.initHost('{"kty":"EC","crv":"P-256"}')) && !U1.NET.isHost, '엉뚱한 키로는 방장이 될 수 없음');
  const other = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  ok(!(await U1.NET.initHost(JSON.stringify(await wc.subtle.exportKey('jwk', other.privateKey)))) && !U1.NET.isHost, '공개키와 맞지 않는 개인키는 거부');
  ok(await H.NET.initHost(privJ) && H.NET.isHost, '올바른 개인키로 방장 등록');
  U1.NET.getState = () => ({ st: 'lobby', round: 1, hp: 100, lv: 3 }); U2.NET.getState = () => ({ st: 'play', round: 4, hp: 61, lv: 5 });
  for (const X of [H, U1, U2]) { X.NET.start(); X.NET.startBeat(); }
  await waitFor(() => U1.NET.hostOnline() && U1.NET.users().length === 3 && H.NET.users().some((u) => u.nick === '유저2' && u.st === 'play'));
  ok(U1.NET.hostOnline() && U1.NET.hostId === 'hostid0001', '유저가 방장 접속을 감지(서명된 하트비트)');
  const names = U1.NET.users().map((u) => u.nick + (u.host ? '👑' : '')).sort().join(',');
  ok(names === '방장👑,유저1,유저2', '접속자 목록 실시간 공유: ' + names);
  ok(H.NET.users().some((u) => u.nick === '유저2' && u.st === 'play' && u.round === 4 && u.hp === 61), '방장이 유저 상태(라운드/체력) 확인');
  ok(!U1.NET.running(), '시작 전에는 대기 상태');
  // 위조 명령 거부
  let forced = false; U1.NET.onKicked = () => { forced = true; };
  await fetch(topic2 + '-ctl', { method: 'POST', body: JSON.stringify({ k: 'ctl', type: 'kick', t: Date.now(), id: 'userid0001', n: '유저1', sig: Buffer.alloc(64, 1).toString('base64') }) });
  await fetch(topic2 + '-ctl', { method: 'POST', body: JSON.stringify({ k: 'ctl', type: 'start', t: Date.now(), id: '', n: '', sig: Buffer.alloc(64, 2).toString('base64') }) });
  await wait(2500);
  ok(!forced && !U1.NET.kicked && !U1.NET.running(), '서명 없는 강퇴/시작 명령은 무시');
  // 게임 시작
  let started = false; U1.NET.onCtl = () => { if (U1.NET.running()) started = true; };
  await H.NET.sign('start'); await waitFor(() => U1.NET.running() && U2.NET.running());
  ok(U1.NET.running() && U2.NET.running() && started, '방장이 시작하면 모든 접속자가 시작 신호 수신');
  // 강퇴
  await H.NET.sign('kick', { id: 'userid0002', n: '유저2' }); await waitFor(() => U2.NET.kicked);
  ok(U2.NET.kicked && !U1.NET.kicked, '강퇴 대상만 강퇴됨');
  // 새로고침 후에도 강퇴 유지 (같은 id 로 재접속)
  const U2b = mk('유저2'); U2b.NET.id = 'userid0002'; U2b.NET.start(); await waitFor(() => U2b.NET.kicked);
  ok(U2b.NET.kicked, '강퇴된 사람이 새로고침해도 다시 강퇴 상태');
  const U2c = mk('다른닉'); U2c.NET.id = 'userid0009'; U2c.NET.start(); await wait(3000);
  ok(!U2c.NET.kicked, '다른 사람은 영향 없음');
  // 새 로비: 강퇴/시작 초기화, 과거 start 를 재전송해도 되살아나지 않음
  await H.NET.sign('reset'); await waitFor(() => !U1.NET.running());
  ok(!U1.NET.running() && U1.NET.state.bans.length === 0, '새 로비로 초기화: 대기 상태 + 강퇴 해제');
  const oldStart = H.NET.ctl.find((c) => c.type === 'start');
  await fetch(topic2 + '-ctl', { method: 'POST', body: JSON.stringify({ k: 'ctl', type: 'start', t: oldStart.t, id: '', n: '', sig: oldStart.sig }) });
  const U3 = mk('유저3'); U3.NET.id = 'userid0003'; U3.NET.start(); await wait(4000);
  ok(!U3.NET.running() && !U3.NET.kicked, '새로 들어온 사람은 이전 시작/강퇴 기록에 영향받지 않음(과거 명령 재전송 무시)');
  process.exit(fail ? 1 : 0);
})();
