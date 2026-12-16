const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname,'..','index.html'), 'utf8');
const three = fs.readFileSync(__dirname + '/three.min.js', 'utf8');
const r3d = fs.readFileSync(__dirname + '/r3d.js', 'utf8');

const headEnd = src.indexOf('<script>');
let head = src.slice(0, headEnd);
head = head.replace('<title>택틱스 아레나 - 오토배틀러</title>', '<title>택틱스 아레나 3D - 오토배틀러</title>');
head = head.replace('<canvas id="cv" width="560" height="540"></canvas>', '<div id="gl"></div>');
head = head.replace('</style>', `#app{width:1330px}
#left{height:560px;width:200px}
#right{width:300px}
#info{height:380px}
#log{height:172px}
#gl{width:780px;height:560px;border:1px solid #2a3350;border-radius:8px;overflow:hidden;background:#0c1018}
#gl canvas{display:block;cursor:grab;border:0;border-radius:0}
#banner{top:230px}
</style>`);
head = head.replace('드래그로 배치/교체, 상점 영역에 놓으면 판매', '드래그로 배치/교체 (3D 유닛을 직접 잡으세요), 상점 영역에 놓으면 판매');

const lb = src.indexOf('// ============================== LOGIC BEGIN');
const le = src.indexOf('// ============================== LOGIC END ==============================');
const logic = src.slice(lb, le) + '// ============================== LOGIC END ==============================\n';
const ub = src.indexOf('// ============================== UI ==============================');
const ue = src.indexOf('// ---------- 그리기 ----------');
let ui = src.slice(ub, ue).replace("const cv = $('cv'), ctx = cv.getContext('2d');\n", '');

const out = head + '<script>' + three + '</script>\n<script>\n\'use strict\';\n' + logic + ui + r3d + '</script>\n</body>\n</html>\n';
fs.writeFileSync(require('path').join(__dirname,'..','index3d.html'), out);
console.log('written', out.length);
// --- 안내 문구 추가 ---
{
  const p = require('path').join(__dirname,'..','index3d.html');
  let s = fs.readFileSync(p, 'utf8');
  s = s.replace('· 우클릭: 유닛 판매<br>', '· <b style="color:#5fe08a">유닛 클릭: 추천 배치 위치 표시</b><br>· 우클릭: 유닛 판매<br>');
  fs.writeFileSync(p, s);
}
