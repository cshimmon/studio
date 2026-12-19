/* Shed Rack core: shared clock, audio graph, knobs, rack layout, save and undo.
   Unit types register with Rack.defType({type, meta:{name,sub,tag,face,hot,kind,cheeks}, single?, fx?, make:id=>unit}).
   A unit instance has: id, state, load(s), mount(host), initAudio(ac,dest,noise), schedule(step,time,stepDur),
   show(step), render(), optional bar(), halt(), audioReady(), onRack(), onLabel(), onTempo(), destroy(). */
const Rack=(()=>{
const R={types:[],units:[],bpm:124,swing:0,vol:80,playing:false,order:[],power:{},min:{},mains:true,legacy:null};
let ac=null,master=null,noise=null,N=null,timer=null,step=0,abs=0,nextT=0,queue=[],hist=[],saveT=0,seq=0;
let rackEl=null,shelfEl=null,line=null,blankEl=null,pcEl=null,limEl=null,shelfKey=null;
const sec={};
const KEY='shedrack-v1';
const byId=id=>R.units.find(u=>u.id===id);
const typeOf=t=>R.types.find(d=>d.type===t);
R.defType=d=>R.types.push(d);
R.byId=byId;
R.sources=()=>R.order.map(byId).filter(u=>u&&!u.fx);
R.isOn=id=>R.power[id]!==false;
R.inRack=id=>R.order.includes(id);
R.hasType=t=>R.units.some(u=>u.type===t);
/* patch: which desk line each instrument is plugged into, and which aux each send effect sits on */
R.patch={lines:{},aux:{}};
R.deskSources=()=>{const srcs=R.sources(),used=new Set(),out=[];
  srcs.forEach(u=>{const l=R.patch.lines[u.id];if(l>0){if(!used.has(l)){out[l-1]=u;used.add(l)}}});
  let nx=1;srcs.forEach(u=>{if(R.patch.lines[u.id]!=null)return;while(used.has(nx))nx++;out[nx-1]=u;used.add(nx)});
  return out};
R.lineOf=u=>R.deskSources().indexOf(u)+1;
R.setLine=(id,l)=>{
  const ds=R.deskSources();ds.forEach((u,i)=>{if(u&&R.patch.lines[u.id]==null)R.patch.lines[u.id]=i+1});
  const was=R.patch.lines[id]||0;if(l>0&&ds[l-1]&&ds[l-1].id!==id)R.patch.lines[ds[l-1].id]=was;
  R.patch.lines[id]=l;R.layout();R.save()};
R.auxOf=u=>R.patch.aux[u.id]??u.meta.aux;
R.setAux=(id,a)=>{R.patch.aux[id]=a;R.layout();R.save()};

/* ---------- audio ---------- */
const G=()=>ac.createGain(),F=(type,f)=>{const b=ac.createBiquadFilter();b.type=type;b.frequency.value=f;return b};
function makeStrip(u){
  const s={inp:G(),pre:G(),hi:F('highshelf',8000),mid:F('peaking',1000),lo:F('lowshelf',120),fad:G(),pan:ac.createStereoPanner(),send:G(),send2:G(),an:ac.createAnalyser()};
  s.mid.Q.value=0.9;s.send.gain.value=0;s.send2.gain.value=0;s.an.fftSize=512;
  s.inp.connect(s.pre);s.pre.connect(s.hi);s.hi.connect(s.mid);s.mid.connect(s.lo);s.lo.connect(s.fad);s.fad.connect(s.pan);s.pan.connect(N.bus);s.fad.connect(s.send);s.send.connect(N.aux1);s.fad.connect(s.send2);s.send2.connect(N.aux2);s.pan.connect(s.an);
  N.strips[u.id]=s;
}
function attach(u){if(!u.fx)makeStrip(u);u.initAudio(ac,u.fx?master:N.strips[u.id].inp,noise);u.audioReady&&u.audioReady()}
R.init=()=>{
  if(ac)return ac;
  ac=new (window.AudioContext||window.webkitAudioContext)();
  /* output stage: a fast limiter, then a soft clipper, so a busy rack can't clip the speakers */
  const comp=ac.createDynamicsCompressor();comp.knee.value=2;comp.ratio.value=20;comp.attack.value=0.002;R.limComp=comp;
  const trim=ac.createGain();trim.gain.value=0.92;
  const clip=ac.createWaveShaper(),cc=new Float32Array(2048);for(let i=0;i<2048;i++){const x=(i/1023.5-1)*1.5;cc[i]=Math.tanh(x)/Math.tanh(1.5)*0.98}clip.curve=cc;
  master=ac.createGain();master.gain.value=R.mains?R.vol/100:0;
  master.connect(comp);comp.connect(trim);trim.connect(clip);clip.connect(ac.destination);R.outNode=clip;
  R.outAn=ac.createAnalyser();R.outAn.fftSize=2048;clip.connect(R.outAn);
  const sp=ac.createChannelSplitter(2);clip.connect(sp);R.outL=ac.createAnalyser();R.outR=ac.createAnalyser();R.outL.fftSize=R.outR.fftSize=512;sp.connect(R.outL,0);sp.connect(R.outR,1);
  R.limApply();
  noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);
  const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  /* unit -> strip (EQ, fader, pan, aux 1 send) -> bus -> [bus insert] -> master fader -> master
     aux 1 -> any delay unit -> aux 1 return -> bus */
  const an=()=>{const a=ac.createAnalyser();a.fftSize=512;return a};
  N={ac,strips:{},master};
  N.bus=G();N.thru=G();N.mfad=G();
  N.bus.connect(N.thru);N.thru.connect(N.mfad);N.mfad.connect(master);
  N.aux1=G();N.ret1=G();N.ret1.gain.value=0;N.ret1.connect(N.bus);
  N.aux2=G();N.ret2=G();N.ret2.gain.value=0;N.ret2.connect(N.bus);
  N.an=an();master.connect(N.an);N.spec=ac.createAnalyser();N.spec.fftSize=4096;N.spec.smoothingTimeConstant=0.6;master.connect(N.spec);
  N.split=ac.createChannelSplitter(2);master.connect(N.split);N.anL=an();N.anR=an();N.split.connect(N.anL,0);N.split.connect(N.anR,1);
  R.nodes=N;
  R.units.filter(u=>!u.fx).forEach(attach);R.units.filter(u=>u.fx).forEach(attach);
  R.rewire();
  return ac;
};
R.ctx=()=>ac;
R.limS={ceil:60,rel:35,on:1};
const limDb=v=>-(100-v)/100*18;
R.limApply=()=>{const c=R.limComp;if(!c)return;const S=R.limS;c.threshold.value=S.on?limDb(S.ceil):0;c.ratio.value=S.on?20:1;c.release.value=0.05+S.rel/100*0.6};
R.silent=new Set();
R.wake=()=>{R.init();if(ac.state!=='running')ac.resume()};
R.stepDur=()=>60/R.bpm/4;
const live=()=>R.order.map(byId).filter(u=>u&&R.isOn(u.id));

/* ---------- clock ---------- */
function tick(){
  while(nextT<ac.currentTime+0.12){
    if(step===0)R.onBar&&R.onBar();
    const L=live().filter(u=>!R.silent.has(u.id));
    if(step===0)L.forEach(u=>u.bar&&u.bar());
    const d=R.stepDur(),t=nextT+(step%2?R.swing/100*d:0);
    L.forEach(u=>u.schedule(step,t,d,abs));
    R.onStep&&R.onStep(step,t,abs);abs++;
    queue.push({s:step,t,a:abs});
    nextT+=d;step=(step+1)%16;
  }
}
function draw(){
  while(queue.length&&queue[0].t<=ac.currentTime){const q=queue.shift();R.uiAbs=q.a;live().forEach(u=>u.show(q.s,q.a));R.onShow&&R.onShow(q.s,q.a)}
  if(R.playing)requestAnimationFrame(draw);
}
R.start=()=>{
  if(R.playing||!R.mains)return;R.wake();R.playing=true;step=0;abs=0;queue=[];R.onStart&&R.onStart();
  nextT=ac.currentTime+0.06;timer=setInterval(tick,25);tick();requestAnimationFrame(draw);
  R.onTransport&&R.onTransport();
};
const quiet=u=>{if(sec[u.id]){u.show(-1);u.halt&&u.halt()}};
R.stop=()=>{
  if(!R.playing)return;R.playing=false;clearInterval(timer);queue=[];
  R.units.forEach(quiet);
  R.onTransport&&R.onTransport();
};
R.toggle=()=>R.playing?R.stop():R.start();
R.setVol=v=>{R.vol=v;if(master)master.gain.value=R.mains?v/100:0};

/* ---------- save and undo ---------- */
const dump=u=>({id:u.id,type:u.type,label:u.label,state:u.state});
R.snapshot=()=>({v:2,lim:R.limS,patch:R.patch,song:R.song,auto:R.auto,min:R.min,mains:R.mains,bpm:R.bpm,swing:R.swing,vol:R.vol,order:R.order,power:R.power,units:R.order.map(byId).filter(Boolean).map(dump)});
R.save=()=>{clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(KEY,JSON.stringify(R.snapshot()))}catch(e){}},200)};
R.remember=()=>{hist.push({k:'s',d:JSON.stringify(Object.fromEntries(R.units.map(u=>[u.id,u.state])))});if(hist.length>80)hist.shift()};
R.undo=()=>{
  const h=hist.pop();if(!h)return;
  if(h.k==='reset'){const S=h.snap;S.units.forEach(d=>create(d.type,d));R.order=R.order.filter(isStatic).concat(S.order.filter(byId));R.power=S.power;R.min=S.min;R.patch=S.patch;
    if(R.song)Object.assign(R.song,S.song,{pos:0});if(R.auto)Object.assign(R.auto,S.auto);R.layout();R.onReset&&R.onReset()}
  else if(h.k==='rm'){const u=create(h.data.type,h.data);if(u){R.order.splice(Math.min(h.i,R.order.length),0,u.id);if(h.off)R.power[u.id]=false;R.layout()}}
  else{const st=JSON.parse(h.d);R.units.forEach(x=>{if(st[x.id]){x.state=st[x.id];if(sec[x.id])x.render()}})}
  R.save();
};

/* ---------- instances ---------- */
function nextLabel(def){const used=new Set(R.units.map(u=>u.label));let n=1;while(used.has(def.meta.tag+' '+n))n++;return def.meta.tag+' '+n}
function create(type,data){
  const def=typeOf(type);if(!def)return null;
  const id=(data&&data.id&&!byId(data.id))?data.id:type+'-'+(++seq);
  const u=def.make(id);u.id=id;u.type=type;u.meta=def.meta;u.fx=!!def.fx;
  u.label=(data&&data.label)||nextLabel(def);
  let st=data?data.state:null;
  if(!st&&R.legacy&&R.legacy[type]){st=R.legacy[type];delete R.legacy[type]}
  u.load(st);R.units.push(u);
  if(ac){attach(u);R.rewire()}
  return u;
}
const STATIC='mix';
const isStatic=id=>{const u=byId(id);return!!u&&u.type===STATIC};
const top=()=>R.order.length&&isStatic(R.order[0])?1:0;
R.addNew=(type,i)=>{
  if(type===STATIC)return;i=Math.max(i,top());
  const def=typeOf(type);if(!def||(def.single&&R.hasType(type)))return;
  const u=create(type);R.order.splice(Math.max(0,Math.min(i,R.order.length)),0,u.id);
  R.layout();R.save();
};
R.insert=(id,i)=>{
  if(isStatic(id))return;i=Math.max(i,top());
  const old=R.order.indexOf(id);
  if(old>-1){R.order.splice(old,1);if(old<i)i--}
  R.order.splice(Math.max(0,Math.min(i,R.order.length)),0,id);
  R.layout();R.save();
};
R.move=(id,d)=>{const i=R.order.indexOf(id),j=i+d;if(isStatic(id)||i<0||j<top()||j>=R.order.length)return;R.order.splice(i,1);R.order.splice(j,0,id);R.layout();R.save();sec[id].querySelector(`[data-mv="${d}"]`).focus()};
R.remove=id=>{const u=byId(id);if(!u||isStatic(id))return;hist.push({k:'rm',data:JSON.parse(JSON.stringify(dump(u))),i:R.order.indexOf(id),off:!R.isOn(id)});drop(u);R.layout();R.save()};
/* empty the whole rack in one go; Undo brings all of it back */
R.reset=()=>{
  R.stop();const cl=o=>JSON.parse(JSON.stringify(o));
  hist.push({k:'reset',snap:{units:R.order.map(byId).filter(u=>u&&!isStatic(u.id)).map(u=>cl(dump(u))),order:R.order.filter(id=>!isStatic(id)),power:cl(R.power),min:cl(R.min),patch:cl(R.patch),song:cl(R.song||{}),auto:cl(R.auto||{})}});
  [...R.order].map(byId).filter(u=>u&&!isStatic(u.id)).forEach(drop);
  R.patch={lines:{},aux:{}};R.power={};R.min={};
  if(R.song){R.song.bars=[];R.song.on=false;R.song.sel=0}if(R.auto){R.auto.lanes={};R.auto.rec=false}
  R.layout();R.save();R.onReset&&R.onReset();
};
function drop(u){const id=u.id;
  quiet(u);
  R.order=R.order.filter(x=>x!==id);R.units=R.units.filter(x=>x!==u);delete R.power[id];delete R.min[id];delete R.patch.lines[id];delete R.patch.aux[id];
  if(sec[id]){sec[id].remove();delete sec[id]}
  Object.keys(R.ctls).forEach(k=>{if(k.startsWith(id+':'))delete R.ctls[k]});
  if(N&&N.strips[id]){const s=N.strips[id];s.inp.disconnect();s.pan.disconnect();s.send.disconnect();s.send2.disconnect();delete N.strips[id]}
  u.destroy&&u.destroy();
}
R.relabel=(id,t)=>{const u=byId(id);if(!u||u.label===t)return;u.label=t;if(sec[id]){sec[id].querySelector('.mtape').textContent=t;sec[id].querySelector('.tape').textContent=t;R.fitTapes()}R.units.forEach(x=>x.onLabel&&x.onLabel());R.save()};
R.setMin=(id,b)=>{
  if(b)R.min[id]=true;else delete R.min[id];
  const s=sec[id];if(s){s.classList.toggle('min',b);const f=s.querySelector(b?'.mexp':'.minb');f&&f.focus({preventScroll:true})}
  R.save();R.fitTapes();R.onLayout&&R.onLayout();
};
/* activity lights on minimised units */
const abuf=new Float32Array(512);
R.peak=an=>{an.getFloatTimeDomainData(abuf);let p=0;for(let i=0;i<abuf.length;i++){const a=Math.abs(abuf[i]);if(a>p)p=a}return p};
(function lights(){
  requestAnimationFrame(lights);
  for(const id in R.min){const s=sec[id],u=byId(id);if(!s||!u)continue;
    let lv=0;
    if(N&&R.mains&&R.isOn(id))lv=u.activity?u.activity():(N.strips[id]?R.peak(N.strips[id].an):0);
    s.querySelector('.mled').classList.toggle('on',lv>0.01);
  }
})();
R.setPower=(id,on)=>{R.power[id]=on;const u=byId(id);if(!on&&u)quiet(u);R.layout();R.save()};

/* ---------- rack layout ---------- */
function section(u){
  if(sec[u.id])return sec[u.id];
  const s=document.createElement('section');s.className='unit t-'+u.type+(u.meta.u===1?' u1':'');s.id=u.id;
  u.mount(s);decorate(s,u);u.render();sec[u.id]=s;return s;
}
function decorate(s,u){
  const ears=s.querySelectorAll(':scope>.ear'),l=ears[0];
  l.innerHTML=`<button class="eb2" data-mv="-1" aria-label="Move ${u.label} up">&uarr;</button><button class="eb2" data-mv="1" aria-label="Move ${u.label} down">&darr;</button><button class="eb2" data-rm="1" aria-label="Take ${u.label} out of the rack" title="Take out of the rack (Undo brings it back)">&times;</button>`;
  if(u.type===STATIC){s.classList.add('fixed');l.innerHTML='';}
  ears.forEach(e=>{
    if(u.type===STATIC)return;
    e.draggable=true;e.title='Drag to move';
    e.addEventListener('dragstart',ev=>{if(ev.target.closest('button'))return ev.preventDefault();ev.dataTransfer.setData('text/plain','move:'+u.id);ev.dataTransfer.effectAllowed='move';try{ev.dataTransfer.setDragImage(s,20,20)}catch(_){}setTimeout(()=>s.classList.add('dragging'))});
    e.addEventListener('dragend',()=>{s.classList.remove('dragging');clearLine();shelfEl&&shelfEl.classList.remove('over')});
  });
  l.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;if(b.dataset.mv)R.move(u.id,+b.dataset.mv);else R.remove(u.id)});
  /* masking-tape name label */
  const tc=document.createElement('div');tc.className='tapecol';
  tc.innerHTML=`<div class="tape" spellcheck="false" role="textbox" aria-label="Name for this ${u.meta.name}" title="Click to rename"></div>`;
  s.insertBefore(tc,ears[1]);
  ears[1].innerHTML=`<button class="eb2 minb" aria-label="Minimise ${u.meta.name}" title="Minimise">&minus;</button>`;
  ears[1].querySelector('.minb').addEventListener('click',()=>R.setMin(u.id,true));
  /* the minimised bar */
  const mb=document.createElement('div');mb.className='mbar';mb.style.background=u.meta.face;
  mb.innerHTML=`<span class="mled" title="Activity"></span><span class="mpl" title="Power"></span><b>${u.meta.name}</b><small>${u.meta.sub}</small><span class="mtape"></span><button class="mexp" aria-label="Expand ${u.meta.name}">Expand</button>`;
  mb.querySelector('.mtape').textContent=u.label;
  s.insertBefore(mb,tc);
  mb.querySelector('.mexp').addEventListener('click',()=>R.setMin(u.id,false));
  mb.addEventListener('dblclick',e=>{if(!e.target.closest('button'))R.setMin(u.id,false)});
  const t=tc.querySelector('.tape');t.contentEditable='plaintext-only';if(t.contentEditable!=='plaintext-only')t.contentEditable='true';
  t.textContent=u.label;
  t.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();t.blur()}if(e.key==='Escape'){t.textContent=u.label;t.blur()}});
  t.addEventListener('input',()=>{if(t.textContent.length>14)t.textContent=t.textContent.slice(0,14)});
  t.addEventListener('blur',()=>{const v=t.textContent.replace(/\s+/g,' ').trim()||u.label;t.textContent=v;R.relabel(u.id,v)});
  /* power rocker */
  const sw=document.createElement('div');sw.className='pwr';
  sw.innerHTML=`<button class="rocker" role="switch" aria-label="${u.meta.name} power"><span class="pd"><i class="o"></i><i class="i"></i></span></button><span class="pl"></span><small>Power</small>`;
  s.querySelector('.brand').appendChild(sw);
  sw.querySelector('.rocker').addEventListener('click',()=>R.setPower(u.id,!R.isOn(u.id)));
}
/* shrink a tape label's writing until it fits down the side of its unit */
function fitTape(t){if(!t||!t.isConnected||!t.offsetParent)return;const col=t.parentElement,mb=col.querySelector('.minb');
  t.style.fontSize='';const lim=t.closest('section').getBoundingClientRect().bottom-6;let size=parseFloat(getComputedStyle(t).fontSize)||16;
  t.style.maxHeight='';
  while(t.getBoundingClientRect().bottom>lim&&size>10){size-=1;t.style.fontSize=size+'px'}
  const over=t.getBoundingClientRect().bottom-lim;if(over>0)t.style.maxHeight=Math.max(24,t.offsetHeight-over)+'px'}
R.fitTapes=()=>requestAnimationFrame(()=>document.querySelectorAll('#rack .tape').forEach(fitTape));
R.layout=()=>{
  if(!rackEl)return;
  const key=R.order.join(),now=[...rackEl.querySelectorAll(':scope>section.unit:not(.pc):not(.lim)')].map(s=>s.id).join();
  if(key!==now){
    const x=scrollX,y=scrollY,f=document.activeElement;
    R.order.forEach(id=>{const u=byId(id);if(u)rackEl.insertBefore(section(u),blankEl)});
    if(f&&f.isConnected&&f!==document.activeElement)f.focus({preventScroll:true});
    scrollTo(x,y);
  }
  R.units.forEach(u=>{const s=sec[u.id];if(!s)return;const on=R.isOn(u.id);s.classList.toggle('off',!on);s.classList.toggle('min',!!R.min[u.id]);s.querySelector('.rocker').setAttribute('aria-checked',on)});
  plates();paintMains();
  const sk=R.units.map(u=>u.type).sort().join();
  if(sk!==shelfKey){shelfKey=sk;drawShelf()}
  R.units.forEach(u=>u.onRack&&u.onRack());
  R.rewire();
  R.fitTapes();
  R.onLayout&&R.onLayout();
};
/* insert points: 'master' (after the master fader) or a source unit id (that channel, before its EQ).
   Insert units expose u.io={in,out} and keep their point in u.state.target. Several on one point chain in rack order. */
R.inserts=pt=>R.order.map(byId).filter(u=>u&&u.io&&R.isOn(u.id)&&u.state.target===pt&&(pt==='master'||R.inRack(pt)));
R.rewire=()=>{
  if(!N)return;
  R.units.forEach(u=>{if(u.io)try{u.io.out.disconnect()}catch(e){}});
  const chain=(from,to,list)=>{let n=from;list.forEach(u=>{n.connect(u.io.in);n=u.io.out});n.connect(to)};
  for(const id in N.strips){const s=N.strips[id];try{s.inp.disconnect()}catch(e){}chain(s.inp,s.pre,R.inserts(id))}
  try{N.mfad.disconnect()}catch(e){}chain(N.mfad,master,R.inserts('master'));
};

const PLATES=['u2','u1','u2 vent','u1','u1','u2 vent','u1'];
function plates(){
  const n=Math.max(1,7-R.order.length*2);
  blankEl.innerHTML=PLATES.slice(0,n).map((c,i)=>`<div class="plate ${c}">${c.includes('vent')?'<span class="vt"></span>':''}${i===0&&!R.order.length?'<span class="tx">Drag gear from the shelf into the rack</span>':''}</div>`).join('');
}
function paintMains(){
  rackEl.classList.toggle('dead',!R.mains);document.documentElement.classList.toggle('mainsdead',!R.mains);
  pcEl.querySelector('.rocker').setAttribute('aria-checked',R.mains);
  const v=pcEl.querySelector('.volt');
  if(!R.mains)v.textContent='---';else if(v.textContent==='---')v.textContent='240';
}
R.setMains=on=>{R.mains=on;if(!on)R.stop();if(master)master.gain.value=on?R.vol/100:0;paintMains();R.save()};

function dropIndex(y){
  const s=[...rackEl.querySelectorAll(':scope>section.unit:not(.pc):not(.lim)')];
  for(let i=0;i<s.length;i++){const r=s[i].getBoundingClientRect();if(y<r.top+r.height/2)return i}
  return s.length;
}
function clearLine(){if(line&&line.parentNode)line.remove()}
function showLine(i){const s=[...rackEl.querySelectorAll(':scope>section.unit:not(.pc):not(.lim)')];rackEl.insertBefore(line,s[i]||blankEl)}
function wireRack(){
  line=document.createElement('div');line.className='dropline';
  blankEl=document.createElement('div');blankEl.className='fill';
  pcEl=document.createElement('section');pcEl.className='unit pc';
  pcEl.innerHTML=`<div class="ear"></div><div class="face pcface">
    <div class="pcb"><b>SHIMMONICS</b><small>PC-8 Power conditioner</small></div>
    <div class="lcd pcv"><span class="volt">240</span><small>V AC</small></div>
    <div class="pco" aria-hidden="true">${Array.from({length:8},(_,i)=>`<span><i></i>${i+1}</span>`).join('')}</div>
    <div class="pcs"><button class="rocker red" role="switch" aria-label="Rack mains power"><span class="pd"><i class="o"></i><i class="i"></i></span></button><small>Mains</small></div>
  </div><div class="ear"></div>`;
  limEl=document.createElement('section');limEl.className='unit lim u1';limEl.id='limiter';
  limEl.innerHTML=`<div class="ear"></div><div class="face limface">
    <div class="brand"><b>SHIMMONICS</b><small>ML-2 Master limiter</small></div>
    <div class="lmeter lwin"><span>Gain reduction <b class="lgr">0.0 dB</b></span><div class="lmt gr">${'<i></i>'.repeat(14)}</div><div class="lsc gr">${[14,12,10,8,6,4,2,0].map(v=>`<em>${v}</em>`).join('')}</div></div>
    <div class="lk"></div>
    <button class="lon" aria-pressed="true" aria-label="Limiter on"><i></i>Limit</button>
    <div class="lmeter lwin"><span>Output <b class="lpk">-inf dB</b></span><div class="lmt" data-ch="L">${'<i></i>'.repeat(14)}</div><div class="lmt" data-ch="R">${'<i></i>'.repeat(14)}</div><div class="lsc">${[-42,-36,-30,-24,-18,-12,-6,0].map(v=>`<em>${v}</em>`).join('')}</div></div>
    <span class="lclip" title="Lights if the output gets close to clipping">Clip</span>
  </div><div class="ear"></div>`;
  rackEl.append(blankEl,limEl,pcEl);
  const lk=limEl.querySelector('.lk');
  const cf=v=>limDb(v).toFixed(1)+' dB',rf=v=>Math.round((0.05+v/100*0.6)*1000)+' ms';
  const kc=R.knob(lk,{label:'Ceiling',aria:'Limiter ceiling',value:R.limS.ceil,def:60,size:44,fmt:cf,onInput:v=>{R.limS.ceil=v;R.limApply();cv.textContent=cf(v)}});
  const kr=R.knob(lk,{label:'Release',aria:'Limiter release',value:R.limS.rel,def:35,size:44,fmt:rf,onInput:v=>{R.limS.rel=v;R.limApply();rv.textContent=rf(v)}});
  kc.el.insertAdjacentHTML('beforeend',`<b class="lval">${cf(R.limS.ceil)}</b>`);kr.el.insertAdjacentHTML('beforeend',`<b class="lval">${rf(R.limS.rel)}</b>`);
  const cv=kc.el.querySelector('.lval'),rv=kr.el.querySelector('.lval');
  const lb=limEl.querySelector('.lon');lb.setAttribute('aria-pressed',!!R.limS.on);
  lb.addEventListener('click',()=>{R.limS.on=R.limS.on?0:1;lb.setAttribute('aria-pressed',!!R.limS.on);R.limApply();R.save()});
  const seg=(el,n)=>[...el.querySelectorAll('i')].forEach((s,i)=>s.classList.toggle('on',i<n));
  const gr=limEl.querySelector('.gr'),mL=limEl.querySelector('[data-ch=L]'),mR=limEl.querySelector('[data-ch=R]'),cl=limEl.querySelector('.lclip');
  const lv={g:0,l:0,r:0};let clipT=0,idle=0,hold=0;const grT=limEl.querySelector('.lgr'),pkT=limEl.querySelector('.lpk');
  (function lim(){requestAnimationFrame(lim);
    if(!R.playing){if(idle>90)return;idle++}else idle=0;
    const on=!!R.limComp&&R.mains,toS=p=>p<=0?0:Math.max(0,Math.min(14,(20*Math.log10(p)+42)/42*14));
    const g=on?Math.min(14,-R.limComp.reduction):0,l=on?toS(R.peak(R.outL)):0,r=on?toS(R.peak(R.outR)):0;
    lv.g=Math.max(g,lv.g-0.4);lv.l=Math.max(l,lv.l-0.5);lv.r=Math.max(r,lv.r-0.5);
    seg(gr,Math.round(lv.g));seg(mL,Math.round(lv.l));seg(mR,Math.round(lv.r));
    const pk=on?Math.max(R.peak(R.outL),R.peak(R.outR)):0;hold=Math.max(pk,hold*0.985);
    grT.textContent=(on?g:0).toFixed(1)+' dB';pkT.textContent=hold>0.0005?(20*Math.log10(hold)).toFixed(1)+' dB':'-inf dB';
    if(on&&(R.peak(R.outL)>0.95||R.peak(R.outR)>0.95))clipT=performance.now();cl.classList.toggle('on',performance.now()-clipT<300);
  })();
  pcEl.querySelector('.rocker').addEventListener('click',()=>R.setMains(!R.mains));
  setInterval(()=>{if(R.mains)pcEl.querySelector('.volt').textContent=239+Math.floor(Math.random()*3)},1600);
  rackEl.addEventListener('pointerdown',e=>{const u=e.target.closest('section.unit');if(u&&!u.classList.contains('pc'))R.focus=u.id},true);
  rackEl.addEventListener('dragover',e=>{e.preventDefault();showLine(dropIndex(e.clientY))});
  rackEl.addEventListener('dragleave',e=>{if(!rackEl.contains(e.relatedTarget))clearLine()});
  rackEl.addEventListener('drop',e=>{
    e.preventDefault();const i=dropIndex(e.clientY);clearLine();
    const [k,v]=(e.dataTransfer.getData('text/plain')||'').split(':');
    if(k==='add')R.addNew(v,i);else if(k==='move'&&byId(v))R.insert(v,i);
  });
  shelfEl.addEventListener('dragover',e=>{e.preventDefault();shelfEl.classList.add('over')});
  shelfEl.addEventListener('dragleave',e=>{if(!shelfEl.contains(e.relatedTarget))shelfEl.classList.remove('over')});
  shelfEl.addEventListener('drop',e=>{
    e.preventDefault();shelfEl.classList.remove('over');
    const [k,v]=(e.dataTransfer.getData('text/plain')||'').split(':');
    if(k==='move'&&byId(v))R.remove(v);
  });
  shelfEl.addEventListener('click',e=>{const b=e.target.closest('[data-add]');if(b)R.addNew(b.dataset.add,R.order.length)});
  shelfEl.addEventListener('dragstart',e=>{const c=e.target.closest('.card');if(!c||c.classList.contains('in'))return e.preventDefault();e.dataTransfer.setData('text/plain','add:'+c.dataset.type);e.dataTransfer.effectAllowed='copy'});
}
function mini(m){
  const steps=`<span class="mrow">${Array.from({length:16},(_,i)=>`<i${i%4===0?' class="h"':''}></i>`).join('')}</span>`;
  if(['delay','reverb','pcf','grit','spectra'].includes(m.kind))return`<div class="mini u1" style="background:${m.face};--h:${m.hot}"><b>${m.name}</b><span class="mlcd"></span><span class="mk">${'<i></i>'.repeat(5)}</span></div>`;
  if(m.kind==='tube')return`<div class="mini mtube" style="background:${m.face};--h:${m.hot}"><b>${m.name}</b><span class="mtrow"><span class="mvu"></span><span class="mvalve"><i></i><i></i></span></span><span class="mk">${'<i></i>'.repeat(6)}</span></div>`;
  if(m.kind==='comp')return`<div class="mini mcomp" style="background:${m.face};--h:${m.hot}"><b>${m.name}</b><span class="mvu"></span><span class="mk">${'<i></i>'.repeat(5)}</span></div>`;
  const body=m.kind==='mixer'?`<span class="mfad">${[30,55,40,65,50,35,60].map(y=>`<i style="--y:${y}%"></i>`).join('')}</span>`
    :m.kind==='synth'?`<span class="mk">${'<i></i>'.repeat(7)}</span><span class="mkeys">${'<i></i>'.repeat(14)}</span>`
    :`<span class="mk">${'<i></i>'.repeat(m.kind==='bass'?6:5)}</span>${steps}`;
  return`<div class="mini${m.cheeks?' wood':''}" style="background:${m.face};--h:${m.hot}"><b>${m.name}</b>${body}</div>`;
}
const CATS=['Rhythm','Synths','Samplers','Mixing','Effects'];
let openCat=null;
const ICON={
 Rhythm:'<rect x="2" y="2" width="6" height="6" rx="1.5"/><rect x="10" y="2" width="6" height="6" rx="1.5" class="f"/><rect x="2" y="10" width="6" height="6" rx="1.5" class="f"/><rect x="10" y="10" width="6" height="6" rx="1.5"/>',
 Synths:'<rect x="1.5" y="3" width="15" height="12" rx="1.5"/><path d="M5.5 3v7M9 3v7M12.5 3v7" class="k"/><path d="M5.5 10v5M9 10v5M12.5 10v5"/>',
 Samplers:'<path d="M1.5 9h2l1.5-5 2 10 2-12 2 14 2-9 1.5 4h2" class="w"/>',
 Mixing:'<path d="M4 2v14M9 2v14M14 2v14"/><rect x="2" y="9" width="4" height="3" rx="1" class="f"/><rect x="7" y="4" width="4" height="3" rx="1" class="f"/><rect x="12" y="11" width="4" height="3" rx="1" class="f"/>',
 Effects:'<circle cx="9" cy="9" r="6.5"/><path d="M9 9l3.5-3.5" class="w"/><path d="M9 1v1.5M17 9h-1.5M2.5 9H1M3.3 3.3l1 1M14.7 3.3l-1 1"/>'};
const icon=c=>`<svg class="cico" viewBox="0 0 18 18" aria-hidden="true">${ICON[c]||ICON.Effects}</svg>`;
function drawShelf(){
  const box=shelfEl.querySelector('.cards');
  const cats=[...CATS,...new Set(R.types.filter(d=>d.type!==STATIC).map(d=>d.meta.cat||'Other').filter(c=>!CATS.includes(c)))];
  box.innerHTML=cats.map(cat=>{
    const ts=R.types.filter(d=>(d.meta.cat||'Other')===cat&&d.type!==STATIC);if(!ts.length)return'';
    const inRack=R.units.filter(u=>(u.meta.cat||'Other')===cat).length;
    return`<details class="cat" name="shelfcat" data-cat="${cat}"${openCat===cat?' open':''}><summary><span>${icon(cat)}${cat}</span><small>${ts.length} unit${ts.length>1?'s':''}${inRack?` · ${inRack} in rack`:''}</small></summary><div class="catlist">${ts.map(d=>{
      const m=d.meta,n=R.units.filter(u=>u.type===d.type).length,full=d.single&&n>0;
      return`<div class="card${full?' in':''}" data-type="${d.type}" draggable="${!full}" title="${full?'Already in the rack':'Drag into the rack'}">
        <div class="chead"><b>${m.name}</b><small>${m.sub}</small></div>
        <div class="spot">${mini(m)}<div class="plank"></div></div>
        <div class="cfoot"><span class="tag">${full?'In the rack':n?`${n} in the rack`:'Drag me in'}</span>
        ${full?'':`<button class="pill" data-add="${d.type}" aria-label="Add a ${m.name} to the rack">Add</button>`}</div>
      </div>`}).join('')}</div></details>`}).join('');
  box.querySelectorAll('details').forEach(dl=>dl.addEventListener('toggle',()=>{
    if(dl.open){openCat=dl.dataset.cat;box.querySelectorAll('details[open]').forEach(o=>{if(o!==dl)o.open=false})}
    else if(openCat===dl.dataset.cat)openCat=null;
  }));
}

R.boot=data=>{
  let s=data&&data.rack;
  if(!s){try{s=JSON.parse(localStorage.getItem(KEY))}catch(e){}}
  if(s&&s.patch)R.patch={lines:s.patch.lines||{},aux:s.patch.aux||{}};
  if(s&&s.song&&R.song)Object.assign(R.song,s.song,{pos:0});
  if(s&&s.auto&&R.auto)Object.assign(R.auto,s.auto);
  if(s){R.mains=s.mains??true;R.bpm=s.bpm??R.bpm;R.swing=s.swing??R.swing;R.vol=s.vol??R.vol}
  if(s&&s.v===2){
    (s.units||[]).forEach(d=>{const m=/-(\d+)$/.exec(d.id||'');if(m)seq=Math.max(seq,+m[1])});
    (s.units||[]).forEach(d=>create(d.type,d));
    R.order=(s.order||[]).filter(byId);R.power=s.power||{};R.min=s.min||{};
  }else if(s&&s.units)R.legacy=s.units;
  if(s&&s.lim)Object.assign(R.limS,s.lim);
  if(!R.hasType(STATIC))create(STATIC);
  const d0=R.units.find(u=>u.type===STATIC).id;R.order=[d0,...R.order.filter(id=>id!==d0)];
  rackEl=document.getElementById('rack');shelfEl=document.getElementById('shelf');
  wireRack();R.layout();
  R.onBoot&&R.onBoot();
  window.claude?.hot?.snapshot?.(()=>({rack:R.snapshot()}));
};

/* Knob: drag up/down, Shift for fine, wheel, arrows, double-click resets */
R.ctls={};
R.knob=(host,o)=>{
  const min=o.min??0,max=o.max??100,def=o.def??o.value;
  const w=document.createElement('div');w.className='kw'+(o.cls?' '+o.cls:'');
  w.innerHTML=`<div class="knob" tabindex="0" role="slider" aria-valuemin="${min}" aria-valuemax="${max}" style="--s:${o.size||36}px"><div class="cap"></div></div>${o.label?`<span>${o.label}</span>`:''}`;
  host.appendChild(w);
  const k=w.firstChild;k.setAttribute('aria-label',o.aria||o.label||'');
  let v=o.value;const sec0=host.closest&&host.closest('section.unit'),ckey=(sec0?sec0.id:'rack')+':'+(o.aria||o.label||'');
  const set=(x,emit)=>{
    v=Math.round(Math.min(max,Math.max(min,x)));
    k.style.setProperty('--r',((v-min)/(max-min)*270-135)+'deg');
    const txt=o.fmt?o.fmt(v):String(v);
    k.setAttribute('aria-valuenow',v);k.setAttribute('aria-valuetext',txt);k.title=(o.label||'')+' '+txt;
    if(emit){o.onInput(v);if(emit!=='auto')R.ctlInput&&R.ctlInput(ckey,v)}
  };
  R.ctls[ckey]=x=>set(x,'auto');
  let y0=null,v0=0;
  let moved=0;
  k.addEventListener('pointerdown',e=>{e.preventDefault();k.setPointerCapture(e.pointerId);y0=e.clientY;v0=v;moved=0;k.focus()});
  k.addEventListener('pointermove',e=>{if(y0===null)return;moved=Math.max(moved,Math.abs(y0-e.clientY));set(v0+(y0-e.clientY)*(max-min)/(e.shiftKey?600:160),true)});
  const end=()=>{if(y0!==null){y0=null;R.save()}};
  /* on a phone, a tap (not a drag) opens a big slider for this knob */
  k.addEventListener('pointerup',e=>{if(e.pointerType==='touch'&&moved<5&&R.touchKnob)R.touchKnob({label:o.aria||o.label||'',min,max,def,fmt:o.fmt,get:()=>v,set:x=>set(x,true)})});
  k.addEventListener('pointerup',end);k.addEventListener('pointercancel',end);
  k.addEventListener('wheel',e=>{e.preventDefault();set(v-Math.sign(e.deltaY)*Math.max(1,(max-min)/50),true);R.save()},{passive:false});
  k.addEventListener('dblclick',()=>{set(def,true);R.save()});
  k.addEventListener('keydown',e=>{const d={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];if(d){e.preventDefault();e.stopPropagation();set(v+d*Math.max(1,(max-min)/50),true);R.save()}});
  set(v);
  return{set:x=>set(x),get:()=>v,el:w};
};
return R;
})();
