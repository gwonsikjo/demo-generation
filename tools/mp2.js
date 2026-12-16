const fs=require('fs');
const html=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');
let js=html.match(/<script>([\s\S]*)<\/script>/)[1].replace('//__EXPORT__','return {G,CH,startCombat,stepCombat,afterResult,resetGame,buyShop,optimizeBoard};');
const mock=()=>new Proxy(function(){},{get:(t,k)=>{if(k==='style')return {};if(k==='classList')return {add(){},remove(){},toggle(){}};if(k==='getBoundingClientRect')return()=>({left:0,top:0});if(k==='querySelectorAll')return()=>[];if(k===Symbol.toPrimitive)return()=>0;return mock();},set:()=>true,apply:()=>mock()});
const api=new Function('document','window','performance','requestAnimationFrame','setTimeout','clearTimeout',js)({getElementById:()=>mock(),createElement:()=>mock(),querySelectorAll:()=>[]},{addEventListener(){},innerWidth:1280,innerHeight:800},{now:()=>0},()=>{},setTimeout,clearTimeout);
const {G,CH}=api; api.resetGame();
const dump=()=>console.log(`R${G.round}`, G.ai.map(p=>`${p.name}${p.alive?'':'†'} Lv${p.level} 💰${p.gold} hp${Math.round(p.hp)} 보드${p.board.filter(Boolean).length}+벤치${p.bench.filter(Boolean).length} ★2:${[...p.board,...p.bench].filter(u=>u&&u.star>=2).length}`).join(' | '));
dump();
for(let r=0;r<22&&!G.over;r++){
  for(let k=0;k<6;k++)for(let i=0;i<5;i++)api.buyShop(i);
  api.startCombat(); let s=0; while(G.phase==='combat'&&s<5000){api.stepCombat(0.02);s++} api.afterResult();
  if([2,6,12,18].includes(r)) dump();
}
console.log('내 상태: 레벨',G.level,'hp',G.hp,'place',G.place);
// 매칭 로그 확인
console.log(G.logs.slice(-12).join('\n'));
