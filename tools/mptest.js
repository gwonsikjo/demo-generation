// 멀티플레이 결정성 테스트: 한 프로세스 안에 여러 "접속자"를 만들고 가짜 중계 서버로 메시지를 주고받는다.
// 모든 접속자(중간에 들어온 관전자 포함)가 같은 체력/탈락/순위를 계산하는지, 게임이 끝까지 진행되는지 확인한다.
// 실행: node tools/mptest.js
const fs = require('fs'), path = require('path'), { webcrypto: wc } = require('crypto');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const js = html.match(/<script>([\s\S]*)<\/script>/)[1].replace('//__EXPORT__', 'return {G,NET,mpInit,mpTick,mpOnGame,mpOnSnapMsg,MPC,aliveTotal,optimizeBoard,buyShop,autoFill,CH,COLS};');
const mock = () => new Proxy(function () {}, { get: (t, k) => (k === 'style' ? {} : k === 'classList' ? { add() {}, remove() {}, toggle() {} } : k === 'getBoundingClientRect' ? () => ({ left: 0, top: 0 }) : k === 'querySelectorAll' ? () => [] : k === Symbol.toPrimitive ? () => 0 : mock()), set: () => true, apply: () => mock() });
const make = () => new Function('document', 'window', 'performance', 'requestAnimationFrame', 'setTimeout', 'clearTimeout', 'location', js)(
  { getElementById: () => mock(), createElement: () => mock(), querySelectorAll: () => [] }, { addEventListener() {}, innerWidth: 1280, innerHeight: 800 }, { now: () => 0 }, () => {}, setTimeout, clearTimeout, { protocol: 'file:' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };

async function scenario(name, nHumans, observerRound, afkIdx) {
  const kp = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const priv = JSON.stringify(await wc.subtle.exportKey('jwk', kp.privateKey)), pub = await wc.subtle.exportKey('jwk', kp.publicKey);
  const clients = [], log = [], dead = new Set();
  const deliver = (C, nm, obj) => {
    if (dead.has(C)) return;
    if (nm === 'game') { if (C.G.mp) C.mpOnSnapMsg(obj); else C.NET.gameBuf.push(obj); } else if (nm === 'ctl') C.NET.recvCtl(obj);
  };
  const mk = async (uid, nick, host) => {
    const C = make(); C.NET.enabled = true; C.NET.id = uid; C.NET.nick = nick; C.NET.hostPub = { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y };
    C.NET.send = (nm, obj) => { if (dead.has(C)) return; const o = JSON.parse(JSON.stringify(obj)); log.push([nm, o]); for (const X of clients) setTimeout(() => deliver(X, nm, JSON.parse(JSON.stringify(o))), Math.random() * 8); };
    C.NET.onGame = (v) => C.mpOnGame(v);
    C.NET.onStart = (gid, roster) => { if (!C.G.mp) C.mpInit(gid, roster, uid); };
    C.MPC.planSec = 1.5; C.MPC.goWait = 1.5;
    if (host) ok(await C.NET.initHost(priv), name + ': 방장 키 등록');
    clients.push(C); return C;
  };
  const ids = Array.from({ length: nHumans }, (_, i) => 'u' + name + i);
  const H = await mk(ids[0], '방장', true); for (let i = 1; i < nHumans; i++) await mk(ids[i], '유저' + i, false);
  await H.NET.sign('start', { n: ids.join(',') });
  let obs = null, ticks = 0; const prepared = new WeakMap();
  while (ticks++ < 30000) {
    for (const C of clients) {
      const M = C.G.mp; if (!M || dead.has(C)) continue;
      if (!C.G.observer && M.ph === 'plan' && C.G.hp > 0 && prepared.get(C) !== M.round) { prepared.set(C, M.round); for (let i = 0; i < 5; i++) C.buyShop(i); C.optimizeBoard(); }
      C.G.speed = 10; C.G.modal = false; C.mpTick(0.1, false);
    }
    if (afkIdx != null && !dead.has(clients[afkIdx]) && H.G.mp && H.G.mp.round >= 4) dead.add(clients[afkIdx]); // 접속이 끊긴 사람
    if (observerRound && !obs && H.G.mp && H.G.mp.round >= observerRound) {
      obs = await mk('uobs' + name, '늦게온사람', false);
      for (const [nm, o] of log) deliver(obs, nm, JSON.parse(JSON.stringify(o)));
    }
    await sleep(2);
    const live = clients.filter((C) => C.G.mp && !dead.has(C));
    if (live.length && live.every((C) => C.G.mp.done)) break;
  }
  const live = clients.filter((C) => C.G.mp && !dead.has(C));
  ok(live.length && live.every((C) => C.G.mp.done), `${name}: 게임이 끝까지 진행됨 (${ticks}틱, 라운드 ${H.G.mp.round})`);
  const world = (C) => { const M = C.G.mp, w = []; for (let gi = 0; gi < 8; gi++) { if (gi === M.me) w.push([gi, C.G.hp, C.G.hp > 0, C.G.place]); else { const e = C.G.ai[M.loc[gi] - 1]; w.push([gi, e.hp, e.alive, e.rank]); } } return JSON.stringify(w); };
  const ref = world(live[0]); let same = true; for (const C of live) if (world(C) !== ref) same = false;
  ok(same, `${name}: ${live.length}명(관전자 포함)의 체력/생존/순위가 모두 동일`);
  if (!same) for (const C of live) console.log('   ', C.NET.nick, world(C));
  const ranks = JSON.parse(ref).map((x) => x[3]).filter((x) => x > 0).sort();
  ok(new Set(ranks).size === ranks.length, `${name}: 순위 중복 없음 ${JSON.stringify(ranks)}`);
  return { clients, live };
}
(async () => {
  await scenario('A', 3, 0);           // 3명 + AI 5명
  await scenario('B', 2, 5);           // 2명 + AI 6명, 5라운드에 관전자가 중간에 들어옴
  await scenario('C', 4, 0, 3);        // 4명 + AI 4명, 한 명이 중간에 끊김
  await scenario('D', 1, 0);           // 혼자 + AI 7명
  process.exit(fails ? 1 : 0);
})();
