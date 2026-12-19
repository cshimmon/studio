/* Shared drum machine engine. A drum unit is built from a config:
   {id, brand, sub, inst:[{id,code,name,k?}] (first is accent 'ac'), presets, start:[preset names],
    voices:H=>({id:(t,v,tuneMult,decayMult)=>...})}  H gives ac, out and synth helpers. */
Rack.drumType=cfg=>Rack.defType({type:cfg.id,meta:{name:cfg.brand,sub:cfg.sub,tag:cfg.tag,face:cfg.face,hot:cfg.hot,kind:cfg.kind,cheeks:cfg.cheeks,cat:cfg.cat||'Rhythm'},make:id=>Rack.drumUnit(cfg,id)});
Rack.drumUnit=(cfg,id)=>{
const R=Rack,INST=cfg.inst,IDS=INST.map(i=>i.id),VO=IDS.slice(1),LET='ABCDEFGH',N=INST.length;
const KN=cfg.knobs||[['l','Level',80],['t','Tune',50],['d','Decay',50]];
const blank=()=>Object.fromEntries(IDS.map(id=>[id,Array(16).fill(0)]));
const P=s=>[...s].map(c=>c==='x'?1:0);
const PRESETS=cfg.presets;
const fill=(p,name)=>{const d=PRESETS[name];IDS.forEach(id=>p[id]=d[id]?P(d[id]):Array(16).fill(0))};

const U={id,state:null};
let ac,out,vout,nb,V,pending=null,shown=-1,el,knobs=[],stepBtns=[],leds=[],painting=null;
const S=()=>U.state,cur=()=>S().pats[S().cur];

U.load=s=>{
  const d={cur:0,sel:'bd',vol:80,acc:70,shuf:50,plen:Array(8).fill(16),pats:Array.from({length:8},blank),p:{}};
  if(s&&s.pats){Object.assign(d,s);d.pats=d.pats.map(p=>Object.assign(blank(),p))}
  else (cfg.start||[]).forEach((n,i)=>fill(d.pats[i],n));
  VO.forEach(id=>d.p[id]=Object.assign({l:80,t:50,d:50,m:0,sh:0},d.p[id]));
  if(!Array.isArray(d.plen))d.plen=Array(8).fill(16);if(d.shuf==null)d.shuf=50;
  if(!IDS.includes(d.sel))d.sel=VO[0];
  U.state=d;
};

/* ---- synth helpers ---- */
function env(t,peak,dec){const g=ac.createGain();g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(peak,0.0002),t+0.002);g.gain.exponentialRampToValueAtTime(0.0001,t+dec);g.connect(vout);return g}
function osc(type,f,t,end,dest){const o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);o.connect(dest);o.start(t);o.stop(end);return o}
function noise(t,end,dest){const s=ac.createBufferSource();s.buffer=nb;s.connect(dest);s.start(t);s.stop(end)}
function filt(type,f,q,dest){const b=ac.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.connect(dest);return b}
function metal(t,v,dec,bp,hp,tm,ratios){const g=env(t,v,dec),h=filt('highpass',hp,0.8,g),b=filt('bandpass',bp,0.6,h);ratios.forEach(r=>osc('square',r*tm,t,t+dec+0.1,b));return g}
const H={get ac(){return ac},get out(){return vout},env,osc,noise,filt,metal,store:{},state:()=>U.state,unit:U};

U.initAudio=(a,m,n)=>{ac=a;nb=n;out=ac.createGain();out.gain.value=S().vol/100;out.connect(m);vout=out;if(cfg.post){vout=ac.createGain();cfg.post(ac,vout,out)}V=cfg.voices(H);cfg.ready&&cfg.ready(H)};
const mult=x=>2**((x-50)/50);
const voice=(id,t,boost=1)=>{const q=S().p[id];V[id](t,q.l/100*0.75*boost,mult(q.t),mult(q.d))};
const audition=id=>{if(id==='ac'||R.playing)return;R.wake();voice(id,ac.currentTime+0.01)};

const len=()=>S().plen[S().cur]||16;
U.schedule=(s0,t,d,abs)=>{
  const st=S(),p=cur(),s=(abs??s0)%len(),boost=p.ac[s]?1+st.acc/100*0.8:1;
  VO.forEach(id=>{const v=p[id][s];if(!v||st.p[id].m)return;
    const tt=t+(st.p[id].sh&&s%2?st.shuf/100*d*0.5:0);
    if(v===2)voice(id,tt-0.018,boost*0.55);voice(id,tt,boost)});
};
U.noteOn=(m,v)=>{const id=VO[((m-36)%VO.length+VO.length)%VO.length];voice(id,ac.currentTime+0.005,0.6+v)};
U.bar=()=>{if(pending!==null){S().cur=pending;pending=null;render();R.save()}};
U.halt=U.bar;
U.show=(s,a)=>{if(shown>=0)leds[shown].classList.remove('on');shown=s<0?-1:(a??s)%len();if(shown>=0)leds[shown].classList.add('on')};

/* ---- UI ---- */
U.mount=host=>{
  el=host;
  const cols=`style="grid-template-columns:repeat(${N},minmax(0,1fr))"`;
  host.innerHTML=`<div class="ear"></div><div class="face">
  <div class="dr-top"><div class="brand"><b>${cfg.brand}</b><small>${cfg.sub}</small></div><div class="dr-knobs" ${cols}></div></div>
  <div class="mid">
    <div class="pads">${[...LET].map((l,i)=>`<button class="pad" data-pt="${i}" aria-label="Pattern ${l}">${l}</button>`).join('')}</div>
    <div class="lcd dr-lcd"></div>
    <div class="tools"><select class="tb" data-len aria-label="Pattern length">${Array.from({length:16},(_,i)=>`<option value="${16-i}">${16-i} steps</option>`).join('')}</select><button class="tb" data-a="sh" title="Shuffle the selected drum's off-beats">Shuffle</button><select class="tb" aria-label="Load a preset into this pattern"><option value="">Preset</option>${Object.keys(PRESETS).map(n=>`<option>${n}</option>`).join('')}</select><button class="tb" data-a="rnd">Random</button><button class="tb" data-a="clr">Clear</button></div>
    <div class="uvol"></div>
  </div>
  <div class="steps">${Array.from({length:16},(_,s)=>`<div class="sw"><span class="ld"></span><button class="stp${Math.floor(s/4)%2?' g2':''}" data-s="${s}" aria-label="Step ${s+1}">${s+1}</button></div>`).join('')}</div>
  <div class="dr-inst" ${cols}>${INST.map(i=>`<button class="ib" data-i="${i.id}" title="${i.name}${i.id==='ac'?'':'. Shift-click to mute'}">${i.code}</button>`).join('')}</div>
  </div><div class="ear"></div>`;

  const kn=host.querySelector('.dr-knobs');
  INST.forEach(ins=>{
    const c=document.createElement('div');c.className='col';c.dataset.c=ins.id;
    c.innerHTML=`<button class="colh" data-i="${ins.id}">${ins.code}<small>${ins.name}</small></button>`;kn.appendChild(c);
    if(ins.id==='ac')knobs.push({k:R.knob(c,{label:'Total',aria:cfg.brand+' total accent',value:S().acc,def:70,size:40,onInput:v=>S().acc=v}),f:()=>S().acc});
    else (ins.k||KN).forEach(([key,lab,def])=>knobs.push({
      k:R.knob(c,{label:lab,aria:ins.name+' '+lab.toLowerCase(),value:S().p[ins.id][key],def,size:32,onInput:v=>S().p[ins.id][key]=v}),
      f:()=>S().p[ins.id][key]}));
  });
  knobs.push({k:R.knob(host.querySelector('.uvol'),{label:'Shuffle',aria:'Shuffle amount',value:S().shuf,def:50,size:34,fmt:v=>v+'%',onInput:v=>S().shuf=v}),f:()=>S().shuf});
  knobs.push({k:R.knob(host.querySelector('.uvol'),{label:'Volume',aria:'Volume',value:S().vol,def:80,size:48,onInput:v=>{S().vol=v;if(out)out.gain.value=v/100}}),f:()=>S().vol});

  stepBtns=[...host.querySelectorAll('.stp')];leds=[...host.querySelectorAll('.ld')];
  const steps=host.querySelector('.steps');
  const paint=b=>{const id=S().sel,s=+b.dataset.s;cur()[id][s]=painting;b.classList.toggle('on',!!painting);if(painting)audition(id)};
  steps.addEventListener('pointerdown',e=>{const b=e.target.closest('.stp');if(!b)return;e.preventDefault();R.remember();const cv=cur()[S().sel][b.dataset.s];
    if((e.shiftKey||R.shift)&&S().sel!=='ac'){cur()[S().sel][b.dataset.s]=cv===2?1:2;render();R.save();if(cv!==2)audition(S().sel);return}
    painting=cv?0:1;paint(b)});
  steps.addEventListener('pointerover',e=>{if(painting===null)return;const b=e.target.closest('.stp');if(b)paint(b)});
  addEventListener('pointerup',()=>{if(painting!==null&&el.isConnected){painting=null;render();R.save()}});
  steps.addEventListener('click',e=>{const b=e.target.closest('.stp');if(!b||e.detail!==0)return;R.remember();painting=cur()[S().sel][b.dataset.s]?0:1;paint(b);painting=null;render();R.save()});

  host.addEventListener('click',e=>{
    const i=e.target.closest('[data-i]');
    if(i){const id=i.dataset.i;
      if((e.shiftKey||R.shift)&&id!=='ac')S().p[id].m^=1;
      else{S().sel=id;if(e.detail)audition(id)}
      render();R.save();return}
    const pt=e.target.closest('[data-pt]');
    if(pt){const n=+pt.dataset.pt;
      if(e.altKey&&n!==S().cur){R.remember();S().pats[n]=JSON.parse(JSON.stringify(cur()))}
      if(R.playing&&n!==S().cur)pending=n;else{S().cur=n;pending=null}
      render();R.save();return}
    const a=e.target.closest('[data-a]');
    if(a&&a.dataset.a==='sh'){if(S().sel!=='ac'){S().p[S().sel].sh^=1;render();R.save()}return}
    if(a){R.remember();
      if(a.dataset.a==='clr')S().pats[S().cur]=blank();
      else{const d=cfg.density||{},p=cur();IDS.forEach(id=>p[id]=Array.from({length:16},()=>Math.random()<(d[id]??.08)?1:0));if(p.bd)p.bd[0]=1}
      render();R.save()}
  });
  if(cfg.extra)cfg.extra(host.querySelector('.tools'),H);
  host.querySelector('[data-len]').addEventListener('change',e=>{R.remember();S().plen[S().cur]=+e.target.value;render();R.save()});
  host.querySelector('select:not([data-len])').addEventListener('change',e=>{if(!e.target.value)return;R.remember();fill(cur(),e.target.value);e.target.value='';render();R.save()});
};

function render(){
  const st=S(),p=cur();
  const L=len();stepBtns.forEach((b,s)=>{b.classList.toggle('on',!!p[st.sel][s]);b.classList.toggle('flam',p[st.sel][s]===2);b.classList.toggle('past',s>=L)});
  el.querySelector('[data-len]').value=String(L);
  const shb=el.querySelector('[data-a="sh"]');shb.setAttribute('aria-pressed',st.sel!=='ac'&&!!st.p[st.sel].sh);shb.disabled=st.sel==='ac';
  el.querySelectorAll('.ib').forEach(b=>{const id=b.dataset.i;b.setAttribute('aria-pressed',id===st.sel);b.classList.toggle('has',p[id].some(Boolean));b.classList.toggle('mut',id!=='ac'&&!!st.p[id].m)});
  el.querySelectorAll('.col').forEach(c=>c.classList.toggle('sel',c.dataset.c===st.sel));
  el.querySelectorAll('.pad').forEach(b=>{const n=+b.dataset.pt;b.setAttribute('aria-pressed',n===st.cur);b.classList.toggle('pend',n===pending)});
  const ins=INST.find(i=>i.id===st.sel);
  el.querySelector('.dr-lcd').innerHTML=`<span>PTN ${LET[st.cur]}${pending!==null?' &gt; '+LET[pending]:''}</span><span>${ins.code} ${ins.name.toUpperCase()}${ins.id!=='ac'&&st.p[ins.id].m?' MUTED':''}</span>`;
  knobs.forEach(o=>o.k.set(o.f()));
  if(out)out.gain.value=st.vol/100;
  cfg.onRender&&cfg.onRender(H,el);
}
U.render=render;
return U;
};
