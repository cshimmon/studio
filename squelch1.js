/* SQUELCH-1 bass sequencer: mono saw/square, 24 dB resonant low-pass, accent and slide */
(()=>{
const R=Rack;
const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B','C'];
const mk=(n=0,o=0,a=0,s=0,r=0)=>({n,o,a,s,r});
const blank=()=>Array.from({length:16},()=>mk(0,0,0,0,1));
const DEMO=()=>[mk(0),mk(0,1,1),mk(0,0,0,0,1),mk(3,0,0,1),mk(5),mk(0,0,1),mk(0,0,0,0,1),mk(7,0,1,1),mk(10,-1),mk(0),mk(0,1,0,1),mk(3,1),mk(0,0,1),mk(5,0,0,1),mk(7),mk(3,0,1)];
function randomPat(){const sc=[0,3,5,7,10,12],r=Math.random;return Array.from({length:16},(_,i)=>mk(sc[r()*sc.length|0],r()<.2?1:r()<.1?-1:0,r()<.25?1:0,r()<.22?1:0,i&&r()<.22?1:0))}
const KDEF={tune:50,cut:28,res:72,env:62,dec:42,acc:65};

Rack.defType({type:'squelch',meta:{name:'SQUELCH-1',sub:'Bass sequencer',tag:'Bass',face:'linear-gradient(180deg,#652434,#4c1a26)',hot:'#ffc23a',kind:'bass',cat:'Synths'},make:id=>{
const U={id,state:null};
let ac,out,osc,f1,f2,vca,el,knobs=[],cells=[],leds=[],shown=-1,pending=null,active=false;
const S=()=>U.state,cur=()=>S().pats[S().cur],sel=()=>cur()[S().sel];

U.load=s=>{
  const d={cur:0,sel:0,vol:75,wave:'sawtooth',k:{...KDEF},pats:Array.from({length:8},blank)};
  if(s&&s.pats){Object.assign(d,s);d.k=Object.assign({...KDEF},s.k)}
  else{d.pats[0]=DEMO();d.pats[1]=randomPat()}
  U.state=d;
};

/* ---- audio ---- */
U.initAudio=(a,m)=>{
  ac=a;out=ac.createGain();out.connect(m);
  osc=ac.createOscillator();osc.frequency.value=65;
  f1=ac.createBiquadFilter();f1.type='lowpass';f2=ac.createBiquadFilter();f2.type='lowpass';
  vca=ac.createGain();vca.gain.value=0;
  const sh=ac.createWaveShaper(),c=new Float32Array(1024);
  for(let i=0;i<1024;i++){const x=i/511.5-1;c[i]=Math.tanh(x*2.2)/Math.tanh(2.2)}sh.curve=c;
  osc.connect(f1);f1.connect(f2);f2.connect(vca);vca.connect(sh);sh.connect(out);osc.start();apply();
};
function apply(){if(!osc)return;const k=S().k;f1.Q.value=1+k.res/100*17;f2.Q.value=0.6+k.res/100*3;osc.type=S().wave;out.gain.value=S().vol/100}
const base=()=>40*2**(S().k.cut/100*8.3);
const hz=x=>440*2**((36+x.n+12*x.o+(S().k.tune-50)/50*6-69)/12);
function note(x,t,dur,glide,hold){
  const k=S().k,amp=0.55*(x.a?1+k.acc/100*0.7:1),g=vca.gain,fr=osc.frequency;
  fr.cancelScheduledValues(t);
  if(glide)fr.setTargetAtTime(hz(x),t,0.022);else fr.setValueAtTime(hz(x),t);
  g.cancelScheduledValues(t);
  if(glide)g.setTargetAtTime(amp,t,0.01);
  else{
    g.setValueAtTime(0,t);g.linearRampToValueAtTime(amp,t+0.003);g.setTargetAtTime(amp*0.55,t+0.004,0.25);
    const b=base(),ea=k.env/100*(x.a?1+k.acc/100:1),pk=Math.min(b*(1+ea*14),17000),tau=x.a?0.045+k.dec/100*0.08:0.03+k.dec/100*0.45;
    [f1,f2].forEach(fl=>{const q=fl.frequency;q.cancelScheduledValues(t);q.setValueAtTime(pk,t);q.setTargetAtTime(b,t+0.002,tau)});
  }
  if(!hold)g.setTargetAtTime(0,t+dur*0.55,0.007);
}
const audition=x=>{if(R.playing||x.r)return;R.wake();note(x,ac.currentTime+0.01,0.35,false,false)};

U.schedule=(s,t,dur)=>{
  const p=cur(),x=p[s],pv=p[(s+15)%16];
  if(x.r){vca.gain.cancelScheduledValues(t);vca.gain.setTargetAtTime(0,t,0.007);return}
  note(x,t,dur,!!(pv.s&&!pv.r),!!x.s);
};
let heldM=null;
U.noteOn=(m)=>{if(!vca)return;const rel=m-36,x={n:((rel%12)+12)%12,o:Math.floor(rel/12),a:0,s:0,r:0};heldM=m;note(x,ac.currentTime+0.005,8,false,true)};
U.noteOff=m=>{if(m===heldM&&vca){const n=ac.currentTime;vca.gain.cancelScheduledValues(n);vca.gain.setTargetAtTime(0,n,0.01)}};
U.bar=()=>{if(pending!==null){S().cur=pending;pending=null;render();R.save()}};
U.halt=()=>{if(vca){const n=ac.currentTime;vca.gain.cancelScheduledValues(n);vca.gain.setTargetAtTime(0,n,0.01)}U.bar()};
U.show=s=>{if(shown>=0)leds[shown].classList.remove('on');shown=s;if(s>=0)leds[s].classList.add('on')};

/* ---- UI ---- */
const WHITE=[0,2,4,5,7,9,11,12],BLACK=[[1,1],[3,2],[6,4],[8,5],[10,6]];
U.mount=host=>{
  el=host;
  host.innerHTML=`<div class="ear"></div><div class="face">
  <div class="sq-top"><div class="brand"><b>SQUELCH-1</b><small>Bass sequencer</small></div><div class="sq-knobs"></div>
    <div class="wave">Wave<div><button data-w="sawtooth">Saw</button><button data-w="square">Square</button></div></div><div class="uvol"></div></div>
  <div class="mid">
    <div class="pads">${Array.from({length:8},(_,i)=>`<button class="pad" data-pt="${i}" aria-label="Pattern ${i+1}">${i+1}</button>`).join('')}</div>
    <div class="lcd sq-lcd"></div>
    <div class="tools"><button class="tb" data-a="rnd">Random</button><button class="tb" data-a="clr">Clear</button></div>
  </div>
  <div class="steps">${Array.from({length:16},(_,s)=>`<div class="sw"><span class="ld"></span><button class="ns" data-s="${s}"></button></div>`).join('')}</div>
  <div class="sq-edit">
    <div class="kb">${WHITE.map(n=>`<button class="wk" data-n="${n}" aria-label="${NN[n]}">${NN[n]}</button>`).join('')}${BLACK.map(([n,p])=>`<button class="bk" data-n="${n}" style="left:${p*38-13}px" aria-label="${NN[n]}"></button>`).join('')}</div>
    <div class="ebs"><button class="eb" data-f="dn">Down</button><button class="eb" data-f="up">Up</button><button class="eb" data-f="a">Accent</button><button class="eb" data-f="s">Slide</button><button class="eb" data-f="r">Rest</button></div>
    <p>Pick a step, then a key. The cursor moves on so you can play a line in.</p>
  </div>
  </div><div class="ear"></div>`;

  const kn=host.querySelector('.sq-knobs');
  [['tune','Tuning'],['cut','Cutoff'],['res','Resonance'],['env','Env mod'],['dec','Decay'],['acc','Accent']].forEach(([key,lab])=>knobs.push({
    k:R.knob(kn,{label:lab,aria:'Squelch-1 '+lab.toLowerCase(),value:S().k[key],def:KDEF[key],size:46,onInput:v=>{S().k[key]=v;apply()}}),f:()=>S().k[key]}));
  knobs.push({k:R.knob(host.querySelector('.uvol'),{label:'Volume',aria:'Volume',value:S().vol,def:75,size:52,onInput:v=>{S().vol=v;apply()}}),f:()=>S().vol});
  cells=[...host.querySelectorAll('.ns')];leds=[...host.querySelectorAll('.ld')];

  host.addEventListener('pointerdown',()=>active=true);
  addEventListener('pointerdown',e=>{if(!el.contains(e.target))active=false},true);
  host.addEventListener('click',e=>{
    const c=e.target.closest('[data-s]');if(c){S().sel=+c.dataset.s;render();if(e.detail)audition(sel());R.save();return}
    const k=e.target.closest('[data-n]');if(k){setNote(+k.dataset.n);return}
    const f=e.target.closest('[data-f]');if(f){flag(f.dataset.f);return}
    const w=e.target.closest('[data-w]');if(w){S().wave=w.dataset.w;apply();render();R.save();return}
    const pt=e.target.closest('[data-pt]');
    if(pt){const n=+pt.dataset.pt;
      if(e.altKey&&n!==S().cur){R.remember();S().pats[n]=JSON.parse(JSON.stringify(cur()))}
      if(R.playing&&n!==S().cur)pending=n;else{S().cur=n;pending=null}
      render();R.save();return}
    const a=e.target.closest('[data-a]');
    if(a){R.remember();S().pats[S().cur]=a.dataset.a==='clr'?blank():randomPat();render();R.save()}
  });
  const KM={a:0,w:1,s:2,e:3,d:4,f:5,t:6,g:7,y:8,h:9,u:10,j:11,k:12};
  addEventListener('keydown',e=>{
    if(!active||!el.isConnected||e.isComposing||e.target.isContentEditable||e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.target.getAttribute?.('role')==='slider')return;
    const key=e.key.toLowerCase();
    if(key in KM){e.preventDefault();setNote(KM[key])}
    else if(key==='z')flag('dn');else if(key==='x')flag('up');else if(key==='c')flag('a');else if(key==='v')flag('s');
    else if(key==='backspace'||key==='delete'){e.preventDefault();flag('r')}
    else if(key==='arrowleft'||key==='arrowright'){e.preventDefault();S().sel=(S().sel+(key==='arrowright'?1:15))%16;render()}
  });
};
function setNote(n){R.remember();const x=sel();x.n=n;x.r=0;audition(x);S().sel=(S().sel+1)%16;render();R.save()}
function flag(f){R.remember();const x=sel();
  if(f==='dn')x.o=x.o===-1?0:-1;else if(f==='up')x.o=x.o===1?0:1;else x[f]^=1;
  render();R.save()}

function render(){
  const st=S(),p=cur(),x=p[st.sel];
  cells.forEach((b,s)=>{const c=p[s];
    b.className='ns'+(c.r?' rest':'')+(s===st.sel?' sel':'');
    b.innerHTML=c.r?'<span class="nn">-</span><span></span><span class="fl">rest</span>':`<span class="nn">${NN[c.n]}</span><span class="oc">${c.o>0?'UP':c.o<0?'DN':''}</span><span class="fl">${c.a?'<i>A</i>':''}${c.s?'<i>S</i>':''}</span>`;
    b.setAttribute('aria-label',`Step ${s+1}: ${c.r?'rest':NN[c.n]+(c.o>0?' up':c.o<0?' down':'')+(c.a?', accent':'')+(c.s?', slide':'')}`)});
  el.querySelector('.sq-lcd').innerHTML=`<span>PTN ${st.cur+1}${pending!==null?' &gt; '+(pending+1):''}</span><span>STEP ${String(st.sel+1).padStart(2,'0')}</span><span>${x.r?'REST':NN[x.n]+(x.o>0?' UP':x.o<0?' DN':'')}${x.a?' ACC':''}${x.s?' SLD':''}</span>`;
  const pr={dn:x.o<0,up:x.o>0,a:!!x.a,s:!!x.s,r:!!x.r};
  el.querySelectorAll('[data-f]').forEach(b=>b.setAttribute('aria-pressed',pr[b.dataset.f]));
  el.querySelectorAll('[data-n]').forEach(b=>b.classList.toggle('cur',!x.r&&+b.dataset.n===x.n));
  el.querySelectorAll('[data-w]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.w===st.wave));
  el.querySelectorAll('.pad').forEach(b=>{const n=+b.dataset.pt;b.setAttribute('aria-pressed',n===st.cur);b.classList.toggle('pend',n===pending)});
  knobs.forEach(o=>o.k.set(o.f()));
  apply();
}
U.render=render;
return U;
}});
})();
