/* Shared polyphonic synth engine with a 16-step chord sequencer.
   cfg: {id, brand, sub, tag, face, hot, base (midi of C), knobs:[[key,label,def,fmt?]], patches:[{n, k:{...}}],
         voice:(H,hz,t,len,vel,k,patch)=>void, fx?:(H,inNode,outNode)=>{apply?}, demo:()=>steps} */
Rack.synthType=cfg=>Rack.defType({type:cfg.id,meta:{name:cfg.brand,sub:cfg.sub,tag:cfg.tag,face:cfg.face,hot:cfg.hot,kind:'synth',cat:'Synths'},make:id=>Rack.synthUnit(cfg,id)});
Rack.synthStep=(n=0,o=0,c=0,a=0,t=0,r=0)=>({n,o,c,a,t,r});
Rack.synthUnit=(cfg,id)=>{
const R=Rack,NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B','C'];
const CH=[{l:'',iv:[0]},{l:'maj',iv:[0,4,7]},{l:'min',iv:[0,3,7]},{l:'7',iv:[0,4,7,10]},{l:'m7',iv:[0,3,7,10]},{l:'sus4',iv:[0,5,7]},{l:'5th',iv:[0,7,12]}];
const mk=R.synthStep,blank=()=>Array.from({length:16},()=>mk(0,0,0,0,0,1));
const patchK=i=>({...cfg.patches[i].k});
const U={id,state:null};
let ac,out,bus,fx=null,el,knobs=[],cells=[],leds=[],shown=-1,pending=null,active=false,live=[];
const S=()=>U.state,cur=()=>S().pats[S().cur],sel=()=>cur()[S().sel];

U.load=s=>{
  const d={cur:0,sel:0,vol:75,patch:0,arp:0,arpr:0,arpo:1,k:patchK(0),pats:Array.from({length:8},blank)};
  if(s&&s.pats){Object.assign(d,s);d.k=Object.assign(patchK(d.patch||0),s.k)}else{d.pats[0]=cfg.demo();d.pats[1]=cfg.demo2?cfg.demo2():randomPat()}
  U.state=d;
};
function randomPat(){const sc=[0,2,3,5,7,8,10],r=Math.random;return Array.from({length:16},(_,i)=>mk(sc[r()*sc.length|0],r()<.15?1:0,r()<.3?(1+(r()*6|0)):0,r()<.2?1:0,r()<.25?1:0,i&&r()<.35?1:0))}

/* ---- audio ---- */
const H={get ac(){return ac},get bus(){return bus},k:()=>S().k,
  osc:(type,f,t,end,dest)=>{const o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);o.connect(dest);o.start(t);o.stop(end);return o},
  filt:(type,f,q,dest)=>{const b=ac.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;if(dest)b.connect(dest);return b},
  /* amp envelope into the unit bus; returns the gain so a voice can be stopped */
  amp:(t,len,vel,a,d,s,r)=>{const g=ac.createGain(),p=g.gain;p.setValueAtTime(0,t);p.linearRampToValueAtTime(vel,t+a);p.setTargetAtTime(vel*s,t+a,d/3);
    const off=t+Math.max(len,a+0.01);p.setTargetAtTime(0,off,r/4);g.connect(bus);live.push({g,end:off+r*1.5});return{g,end:off+r*1.6}}};
U.initAudio=(a,m)=>{
  ac=a;out=ac.createGain();out.gain.value=S().vol/100;out.connect(m);bus=ac.createGain();
  if(cfg.fx)fx=cfg.fx(H,bus,out);else bus.connect(out);
};
const hz=midi=>440*2**((midi-69)/12);
const ARP=['Off','Up','Down','Up-down','Random'],RATE=[{l:'1/16',m:1},{l:'1/32',m:.5},{l:'1/8',m:2}];
function play(x,t,len,dur){
  const st=S(),base=(cfg.base||48)+x.n+12*x.o,vel=x.a?1:0.68,p=cfg.patches[st.patch];
  let ivs=CH[x.c].iv;
  if(st.arp&&dur){
    let ns=[...ivs];if(st.arpo>1)ns=ns.concat(ivs.map(i=>i+12));
    if(st.arp===2)ns.reverse();else if(st.arp===3&&ns.length>2)ns=ns.concat(ns.slice(1,-1).reverse());
    const sl=dur*RATE[st.arpr].m,n=Math.max(1,Math.round(len/0.9/sl));
    for(let i=0;i<n;i++){const iv=st.arp===4?ns[Math.random()*ns.length|0]:ns[i%ns.length];cfg.voice(H,hz(base+iv),t+i*sl,sl*0.8,vel*(i?0.85:1),st.k,p)}
  }else ivs.forEach(iv=>cfg.voice(H,hz(base+iv),t,len,vel*(x.c?0.62:1),st.k,p));
  const now=ac.currentTime;live=live.filter(v=>v.end>now);
}
U.schedule=(s,t,dur)=>{
  const p=cur(),x=p[s],pv=p[(s+15)%16];
  if(x.r||(pv.t&&!pv.r&&s!==0))return;
  let L=1;while(L<16&&p[(s+L-1)%16].t&&!p[(s+L)%16].r)L++;
  play(x,t,dur*L*0.9,dur);
};
U.bar=()=>{if(pending!==null){S().cur=pending;pending=null;render();R.save()}};
U.halt=()=>{if(ac){const n=ac.currentTime;live.forEach(v=>{v.g.gain.cancelScheduledValues(n);v.g.gain.setTargetAtTime(0,n,0.02)});live=[]}U.bar()};
U.show=s=>{if(shown>=0&&leds[shown])leds[shown].classList.remove('on');shown=s;if(s>=0&&leds[s])leds[s].classList.add('on')};
const heldN={};
U.noteOn=(m,v)=>{if(!ac)return;const b=live.length;cfg.voice(H,hz(m),ac.currentTime+0.005,8,0.5+v*0.5,S().k,cfg.patches[S().patch]);heldN[m]=live.slice(b)};
U.noteOff=m=>{const n=ac.currentTime;(heldN[m]||[]).forEach(v=>{v.g.gain.cancelScheduledValues(n);v.g.gain.setTargetAtTime(0,n,0.08)});delete heldN[m]};
const audition=x=>{if(R.playing||x.r)return;R.wake();play(x,ac.currentTime+0.01,0.4)};

/* ---- UI ---- */
const WHITE=[0,2,4,5,7,9,11,12],BLACK=[[1,1],[3,2],[6,4],[8,5],[10,6]];
U.mount=host=>{
  el=host;
  host.innerHTML=`<div class="ear"></div><div class="face">
  <div class="sq-top"><div class="brand"><b>${cfg.brand}</b><small>${cfg.sub}</small></div>
    <div class="patch"><div class="lcd plcd"></div><div class="pbtns"><button class="hbtn" data-pd="-1" aria-label="Previous patch">&lsaquo;</button><button class="hbtn" data-pd="1" aria-label="Next patch">&rsaquo;</button></div></div>
    <div class="sq-knobs"></div><div class="uvol"></div></div>
  <div class="mid">
    <div class="pads">${Array.from({length:8},(_,i)=>`<button class="pad" data-pt="${i}" aria-label="Pattern ${i+1}">${i+1}</button>`).join('')}</div>
    <div class="lcd sq-lcd"></div>
    <div class="tools"><button class="tb" data-a="rnd">Random</button><button class="tb" data-a="clr">Clear</button></div>
  </div>
  <div class="steps">${Array.from({length:16},(_,s)=>`<div class="sw"><span class="ld"></span><button class="ns" data-s="${s}"></button></div>`).join('')}</div>
  <div class="sq-edit">
    <div class="kb">${WHITE.map(n=>`<button class="wk" data-n="${n}" aria-label="${NN[n]}">${NN[n]}</button>`).join('')}${BLACK.map(([n,p])=>`<button class="bk" data-n="${n}" style="left:${p*38-13}px" aria-label="${NN[n]}"></button>`).join('')}</div>
    <div class="ebs"><button class="eb" data-f="dn">Down</button><button class="eb" data-f="up">Up</button><button class="eb" data-f="c">Chord</button><button class="eb" data-f="t">Tie</button><button class="eb" data-f="a">Accent</button><button class="eb" data-f="r">Rest</button></div>
    <div class="arp"><label class="fsel">Arp <select data-arp>${ARP.map((a,i)=>`<option value="${i}">${a}</option>`).join('')}</select></label><label class="fsel">Rate <select data-arpr>${RATE.map((a,i)=>`<option value="${i}">${a.l}</option>`).join('')}</select></label><label class="fsel">Range <select data-arpo><option value="1">1 oct</option><option value="2">2 oct</option></select></label></div>
    <p>Pick a step, play a key, then Chord to stack it. Tie holds the note into the next step. Turn on Arp to play chords as arpeggios.</p>
  </div>
  </div><div class="ear"></div>`;
  const kn=host.querySelector('.sq-knobs');
  cfg.knobs.forEach(([key,lab,def,fmt,x])=>knobs.push({k:R.knob(kn,Object.assign({label:lab,aria:cfg.brand+' '+lab.toLowerCase(),value:S().k[key],def,size:42,fmt,onInput:v=>{S().k[key]=v;fx&&fx.apply&&fx.apply(S().k)}},x||{})),f:()=>S().k[key]}));
  knobs.push({k:R.knob(host.querySelector('.uvol'),{label:'Volume',aria:'Volume',value:S().vol,def:75,size:50,onInput:v=>{S().vol=v;if(out)out.gain.value=v/100}}),f:()=>S().vol});
  cells=[...host.querySelectorAll('.ns')];leds=[...host.querySelectorAll('.ld')];
  host.addEventListener('pointerdown',()=>active=true);
  addEventListener('pointerdown',e=>{if(!el.contains(e.target))active=false},true);
  host.addEventListener('click',e=>{
    const c=e.target.closest('[data-s]');if(c){S().sel=+c.dataset.s;render();if(e.detail)audition(sel());R.save();return}
    const k=e.target.closest('[data-n]');if(k){setNote(+k.dataset.n);return}
    const f=e.target.closest('[data-f]');if(f){flag(f.dataset.f);return}
    const pd=e.target.closest('[data-pd]');if(pd){R.remember();const n=cfg.patches.length;S().patch=(S().patch+(+pd.dataset.pd)+n)%n;S().k=patchK(S().patch);render();R.save();audition(sel().r?mk(0):sel());return}
    const pt=e.target.closest('[data-pt]');
    if(pt){const n=+pt.dataset.pt;
      if(e.altKey&&n!==S().cur){R.remember();S().pats[n]=JSON.parse(JSON.stringify(cur()))}
      if(R.playing&&n!==S().cur)pending=n;else{S().cur=n;pending=null}
      render();R.save();return}
    const a=e.target.closest('[data-a]');
    if(a){R.remember();S().pats[S().cur]=a.dataset.a==='clr'?blank():randomPat();render();R.save()}
  });
  [['arp','data-arp'],['arpr','data-arpr'],['arpo','data-arpo']].forEach(([k,a])=>host.querySelector(`[${a}]`).addEventListener('change',e=>{S()[k]=+e.target.value;R.save()}));
  const KM={a:0,w:1,s:2,e:3,d:4,f:5,t:6,g:7,y:8,h:9,u:10,j:11,k:12};
  addEventListener('keydown',e=>{
    if(!active||!el.isConnected||e.ctrlKey||e.metaKey||e.altKey||e.target.isContentEditable||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.target.getAttribute?.('role')==='slider')return;
    const key=e.key.toLowerCase();
    if(key in KM){e.preventDefault();setNote(KM[key])}
    else if(key==='z')flag('dn');else if(key==='x')flag('up');else if(key==='c')flag('c');else if(key==='v')flag('t');else if(key==='b')flag('a');
    else if(key==='backspace'||key==='delete'){e.preventDefault();flag('r')}
    else if(key==='arrowleft'||key==='arrowright'){e.preventDefault();S().sel=(S().sel+(key==='arrowright'?1:15))%16;render()}
  });
};
function setNote(n){R.remember();const x=sel();x.n=n;x.r=0;audition(x);S().sel=(S().sel+1)%16;render();R.save()}
function flag(f){R.remember();const x=sel();
  if(f==='dn')x.o=x.o===-1?0:-1;else if(f==='up')x.o=x.o===1?0:1;else if(f==='c'){x.c=(x.c+1)%CH.length;x.r=0;audition(x)}else x[f]^=1;
  render();R.save()}
const lab=c=>NN[c.n]+(CH[c.c].l?' '+CH[c.c].l:'');
function render(){
  const st=S(),p=cur(),x=p[st.sel];
  cells.forEach((b,s)=>{const c=p[s];
    b.className='ns'+(c.r?' rest':'')+(s===st.sel?' sel':'');
    b.innerHTML=c.r?'<span class="nn">-</span><span></span><span class="fl">rest</span>':`<span class="nn">${NN[c.n]}</span><span class="oc">${CH[c.c].l||(c.o>0?'UP':c.o<0?'DN':'')}</span><span class="fl">${c.a?'<i>A</i>':''}${c.t?'<i>T</i>':''}${c.c&&c.o?`<i>${c.o>0?'U':'D'}</i>`:''}</span>`;
    b.setAttribute('aria-label',`Step ${s+1}: ${c.r?'rest':lab(c)+(c.o>0?' up':c.o<0?' down':'')+(c.a?', accent':'')+(c.t?', tie':'')}`)});
  el.querySelector('.plcd').textContent=String(st.patch+1).padStart(2,'0')+' '+cfg.patches[st.patch].n.toUpperCase();
  el.querySelector('.sq-lcd').innerHTML=`<span>PTN ${st.cur+1}${pending!==null?' &gt; '+(pending+1):''}</span><span>STEP ${String(st.sel+1).padStart(2,'0')}</span><span>${x.r?'REST':lab(x).toUpperCase()+(x.o>0?' UP':x.o<0?' DN':'')}${x.a?' ACC':''}${x.t?' TIE':''}</span>`;
  const pr={dn:x.o<0,up:x.o>0,c:!!x.c,t:!!x.t,a:!!x.a,r:!!x.r};
  el.querySelectorAll('[data-f]').forEach(b=>b.setAttribute('aria-pressed',pr[b.dataset.f]));
  const lit=x.r?[]:CH[x.c].iv.map(i=>x.n+i);
  el.querySelectorAll('[data-n]').forEach(b=>b.classList.toggle('cur',lit.includes(+b.dataset.n)));
  el.querySelectorAll('.pad').forEach(b=>{const n=+b.dataset.pt;b.setAttribute('aria-pressed',n===st.cur);b.classList.toggle('pend',n===pending)});
  knobs.forEach(o=>o.k.set(o.f()));
  el.querySelector('[data-arp]').value=String(st.arp||0);el.querySelector('[data-arpr]').value=String(st.arpr||0);el.querySelector('[data-arpo]').value=String(st.arpo||1);
  if(out)out.gain.value=st.vol/100;fx&&fx.apply&&fx.apply(st.k);
}
U.render=render;
return U;
};
