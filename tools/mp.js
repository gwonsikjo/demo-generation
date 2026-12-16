const fs=require('fs');
const html=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');
let js=html.match(/<script>([\s\S]*)<\/script>/)[1].replace('//__EXPORT__','return {G,CH,startCombat,stepCombat,afterResult,newUnit,resetGame,buyShop,optimizeBoard,buyXp,reroll,unitPower,mergeAll};');
const mock=()=>new Proxy(function(){},{get:(t,k)=>{if(k==='style')return {};if(k==='classList')return {add(){},remove(){},toggle(){}};if(k==='getBoundingClientRect')return()=>({left:0,top:0});if(k==='querySelectorAll')return()=>[];if(k===Symbol.toPrimitive)return()=>0;return mock();},set:()=>true,apply:()=>mock()});
const api=new Function('document','window','performance','requestAnimationFrame','setTimeout','clearTimeout',js)({getElementById:()=>mock(),createElement:()=>mock(),querySelectorAll:()=>[]},{addEventListener(){},innerWidth:1280,innerHeight:800},{now:()=>0},()=>{},setTimeout,clearTimeout);
const {G,CH}=api;
const N=+process.argv[2]||20, mode=process.argv[3]||'dumb';
let errs=0, places=[], rounds=[], maxMs=0, tot=0;
for(let g=0;g<N;g++){
  api.resetGame(); let r=0;
  while(!G.over && r<60){
    const t0=Date.now();
    if(mode==='smart'){ // 레벨업+이자 챙기는 봇
      for(let i=0;i<5;i++) api.buyShop(i);
      while(G.level<Math.min(9,3+Math.floor((G.round-1)/2.6)) && G.gold>=4) api.buyXp();
      let k=0; while(G.gold>=(G.round<6?30:12) && k++<8){ api.reroll(); for(let i=0;i<5;i++) api.buyShop(i); }
      api.optimizeBoard();
    } else { for(let k=0;k<6;k++){ for(let i=0;i<5;i++) api.buyShop(i); } }
    api.startCombat();
    let s=0; while(G.phase==='combat'&&s<5000){api.stepCombat(0.02);s++}
    if(G.phase==='combat'){console.log('STUCK');errs++;break}
    api.afterResult(); r++;
    const ms=Date.now()-t0; tot+=ms; if(ms>maxMs)maxMs=ms;
    for(const p of G.ai){ if(Number.isNaN(p.hp)||p.bench.length!==9||p.board.length!==56){console.log('bad AI state',p.name);errs++} }
  }
  places.push(G.place); rounds.push(G.round);
  // 순위 중복 체크
  const ranks=G.ai.filter(p=>!p.alive).map(p=>p.rank).concat(G.hp<=0?[G.place]:[]);
  if(new Set(ranks).size!==ranks.length){console.log('duplicate ranks',ranks);errs++}
}
console.log('mode',mode,'games',N,'errors',errs);
console.log('내 순위 분포:',[1,2,3,4,5,6,7,8].map(p=>p+'위:'+places.filter(x=>x===p).length).join(' '));
console.log('평균 순위',(places.reduce((a,b)=>a+b,0)/N).toFixed(2),' 평균 종료 라운드',(rounds.reduce((a,b)=>a+b,0)/N).toFixed(1),' 라운드당 최대 처리시간 ms',maxMs,' 평균',(tot/rounds.reduce((a,b)=>a+b,0)).toFixed(0));
