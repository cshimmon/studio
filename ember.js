/* EMBER VC-2: 2U stereo valve compressor. Goes on an insert point (a desk channel or the master).
   Linked stereo compression, valve warmth, a VU meter with input / compression / output selection,
   and a window onto two dual-triode valves that glow harder as signal passes through them. */
(()=>{
const R=Rack;
const DEF={target:'',gain:40,ratio:35,thr:45,atk:30,rel:40,warm:35,meter:1,byp:0};
const MET=['Input','Compression','Output'];
const ratioOf=v=>2+v/100*8, thrDb=v=>-(v/100*40), gainDb=v=>v/100*30-6;
const atkS=v=>0.0005*Math.pow(600,v/100), relS=v=>0.05*Math.pow(100,v/100);
/* VU scale: -20 to +3, printed like an analogue meter */
const VU=[[-20,-48],[-10,-30],[-7,-20],[-5,-12],[-3,-3],[-2,3],[-1,9],[0,16],[1,25],[2,35],[3,46]];
const vuAng=db=>{if(db<=-20)return-48;for(let i=1;i<VU.length;i++){const[a,x]=VU[i-1],[b,y]=VU[i];if(db<=b)return x+(y-x)*(db-a)/(b-a)}return 46};
const GRS=[[0,46],[1,35],[2,25],[3,16],[5,4],[7,-8],[10,-22],[20,-48]];
const grAng=g=>{g=Math.max(0,Math.min(20,g));for(let i=1;i<GRS.length;i++){const[a,x]=GRS[i-1],[b,y]=GRS[i];if(g<=b)return x+(y-x)*(g-a)/(b-a)}return-48};

R.defType({type:'ember',single:true,fx:true,meta:{name:'EMBER VC-2',sub:'Stereo valve compressor',tag:'Valve',face:'linear-gradient(180deg,#2f2925,#1f1a17)',hot:'#ffb648',kind:'tube',cat:'Effects',insIn:'inL',insOut:'outL',stereo:1},make:id=>{
const U={id,state:null};
let el,n=null,knobs=[],raf=0,needle=0,glow=0;
const S=()=>U.state;
U.load=s=>{U.state=Object.assign({...DEF},s||{})};
U.schedule=()=>{};U.show=()=>{};U.halt=()=>{};

/* valve stage: soft asymmetric saturation with unity small-signal gain, so it adds even harmonics
   without getting louder. Mostly second harmonic (the valve sound), with a little always on even at Warmth zero. */
const curve=w=>{const d=0.4+w/100*0.9,b=0.4+w/100*0.5,tb=Math.tanh(d*b),s=d*(1-tb*tb),c=new Float32Array(4096);
  for(let i=0;i<4096;i++){const x=(i/2047.5-1)*1.5;c[i]=(Math.tanh(d*(x+b))-tb)/s}return c};
U.initAudio=ac=>{
  const G=()=>ac.createGain(),A=()=>{const a=ac.createAnalyser();a.fftSize=1024;return a};
  n={in:G(),out:G(),comp:ac.createDynamicsCompressor(),mk:G(),sh:ac.createWaveShaper(),tone:ac.createBiquadFilter(),dry:G(),wet:G(),anI:A(),anO:A()};
  n.sh.oversample='4x';n.tone.type='lowpass';n.tone.frequency.value=16000;n.comp.knee.value=10;
  /* input transformer and valve colour: a little low-end weight, softened top */
  n.lsh=ac.createBiquadFilter();n.lsh.type='lowshelf';n.lsh.frequency.value=140;
  n.hsh=ac.createBiquadFilter();n.hsh.type='highshelf';n.hsh.frequency.value=7000;
  n.drv=G();n.trim=G();
  n.in.connect(n.anI);n.in.connect(n.lsh);n.lsh.connect(n.drv);n.drv.connect(n.sh);n.sh.connect(n.trim);n.trim.connect(n.hsh);n.hsh.connect(n.comp);n.comp.connect(n.mk);n.mk.connect(n.tone);n.tone.connect(n.wet);n.wet.connect(n.out);
  n.in.connect(n.dry);n.dry.connect(n.out);
  /* meter the output from inside the unit: the rack's rewiring disconnects n.out's own connections */
  n.wet.connect(n.anO);n.dry.connect(n.anO);
  U.io={in:n.in,out:n.out};apply();
};
function apply(){
  if(!n)return;const st=S();
  n.comp.threshold.value=thrDb(st.thr);n.comp.ratio.value=ratioOf(st.ratio);
  n.comp.attack.value=atkS(st.atk);n.comp.release.value=Math.min(1,relS(st.rel));
  n.mk.gain.value=10**(gainDb(st.gain)/20);n.sh.curve=curve(st.warm);
  const w=st.warm/100;
  /* biasing the curve lifts small-signal gain about 3 to 5 dB, so trim it back to unity */
  n.drv.gain.value=1;n.trim.gain.value=10**(-(3.2+w*1.9)/20);
  n.lsh.gain.value=1+w*2;n.hsh.gain.value=-(1+w*2.5);n.tone.frequency.value=18000-w*6000;
  n.wet.gain.value=st.byp?0:1;n.dry.gain.value=st.byp?1:0;
}
const live=()=>R.inRack(U.id)&&R.isOn(U.id)&&!!S().target;
U.audioReady=apply;U.onRack=()=>{apply();if(el)R.insertOpts(el,U)};U.onLabel=()=>{if(el)R.insertOpts(el,U)};
U.activity=()=>n&&live()?R.peak(n.anO):0;
U.destroy=()=>{cancelAnimationFrame(raf);U.io=null;R.rewire()};

const buf=new Float32Array(1024);
const rms=an=>{an.getFloatTimeDomainData(buf);let s=0;for(let i=0;i<buf.length;i++)s+=buf[i]*buf[i];return Math.sqrt(s/buf.length)};

function vuSVG(){
  const cx=120,cy=150,r=110,P=(a,rr)=>{const t=a*Math.PI/180;return[cx+rr*Math.sin(t),cy-rr*Math.cos(t)]};
  const ticks=VU.map(([db,a])=>{const[x1,y1]=P(a,r),[x2,y2]=P(a,r-(db%5===0||db>=0?12:8));return`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${db>0?'red':''}"/>`}).join('');
  const labs=[[-20,'20'],[-10,'10'],[-7,'7'],[-5,'5'],[-3,'3'],[0,'0'],[1,'1'],[2,'2'],[3,'3']].map(([db,t])=>{const[x,y]=P(vuAng(db),r-26);return`<text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" class="${db>0?'red':''}">${t}</text>`}).join('');
  const[ax,ay]=P(-48,r),[zx,zy]=P(16,r),[bx,by]=P(46,r);
  return`<svg viewBox="0 14 240 132" aria-hidden="true">
    <path d="M${ax.toFixed(1)} ${ay.toFixed(1)} A${r} ${r} 0 0 1 ${zx.toFixed(1)} ${zy.toFixed(1)}" class="arc"/>
    <path d="M${zx.toFixed(1)} ${zy.toFixed(1)} A${r} ${r} 0 0 1 ${bx.toFixed(1)} ${by.toFixed(1)}" class="arc red"/>
    <g class="tk">${ticks}</g><g class="lb">${labs}</g>
    <text x="16" y="120" class="pm">\u2212</text><text x="222" y="120" class="pm red">+</text>
    <text x="120" y="110" class="nm">EMBER</text><text x="196" y="140" class="vu">VU</text>
    <line class="ndl" x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy-r-2}"/></svg>`;
}
function valveSVG(sx=''){ /* a dual-triode miniature valve: glass, getter, two plate assemblies, glowing heaters */
  return`<svg viewBox="0 0 60 120" aria-hidden="true" class="valve">
    <defs><radialGradient id="g${U.id}${sx}" cx="50%" cy="58%" r="55%"><stop offset="0" stop-color="#ffb24d" stop-opacity=".95"/><stop offset=".45" stop-color="#ff6a1a" stop-opacity=".45"/><stop offset="1" stop-color="#ff4a00" stop-opacity="0"/></radialGradient>
      <linearGradient id="gl${U.id}${sx}" x1="0" x2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".25"/><stop offset=".25" stop-color="#ffffff" stop-opacity=".05"/><stop offset=".8" stop-color="#ffffff" stop-opacity=".02"/><stop offset="1" stop-color="#ffffff" stop-opacity=".18"/></linearGradient></defs>
    <circle class="halo" cx="30" cy="70" r="30" fill="url(#g${U.id}${sx})"/>
    <path d="M14 112V26a16 16 0 0 1 32 0v86z" fill="#1b1612" fill-opacity=".35" stroke="#cfc6b8" stroke-opacity=".45"/>
    <path d="M18 22a12 9 0 0 1 24 0" fill="#c8c2c6" fill-opacity=".55"/>
    <rect x="19" y="40" width="9" height="46" rx="1" fill="#4a4a4e" stroke="#2a2a2c"/><rect x="32" y="40" width="9" height="46" rx="1" fill="#4a4a4e" stroke="#2a2a2c"/>
    <rect class="fil" x="22.5" y="44" width="2" height="38" rx="1"/><rect class="fil" x="35.5" y="44" width="2" height="38" rx="1"/>
    <path d="M17 36h26M17 90h26" stroke="#8a8a8e" stroke-width="1.5"/>
    <path d="M14 26a16 16 0 0 1 32 0v86H14z" fill="url(#gl${U.id}${sx})"/>
    <rect x="12" y="110" width="36" height="8" rx="2" fill="#2a2522"/>
    <path d="M18 118v4M24 118v4M30 118v4M36 118v4M42 118v4" stroke="#b9b0a2" stroke-width="1.4"/></svg>`;
}
U.mount=host=>{
  el=host;
  host.innerHTML=`<div class="ear"></div><div class="face">
    <div class="em-l"><div class="brand"><b>EMBER</b><small>VC-2 Stereo valve compressor</small></div>
      <label class="fsel">Insert on <select data-tg aria-label="Where the compressor is inserted"></select></label></div>
    <div class="em-k"></div>
    <div class="em-win" aria-label="Valve window"><div class="em-glass">${valveSVG()}${valveSVG()}</div><small>L &nbsp; 12AX7 &nbsp; R</small></div>
    <div class="em-r">
      <div class="em-vu">${vuSVG()}</div>
      <div class="em-ms"><span>Meter</span><div class="em-sw">${MET.map((m,i)=>`<button data-mt="${i}">${m}</button>`).join('')}</div>
        <button class="em-byp" data-byp aria-label="Compressor in or bypassed"><i></i><span>In</span></button></div>
    </div>
  </div><div class="ear"></div>`;
  R.wireInsertSelect(host,U);
  const k=host.querySelector('.em-k');
  const KN=[['gain','Gain',DEF.gain,v=>(gainDb(v)>0?'+':'')+gainDb(v).toFixed(1)+' dB',['-6','+24']],
            ['ratio','Ratio',DEF.ratio,v=>ratioOf(v).toFixed(1)+':1',['2:1','10:1']],
            ['thr','Threshold',DEF.thr,v=>thrDb(v).toFixed(0)+' dB',['0','-40']],
            ['atk','Attack',DEF.atk,v=>{const s=atkS(v);return s<0.01?(s*1000).toFixed(1)+' ms':Math.round(s*1000)+' ms'},['fast','slow']],
            ['rel','Release',DEF.rel,v=>{const s=relS(v);return s<1?Math.round(s*1000)+' ms':s.toFixed(1)+' s'},['fast','slow']],
            ['warm','Warmth',DEF.warm,v=>v+'%',['clean','hot']]];
  KN.forEach(([key,lab,def,fmt,[lo,hi]])=>{
    const cell=document.createElement('div');cell.className='em-kc';k.appendChild(cell);
    const kk=R.knob(cell,{label:lab,aria:'Valve compressor '+lab.toLowerCase(),value:S()[key],def,size:54,fmt,onInput:v=>{S()[key]=v;apply();val.textContent=fmt(v)}});
    kk.el.insertAdjacentHTML('beforeend',`<b class="em-val">${fmt(S()[key])}</b><span class="em-rg"><i>${lo}</i><i>${hi}</i></span>`);const val=kk.el.querySelector('.em-val');
    knobs.push({k:kk,f:()=>S()[key],val,fmt});
  });
  host.addEventListener('click',e=>{
    const m=e.target.closest('[data-mt]');if(m){S().meter=+m.dataset.mt;render();R.save();return}
    if(e.target.closest('[data-byp]')){S().byp^=1;apply();render();R.save()}
  });
  cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);
};
let idle=0;
function loop(){
  raf=requestAnimationFrame(loop);if(!el||!el.isConnected)return;
  if(!R.playing){const v=document.querySelector(`[data-vent="${U.id}"] .rvglass`);if(v&&!v.firstChild)idle=0;if(idle>150)return;idle++}else idle=0;
  const on=n&&live()&&R.mains&&R.isOn(U.id);
  let ang=-48;
  if(on){const m=S().meter;
    if(m===1)ang=grAng(-n.comp.reduction);
    else{const v=rms(m===0?n.anI:n.anO),db=v>0?20*Math.log10(v)+14:-40;ang=vuAng(db)}}
  else ang=S().meter===1?grAng(0):-48;
  needle+=(ang-needle)*0.16;
  el.querySelector('.ndl').setAttribute('transform',`rotate(${needle.toFixed(2)} 120 150)`);
  /* the valves idle with a dull glow and brighten with signal */
  const lv=on?Math.min(1,rms(n.anO)*4):0;glow+=((R.isOn(U.id)&&R.mains?0.22:0)+lv*0.78-glow)*0.12;
  el.querySelector('.em-glass').style.setProperty('--glow',glow.toFixed(3));
  const vent=document.querySelector(`[data-vent="${U.id}"]`);if(vent){vent.style.setProperty('--glow',glow.toFixed(3));const g=vent.querySelector('.rvglass');if(g&&!g.firstChild)g.innerHTML=valveSVG('a')+valveSVG('b')}
}
function render(){
  knobs.forEach(o=>{o.k.set(o.f());o.val.textContent=o.fmt(o.f())});
  el.querySelectorAll('[data-mt]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.mt===S().meter));
  const b=el.querySelector('[data-byp]');b.setAttribute('aria-pressed',!S().byp);b.querySelector('span').textContent=S().byp?'Bypass':'In';
  R.insertOpts(el,U);apply();
}
U.render=render;
return U;
}});
})();
