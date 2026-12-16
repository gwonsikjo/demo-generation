const fs=require('fs');
const html=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');
let js=html.match(/<script>([\s\S]*)<\/script>/)[1].replace('//__EXPORT__','return {G,CH,startCombat,stepCombat,afterResult,resetGame,buyShop,optimizeBoard,buyXp,reroll};');
const mock=()=>new Proxy(function(){},{get:(t,k)=>{if(k==='style')return {};if(k==='classList')return {add(){},remove(){},toggle(){}};if(k==='getBoundingClientRect')return()=>({left:0,top:0});if(k==='querySelectorAll')return()=>[];if(k===Symbol.toPrimitive)return()=>0;return mock();},set:()=>true,apply:()=>mock()});
const api=new Function('document','window','performance','requestAnimationFrame','setTimeout','clearTimeout',js)({getElementById:()=>mock(),createElement:()=>mock(),querySelectorAll:()=>[]},{addEventListener(){},innerWidth:1280,innerHeight:800},{now:()=>0},()=>{},setTimeout,clearTimeout);
const {G,CH}=api; const N=+process.argv[2]||40;
// 일반적인 운영: 1~3R 올인 구매 -> 4R부터 50골드 이자 -> 7R부터 레벨업/굴리기 -> 체력 낮으면 올인
function play(strategy){
  api.resetGame(); let r=0;
  while(!G.over&&r<70){
    const rd=G.round, low=G.hp<45;
    const reserve = rd<=3||low?0: rd<strategy.rollAt?50:10;
    for(let i=0;i<5;i++){ const c=G.shop[i]; if(c!=null && G.gold-CH[c].cost>=reserve) api.buyShop(i); }
    const target=Math.min(9,3+Math.floor((rd-1)/strategy.lvDiv));
    while(G.level<target && G.gold-4>=(G.level<target-1?0:reserve)) api.buyXp();
    let k=0; while(G.gold-2>=reserve && k++<12){ api.reroll(); for(let i=0;i<5;i++){ const c=G.shop[i]; if(c!=null && G.gold-CH[c].cost>=reserve) api.buyShop(i);} }
    api.optimizeBoard();
    api.startCombat(); let s=0; while(G.phase==='combat'&&s<5000){api.stepCombat(0.02);s++} api.afterResult(); r++;
  }
  return G.place;
}
for(const st of [{name:'표준(7R굴림, 2.6)',rollAt:7,lvDiv:2.6},{name:'빠른운영(5R굴림, 2.2)',rollAt:5,lvDiv:2.2},{name:'느긋(10R굴림, 3)',rollAt:10,lvDiv:3}]){
  const pl=[];for(let g=0;g<N;g++)pl.push(play(st));
  console.log(st.name.padEnd(18),'평균',(pl.reduce((a,b)=>a+b,0)/N).toFixed(2),'분포',[1,2,3,4,5,6,7,8].map(p=>p+':'+pl.filter(x=>x===p).length).join(' '));
}
