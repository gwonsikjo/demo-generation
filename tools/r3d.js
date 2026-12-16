// ============================== 3D 렌더링 ==============================
const GLW = 780, GLH = 560;
const ORI_COL = { Fire: 0xe8553d, Ice: 0x5bc0eb, Forest: 0x4caf50, Dark: 0x8a55c9 };
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(GLW, GLH);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('gl').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0f1a); scene.fog = new THREE.Fog(0x0b0f1a, 20, 42);
const camera = new THREE.PerspectiveCamera(27, GLW / GLH, 0.1, 100);
camera.position.set(3.5, 13.8, 18.4); camera.lookAt(3.5, 0, 4.9);
scene.add(new THREE.HemisphereLight(0xbcd0ff, 0x2a2a3c, 0.95));
const sun = new THREE.DirectionalLight(0xffffff, 0.95);
sun.position.set(-3, 13, 9); sun.target.position.set(3.5, 0, 4.5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 12, top: 12, bottom: -7, near: 1, far: 40 });
scene.add(sun, sun.target);

const GEO = {
  body: new THREE.CylinderGeometry(0.2, 0.3, 0.55, 14), head: new THREE.SphereGeometry(0.19, 16, 12),
  base: new THREE.CylinderGeometry(0.4, 0.42, 0.05, 24), box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 14, 10), cone: new THREE.ConeGeometry(1, 1, 12), cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  bow: new THREE.TorusGeometry(1, 0.1, 8, 20, Math.PI), ring: new THREE.RingGeometry(0.9, 1, 40), tile: new THREE.BoxGeometry(0.96, 0.1, 0.96),
  torus: new THREE.TorusGeometry(0.4, 0.03, 6, 28)
};
function part(geo, mat, sx, sy, sz, x, y, z, shadow) {
  const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = shadow !== false; return m;
}

// ----- 무대 -----
const platform = new THREE.Mesh(GEO.box, new THREE.MeshStandardMaterial({ color: 0x151b2b, roughness: 0.9 }));
platform.scale.set(10.4, 0.5, 12); platform.position.set(3.5, -0.3, 4.9); platform.receiveShadow = true; scene.add(platform);
const boardTiles = [], benchTiles = [];
function mkTile(x, z, base) {
  const m = new THREE.Mesh(GEO.tile, new THREE.MeshStandardMaterial({ color: base, roughness: 0.8 }));
  m.position.set(x, 0, z); m.receiveShadow = true; m.userData.base = new THREE.Color(base); scene.add(m); return m;
}
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const dark = (r + c) & 1, en = r < 4;
  boardTiles.push(mkTile(c + 0.5, r + 0.5, en ? (dark ? 0x3a2029 : 0x472831) : (dark ? 0x1d2b4a : 0x24365c)));
}
for (let i = 0; i < BENCH_N; i++) benchTiles.push(mkTile(i - 0.5, 9.1, (i & 1) ? 0x1f3a3a : 0x274848));
const mid = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: 0xffd24a }));
mid.scale.set(7, 0.02, 0.05); mid.position.set(3.5, 0.06, 4); scene.add(mid);
[[-0.7, -0.7], [7.7, -0.7], [-0.7, 8.4], [7.7, 8.4]].forEach(([x, z]) => {
  const p = part(GEO.cyl, new THREE.MeshStandardMaterial({ color: 0x2a3350, roughness: 0.6 }), 0.22, 1.3, 0.22, x, 0.6, z);
  const orb = part(GEO.sph, new THREE.MeshBasicMaterial({ color: z < 4 ? 0xff5a5a : 0x5ab0ff }), 0.2, 0.2, 0.2, x, 1.4, z, false);
  scene.add(p, orb);
});

// ----- 텍스처/스프라이트 -----
const texCache = {};
function emojiTex(ch) {
  if (texCache[ch]) return texCache[ch];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.font = '92px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ch, 64, 70); return (texCache[ch] = new THREE.CanvasTexture(c));
}
function textTex(text, col, size) {
  const key = text + col + size; if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = `bold ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 7; g.strokeStyle = '#000'; g.strokeText(text, 128, 34); g.fillStyle = col; g.fillText(text, 128, 34);
  return (texCache[key] = new THREE.CanvasTexture(c));
}
function spriteOf(tex, w, h, y) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(w, h, 1); s.position.y = y; return s;
}
function bar(color, y, order) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false, transparent: true }));
  s.center.set(0, 0.5); s.scale.set(0.8, 0.09, 1); s.position.set(-0.4, y, 0); s.renderOrder = order; return s;
}

// ----- 유닛 모델 -----
function buildUnit(c, star, team, withBars) {
  const g = new THREE.Group(), o = { g, mats: [], star };
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9ced8, metalness: 0.6, roughness: 0.35 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd2a982, roughness: 0.8 });
  const col = c.origin ? ORI_COL[c.origin] : 0x7fae5a;
  const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.1 });
  o.mats.push(mat, skin);
  const base = part(GEO.base, new THREE.MeshStandardMaterial({ color: team === 1 ? 0xb03a3a : 0x2e6fd1, roughness: 0.5 }), 1, 1, 1, 0, 0.05, 0);
  g.add(base);
  const ring = part(GEO.torus, new THREE.MeshBasicMaterial({ color: new THREE.Color(COST_COL[c.cost] || '#888') }), 1, 1, 1, 0, 0.09, 0, false);
  ring.rotation.x = Math.PI / 2; g.add(ring);
  if (!c.cls) { // 몬스터
    g.add(part(GEO.sph, mat, 0.36, 0.3, 0.36, 0, 0.36, 0));
    g.add(part(GEO.sph, skin, 0.09, 0.09, 0.09, -0.13, 0.46, 0.28, false), part(GEO.sph, skin, 0.09, 0.09, 0.09, 0.13, 0.46, 0.28, false));
  } else {
    g.add(part(GEO.body, mat, 1, 1, 1, 0, 0.35, 0), part(GEO.head, skin, 1, 1, 1, 0, 0.8, 0));
    switch (c.cls) {
      case 'Warrior': g.add(part(GEO.box, metal, 0.06, 0.7, 0.06, 0.34, 0.65, 0.12), part(GEO.box, metal, 0.2, 0.05, 0.07, 0.34, 0.33, 0.12)); break;
      case 'Guardian': { const s = part(GEO.cyl, metal, 0.26, 0.05, 0.26, -0.34, 0.45, 0.14); s.rotation.x = Math.PI / 2; g.add(s); break; }
      case 'Archer': { const b = part(GEO.bow, new THREE.MeshStandardMaterial({ color: 0x8a5a2b }), 0.38, 0.38, 0.38, 0.34, 0.5, 0.1); b.rotation.z = -Math.PI / 2; g.add(b, part(GEO.cyl, metal, 0.01, 0.76, 0.01, 0.34, 0.5, 0.1, false)); break; }
      case 'Mage': g.add(part(GEO.cyl, new THREE.MeshStandardMaterial({ color: 0x6b4a2a }), 0.03, 1.1, 0.03, 0.36, 0.55, 0.1),
        part(GEO.sph, new THREE.MeshBasicMaterial({ color: 0x9ad0ff }), 0.1, 0.1, 0.1, 0.36, 1.12, 0.1, false),
        part(GEO.cone, new THREE.MeshStandardMaterial({ color: col }), 0.24, 0.42, 0.24, 0, 1.1, 0)); break;
      case 'Assassin': g.add(part(GEO.cone, new THREE.MeshStandardMaterial({ color: 0x222633 }), 0.23, 0.32, 0.23, 0, 1.0, 0),
        part(GEO.box, metal, 0.04, 0.3, 0.04, 0.32, 0.45, 0.14)); break;
    }
  }
  const ic = spriteOf(emojiTex(c.emoji), 0.62, 0.62, 1.52); ic.renderOrder = 5; g.add(ic);
  if (star > 1) { const st = spriteOf(textTex('★'.repeat(star), star === 3 ? '#ff9f43' : '#ffd24a', 44), 0.9, 0.22, 1.98); st.renderOrder = 6; g.add(st); }
  if (withBars) {
    o.bg = bar(0x000000, 1.22, 7); o.bg.scale.set(0.84, 0.13, 1); o.bg.position.x = -0.42;
    o.hp = bar(team === 1 ? 0xe5484d : 0x46d369, 1.22, 8); o.mn = bar(0x4da3ff, 1.14, 8); o.mn.scale.y = 0.05;
    o.stun = spriteOf(emojiTex('💫'), 0.4, 0.4, 1.0); o.stun.visible = false; o.stun.renderOrder = 9;
    g.add(o.bg, o.hp, o.mn, o.stun);
  }
  const sc = 1 + (star - 1) * 0.16; g.scale.setScalar(sc); o.sc = sc;
  g.traverse((m) => { if (m.isMesh && m.material && m.material.emissive) m.userData.fl = true; });
  g.userData.o = o;
  return o;
}
function disposeUnit(o) {
  scene.remove(o.g);
  o.g.traverse((m) => { if (m.material && (m.isSprite || (m.isMesh && m.material.isMeshStandardMaterial))) m.material.dispose(); });
}
function setFlash(o, v) { for (const m of o.mats) { m.emissive.setHex(v ? 0xffffff : 0x000000); m.emissiveIntensity = v ? 0.7 : 0; } }

// ----- 좌표/입력 -----
const slotWorld = (kind, i) => (kind === 'board' ? [(i % COLS) + 0.5, Math.floor(i / COLS) + 0.5] : [i - 0.5, 9.1]);
function slotAtW(p) {
  if (!p) return null;
  if (p.x >= 0 && p.x < COLS && p.z >= 0 && p.z < ROWS) return { kind: 'board', i: Math.floor(p.z) * COLS + Math.floor(p.x) };
  if (p.x >= -1 && p.x < 8 && p.z >= 8.6 && p.z < 9.6) return { kind: 'bench', i: Math.floor(p.x + 1) };
  return null;
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), gplane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function setRay(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
}
function worldAt(e) { setRay(e); const v = new THREE.Vector3(); return ray.ray.intersectPlane(gplane, v) ? v : null; }
function pickUnit(e) { // 유닛 모델 우선, 없으면 바닥 칸
  setRay(e);
  const hits = ray.intersectObjects([...planM.values()].map((o) => o.g), true);
  for (const h of hits) { let n = h.object; while (n && !(n.userData && n.userData.uid)) n = n.parent; if (n) return n.userData.uid; }
  const p = worldAt(e), s = slotAtW(p), u = s && getSlot(s); return u ? u.id : null;
}
function findSlotById(id) { const e = viewUnits().find((x) => x.u.id === id); return e ? { kind: e.kind, i: e.i, u: e.u } : null; }

// ----- 동기화 -----
const planM = new Map(), fightM = new Map(), fxM = new Map();
function clearMap(m) { for (const o of m.values()) disposeUnit(o); m.clear(); }
function syncPlan(t, benchOnly) { // 전투 중에는 벤치 유닛만 표시 (보드 유닛은 전투 모델이 대신함)
  const want = new Map(); viewUnits().forEach((e) => { if (!benchOnly || e.kind === 'bench') want.set(e.u.id, e); });
  for (const [id, o] of planM) if (!want.has(id) || o.star !== want.get(id).u.star) { disposeUnit(o); planM.delete(id); }
  for (const [id, e] of want) {
    let o = planM.get(id);
    if (!o) { o = buildUnit(CH[e.u.c], e.u.star, 0, false); o.g.userData.uid = id; o.g.rotation.y = Math.PI; scene.add(o.g); planM.set(id, o); }
    let x, z, y = 0;
    if (G.drag && G.drag.u.id === id && G.mw) { x = G.mw.x; z = G.mw.z; y = 0.6; }
    else { [x, z] = slotWorld(e.kind, e.i); y = Math.sin(t * 2 + id) * 0.02; }
    o.g.position.set(x, y, z);
  }
}
function syncFight(dt, t) {
  const FS = vFighters();
  for (const [f, o] of fightM) if (!FS.includes(f)) { disposeUnit(o); fightM.delete(f); }
  for (const f of FS) if (!fightM.has(f)) {
    const o = buildUnit(f.c, f.star, f.team, true); o.lastCd = f.cd; o.anim = 0; o.rot = f.team === 0 ? Math.PI : 0; o.px = f.x; o.py = f.y; o.ph = Math.random() * 6;
    o.g.rotation.y = o.rot; scene.add(o.g); fightM.set(f, o);
  }
  for (const [f, o] of fightM) {
    const g = o.g;
    if (!f.alive) { const k = Math.max(0, f.dieT / 0.5); g.scale.setScalar(Math.max(0.001, o.sc * k)); g.position.y = -0.2 * (1 - k); if (f.dieT <= 0) g.visible = false; continue; }
    if (f.cd > o.lastCd + 0.05) o.anim = 0.2; o.lastCd = f.cd;
    const mv = Math.hypot(f.x - o.px, f.y - o.py); o.px = f.x; o.py = f.y;
    if (f.tgt && f.tgt.alive) { let want = Math.atan2(f.tgt.x - f.x, f.tgt.y - f.y), d = want - o.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rot += d * Math.min(1, dt * 14); }
    g.rotation.y = o.rot;
    let lunge = 0; if (o.anim > 0) { o.anim -= dt; lunge = Math.sin((1 - o.anim / 0.2) * Math.PI) * (f.range > 1 ? 0.06 : 0.28); }
    const fx = Math.sin(o.rot), fz = Math.cos(o.rot);
    g.position.set(f.x + fx * lunge, (mv > 0.0005 ? Math.abs(Math.sin(t * 12 + o.ph)) * 0.09 : 0), f.y + fz * lunge);
    setFlash(o, f.flash > 0);
    o.hp.scale.x = Math.max(0.001, 0.8 * f.hp / f.maxhp); o.hp.material.color.setHex(f.shield > 0 ? 0xcfd8ff : f.team === 1 ? 0xe5484d : 0x46d369);
    o.mn.scale.x = Math.max(0.001, 0.8 * Math.min(1, f.mana / f.maxMana));
    o.stun.visible = f.stun > 0; if (f.stun > 0) o.stun.position.x = Math.sin(t * 8) * 0.15;
  }
}
function syncFx() {
  const FXS = vFx(), live = new Set(FXS);
  for (const [e, o] of fxM) if (!live.has(e)) { scene.remove(o); if (o.material) o.material.dispose(); fxM.delete(e); }
  for (const e of FXS) {
    let o = fxM.get(e), p = e.t / e.dur;
    if (!o) {
      if (e.k === 'num' || e.k === 'text') { o = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(e.text, e.col, e.k === 'text' ? 40 : 34), transparent: true, depthTest: false })); o.scale.set(e.k === 'text' ? 1.5 : 1.1, e.k === 'text' ? 0.38 : 0.28, 1); o.renderOrder = 20; }
      else if (e.k === 'proj') o = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: new THREE.Color(e.col), transparent: true }));
      else { o = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: new THREE.Color(e.col), transparent: true, side: THREE.DoubleSide, depthWrite: false })); o.rotation.x = -Math.PI / 2; }
      scene.add(o); fxM.set(e, o);
    }
    if (e.k === 'num' || e.k === 'text') { o.position.set(e.x, 1.7 + p * 0.9, e.y); o.material.opacity = 1 - p * p; }
    else if (e.k === 'proj') { const q = Math.min(1, p * 1.4); o.position.set(e.x + (e.x2 - e.x) * q, 0.8, e.y + (e.y2 - e.y) * q); o.scale.setScalar(0.09); o.material.opacity = 1 - p * 0.4; }
    else { o.position.set(e.x, 0.1, e.y); o.scale.setScalar(e.r * (0.4 + 0.6 * p)); o.material.opacity = 0.75 * (1 - p); }
  }
}
// ----- 배치 추천 -----
const ROW_NAME = { 4: '맨 앞줄', 5: '앞쪽 중간줄', 6: '뒤쪽 중간줄', 7: '맨 뒷줄' };
const ROLE_TIP = {
  Guardian: '수호자는 적의 공격을 대신 맞아주는 <b>전열 중앙</b>이 가장 좋습니다. 뒤의 아군이 안전하게 딜을 넣을 시간을 벌어줍니다.',
  Warrior: '전사는 <b>전열 양 측면</b>이 좋습니다. 수호자 옆에서 적을 협공하고, 중앙에 몰린 광역 스킬을 덜 맞습니다.',
  Archer: '궁수는 사거리가 길고 체력이 낮아 <b>맨 뒷줄</b>에서 전열 뒤에 숨어 딜을 넣는 것이 좋습니다.',
  Mage: '마법사는 체력이 낮고 스킬이 핵심이라 <b>맨 뒷줄</b>에서 보호받으며 마나를 채우는 것이 좋습니다.',
  Healer: '치유 유닛은 <b>맨 뒷줄 중앙</b>에서 아군을 안전하게 지원해야 오래 살아 남습니다.',
  Assassin: '암살자는 전투 시작 때 적 후열로 돌진하므로 시작 위치 영향이 적습니다. <b>측면 구석</b>에 두면 초반 광역 피해를 피합니다.'
};
function recommend(slot) {
  const u = getSlot(slot); if (!u) return null;
  const c = CH[u.c]; if (!c.cls) return null;
  const role = c.ab === 'heal' ? 'Healer' : c.cls;
  const pref = { Guardian: 0, Warrior: 0, Assassin: 2, Archer: 3, Mage: 3, Healer: 3 }[role];
  const colCost = (cc) => {
    const d = Math.abs(cc - 3);
    switch (role) {
      case 'Guardian': return d; case 'Warrior': return Math.abs(d - 2) * 0.8; case 'Assassin': return 3 - d;
      case 'Archer': return Math.abs(d - 1.5) * 0.7; case 'Mage': return Math.abs(d - 1) * 0.7; default: return d * 0.6;
    }
  };
  const list = [];
  for (let r = 4; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) list.push({ idx: r * COLS + cc, score: -Math.abs(r - 4 - pref) * 10 - colCost(cc) });
  list.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const onBoard = slot.kind === 'board';
  const top3 = list.slice(0, 3).map((e) => e.idx);
  if (onBoard && top3.includes(slot.i)) return { id: u.id, tiles: [], good: true, labels: [], text: ROLE_TIP[role] + '<br><span style="color:#5fe08a">✅ 현재 위치가 이미 적절합니다.</span>' };
  const cand = list.filter((e) => !(onBoard && e.idx === slot.i));
  const empties = cand.filter((e) => !G.board[e.idx]).slice(0, 3);
  const picks = empties.length >= 3 ? empties : empties.concat(cand.filter((e) => G.board[e.idx]).slice(0, 3 - empties.length));
  const tiles = picks.map((e) => e.idx);
  const labels = tiles.map((i, n) => `${n + 1}순위: ${ROW_NAME[Math.floor(i / COLS)]} ${(i % COLS) + 1}번째 칸${G.board[i] ? ' (교체)' : ''}`);
  let text = ROLE_TIP[role];
  if (!onBoard && boardCount() >= G.level) text += `<br><span style="color:#ffb347">⚠ 보드가 가득 찼습니다 (${boardCount()}/${G.level}). 기존 유닛과 교체하거나 레벨을 올리세요.</span>`;
  return { id: u.id, tiles, good: false, labels, text };
}
function showRec(u, rec) {
  showInfo(u.c, u.star); if (!rec) return;
  $('info').innerHTML += `<div style="margin-top:8px;padding:8px;border:1px solid #2fbf7a;border-radius:6px;background:#10281d">
    <b style="color:#5fe08a">📍 추천 배치</b><div style="font-size:12px;margin-top:3px">${rec.text}</div>` +
    (rec.labels.length ? `<div style="font-size:12px;margin-top:5px;color:#bfeccf">${rec.labels.join('<br>')}</div><div class="sub" style="margin-top:4px">초록색으로 깜빡이는 칸에 놓으세요</div>` : '') + '</div>';
}
function selectUnit(slot) { const u = getSlot(slot); if (!u) return; G.rec = recommend(slot); showRec(u, G.rec); }
const recMarks = new Map();
function syncRec(t) {
  const rec = G.phase === 'plan' ? G.rec : null;
  if (rec && !findSlotById(rec.id)) G.rec = null;
  // 보드가 바뀌면 추천을 다시 계산
  const sig = G.board.map((u) => (u ? u.id : 0)).join() + '|' + G.bench.map((u) => (u ? u.id : 0)).join();
  if (G.rec && sig !== G._recSig) { const s = findSlotById(G.rec.id); if (s && !G.drag) { G.rec = recommend({ kind: s.kind, i: s.i }); showRec(s.u, G.rec); } }
  G._recSig = sig;
  const want = G.phase === 'plan' && G.rec ? G.rec.tiles : [];
  for (const [i, o] of recMarks) if (!want.includes(i)) { scene.remove(o); o.material.dispose(); recMarks.delete(i); }
  want.forEach((i, n) => {
    let o = recMarks.get(i);
    if (!o) { o = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('추천 ' + (n + 1), '#7dffb0', 44), transparent: true, depthTest: false })); o.scale.set(1.1, 0.28, 1); o.renderOrder = 30; scene.add(o); recMarks.set(i, o); }
    const [x, z] = slotWorld('board', i); o.position.set(x, 0.75 + Math.sin(t * 4 + n) * 0.1, z);
  });
}
function updateTiles(t) {
  const dragging = G.phase === 'plan' && G.drag, hs = dragging ? slotAtW(G.mw) : null;
  const rec = G.phase === 'plan' ? G.rec : null, sel = rec && findSlotById(rec.id), pulse = 0.5 + 0.5 * Math.sin(t * 5);
  const tint = (m, k) => {
    m.material.emissive.setHex(k === 4 ? 0x2a55b8 : k === 3 ? 0x1fd17a : k === 2 ? 0x886600 : k === 1 ? 0x113311 : 0x000000);
    m.material.emissiveIntensity = k === 3 ? 0.45 + 0.55 * pulse : 1;
  };
  boardTiles.forEach((m, i) => {
    let k = hs && hs.kind === 'board' && hs.i === i ? 2 : dragging && i >= COLS * 4 ? 1 : 0;
    if (rec && rec.tiles.includes(i) && k !== 2) k = 3;
    if (sel && sel.kind === 'board' && sel.i === i && !dragging) k = 4;
    tint(m, k);
  });
  benchTiles.forEach((m, i) => tint(m, hs && hs.kind === 'bench' && hs.i === i ? 2 : sel && sel.kind === 'bench' && sel.i === i && !dragging ? 4 : dragging ? 1 : 0));
}
let lastView = 0;
function render3d(dt, t) {
  if (lastView !== G.view) { lastView = G.view; clearMap(planM); clearMap(fightM); for (const [, o] of fxM) { scene.remove(o); if (o.material) o.material.dispose(); } fxM.clear(); }
  if (G.phase === 'plan' || G.phase === 'over') { if (fightM.size) clearMap(fightM); syncPlan(t, false); }
  else { syncPlan(t, true); syncFight(dt, t); }
  syncFx(); syncRec(t); updateTiles(t);
  const b = $('banner');
  if (G.phase === 'result') { b.style.display = 'block'; b.textContent = G.banner; b.style.color = G.lastWin ? '#ffd24a' : '#ff6b6b'; }
  else b.style.display = 'none';
  renderer.render(scene, camera);
}

// ---------- 입력 ----------
const dom = renderer.domElement;
dom.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || G.phase !== 'plan' || G.view) return;
  const id = pickUnit(e); if (id == null) { G.rec = null; return; }
  const s = findSlotById(id); if (!s) return;
  G.drag = { u: s.u, from: { kind: s.kind, i: s.i }, sx: e.clientX, sy: e.clientY }; G.mw = worldAt(e); dom.style.cursor = 'grabbing';
  $('sell').classList.add('show'); $('sell').textContent = `여기에 놓아서 판매 (+${sellValue(s.u)}💰)`;
});
dom.addEventListener('contextmenu', (e) => {
  e.preventDefault(); if (G.phase !== 'plan' || G.view) return;
  const id = pickUnit(e), s = id != null && findSlotById(id); if (s) sellUnit({ kind: s.kind, i: s.i });
});
window.addEventListener('mousemove', (e) => {
  if (e.target === dom || G.drag) G.mw = worldAt(e);
  if (!G.drag && G.phase !== 'over' && e.target === dom) {
    const id = pickUnit(e);
    if (id != null) { if (G.hover !== id) { G.hover = id; const s = findSlotById(id); if (s) { if (G.rec && G.rec.id === id) showRec(s.u, G.rec); else showInfo(s.u.c, s.u.star); } } }
    else G.hover = null;
  }
});
window.addEventListener('mouseup', (e) => {
  if (!G.drag) return;
  const d = G.drag; G.drag = null; dom.style.cursor = 'grab'; $('sell').classList.remove('show');
  const tgt = e.target;
  if (tgt === dom) {
    const s = slotAtW(worldAt(e)), moved = Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6;
    if (!moved || (s && s.kind === d.from.kind && s.i === d.from.i)) selectUnit(d.from); // 클릭 = 추천 배치 표시
    else { G.rec = null; if (s) moveUnit(d.from, s); }
  } else if (tgt && tgt.closest && (tgt.closest('#shop') || tgt.closest('#sell'))) { G.rec = null; sellUnit(d.from); }
  else G.rec = null;
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'tab') { e.preventDefault(); cycleView(); return; }
  if (k === 'escape' && G.view) { setView(0); return; }
  if (G.view && k === 'o') return;
  if (k === 'd') reroll(); else if (k === 'f') buyXp(); else if (k === 'o') optimizeBoard(); else if (k === ' ') { e.preventDefault(); startCombat(); }
});
$('btnReroll').onclick = reroll; $('btnXp').onclick = buyXp; $('btnGo').onclick = startCombat; $('btnAuto').onclick = autoFill; $('btnOpt').onclick = optimizeBoard; $('btnMoney').onclick = showMeTheMoney;
$('viewTag').onclick = () => setView(0);
$('btnLock').onclick = () => { G.locked = !G.locked; refresh(); };
const SPEEDS = [1, 2, 3, 5, 10]; // 배속 단계 (최대 10배속)
$('btnSpeed').onclick = () => { G.speed = SPEEDS[(SPEEDS.indexOf(G.speed) + 1) % SPEEDS.length]; $('btnSpeed').textContent = '속도 x' + G.speed; };
$('btnRestart').onclick = () => { $('overlay').classList.remove('show'); resetGame(); refresh(); };

// ---------- 메인 루프 ----------
let last = performance.now(), clock = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; clock += dt;
  if (G.phase === 'plan') {
    if (!G.modal) G.timer -= dt; // 팝업을 보는 동안은 타이머 정지
    if (G.timer <= 0) startCombat();
    $('timerTxt').textContent = '⏱ ' + Math.max(0, Math.ceil(G.timer));
  } else if (G.phase === 'combat') {
    let rem = dt * G.speed;
    while (rem > 0 && G.phase === 'combat') { const s = Math.min(0.02, rem); stepCombat(s); rem -= s; }
    $('timerTxt').textContent = '⚔️ ' + Math.floor(G.ctime) + 's';
  } else if (G.phase === 'result') {
    ageFx(dt); stepSims(dt * G.speed); G.resultT -= dt; if (G.resultT <= 0) afterResult();
    $('timerTxt').textContent = '';
  }
  render3d(dt, clock);
  requestAnimationFrame(loop);
}
function onFit(s) { renderer.setPixelRatio(Math.min(3, (window.devicePixelRatio || 1) * s)); renderer.setSize(GLW, GLH); }
resetGame(); refresh(); initNick();
fitApp(); window.addEventListener('resize', fitApp);
requestAnimationFrame(loop);
//__EXPORT__
