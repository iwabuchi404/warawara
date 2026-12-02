const cv=document.getElementById('c');let ctx=cv.getContext('2d');
function withCtx(c2,fn){const o=ctx;ctx=c2;try{fn();}finally{ctx=o;}}
const F='"Hiragino Maru Gothic ProN","Zen Maru Gothic","M PLUS Rounded 1c","Yu Gothic UI","Meiryo",sans-serif';
const INK='#4a3a36';
const PALETTE=['#ffffff','#ffd6de','#d4f2e4','#fff1b8','#e3dcff','#d6ecff'];
const TAU=Math.PI*2;
const rand=(a,b)=>a+Math.random()*(b-a);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const hyp=Math.hypot;
const normAng=a=>((a+Math.PI)%TAU+TAU)%TAU-Math.PI;

let W=0,H=0,DPR=1,T=0,sx=0,sy=0,docW=0,docH=0;
const mouse={x:0,y:0,inside:false,lastMove:-10,vx:0,vy:0,touch:false};
const off={x:0,y:0};
let snacks=[],parts=[],creatures=[];
let mode='pull',modeT=0,talkT=1,pulling=false;
let uid=0;
let held=null,pending=null,coins=0,snackCD=0;
const SNACK_CD=10,SPLIT_AT=3,MAX_CREATURES=60;
const box={x:0,y:0,w:120,h:96,open:0,chew:0,pay:0,blink:2,blinkT:0,bob:0};
let carry=null,toys=[],items=[]; // items: 床に落ちているアクセサリー
const SHOP=[
  {cat:'おやつ',items:[
    {id:'cookie',type:'snack',name:'クッキー',price:20},
    {id:'berry',type:'snack',name:'いちご',price:40},
    {id:'cake',type:'snack',name:'ケーキ',price:80}]},
  {cat:'アクセサリー',items:[
    {id:'bud',type:'acc',fit:'sprout',name:'つぼみ',price:30},
    {id:'flower',type:'acc',fit:'sprout',name:'はな',price:50},
    {id:'bear',type:'acc',fit:'round',name:'くまみみ',price:30},
    {id:'cat',type:'acc',fit:'round',name:'ねこみみ',price:30},
    {id:'rabbit',type:'acc',fit:'round',name:'うさぎみみ',price:40}]},
  {cat:'おもちゃ',items:[
    {id:'cushion',type:'toy',name:'クッション',price:60,cap:2},
    {id:'wheel',type:'toy',name:'まわしぐるま',price:80,cap:1},
    {id:'swing',type:'toy',name:'ブランコ',price:100,cap:1}]}
];
const SNACK_VALUE={basic:1,cookie:2,berry:1,cake:1};

const snackBtn=document.getElementById('snackBtn');
const snackB={x:0,y:0,w:0,h:0};
function syncSnackRect(){const r=snackBtn.getBoundingClientRect();snackB.x=r.left;snackB.y=r.top;snackB.w=r.width;snackB.h=r.height;}
function layout(){
  DPR=Math.min(2,window.devicePixelRatio||1);
  W=innerWidth;H=innerHeight;
  cv.width=W*DPR;cv.height=H*DPR;
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const narrow=W<700;
  box.w=narrow?92:116;box.h=narrow?76:94;
  box.x=narrow?12:24;box.y=H-box.h-(narrow?14:22);
  syncSnackRect();
  renderStatic();
}
addEventListener('resize',layout);
addEventListener('scroll',()=>{mouse.lastMove=T;},{passive:true});
function syncScroll(){
  const nx=scrollX,ny=scrollY,dx=nx-sx,dy=ny-sy;
  if(Math.abs(dx)+Math.abs(dy)>2)for(const c of creatures)if(c.state==='grab'){ // スクロールすると手がはなれて、その場に残る
    release(c);c.vz=90;if(Math.random()<0.4)c.bubble={text:'あっ',t:0.7};
  }
  sx=nx;sy=ny;docW=document.documentElement.clientWidth;docH=document.documentElement.scrollHeight;
}

function cur(){return {x:clamp(mouse.x+off.x,2,W-2),y:clamp(mouse.y+off.y,2,H-2)};}
function inRect(p,b,m){return p.x>=b.x-m&&p.x<=b.x+b.w+m&&p.y>=b.y-m&&p.y<=b.y+b.h+m;}

/* ---------- input ---------- */
let lastPX=null,lastPY=null,lastPT=0;
function setPointer(e,jump){
  const now=performance.now()/1000;
  mouse.touch=e.pointerType!=='mouse';
  if(!jump&&lastPX!==null){
    const dx=e.clientX-lastPX,dy=e.clientY-lastPY;
    const dt=Math.max(0.008,now-lastPT);
    const d=hyp(dx,dy);
    mouse.vx=mouse.vx*0.5+dx/dt*0.5;
    mouse.vy=mouse.vy*0.5+dy/dt*0.5;
    const k=Math.exp(-d*0.006); // 動かすほど引っ張られたずれが減る
    off.x*=k;off.y*=k;
    if(d>0.5)mouse.lastMove=T;
  }else{mouse.vx=0;mouse.vy=0;}
  lastPX=e.clientX;lastPY=e.clientY;lastPT=now;
  mouse.x=e.clientX;mouse.y=e.clientY;mouse.inside=true;
}
function hitCreature(p){
  p={x:p.x+sx,y:p.y+sy};
  let best=null,bd=1e9;
  for(const c of creatures){
    if(c.state==='eaten')continue;
    const d=hyp(c.x-p.x,bodyY(c)-p.y);
    if(d<c.r*1.5&&d<bd){bd=d;best=c;}
  }
  return best;
}
let downTarget=null,lastType='mouse';
addEventListener('pointermove',e=>setPointer(e,false));
addEventListener('pointerdown',e=>{
  lastType=e.pointerType;
  const wasTouch=e.pointerType!=='mouse';
  if(wasTouch){off.x=0;off.y=0;}
  setPointer(e,wasTouch);
  mouse.lastMove=T;
  const p=wasTouch?{x:e.clientX,y:e.clientY}:cur();
  if(e.pointerType==='mouse'&&e.button!==0)return;
  const vt=document.elementFromPoint(p.x,p.y);
  const target=vt&&(vt===docEl?docEl:vt.closest('a,button,summary'));
  if(carry&&!(target&&target.id==='carryCancel')){if(!wasTouch)e.preventDefault();carryClick(p);return;}
  const c=hitCreature(p);
  if(c){pending={c,t:T,x:e.clientX,y:e.clientY};if(!wasTouch)e.preventDefault();return;}
  if(!wasTouch){e.preventDefault();downTarget=target;}
});
function pointerUp(){
  if(pending){poke(pending.c);pending=null;}
  if(held)releaseHeld();
  if(downTarget){const t=downTarget;downTarget=null;if(lastType==='mouse')t.click();}
}
addEventListener('pointerup',pointerUp);
addEventListener('pointercancel',()=>{pending=null;if(held)releaseHeld();downTarget=null;});
document.documentElement.addEventListener('mouseleave',()=>{mouse.inside=false;pointerUp();});
// 本物のカーソル位置で起きるクリックは止め、偽カーソル位置のクリックだけ通す
addEventListener('click',e=>{if(e.isTrusted&&lastType==='mouse'&&e.detail!==0){e.preventDefault();e.stopPropagation();}},true);
addEventListener('touchstart',e=>{
  const t=e.touches[0],p={x:t.clientX,y:t.clientY};
  if(carry&&!e.target.closest('#carryCancel')){e.preventDefault();return;}
  if(hitCreature(p))e.preventDefault();
},{passive:false});
addEventListener('touchmove',e=>{if(held||pending)e.preventDefault();},{passive:false});
snackBtn.addEventListener('click',()=>pressSnack(false));
document.getElementById('carryCancel').addEventListener('click',()=>{if(carry){coins+=carry.it.price;carry=null;}});

function poke(c){
  if(c.state==='held'||c.state==='eaten')return;
  if(c.z===0)c.vz=200;c.sqv=-6;c.happyT=1;
  addP('heart',c.x,bodyY(c)-c.r,{vy:-40,max:1});
}
function pickUp(c){
  if(c.item){c.item.taken=null;c.item=null;}
  if(c.toy){c.toy.users=c.toy.users.filter(u=>u!==c);c.toy=null;}
  held=c;c.state='held';c.snack&&(c.snack.taken=null);c.snack=null;c.eatPhase='go';
  c.swv=0;c.bubble={text:Math.random()<0.5?'わわっ':'!?',t:0.8};
  for(const o of creatures)if(o.state==='grab'||o.state==='approach')release(o);
}
function overBox(c){const bx=box.x+sx,by=box.y+sy;return c.x>bx-14&&c.x<bx+box.w+14&&bodyY(c)>by-60&&bodyY(c)<by+box.h;}
function releaseHeld(){
  const c=held;held=null;
  if(overBox(c)){c.state='eaten';c.t=0;c.ex0=c.x;c.ey0=c.y;box.open=1;return;}
  if(hyp(mouse.vx,mouse.vy)>1200){fling(c);return;}
  c.state='drop';c.vx=mouse.vx*0.3;c.vy=mouse.vy*0.3;c.vz=0;
}
function pressSnack(byCreature){
  if(snackCD>0){snackBtn.classList.remove('shake');void snackBtn.offsetWidth;snackBtn.classList.add('shake');return;}
  snackBtn.classList.remove('pop');void snackBtn.offsetWidth;snackBtn.classList.add('pop');
  snackCD=SNACK_CD;
  if(byCreature){
    const g=creatures.filter(c=>c.state==='grab');
    if(g.length)g[(Math.random()*g.length)|0].bubble={text:'えいっ',t:0.9};
  }
  spawnSnacks(snackB);
  mode='cooldown';modeT=4;
  for(const c of creatures){
    if(c.state==='grab'||c.state==='approach'){c.state='eat';c.eatPhase='go';c.snack=null;c.vz=150;c.sqv=-5;}
  }
}
function split(c){
  if(!newsFlags.split){newsFlags.split=true;setTimeout(()=>addNews('お知らせ','店内で、はじめてわらわらが分かれました。'),600);}
  c.food=0;c.r=c.r0;
  const n=makeCreature(c.x+8,c.y);
  n.col=(o=>o[(Math.random()*o.length)|0])(PALETTE.filter(x=>x!==c.col));n.ear=Math.random()<0.1?(c.ear==='round'?'sprout':'round'):c.ear;n.acc=null; // 10%で親と違う頭の子
  n.r0=n.r=c.r0*rand(0.92,1.04);n.fullT=c.fullT;
  c.x-=8;c.vx=-90;n.vx=90;c.vz=n.vz=210;c.sqv=-7;n.sqv=-7;
  n.bubble={text:'ぽんっ',t:0.9};
  for(let i=0;i<5;i++)addP('spark',c.x,bodyY(c),{vx:rand(-90,90),vy:rand(-120,-30),max:0.6});
  creatures.push(n);
}
function spawnSnacks(b){
  const n=clamp(creatures.length-1,3,11); // 匹数より1個少なく
  for(let i=0;i<n;i++){
    snacks.push({kind:'basic',x:b.x+sx+b.w*0.2,y:b.y+sy+b.h/2,z:10,vx:rand(-260,-30),vy:rand(-160,20),vz:rand(200,320),size:1,taken:null});
  }
}
/* ---------- shop ---------- */
function owned(it){return it.type==='toy'&&(toys.some(t=>t.kind===it.id)||(carry&&carry.it===it));}
function canBuy(it){return coins>=it.price&&!owned(it);}
function buy(it,from){
  if(!canBuy(it))return;
  coins-=it.price;
  if(it.type==='snack'){
    const r=from.getBoundingClientRect(),n=it.id==='cake'?clamp(creatures.length,1,40):it.id==='cookie'?3+(Math.random()<0.5?1:0):2+(Math.random()<0.5?1:0); // クッキー3〜4個、いちご2〜3個
    for(let i=0;i<n;i++)snacks.push({kind:it.id,x:clamp(r.left+r.width/2,20,W-20)+sx,y:clamp(r.top+r.height/2,30,H-20)+sy,z:10,vx:rand(-170,170),vy:rand(-60,150),vz:rand(200,320),size:1,taken:null});
    for(const c of creatures)if(c.state==='grab'||c.state==='approach'){c.state='eat';c.eatPhase='go';c.snack=null;}
  }else if(it.type==='acc'){ // アクセサリーは床に落ちて、合う子が拾って付ける
    const r=from.getBoundingClientRect();
    items.push({id:it.id,fit:it.fit,x:clamp(r.left+r.width/2,20,W-20)+sx,y:clamp(r.top+r.height/2,30,H-20)+sy,z:10,vx:rand(-120,120),vy:rand(-40,140),vz:rand(220,320),taken:null,t:rand(0,6)});
  }else carry={it};
}
function carryClick(p){
  const it=carry.it,cp=p;p={x:p.x+sx,y:p.y+sy};
  if(it.type==='acc'){
    let best=null,bd=1e9;
    for(const c of creatures){const d=hyp(c.x-p.x,bodyY(c)-p.y);if(d<c.r*1.8&&d<bd){bd=d;best=c;}}
    if(!best)return;
    if(best.ear!==it.fit){best.bubble={text:'？',t:0.8};best.sqv=-4;return;}
    best.acc=it.id;best.happyT=1.4;best.vz=180;best.sqv=-6;best.bubble={text:'♪',t:0.9};
    addP('heart',best.x,bodyY(best)-best.r,{vy:-45,max:1.1});
    carry=null;
  }else if(it.type==='toy'){
    if(inRect(cp,{x:snackB.x-30,y:snackB.y-70,w:snackB.w+60,h:snackB.h+110},0)||inRect(cp,box,10))return;
    toys.push({kind:it.id,cap:it.cap,x:clamp(p.x,44,docW-44),y:clamp(p.y,90,docH-24),users:[],ang:0,a:0,av:0});
    addNews('店内',`${it.name}を店内に置きました。`);
    for(let i=0;i<4;i++)addP('spark',p.x,p.y-20,{vx:rand(-80,80),vy:rand(-100,-30),max:0.6});
    carry=null;
  }
}
function goToy(c){
  const free=toys.filter(t=>t.users.length<t.cap);if(!free.length)return;
  const t=free[(Math.random()*free.length)|0];t.users.push(c);c.toy=t;c.state='toygo';
}
function offView(c){return c.y<sy-30||c.y>sy+H+30;} // 画面外の子は急いで移動する
function findItem(c){ // まだ付けていない子を優先しない代わりに、同じ物は拾わない
  let best=null,bd=1e9;
  for(const it of items){if(it.taken||it.fit!==c.ear||c.acc===it.id)continue;const d=hyp(it.x-c.x,it.y-c.y);if(d<bd){bd=d;best=it;}}
  return best;
}
function snackOK(c,s){return !s.taken&&(s.kind!=='basic'||!(c.fullT>0));} // 買ったおやつは別腹
function toySpot(t,c){
  const i=Math.max(0,t.users.indexOf(c));
  if(t.kind==='cushion')return {x:t.x+(i?11:-11),y:t.y-2};
  return {x:t.x,y:t.y-4};
}

/* ---------- creatures ---------- */
function makeCreature(x,y){
  // 個性：気づく速さ（すばやい／ふつう／のんびり）、足の速さ、ドジさ、食べる速さ
  const roll=Math.random();
  const notice=roll<0.35?rand(0.15,0.5):roll<0.8?rand(0.6,1.4):rand(1.8,3.5);
  const r=rand(9,16.5);
  return {id:uid++,x,y,z:0,vx:0,vy:0,vz:0,r,r0:r,
    col:PALETTE[(Math.random()*PALETTE.length)|0],ear:Math.random()<0.5?'round':'sprout',
    speed:rand(55,150),notice,clumsy:Math.random()<0.25?0.12:0.015,biteInt:rand(0.3,0.75),
    state:'wander',t:rand(0,2),tx:x,ty:y,phase:rand(0,6),
    rot:0,spin:0,tilt:0,face:1,lookX:0,lookY:0,sq:0,sqv:0,hop:0,
    blink:rand(1,4),blinkT:0,happyT:0,bubble:null,snack:null,chaseT:0,lie:0,seed:Math.random(),
    noticeHint:false,eatPhase:'go',bites:0,biteN:0,biteT:0,biteAnim:0,eatT:0,after:null,landed:false,
    food:0,scale:1,swv:0,dead:false};
}
for(let i=0;i<5;i++)creatures.push(makeCreature(rand(60,innerWidth*0.55),rand(innerHeight*0.5,innerHeight-60)));

function bodyY(c){return c.y-c.z-c.hop-c.r*(0.9-0.35*Math.abs(Math.sin(c.rot)));}

function walkTo(c,tx,ty,spd,dt){
  const dx=tx-c.x,dy=ty-c.y,d=hyp(dx,dy);
  let dvx=0,dvy=0;
  if(d>2){const s=Math.min(spd,d*4);dvx=dx/d*s;dvy=dy/d*s;}
  const k=Math.min(1,dt*8);
  c.vx+=(dvx-c.vx)*k;c.vy+=(dvy-c.vy)*k;
  c.x+=c.vx*dt;c.y+=c.vy*dt;
  return d;
}
function fling(c){
  c.state='tumble';
  c.vx=mouse.vx*0.45+rand(-90,90);c.vy=mouse.vy*0.45+rand(-90,90);
  const s=hyp(c.vx,c.vy);if(s>700){c.vx*=700/s;c.vy*=700/s;}
  c.vz=rand(180,320);c.spin=(Math.random()<0.5?-1:1)*rand(7,15);
  c.bubble={text:Math.random()<0.5?'わっ':'きゃー',t:0.8};
}
function release(c){c.state='wander';c.t=rand(0.5,1.5);c.tx=c.x;c.ty=c.y;c.vz=110;}

function updCreature(c,dt,cp,idle,gi,gn,tgt){
  c.blink-=dt;if(c.blink<0){c.blinkT=0.13;c.blink=rand(2,5);}
  if(c.blinkT>0)c.blinkT-=dt;
  if(c.happyT>0)c.happyT-=dt;
  if(c.fullT>0)c.fullT-=dt;
  if(c.bubble){c.bubble.t-=dt;if(c.bubble.t<=0)c.bubble=null;}
  const canPull=(mode==='pull'||mode==='reached')&&mouse.inside&&!held&&!carry&&docEl.hidden;
  let lx=null,ly=null,tiltT=clamp(c.vx*0.002,-0.18,0.18);
  switch(c.state){
    case 'held':{ // つままれてぶら下がる
      const tx=cp.x,ty=cp.y+c.r*1.8+28;
      const k=Math.min(1,dt*25);c.x+=(tx-c.x)*k;c.y+=(ty-c.y)*k;
      c.z=28;c.vz=0;c.vx=0;c.vy=0;
      c.swv+=(-c.rot*70-c.swv*5-mouse.vx*0.01)*dt;c.rot=clamp(c.rot+c.swv*dt,-0.7,0.7);
      c.phase+=dt*16;tiltT=0;
      const near=hyp(c.x-(box.x+sx+box.w/2),bodyY(c)-(box.y+sy))<150;
      if(near&&!c.scared){c.scared=true;c.bubble={text:Math.random()<0.5?'やだ…':'ひっ',t:0.9};}
      if(!near)c.scared=false;
      break;}
    case 'drop':{
      const f=Math.exp(-dt*3);c.vx*=f;c.vy*=f;c.x+=c.vx*dt;c.y+=c.vy*dt;
      c.rot+=(0-c.rot)*Math.min(1,dt*10);tiltT=0;
      if(c.z<=0&&c.vz===0){c.state='wander';c.t=rand(0.6,1.5);c.tx=c.x;c.ty=c.y;}
      break;}
    case 'eaten':{ // 箱の口へ吸い込まれる
      c.t+=dt;const p=Math.min(1,c.t/0.28);
      const mx=box.x+sx+box.w/2,my=box.y+sy+box.h*0.3+c.r*0.9;
      c.x=c.ex0+(mx-c.ex0)*p;c.y=c.ey0+(my-c.ey0)*p;c.z=0;c.vz=0;c.scale=1-p;c.rot+=dt*6;
      if(p>=1){
        c.dead=true;box.chew=0.9;box.open=0;box.pay+=10+c.food*5;
        for(const o of creatures){
          if(o!==c&&!o.dead&&hyp(o.x-mx,o.y-my)<220&&Math.random()<0.5)o.bubble={text:Math.random()<0.5?'ひっ':'…',t:0.9};
        }
      }
      tiltT=0;
      break;}
    case 'wander':{
      c.t-=dt;
      if(c.t<=0){
        if(Math.random()<0.35){c.tx=c.x;c.ty=c.y;}
        else{c.tx=clamp(c.x+rand(-160,160),20,docW-20);c.ty=clamp(c.y+rand(-120,120),30,docH-20);}
        c.t=rand(1.5,4);
      }
      walkTo(c,c.tx,c.ty,c.speed*(c.fullT>0?0.2:0.4),dt);
      const idleDur=T-mouse.lastMove;
      if(idleDur<0.1)c.noticeHint=false;
      if(snacks.some(s=>snackOK(c,s))){c.state='eat';c.eatPhase='go';c.snack=null;}
      else if(Math.random()<dt*1.5&&findItem(c)){c.item=findItem(c);c.item.taken=c;c.state='fetch';}
      else if(c.fullT>0){/* 満腹のあいだはカーソルを追わない */
        if(toys.length&&Math.random()<dt*0.25)goToy(c);
      }
      else if(canPull&&mode==='pull'&&idleDur>c.notice){
        c.state='approach';c.chaseT=0;c.bubble={text:'!',t:0.7};c.vz=140;c.sqv=-5;
      }else if(canPull&&mode==='pull'&&c.notice>1.5&&idleDur>c.notice-0.8&&!c.noticeHint){
        c.noticeHint=true;c.bubble={text:'…?',t:0.7}; // のんびり屋は少し遅れて気づく
      }else if(toys.length&&Math.random()<dt*0.05)goToy(c);
      break;}
    case 'fetch':{ // 落ちているアクセサリーを拾いに行く
      const it=c.item;if(!it||!items.includes(it)||it.taken!==c){c.item=null;c.state='wander';c.t=0;break;}
      const d=walkTo(c,it.x,it.y+2,c.speed*0.9*(offView(c)?4:1),dt);lx=it.x;ly=it.y;
      if(d<c.r+4&&it.z<=0){
        items.splice(items.indexOf(it),1);c.item=null;
        c.acc=it.id;c.happyT=1.4;c.vz=190;c.sqv=-6;c.bubble={text:'♪',t:0.9};
        if(!newsFlags.acc[it.id]){newsFlags.acc[it.id]=1;addNews('店内',`${ITEMS[it.id].name}の似合う子があらわれました。`);}
        for(let i=0;i<5;i++)addP('spark',c.x,bodyY(c)-c.r,{vx:rand(-80,80),vy:rand(-110,-30),max:0.6});
        c.state='wander';c.t=rand(0.6,1.4);c.tx=c.x;c.ty=c.y;
      }
      break;}
    case 'toygo':{
      const t=c.toy;if(!t){c.state='wander';break;}
      const sp=toySpot(t,c),d=walkTo(c,sp.x,sp.y,c.speed*0.8,dt);lx=t.x;ly=t.y-20;
      if(d<5){c.state='play';c.t=rand(6,12);c.zT=0.5;c.face=Math.random()<0.5?-1:1;c.vz=0;}
      break;}
    case 'play':{
      const t=c.toy;tiltT=0;c.vz=0;
      if(t.kind==='wheel'){ // 回し車：その場で走る
        c.x=t.x;c.y=t.y-4;c.z=0;c.vx=c.face*60;c.vy=0;c.phase+=dt*14;t.ang+=dt*6*c.face;
      }else if(t.kind==='cushion'){ // クッション：座って寝る
        const sp=toySpot(t,c);c.x=sp.x;c.y=sp.y;c.z=4;c.vx=c.vy=0;
        c.sq=0.05*Math.sin(T*2.5+c.seed*5);c.sqv=0;
        c.zT-=dt;if(c.zT<=0){addP('text',c.x+c.r*0.8,bodyY(c)-c.r,{text:'z',vx:12,vy:-22,max:1.4,small:true});c.zT=1.1;}
      }else{ // ブランコ：座って揺れる
        const L=48,sx=t.x+Math.sin(t.a)*L,sy=t.y-72+Math.cos(t.a)*L;
        c.x=sx;c.y=t.y;c.z=t.y-sy+c.r*0.15;c.vx=c.vy=0;c.rot=t.a*0.6;
      }
      c.t-=dt;
      if(c.t<=0){ // 遊び終わるとおなかがすく
        t.users=t.users.filter(u=>u!==c);c.toy=null;c.rot=0;c.z=Math.max(0,c.z);
        c.state='drop';c.vx=rand(-60,60);c.vy=rand(10,40);c.happyT=1.2;c.fullT=0;
        if(Math.random()<0.5)c.bubble={text:'たのしかった',t:1};
      }
      break;}
    case 'approach':{
      if(!canPull){release(c);break;}
      const off=c.y<sy-30||c.y>sy+H+30; // 画面外にいる子は急いで来る
      const d=walkTo(c,cp.x,cp.y+c.r,c.speed*(off?4:1),dt);
      lx=cp.x;ly=cp.y;
      if(!idle&&d>220&&!off){c.chaseT+=dt;if(c.chaseT>1.4){release(c);c.bubble={text:'…',t:0.9};}}
      else c.chaseT=0;
      if(d<c.r+18){c.state='grab';c.vz=90;break;}
      // 走っている途中でたまに転ぶ（ドジな子ほど転びやすい）
      if(hyp(c.vx,c.vy)>c.speed*0.6&&Math.random()<c.clumsy*dt){
        c.state='trip';c.vz=100;c.t=rand(0.9,1.4);c.lie=c.face*1.5;c.vx*=1.15;c.vy*=1.15;c.landed=false;
      }
      break;}
    case 'trip':{
      const f=Math.exp(-dt*(c.z>0?1:6));c.vx*=f;c.vy*=f;
      c.x+=c.vx*dt;c.y+=c.vy*dt;
      c.rot+=(c.lie-c.rot)*Math.min(1,dt*14);tiltT=0;
      if(c.z<=0&&c.vz===0){
        if(!c.landed){
          c.landed=true;c.sqv+=5;
          for(let i=0;i<3;i++)addP('dust',c.x+rand(-6,6),c.y,{vx:rand(-30,30),vy:rand(-10,5),max:0.5});
          if(Math.random()<0.5)c.bubble={text:'うぅ',t:0.8};
        }
        c.t-=dt;
        if(c.t<=0){c.state='getup';c.t=0.4;c.vz=170;c.sqv=-6;c.after='approach';}
      }
      break;}
    case 'grab':{
      if(!canPull){release(c);break;}
      const ring=Math.floor(gi/7),inRing=gi%7,nIn=Math.min(7,gn-ring*7);
      const base=Math.atan2(tgt.y-cp.y,tgt.x-cp.x);
      const ang=base+(inRing-(nIn-1)/2)*0.45;
      const rad=c.r+16+ring*16;
      const ax=cp.x+Math.cos(ang)*rad,ay=cp.y+Math.sin(ang)*rad+c.r*0.9;
      const dx=ax-c.x,dy=ay-c.y;
      c.vx+=(dx*150-c.vx*15)*dt;c.vy+=(dy*150-c.vy*15)*dt;
      c.x+=c.vx*dt;c.y+=c.vy*dt;
      if(hyp(dx,dy)>60||hyp(mouse.vx,mouse.vy)>1500){fling(c);break;}
      lx=tgt.x;ly=tgt.y;
      if(pulling)tiltT=Math.cos(base)*0.35;
      if(mode==='reached'&&c.z===0&&Math.random()<dt*2.5){c.vz=rand(120,190);c.sqv=-5;}
      break;}
    case 'tumble':{
      c.vx*=Math.exp(-dt*2.2);c.vy*=Math.exp(-dt*2.2);
      c.x+=c.vx*dt;c.y+=c.vy*dt;
      if(c.x<12||c.x>docW-12)c.vx*=-0.5;
      if(c.y<24||c.y>docH-8)c.vy*=-0.5;
      c.rot+=c.spin*dt;c.spin*=Math.exp(-dt*(c.z>0?0.5:4));
      tiltT=0;
      if(c.z<=0&&c.vz===0&&hyp(c.vx,c.vy)<25&&Math.abs(c.spin)<1.5){
        c.state='dazed';c.t=rand(1.3,2.3);c.rot=normAng(c.rot);c.lie=c.rot>=0?1.45:-1.45;
      }
      break;}
    case 'dazed':{
      c.t-=dt;c.rot+=(c.lie-c.rot)*Math.min(1,dt*10);c.vx*=0.9;c.vy*=0.9;tiltT=0;
      if(c.t<=0){c.state='getup';c.t=0.4;c.vz=170;c.sqv=-6;}
      break;}
    case 'getup':{
      c.t-=dt;c.rot+=(0-c.rot)*Math.min(1,dt*12);tiltT=0;
      if(c.t<=0){
        c.rot=0;
        if(c.after==='approach'&&mode==='pull'&&mouse.inside){c.state='approach';c.chaseT=0;}
        else{c.state='wander';c.t=rand(0.3,1);c.tx=c.x;c.ty=c.y;}
        c.after=null;
      }
      break;}
    case 'eat':{
      if(c.eatPhase==='hold'){ // 両手で持って、かじる
        c.vx*=0.8;c.vy*=0.8;
        const s=c.snack;
        c.biteT-=dt;
        if(c.biteT<=0){
          c.biteN++;c.biteAnim=0.18;c.sqv+=4;
          if(s)s.size=1-c.biteN/(c.bites+1)*0.5;
          for(let i=0;i<3;i++)addP('crumb',c.x+rand(-4,4),bodyY(c)+c.r*0.4,{vx:rand(-45,45),vy:rand(-70,-20),g:420,max:0.55});
          c.biteT=c.biteInt*rand(0.8,1.3);
          if(c.biteN>=c.bites){
            if(s){const i=snacks.indexOf(s);if(i>=0)snacks.splice(i,1);}
            c.snack=null;c.eatPhase='chew';c.eatT=c.biteInt*rand(2,3.2);
          }
        }
        break;
      }
      if(c.eatPhase==='chew'){ // ほっぺをふくらませて、もぐもぐ
        c.vx*=0.8;c.vy*=0.8;c.eatT-=dt;
        if(c.eatT<=0){
          c.eatPhase='go';c.happyT=1.4;c.vz=170;c.sqv=-7;c.fullT=rand(8,14);
          addP('heart',c.x,bodyY(c)-c.r,{vy:-45,max:1.1});
          c.state='wander';c.t=rand(0.8,1.8);c.tx=c.x;c.ty=c.y;
          c.food+=SNACK_VALUE[c.snackKind]||1;
          if((c.snackKind==='berry'||c.food>=SPLIT_AT)&&creatures.length<MAX_CREATURES)split(c); // 一定量食べると分裂
          else{
            c.r=c.r0*(1+0.1*Math.min(c.food,SPLIT_AT)); // 食べるほど少しふくらむ
            if(Math.random()<0.5)c.bubble={text:Math.random()<0.5?'ぷは':'おいし',t:0.9};
          }
        }
        break;
      }
      if(!c.snack||!snacks.includes(c.snack)||c.snack.taken){
        let best=null,bd=1e9;
        for(const s of snacks){if(!snackOK(c,s))continue;const d=hyp(s.x-c.x,s.y-c.y);if(d<bd){bd=d;best=s;}}
        if(!best){c.state='wander';c.t=0;break;}
        c.snack=best;
      }
      const s=c.snack;
      const d=walkTo(c,s.x,s.y+2,c.speed*1.1*(offView(c)?4:1),dt);
      lx=s.x;ly=s.y;
      if(d<c.r+4&&s.z<=0){
        s.taken=c;c.snackKind=s.kind;c.eatPhase='hold';c.bites=3+((Math.random()*2)|0);c.biteN=0;c.biteT=0.4;
        c.vz=120;c.sqv=-5;c.bubble={text:'♪',t:0.6};
      }
      break;}
  }
  // 空中の物理
  if(c.state!=='held'&&c.state!=='eaten'&&c.state!=='play'&&(c.z>0||c.vz!==0)){
    c.vz-=900*dt;c.z+=c.vz*dt;
    if(c.z<=0){
      c.z=0;
      if(c.state==='tumble'&&c.vz<-120){
        c.vz=-c.vz*0.38;c.sqv+=6;
        for(let i=0;i<3;i++)addP('dust',c.x+rand(-6,6),c.y,{vx:rand(-30,30),vy:rand(-10,5),max:0.5});
      }else{if(c.vz<-120)c.sqv+=5;c.vz=0;}
    }
  }
  // 歩きの上下動と伸び縮み
  const sp=hyp(c.vx,c.vy);
  const ground=!['tumble','dazed','getup','trip','held','drop','eaten','play'].includes(c.state)||(c.state==='play'&&c.toy&&c.toy.kind==='wheel');
  c.biteAnim=Math.max(0,c.biteAnim-dt);
  const effort=c.state==='grab'&&pulling;
  c.phase+=sp*dt*0.09+(effort?dt*14:0);
  c.hop=ground?Math.abs(Math.sin(c.phase))*Math.min(3.5,sp*0.04+(effort?2:0)):0;
  c.sqv+=(-c.sq*320-c.sqv*14)*dt;c.sq+=c.sqv*dt;c.sq=clamp(c.sq,-0.35,0.4);
  c.tilt+=(tiltT-c.tilt)*Math.min(1,dt*8);
  if(Math.abs(c.vx)>8)c.face=Math.sign(c.vx);
  let tlx=0,tly=0;
  if(lx!==null){const dx=lx-c.x,dy=ly-bodyY(c),d=hyp(dx,dy)||1;tlx=dx/d;tly=dy/d;}
  else if(sp>10){tlx=c.vx/sp;tly=c.vy/sp*0.5;}
  c.lookX+=(tlx-c.lookX)*Math.min(1,dt*8);c.lookY+=(tly-c.lookY)*Math.min(1,dt*8);
  if(!['tumble','held','eaten'].includes(c.state)){c.x=clamp(c.x,12,docW-12);c.y=clamp(c.y,24,docH-8);}
}

const NOSEP=new Set(['tumble','held','eaten','drop','play']);
function separate(){
  for(let i=0;i<creatures.length;i++){
    const a=creatures[i];if(NOSEP.has(a.state))continue;
    for(let j=i+1;j<creatures.length;j++){
      const b=creatures[j];if(NOSEP.has(b.state))continue;
      const dx=b.x-a.x,dy=(b.y-a.y)*1.6,d=hyp(dx,dy)||0.01,m=(a.r+b.r)*0.95;
      if(d<m){
        const k=(m-d)/d*(a.state==='grab'||b.state==='grab'?0.15:0.5);
        a.x-=dx*k*0.5;a.y-=dy*k*0.3;b.x+=dx*k*0.5;b.y+=dy*k*0.3;
      }
    }
  }
}

/* ---------- particles ---------- */
function addP(type,x,y,o){parts.push(Object.assign({type,x,y,vx:0,vy:0,life:0,max:1},o||{}));}

/* ---------- update ---------- */
function update(dt){
  if(T-mouse.lastMove>0.06){const k=Math.exp(-dt*20);mouse.vx*=k;mouse.vy*=k;}
  if(pending&&(T-pending.t>0.18||hyp(mouse.x-pending.x,mouse.y-pending.y)>6)){
    if(creatures.includes(pending.c)&&pending.c.state!=='eaten')pickUp(pending.c);
    pending=null;
  }
  if(snackCD>0)snackCD=Math.max(0,snackCD-dt);
  const idle=mouse.inside&&T-mouse.lastMove>0.7;
  syncSnackRect();syncScroll();
  const tb=snackB;
  const tgt={x:tb.x+tb.w/2,y:tb.y+tb.h/2};
  let cp=cur();
  const grabbers=creatures.filter(c=>c.state==='grab').sort((a,b)=>a.id-b.id);
  pulling=mode==='pull'&&grabbers.length>0&&T-mouse.lastMove>0.12;
  if(pulling){
    const dx=tgt.x-cp.x,dy=tgt.y-cp.y,d=hyp(dx,dy);
    if(d>3){
      const eff=0.55+0.45*Math.max(0,Math.sin(T*8)); // うんしょ、うんしょのリズム
      const sp=Math.min(22*grabbers.length,120)*eff;
      off.x+=dx/d*Math.min(d,sp*dt);off.y+=dy/d*Math.min(d,sp*dt);
    }
    cp=cur();off.x=cp.x-mouse.x;off.y=cp.y-mouse.y;
    talkT-=dt;
    if(talkT<=0){
      const g=grabbers[(Math.random()*grabbers.length)|0];
      g.bubble={text:Math.random()<0.5?'うんしょ':'よいしょ',t:0.7};talkT=rand(0.9,1.6);
    }
    if(inRect(cp,tb,-8)){
      mode='reached';modeT=1.6;
      grabbers.slice(0,3).forEach(g=>g.bubble={text:'♪',t:1});
    }
  }
  if(mode==='reached'){
    modeT-=dt;
    if(!inRect(cur(),tb,6)||grabbers.length===0)mode='pull';
    else if(modeT<=0){
      if(snackCD>0){ // まだ食べられない：ボタンの上で催促して待つ
        talkT-=dt;
        if(talkT<=0&&grabbers.length){grabbers[(Math.random()*grabbers.length)|0].bubble={text:Math.random()<0.5?'まだ？':'おなかすいた',t:0.9};talkT=rand(1.2,2);}
      }else pressSnack(true);
    }
  }else if(mode==='cooldown'){
    modeT-=dt;
    if(modeT<=0&&!snacks.some(s=>s.kind==='basic'))mode='pull';
  }
  const gIndex=new Map(grabbers.map((g,i)=>[g,i]));
  const cpW={x:cp.x+sx,y:cp.y+sy},tgtW={x:tgt.x+sx,y:tgt.y+sy};
  for(const c of creatures)updCreature(c,dt,cpW,idle,gIndex.get(c)||0,grabbers.length,tgtW);
  separate();
  for(const it of items){
    it.t+=dt;
    if(it.z>0||it.vz!==0){
      it.vz-=900*dt;it.z+=it.vz*dt;it.x+=it.vx*dt;it.y+=it.vy*dt;
      if(it.z<=0){it.z=0;if(it.vz<-100){it.vz=-it.vz*0.3;it.vx*=0.6;it.vy*=0.6;}else it.vz=0;}
    }else{it.vx*=0.85;it.vy*=0.85;it.x+=it.vx*dt;it.y+=it.vy*dt;}
    it.x=clamp(it.x,12,docW-12);it.y=clamp(it.y,24,docH-10);
  }
  for(const s of snacks){
    if(s.taken)continue;
    if(s.z>0||s.vz!==0){
      s.vz-=900*dt;s.z+=s.vz*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;
      if(s.z<=0){s.z=0;if(s.vz<-100){s.vz=-s.vz*0.3;s.vx*=0.6;s.vy*=0.6;}else{s.vz=0;}}
    }else{s.vx*=0.85;s.vy*=0.85;s.x+=s.vx*dt;s.y+=s.vy*dt;}
    s.x=clamp(s.x,12,docW-12);s.y=clamp(s.y,24,docH-10);
  }
  syncDom(cp);
  for(const t of toys){
    t.users=t.users.filter(u=>creatures.includes(u)&&u.toy===t);
    if(t.kind==='swing'){t.ph=(t.ph||0)+dt*2.4;t.amp=(t.amp||0)+(((t.users.length&&t.users[0].state==='play')?0.55:0)-(t.amp||0))*Math.min(1,dt*1.5);t.a=t.amp*Math.sin(t.ph);}
  }
  // 箱：つままれた子が近づくと口を開け、食べたらもぐもぐしてコインを出す
  const near=held&&hyp(held.x-(box.x+sx+box.w/2),bodyY(held)-(box.y+sy))<150;
  if(box.chew>0){
    box.chew-=dt;box.open=0;box.bob=Math.sin(box.chew*28)*0.06;
    if(box.chew<=0){
      box.bob=0;const v=box.pay;box.pay=0;coins+=v;
      newsFlags.sold++;
      if(newsFlags.sold===1)addNews('お知らせ','はこさんが、はじめてわらわらを買い取りました。');
      else if(newsFlags.sold%10===0)addNews('お知らせ',`はこさんの買い取りが${newsFlags.sold}匹になりました。`);
      const mx=box.x+sx+box.w/2,my=box.y+sy+box.h*0.3;
      for(let i=0;i<Math.min(6,2+v/10);i++)addP('coin',mx,my,{vx:rand(-80,80),vy:rand(-260,-160),g:700,max:0.9});
      addP('text',mx,my-20,{text:'+'+v,vy:-40,max:1.2});
    }
  }else box.open+=((near?1:0)-box.open)*Math.min(1,dt*10);
  box.blink-=dt;if(box.blink<0){box.blinkT=0.14;box.blink=rand(2,5);}
  if(box.blinkT>0)box.blinkT-=dt;
  if(creatures.some(c=>c.dead))creatures=creatures.filter(c=>!c.dead);
  for(const p of parts){p.life+=dt;if(p.g)p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;}
  parts=parts.filter(p=>p.life<p.max);
}

/* ---------- draw ---------- */
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function ell(x,y,rx,ry,rot){ctx.beginPath();ctx.ellipse(x,y,Math.max(0.1,rx),Math.max(0.1,ry),rot||0,0,TAU);}

function drawCoin(x,y,r){
  ell(x,y,r,r);ctx.fillStyle='#ffd34d';ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=1.4;ctx.stroke();
  ell(x,y,r*0.55,r*0.55);ctx.strokeStyle='rgba(74,58,54,0.4)';ctx.lineWidth=1;ctx.stroke();
}
function drawBox(cp){
  const {x,y,w,h}=box,o=box.open,chewing=box.chew>0;
  const top=y+h*0.32,lift=o*h*0.42;
  ell(x+w/2,y+h+2,w*0.55,8);ctx.fillStyle='rgba(74,58,54,0.15)';ctx.fill();
  ctx.save();ctx.translate(x+w/2,y+h);ctx.scale(1+box.bob,1-box.bob);ctx.translate(-(x+w/2),-(y+h));
  // 口の中
  if(o>0.03){
    rr(x+4,top-lift-2,w-8,lift+10,6);ctx.fillStyle='#5a3a2e';ctx.fill();
    ell(x+w/2,top+4,w*0.28,lift*0.25+2);ctx.fillStyle='#e8838f';ctx.fill();
  }
  // 体（箱の前面）
  rr(x,top,w,h-h*0.32,8);ctx.fillStyle='#d9b58b';ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.stroke();
  // 目
  const tgt=held||cp,ex=clamp(((tgt?tgt.x:x+w/2)-(x+w/2))/200,-1,1)*3,ey=y+h*0.52;
  ctx.strokeStyle=INK;ctx.fillStyle=INK;ctx.lineCap='round';ctx.lineWidth=2;
  for(const s of[-1,1]){
    const ex0=x+w/2+s*w*0.2+ex;
    ctx.beginPath();
    if(chewing){ctx.arc(ex0,ey+2,4,Math.PI*1.15,Math.PI*1.85);ctx.stroke();}
    else if(box.blinkT>0){ctx.moveTo(ex0-4,ey);ctx.lineTo(ex0+4,ey);ctx.stroke();}
    else{ctx.arc(ex0,ey,3.6+o*1.2,0,TAU);ctx.fill();ell(ex0-1.2,ey-1.3,1.2,1.2);ctx.fillStyle='#fff';ctx.fill();ctx.fillStyle=INK;}
  }
  ctx.fillStyle='rgba(255,130,145,0.4)';
  for(const s of[-1,1]){ell(x+w/2+s*w*0.33,ey+8,6,3.5);ctx.fill();}
  ctx.fillStyle='#8a6a4c';ctx.font=`bold 11px ${F}`;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText('買取',x+w/2,y+h*0.82);
  // ふた（上あご）と歯
  const ly=top-lift-h*0.17;
  if(o>0.1){
    ctx.fillStyle='#fff';ctx.strokeStyle=INK;ctx.lineWidth=1.2;
    for(let i=0;i<4;i++){const tx=x+12+i*(w-24)/3;ctx.beginPath();ctx.moveTo(tx-5,ly+h*0.17);ctx.lineTo(tx,ly+h*0.17+7*o);ctx.lineTo(tx+5,ly+h*0.17);ctx.closePath();ctx.fill();ctx.stroke();}
  }
  rr(x-4,ly,w+8,h*0.17,6);ctx.fillStyle='#e6c69f';ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,0.35)';ctx.fillRect(x+w/2-9,ly+2,18,h*0.17-4);
  ctx.restore();
  // 看板：店のサービスとして見せる
  const compact=w<100,sw=Math.max(w+8,compact?104:118),sh=compact?32:36,sx0=Math.max(6,x+w/2-sw/2),sy0=top-lift-h*0.17-(compact?38:44),scx=sx0+sw/2;
  ctx.strokeStyle='#a07a55';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+w/2,sy0+sh-2);ctx.lineTo(x+w/2,top-lift-h*0.17);ctx.stroke();
  rr(sx0,sy0,sw,sh,9);ctx.fillStyle='#fffaf3';ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=1.6;ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=INK;ctx.font=`bold ${compact?11:12}px ${F}`;
  ctx.fillText('わらわら買取',scx,sy0+(compact?11:12));
  ctx.font=`${compact?9.5:10.5}px ${F}`;ctx.fillStyle='#77675f';ctx.fillText('つまんで入れてね',scx,sy0+(compact?23:26));
}

function drawSnack(s){
  if(s.size<=0||s.taken)return;
  const r=(s.kind==='basic'?5:s.kind==='cake'?7:6.5)*s.size;
  ell(s.x,s.y,r*1.1,r*0.4);ctx.fillStyle='rgba(74,58,54,0.13)';ctx.fill();
  drawSnackShape(s.kind,s.x,s.y-s.z-r,r);
}
function drawSnackShape(kind,x,y,r){
  ctx.strokeStyle=INK;ctx.lineWidth=1.4;
  if(kind==='basic'){ // ボーロ
    ell(x,y,r,r);ctx.fillStyle='#f3dcab';ctx.fill();ctx.stroke();
    ell(x-r*0.3,y-r*0.3,r*0.25,r*0.2);ctx.fillStyle='rgba(255,255,255,0.7)';ctx.fill();
  }else if(kind==='cookie'){
    ell(x,y,r,r);ctx.fillStyle='#e3ad70';ctx.fill();ctx.stroke();
    ctx.fillStyle='#7a4a2a';
    [[-0.35,-0.2],[0.3,-0.3],[0.05,0.35]].forEach(([dx,dy])=>{ell(x+dx*r,y+dy*r,r*0.14,r*0.14);ctx.fill();});
  }else if(kind==='berry'){
    ctx.beginPath();ctx.moveTo(x,y+r*1.05);
    ctx.bezierCurveTo(x-r*1.3,y+r*0.1,x-r*0.9,y-r*0.95,x,y-r*0.7);
    ctx.bezierCurveTo(x+r*0.9,y-r*0.95,x+r*1.3,y+r*0.1,x,y+r*1.05);
    ctx.fillStyle='#ff5d72';ctx.fill();ctx.stroke();
    ctx.fillStyle='#ffe08a';[[-0.35,-0.1],[0.3,-0.15],[0,0.3],[-0.15,0.6],[0.2,0.5]].forEach(([dx,dy])=>{ell(x+dx*r,y+dy*r,r*0.07,r*0.1);ctx.fill();});
    ctx.beginPath();ctx.moveTo(x-r*0.5,y-r*0.78);ctx.lineTo(x,y-r*0.55);ctx.lineTo(x+r*0.5,y-r*0.78);ctx.lineTo(x,y-r*1.05);ctx.closePath();
    ctx.fillStyle='#7fcf6d';ctx.fill();ctx.stroke();
  }else{ // ケーキ（ひと切れ）
    ctx.beginPath();ctx.moveTo(x-r,y+r*0.7);ctx.lineTo(x+r,y+r*0.7);ctx.lineTo(x+r,y-r*0.2);ctx.lineTo(x-r,y-r*0.6);ctx.closePath();
    ctx.fillStyle='#fff3e4';ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(x-r,y+r*0.1);ctx.lineTo(x+r,y+r*0.25);ctx.strokeStyle='#ff9fb0';ctx.lineWidth=r*0.25;ctx.stroke();
    ctx.strokeStyle=INK;ctx.lineWidth=1.4;
    ell(x+r*0.1,y-r*0.65,r*0.3,r*0.28);ctx.fillStyle='#ff5d72';ctx.fill();ctx.stroke();
  }
}

function drawShadow(c){
  const h=c.z+c.hop,k=1-Math.min(0.5,h/80);
  ell(c.x,c.y,c.r*1.05*k,c.r*0.35*k);ctx.fillStyle='rgba(74,58,54,0.15)';ctx.fill();
}

function expression(c){
  if(c.forceEx)return c.forceEx;
  if(c.state==='held')return c.scared?'cry':'surprise';
  if(c.state==='play')return c.toy&&c.toy.kind==='cushion'?'sleep':'happy';
  if(c.state==='eaten')return 'cry';
  if(c.state==='trip')return c.z>0?'surprise':'cry';
  if(c.state==='getup')return c.after==='approach'?'cry':'dizzy';
  if(c.state==='dazed')return 'dizzy';
  if(c.state==='tumble')return 'surprise';
  if(c.state==='grab'){if(mode==='reached')return 'happy';if(pulling)return 'effort';}
  if(c.state==='eat'&&c.eatPhase==='hold')return 'hold';
  if(c.state==='eat'&&c.eatPhase==='chew')return 'chew';
  if(c.happyT>0)return 'happy';
  if(c.blinkT>0)return 'blink';
  if(c.fullT>0&&hyp(c.vx,c.vy)<8)return 'content';
  return 'normal';
}

function drawFace(c,ex,r){
  const ox=c.lookX*r*0.2,oy=c.lookY*r*0.12-r*0.06;
  ctx.strokeStyle=INK;ctx.fillStyle=INK;ctx.lineWidth=1.8;ctx.lineCap='round';ctx.lineJoin='round';
  for(const s of[-1,1]){
    const x=s*r*0.36+ox,y=oy,w=r*0.13;
    ctx.beginPath();
    if(ex==='blink'||ex==='sleep'){ctx.moveTo(x-w,y);ctx.lineTo(x+w,y);ctx.stroke();}
    else if(ex==='effort'||ex==='cry'){
      const d=-s;ctx.moveTo(x-d*w,y-w);ctx.lineTo(x+d*w,y);ctx.lineTo(x-d*w,y+w);ctx.stroke();
      if(ex==='cry'){ell(x,y+r*0.24,r*0.06,r*0.09);ctx.fillStyle='#a8d8ff';ctx.fill();ctx.fillStyle=INK;}
    }
    else if(ex==='happy'||ex==='hold'||ex==='chew'||ex==='content'){ctx.arc(x,y+r*0.08,w,Math.PI*1.15,Math.PI*1.85);ctx.stroke();}
    else if(ex==='dizzy'){
      ctx.lineWidth=1.3;
      for(let a=0;a<4*Math.PI;a+=0.35){const q=a/(4*Math.PI)*r*0.17,px=x+Math.cos(a+T*9*s)*q,py=y+Math.sin(a+T*9*s)*q;a===0?ctx.moveTo(px,py):ctx.lineTo(px,py);}
      ctx.stroke();ctx.lineWidth=1.8;
    }
    else if(ex==='surprise'){ctx.arc(x,y,r*0.15,0,TAU);ctx.stroke();ell(x,y,r*0.05,r*0.05);ctx.fill();}
    else{ctx.arc(x,y,r*0.14,0,TAU);ctx.fill();ell(x-r*0.05,y-r*0.05,r*0.05,r*0.05);ctx.fillStyle='#fff';ctx.fill();ctx.fillStyle=INK;}
  }
  ctx.fillStyle=ex==='chew'||ex==='hold'?'rgba(255,120,140,0.6)':'rgba(255,130,145,0.45)';
  const ck=ex==='chew'?1.35:1;
  for(const s of[-1,1]){ell(s*r*0.62+ox*0.5,r*0.2+oy*0.5,r*0.2*ck,r*0.12*ck);ctx.fill();}
  const mx=ox*0.6,my=r*0.24+oy*0.5;
  ctx.lineWidth=1.4;ctx.beginPath();
  if(ex==='hold'){/* 口はおやつの陰 */}
  else if(ex==='chew'){
    const b=Math.sin(T*22)*r*0.035,w2=r*0.055;
    ctx.arc(mx-w2,my+b,w2,0,Math.PI);ctx.moveTo(mx+w2*2,my+b);ctx.arc(mx+w2,my+b,w2,0,Math.PI);ctx.stroke();
  }
  else if(ex==='effort'||ex==='cry'){ctx.moveTo(mx-r*0.1,my+r*0.03);ctx.lineTo(mx,my-r*0.04);ctx.lineTo(mx+r*0.1,my+r*0.03);ctx.stroke();}
  else if(ex==='happy'){ctx.arc(mx,my-r*0.03,r*0.12,0,Math.PI);ctx.closePath();ctx.fillStyle='#b8524a';ctx.fill();ctx.stroke();}
  else if(ex==='surprise'||ex==='dizzy'){ctx.arc(mx,my,r*0.06,0,TAU);ctx.stroke();}
  else{ctx.arc(mx-r*0.07,my,r*0.07,0,Math.PI);ctx.moveTo(mx+r*0.14,my);ctx.arc(mx+r*0.07,my,r*0.07,0,Math.PI);ctx.stroke();}
  if(ex==='effort'&&Math.sin(T*3+c.seed*10)>0.2){
    const dx=r*0.95,dy=-r*0.55;
    ctx.beginPath();ctx.moveTo(dx,dy-r*0.25);ctx.quadraticCurveTo(dx+r*0.16,dy,dx,dy+r*0.08);ctx.quadraticCurveTo(dx-r*0.16,dy,dx,dy-r*0.25);
    ctx.fillStyle='#a8d8ff';ctx.fill();ctx.lineWidth=1;ctx.stroke();
  }
}

function drawCreature(c,cp){
  const r=c.r,cy=bodyY(c);
  if(c.state==='grab'){
    const dx=cp.x-c.x,dy=cp.y-cy,d=hyp(dx,dy)||1;
    const sx=c.x+dx/d*r*0.8,sy=cy+dy/d*r*0.6;
    ctx.strokeStyle=INK;ctx.lineWidth=2.2;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo((sx+cp.x)/2,(sy+cp.y)/2+5,cp.x,cp.y);ctx.stroke();
    ell(cp.x,cp.y,2.8,2.8);ctx.fillStyle=c.col;ctx.fill();ctx.lineWidth=1.4;ctx.stroke();
  }
  const ex=expression(c);
  let sq=c.sq;if(ex==='chew')sq+=0.06*Math.sin(T*22);
  const lean=ex==='hold'?c.face*0.18*(c.biteAnim/0.18):0; // かじる瞬間に前のめり
  ctx.save();
  ctx.translate(c.x,cy);
  if(c.scale!==1)ctx.scale(Math.max(0.01,c.scale),Math.max(0.01,c.scale));
  ctx.rotate(c.rot+c.tilt+lean);
  ctx.translate(0,r*0.9);ctx.scale(1+sq,1-sq);ctx.translate(0,-r*0.9);
  ctx.strokeStyle=INK;ctx.lineWidth=1.8;ctx.lineCap='round';
  // 耳・芽
  drawHead(c,r);
  // 足
  const sp=hyp(c.vx,c.vy),m=Math.min(1,sp/40+(c.state==='grab'&&pulling?1:0)+(c.state==='held'?1:0));
  for(const s of[-1,1]){
    const fy=r*0.88-Math.max(0,s*Math.sin(c.phase*2))*2.5*m;
    ell(s*r*0.45,fy,r*0.3,r*0.2);ctx.fillStyle=c.col;ctx.fill();ctx.stroke();
  }
  // ほっぺのふくらみ（体の後ろに描いて、外側だけ見せる）
  const puff=ex==='chew'?1+0.12*Math.sin(T*22):ex==='hold'?0.7*c.biteN/Math.max(1,c.bites):0;
  if(puff>0.05){
    for(const s of[-1,1]){ell(s*r*0.82,r*0.2,r*0.36*puff,r*0.3*puff);ctx.fillStyle=c.col;ctx.fill();ctx.lineWidth=2;ctx.stroke();}
  }
  // 体
  ell(0,0,r*1.08,r*0.95);ctx.fillStyle=c.col;ctx.fill();ctx.lineWidth=2;ctx.stroke();
  ell(-r*0.35,-r*0.45,r*0.22,r*0.13,-0.4);ctx.fillStyle='rgba(255,255,255,0.7)';ctx.fill();
  drawFace(c,ex,r);
  // 両手で持ったおやつ
  if(ex==='hold'&&c.snack){
    const cr=r*0.5*Math.max(0.55,c.snack.size),sy=r*0.42-(c.biteAnim/0.18)*r*0.25;
    drawSnackShape(c.snack.kind,0,sy,cr);
    const notches=[-Math.PI/2,-Math.PI/2-0.75,-Math.PI/2+0.75,-Math.PI/2-1.4];
    ctx.fillStyle=c.col;
    for(let k=0;k<Math.min(c.biteN,notches.length);k++){const a=notches[k];ell(Math.cos(a)*cr,sy+Math.sin(a)*cr,cr*0.36,cr*0.36);ctx.fill();}
    for(const s of[-1,1]){ell(s*cr*0.95,sy+cr*0.15,r*0.17,r*0.17);ctx.fillStyle=c.col;ctx.fill();ctx.lineWidth=1.6;ctx.stroke();}
  }
  ctx.restore();
  if(c.state==='dazed'){
    for(let i=0;i<3;i++){
      const a=T*4+i*TAU/3,x=c.x+Math.cos(a)*r*1.1,y=cy-r*1.1+Math.sin(a)*r*0.35;
      drawStar(x,y,3.2);
    }
  }
}
function drawHead(c,r){
  ctx.strokeStyle=INK;ctx.lineWidth=1.8;
  if(c.ear==='round'){
    for(const s of[-1,1]){
      if(c.acc==='bear'){
        ell(s*r*0.58,-r*0.74,r*0.38,r*0.38);ctx.fillStyle='#bb8b60';ctx.fill();ctx.stroke();
        ell(s*r*0.58,-r*0.74,r*0.18,r*0.18);ctx.fillStyle='#ecc69c';ctx.fill();
      }else if(c.acc==='cat'){
        ctx.beginPath();ctx.moveTo(s*r*0.2,-r*0.72);ctx.lineTo(s*r*0.6,-r*1.3);ctx.lineTo(s*r*0.92,-r*0.42);ctx.closePath();
        ctx.fillStyle='#5f5a68';ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(s*r*0.38,-r*0.72);ctx.lineTo(s*r*0.6,-r*1.08);ctx.lineTo(s*r*0.78,-r*0.6);ctx.closePath();
        ctx.fillStyle='#f5a3b5';ctx.fill();
      }else if(c.acc==='rabbit'){
        ell(s*r*0.34,-r*1.3,r*0.22,r*0.6,s*0.18);ctx.fillStyle='#fff';ctx.fill();ctx.stroke();
        ell(s*r*0.34,-r*1.28,r*0.1,r*0.42,s*0.18);ctx.fillStyle='#f7b6c6';ctx.fill();
      }else{
        ell(s*r*0.55,-r*0.72,r*0.32,r*0.32);ctx.fillStyle=c.col;ctx.fill();ctx.stroke();
        ell(s*r*0.55,-r*0.72,r*0.15,r*0.15);ctx.fillStyle='rgba(255,140,155,0.45)';ctx.fill();
      }
    }
  }else{
    const f=c.face,tx=f*r*0.08,ty=-r*1.35;
    ctx.beginPath();ctx.moveTo(0,-r*0.9);ctx.quadraticCurveTo(f*r*0.02,-r*1.2,tx,ty);ctx.stroke();
    ell(f*r*0.32,-r*1.42,r*0.3,r*0.15,-f*0.5);ctx.fillStyle='#a6dd95';ctx.fill();ctx.stroke();
    if(c.acc==='bud'){
      ell(tx,ty-r*0.2,r*0.17,r*0.24);ctx.fillStyle='#ff9fb8';ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(tx-r*0.16,ty-r*0.06);ctx.lineTo(tx,ty-r*0.18);ctx.lineTo(tx+r*0.16,ty-r*0.06);ctx.strokeStyle='#6dbb5f';ctx.lineWidth=1.6;ctx.stroke();
    }else if(c.acc==='flower'){
      const cx=tx,cy=ty-r*0.22;
      for(let i=0;i<5;i++){const a=i*TAU/5-Math.PI/2;ell(cx+Math.cos(a)*r*0.2,cy+Math.sin(a)*r*0.2,r*0.15,r*0.15);ctx.fillStyle='#ffd3de';ctx.fill();ctx.lineWidth=1.3;ctx.strokeStyle=INK;ctx.stroke();}
      ell(cx,cy,r*0.12,r*0.12);ctx.fillStyle='#ffd34d';ctx.fill();ctx.stroke();
    }
  }
  ctx.strokeStyle=INK;ctx.lineWidth=1.8;
}
function drawAccItem(it){ // 床に落ちているアクセサリー（ときどきキラッと光る）
  const x=it.x,y=it.y-it.z,r=11;
  ell(it.x,it.y,r*0.9,r*0.3);ctx.fillStyle='rgba(74,58,54,0.13)';ctx.fill();
  ctx.save();ctx.translate(x,y);ctx.strokeStyle=INK;ctx.lineWidth=1.6;ctx.lineCap='round';
  if(it.fit==='round'){
    const fake={ear:'round',acc:it.id,col:'#fff',face:1};
    ctx.save();ctx.translate(0,r*0.05);drawHead(fake,r*0.85);ctx.restore();
    ctx.beginPath();ctx.arc(0,r*0.35,r*0.7,Math.PI*1.12,Math.PI*1.88);ctx.strokeStyle='#8a6a4c';ctx.lineWidth=2.6;ctx.stroke();
    ctx.strokeStyle=INK;ctx.lineWidth=1.6;
  }else{
    ctx.beginPath();ctx.moveTo(0,-1);ctx.lineTo(0,-r*0.55);ctx.strokeStyle='#6dbb5f';ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle=INK;ctx.lineWidth=1.4;
    if(it.id==='bud'){ell(0,-r*0.85,r*0.28,r*0.38);ctx.fillStyle='#ff9fb8';ctx.fill();ctx.stroke();}
    else{
      for(let i=0;i<5;i++){const a=i*TAU/5-Math.PI/2;ell(Math.cos(a)*r*0.32,-r*0.9+Math.sin(a)*r*0.32,r*0.24,r*0.24);ctx.fillStyle='#ffd3de';ctx.fill();ctx.stroke();}
      ell(0,-r*0.9,r*0.18,r*0.18);ctx.fillStyle='#ffd34d';ctx.fill();ctx.stroke();
    }
  }
  ctx.restore();
  const tw=(it.t%2.4);if(tw<0.5)drawStar(x+r*0.7,y-r*1.1,3.5*Math.sin(tw/0.5*Math.PI));
}
function drawStar(x,y,s){
  ctx.beginPath();
  for(let i=0;i<8;i++){const a=i*Math.PI/4,q=i%2?s*0.4:s;ctx.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q);}
  ctx.closePath();ctx.fillStyle='#ffd34d';ctx.fill();
}
function drawHeart(x,y,s,a){
  ctx.save();ctx.globalAlpha=a;ctx.translate(x,y);
  ctx.beginPath();ctx.moveTo(0,s);
  ctx.bezierCurveTo(-s*1.4,-s*0.2,-s*0.6,-s*1.3,0,-s*0.35);
  ctx.bezierCurveTo(s*0.6,-s*1.3,s*1.4,-s*0.2,0,s);
  ctx.fillStyle='#ff7b8f';ctx.fill();ctx.restore();
}
function drawBubble(x,y,text){
  ctx.font=`bold 11px ${F}`;ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(text).width+12;
  rr(x-w/2,y-17,w,17,8.5);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=1.2;ctx.stroke();
  ctx.beginPath();ctx.moveTo(x-3,y);ctx.lineTo(x,y+4);ctx.lineTo(x+3,y);ctx.fillStyle='#fff';ctx.fill();
  ctx.fillStyle=INK;ctx.fillText(text,x,y-8);
}
function drawCursor(p){
  ctx.save();ctx.translate(p.x,p.y);
  if(mouse.touch){
    ell(0,0,10,10);ctx.strokeStyle='rgba(74,58,54,0.55)';ctx.lineWidth=2;ctx.stroke();
    ell(0,0,3,3);ctx.fillStyle='rgba(74,58,54,0.55)';ctx.fill();
  }else{
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,17);ctx.lineTo(4.2,13);ctx.lineTo(7.2,19.6);ctx.lineTo(10,18.4);ctx.lineTo(7.1,12);ctx.lineTo(12.4,12);ctx.closePath();
    ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#111';ctx.lineWidth=1.3;ctx.lineJoin='round';ctx.stroke();
  }
  ctx.restore();
}

function draw(){
  const cp=cur();
  ctx.clearRect(0,0,W,H);
  drawBox(cp);
  // ここから下はページ座標（スクロールと一緒に動く）
  ctx.save();ctx.translate(-sx,-sy);
  const cpW={x:cp.x+sx,y:cp.y+sy},vis=o=>o.y>sy-80&&o.y<sy+H+120;
  for(const t of toys)if(vis(t))drawToy(t);
  for(const s of snacks)if(vis(s))drawSnack(s);
  for(const it of items)if(vis(it))drawAccItem(it);
  for(const c of creatures)if(c.state!=='eaten'&&vis(c))drawShadow(c);
  const order=creatures.filter(c=>c!==held&&vis(c)).sort((a,b)=>a.y-b.y);
  for(const c of order)drawCreature(c,cpW);
  if(held)drawCreature(held,cpW);
  for(const p of parts){
    const a=1-p.life/p.max;
    if(p.type==='heart')drawHeart(p.x,p.y,6,a);
    else if(p.type==='coin')drawCoin(p.x,p.y,5);
    else if(p.type==='spark')drawStar(p.x,p.y,3*a+1);
    else if(p.type==='text'){ctx.globalAlpha=a;ctx.font=`bold ${p.small?11:14}px ${F}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.strokeText(p.text,p.x,p.y);ctx.fillStyle=INK;ctx.fillText(p.text,p.x,p.y);ctx.globalAlpha=1;}
    else if(p.type==='crumb'){ell(p.x,p.y,1.6,1.6);ctx.fillStyle=`rgba(190,130,70,${a})`;ctx.fill();}
    else if(p.type==='dust'){ell(p.x,p.y,2+p.life*12,1+p.life*6);ctx.fillStyle=`rgba(180,160,140,${a*0.5})`;ctx.fill();}
  }
  if(held&&held.bubble)drawBubble(held.x,bodyY(held)-held.r*1.7-(held.ear==='sprout'?6:0),held.bubble.text);
  for(const c of order)if(c.bubble&&c.state!=='eaten')drawBubble(c.x,bodyY(c)-c.r*1.7-(c.ear==='sprout'?6:0)-(c.acc==='rabbit'?8:0),c.bubble.text);
  ctx.restore();
  if(carry&&mouse.inside){
    drawItemIcon(carry.it,cp.x+22,cp.y+24,0.8);
  }
  if(mouse.inside)drawCursor(cp);
}
const iconC={};
function drawItemIcon(it,cx,cy,k){
  if(it.type==='snack')drawSnackShape(it.id,cx,cy,11*k);
  else if(it.type==='acc'){
    let d=iconC[it.id];
    if(!d){d=iconC[it.id]=makeCreature(0,0);d.col='#ffffff';d.ear=it.fit;d.acc=it.id;}
    d.r=d.r0=12*k;d.x=cx;d.y=cy+d.r*0.9+(it.fit==='sprout'||it.id==='rabbit'?6*k:3*k);d.lookY=0.3;
    drawCreature(d,{x:cx,y:cy});
  }else{
    ctx.save();ctx.translate(cx,cy+(it.id==='cushion'?4:18)*k);ctx.scale(0.48*k,0.48*k);
    drawToy({kind:it.id,x:0,y:0,users:[],ang:T*2,a:Math.sin(T*2)*0.3});ctx.restore();
  }
}
function drawToy(t){
  const x=t.x,y=t.y;ctx.lineCap='round';ctx.lineJoin='round';
  if(t.kind==='cushion'){
    ell(x,y+3,31,7);ctx.fillStyle='rgba(74,58,54,0.13)';ctx.fill();
    ell(x,y-3,29,11);ctx.fillStyle='#bcd8ff';ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.stroke();
    ell(x-8,y-7,9,3);ctx.fillStyle='rgba(255,255,255,0.6)';ctx.fill();
    ell(x,y-4,2.5,1.8);ctx.fillStyle='#7fa6d9';ctx.fill();
  }else if(t.kind==='wheel'){
    const cy=y-30,R=27;
    ell(x,y+3,26,6);ctx.fillStyle='rgba(74,58,54,0.13)';ctx.fill();
    ctx.strokeStyle='#a49890';ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(x-19,y+2);ctx.lineTo(x,cy);ctx.lineTo(x+19,y+2);ctx.stroke();
    ell(x,cy,R,R);ctx.fillStyle='rgba(255,238,206,0.55)';ctx.fill();
    ctx.strokeStyle='rgba(74,58,54,0.45)';ctx.lineWidth=1.3;
    for(let i=0;i<8;i++){const a=t.ang+i*TAU/8;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*4,cy+Math.sin(a)*4);ctx.lineTo(x+Math.cos(a)*R,cy+Math.sin(a)*R);ctx.stroke();}
    ell(x,cy,R-4,R-4);ctx.stroke();
    ell(x,cy,R,R);ctx.strokeStyle=INK;ctx.lineWidth=2.4;ctx.stroke();
    ell(x,cy,3.5,3.5);ctx.fillStyle='#a49890';ctx.fill();ctx.stroke();
  }else{
    const top=y-72,L=48,sx=x+Math.sin(t.a)*L,sy=top+Math.cos(t.a)*L;
    ell(x,y+3,36,6);ctx.fillStyle='rgba(74,58,54,0.13)';ctx.fill();
    ctx.strokeStyle='#b0835a';ctx.lineWidth=3.5;
    ctx.beginPath();ctx.moveTo(x-34,y+2);ctx.lineTo(x-25,top);ctx.moveTo(x+34,y+2);ctx.lineTo(x+25,top);ctx.stroke();
    ctx.lineWidth=4.5;ctx.beginPath();ctx.moveTo(x-30,top);ctx.lineTo(x+30,top);ctx.stroke();
    ctx.strokeStyle=INK;ctx.lineWidth=1.3;
    ctx.beginPath();ctx.moveTo(x-9,top);ctx.lineTo(sx-9,sy);ctx.moveTo(x+9,top);ctx.lineTo(sx+9,sy);ctx.stroke();
    rr(sx-15,sy-2,30,6,3);ctx.fillStyle='#d4965f';ctx.fill();ctx.lineWidth=1.6;ctx.stroke();
  }
}

/* ---------- page (DOM) ---------- */
const DESC={cookie:'ひとつで、いつもの2こぶん。',berry:'たべると、すぐにぽんっ。',cake:'みんなに、ひと切れずつ。',
  bud:'芽のある子に。ちいさなつぼみ。',flower:'芽のある子に。ひらいたお花。',bear:'まるい耳の子に。',cat:'まるい耳の子に。',rabbit:'まるい耳の子に。すこし長め。',
  cushion:'ふかふか。ふたりまで眠れます。',wheel:'走るのがすきな子に。',swing:'ゆらゆら。ひとりずつ。'};
const ITEMS={};for(const row of SHOP)for(const it of row.items)ITEMS[it.id]=it;
function sizeCanvas(cnv){
  const w=cnv.clientWidth||cnv.width,h=cnv.clientHeight||cnv.height;
  cnv.width=Math.round(w*DPR);cnv.height=Math.round(h*DPR);
  const c2=cnv.getContext('2d');c2.setTransform(DPR,0,0,DPR,0,0);c2.clearRect(0,0,w,h);
  return {c2,w,h};
}
function buildShop(){
  for(const row of SHOP){
    const grid=document.querySelector(`.grid[data-cat="${row.cat}"]`);if(!grid||grid.childElementCount)continue;
    grid.innerHTML=row.items.map(it=>`<article class="prod"><canvas class="pimg" data-item="${it.id}" aria-hidden="true"></canvas>
      <div class="pbody"><h4>${it.name}</h4><p>${DESC[it.id]}</p>
      <div class="pfoot"><span class="price"><i class="coin"></i>${it.price}</span><button class="buy" data-buy="${it.id}">かう</button></div></div></article>`).join('');
  }
  for(const b of document.querySelectorAll('[data-buy]'))b.addEventListener('click',()=>buy(ITEMS[b.dataset.buy],b));
}
const poseC={};
function drawPose(cnv){
  const {c2,w,h}=sizeCanvas(cnv);
  const key=cnv.dataset.pose+cnv.dataset.col+(cnv.dataset.acc||'')+(cnv.dataset.ear||'');
  let d=poseC[key];
  if(!d){d=poseC[key]=makeCreature(0,0);d.col=cnv.dataset.col||'#ffffff';d.ear=cnv.dataset.ear||'round';d.acc=cnv.dataset.acc||null;d.forceEx=cnv.dataset.pose;d.lookY=0.2;}
  d.r=d.r0=Math.min(w,h)*0.26;d.x=w/2;d.y=h/2+d.r*1.05;d.biteN=2;d.bites=3;
  withCtx(c2,()=>{ell(w/2,d.y+2,d.r*1.1,d.r*0.32);ctx.fillStyle='rgba(74,58,54,0.12)';ctx.fill();drawCreature(d,{x:w/2,y:0});});
}
function renderStatic(){
  buildShop();
  for(const cnv of document.querySelectorAll('canvas[data-item]')){
    const {c2,w,h}=sizeCanvas(cnv);const it=ITEMS[cnv.dataset.item];
    withCtx(c2,()=>drawItemIcon(it,w/2,h*0.48,Math.min(1.6,h/60)));
  }
  for(const cnv of document.querySelectorAll('canvas[data-pose]'))drawPose(cnv);
}
let hoverEl=null,lastDom='';
const $=id=>document.getElementById(id);
function syncDom(cp){
  // 偽カーソルの位置でホバー表示
  let el=null;
  if(mouse.inside&&!mouse.touch){const v=document.elementFromPoint(cp.x,cp.y);el=v&&v.closest('a,button,summary');}
  if(el!==hoverEl){hoverEl&&hoverEl.classList.remove('vh');el&&el.classList.add('vh');hoverEl=el;}
  // おやつボタンの待ち時間
  snackBtn.style.setProperty('--p',(1-snackCD/SNACK_CD).toFixed(3));
  snackBtn.classList.toggle('wait',snackCD>0);
  if(creatures.length>=newsFlags.nextCount){addNews('お知らせ',`店内のわらわらが${newsFlags.nextCount}匹になりました。`);newsFlags.nextCount+=10;}
  const key=coins+'|'+creatures.length+'|'+toys.length+'|'+(carry?carry.it.id:'');
  if(key!==lastDom){
    lastDom=key;
    $('coinsDock').textContent=coins;$('coinsShop').textContent=coins;
    for(const b of document.querySelectorAll('[data-buy]')){
      const it=ITEMS[b.dataset.buy],own=owned(it),ok=canBuy(it);
      b.disabled=!ok;b.textContent=own?'おいてあります':ok?'かう':'コイン不足';
    }
    const bar=$('carryBar');
    if(carry){bar.hidden=false;$('carryText').textContent=carry.it.type==='acc'?`${carry.it.name}：つけたい子をクリック`:`${carry.it.name}：おきたい場所をクリック`;}
    else bar.hidden=true;
  }
}

/* ---------- お知らせ（実際に起きたことも載る） ---------- */
const pad2=n=>String(n).padStart(2,'0');
function today(){const t=new Date();return (t.getMonth()+1)+'.'+pad2(t.getDate());}
function nowHM(){const t=new Date();return pad2(t.getHours())+':'+pad2(t.getMinutes());}
const NEWS=[
  {d:today(),cat:'お知らせ',text:'本日も営業しています。店内のわらわらは5匹です。'},
  {d:'12.01',cat:'入荷',text:'ふかふかのクッションが入荷しました。'},
  {d:'11.30',cat:'お知らせ',text:'試食コーナーのおやつを、ボーロに変えました。'},
  {d:'11.28',cat:'お知らせ',text:'わらわらのお店がオープンしました。'}
];
const newsFlags={nextCount:10,split:false,sold:0,acc:{}};
function addNews(cat,text){NEWS.unshift({d:nowHM(),cat,text,fresh:true,now:true});renderNews();}
function renderNews(){
  const ul=document.getElementById('newsList');if(!ul)return;
  ul.innerHTML=NEWS.slice(0,5).map(n=>`<li class="${n.fresh?'fresh':''}"><time>${n.d}</time><span class="tag${n.now?' now':''}">${n.now?'いま':n.cat}</span><p>${n.text}</p></li>`).join('');
  NEWS.forEach(n=>n.fresh=false);
}
/* ---------- フッターの案内ページ ---------- */
const DOCS={
 guide:['ご利用ガイド',`<h4>お買い物の流れ</h4><ol><li>商品一覧から、ほしい商品の「かう」を押します。</li><li>お支払いは、もちコインから自動で行われます。</li><li>商品はその場で店内に届きます。</li></ol>
  <h4>コインについて</h4><p>コインは、店頭の買取係「はこさん」がわらわらを買い取った代金としてお渡しします。わらわらを押したままにしてつまみ、はこさんの口に入れてください。よく食べた子ほど高く買い取ります。</p>
  <h4>無料試食について</h4><p>画面右下の「おやつをあげる」から、試食のボーロをどなたでもお出しいただけます。続けてお出しいただく場合は、すこし時間をあけてください。</p>
  <h4>遊び道具について</h4><p>ご購入後、置きたい場所をクリックしてください。各種ひとつずつのお取り扱いです。</p>`],
 ship:['配送について',`<table><tr><th>配送方法</th><td>店内直送</td></tr><tr><th>送料</th><td>無料</td></tr><tr><th>お届け日数</th><td>ご購入後すぐ</td></tr><tr><th>配送地域</th><td>このページの中のみ</td></tr><tr><th>日時指定</th><td>承っておりません</td></tr></table>
  <h4>おやつ・アクセサリー</h4><p>ご購入いただいたボタンのあたりにお届けします。おやつは近くの子が、アクセサリーは似合う子が、それぞれ受け取りに参ります。しばらく床でお待ちください。</p>
  <h4>遊び道具</h4><p>お客さまに置き場所をご指定いただく形でお届けします。</p>`],
 return:['返品・交換について',`<p>商品の性質上、ご購入後の返品・交換はお受けしておりません。</p>
  <h4>おやつ</h4><p>お届け後まもなく、わらわらが食べてしまいます。</p>
  <h4>アクセサリー</h4><p>一度身につけたものは、たいへん気に入って外してくれません。</p>
  <h4>遊び道具</h4><p>置き場所の変更は承っておりません。置く前でしたら、画面上部の「やめる」からお取り消しいただけます（コインはお返しします）。</p>`],
 terms:['利用規約',`<h4>第1条（適用）</h4><p>本規約は、warawara（以下「当店」）のご利用に関わるすべてのお客さまに適用されます。</p>
  <h4>第2条（わらわらの取り扱い）</h4><p>店内のわらわらには、やさしく触れてください。強く振ったり投げたりすると転びます。すぐ起きますが、なるべくお控えください。</p>
  <h4>第3条（試食）</h4><p>試食のおやつは、どなたでもご利用いただけます。わらわらに案内された場合も、お出しいただいてかまいません。</p>
  <h4>第4条（買取）</h4><p>当店は、店内のわらわらを買い取ります。買い取り価格は、その子が食べたおやつの量によって決まります。</p>
  <h4>第5条（ふえすぎ）</h4><p>おやつを与えた結果、わらわらがふえすぎた場合でも、当店は責任を負いかねます。はこさんにご相談ください。</p>
  <h4>第6条（その他）</h4><p>当店は架空の店舗です。実際の売買契約は成立しません。</p>`],
 privacy:['プライバシーポリシー',`<p>当店は、お客さまのお名前・ご住所・メールアドレスなどの個人情報をお預かりしていません。</p>
  <p>マウスやタッチの動きはわらわらが見ていますが、どこにも記録・送信していません。コインや店内の様子も、ページを閉じるとなくなります。</p>
  <p>文字の表示のため、外部のフォント配信サービス（Google Fonts）を利用しています。</p>`],
 law:['特定商取引法に基づく表記',`<table><tr><th>販売業者</th><td>warawara（架空）</td></tr><tr><th>所在地</th><td>このページの中</td></tr><tr><th>販売価格</th><td>各商品に表示（コイン）</td></tr><tr><th>商品代金以外の必要料金</th><td>ありません</td></tr><tr><th>お支払い方法</th><td>もちコイン</td></tr><tr><th>お支払い時期</th><td>ご購入時</td></tr><tr><th>引渡し時期</th><td>ご購入後すぐ</td></tr><tr><th>返品・交換</th><td>お受けしておりません</td></tr></table>
  <p class="note">当店は架空の店舗であり、実際の取引は行っておりません。</p>`],
 contact:['お問い合わせ',`<p>申し訳ありません。当店にはお問い合わせ窓口がありません。</p><p>店内のわらわらに話しかけていただいても、お返事はできません。</p><p>おなかがすいている子でしたら、試食コーナーまで案内してくれます。</p>`]
};
const docEl=document.getElementById('doc');
let lastDocTrigger=null;
function openDoc(k,trigger){
  const d=DOCS[k];if(!d)return;
  lastDocTrigger=trigger||document.activeElement;
  document.getElementById('docBody').innerHTML=`<h3 id="docTitle">${d[0]}</h3>`+d[1];
  docEl.hidden=false;docEl.querySelector('.doc-box').scrollTop=0;
  document.getElementById('docClose').focus();
}
function closeDoc(){
  if(docEl.hidden)return;
  docEl.hidden=true;
  if(lastDocTrigger&&document.contains(lastDocTrigger))lastDocTrigger.focus();
  lastDocTrigger=null;
}
for(const a of document.querySelectorAll('[data-doc]'))a.addEventListener('click',e=>{e.preventDefault();openDoc(a.dataset.doc,a);});
document.getElementById('docClose').addEventListener('click',closeDoc);
docEl.addEventListener('click',e=>{if(e.target===docEl)closeDoc();});
docEl.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const focusables=[...docEl.querySelectorAll('button,a[href],[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&!el.hidden);
  if(!focusables.length)return;
  const first=focusables[0],last=focusables[focusables.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
});
addEventListener('keydown',e=>{if(e.key==='Escape')closeDoc();});
renderNews();
layout();
let last=performance.now();
function frame(now){
  const dt=Math.min(0.033,(now-last)/1000);last=now;T+=dt;
  update(dt);draw();
  requestAnimationFrame(frame);
}
document.documentElement.classList.add('js');
requestAnimationFrame(frame);
