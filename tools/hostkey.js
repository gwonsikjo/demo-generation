// 방장(호스트) 서명 키 생성. 공개키는 index.html 의 HOST_PUB 에 넣고, 개인키는 방장만 보관한다 (저장소에 절대 커밋 금지).
// 실행: node tools/hostkey.js [개인키를 저장할 파일 경로]
const { webcrypto: c } = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const kp = await c.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const priv = await c.subtle.exportKey('jwk', kp.privateKey), pub = await c.subtle.exportKey('jwk', kp.publicKey);
  const file = process.argv[2] || path.join(os.homedir(), '.tactics-arena-host.json');
  fs.writeFileSync(file, JSON.stringify(priv), { mode: 0o600 });
  console.log('개인키 저장:', file); console.log('HOST_PUB =', JSON.stringify({ kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }));
})();
