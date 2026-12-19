/* Three more 1U units:
   SWEEP PF-16  pattern-controlled filter on the master output (after the master fader)
   GRIT D-1     distortion; both of these go on an insert point (a desk channel or the master)
   SPECTRA SA-31 31-band LED spectrum analyser fed from the desk's monitor out */
(()=>{
const R=Rack;
const live=U=>R.inRack(U.id)&&R.isOn(U.id);
R.insertOpts=(el,U)=>{const sel=el.querySelector('[data-tg]');if(!sel)return;const v=U.state.target;
  sel.innerHTML='<option value="">Not inserted</option><option value="master">Master (after the fader)</option>'+R.sources().map(u=>`<option value="${u.id}">Channel: ${u.label.replace(/[<>&"]/g,'')}</option>`).join('');
  sel.value=(v==='master'||R.sources().some(u=>u.id===v))?v:''};
R.wireInsertSelect=(host,U)=>{const sel=host.querySelector('[data-tg]');R.insertOpts(host,U);sel.addEventListener('change',()=>{R.remember();U.state.target=sel.value;R.layout();R.save()})};
R.setInsert=(id,pt)=>{const u=R.byId(id);if(!u)return;u.state.target=pt;R.layout();R.save()};

/* ---------------- SWEEP PF-16 ---------------- */
const MODES=['Low-pass','Band-pass','High-pass'],MT=['lowpass','bandpass','highpass'];
const SHAPES={'Ramp up':i=>i/15,'Ramp down':i=>1-i/15,'Triangle':i=>1-Math.abs(i-7.5)/7.5,'Gate':i=>i%4<2?1:0.1,'Offbeat':i=>i%2?1:0.2,'Random':()=>Math.random()};
R.defType({type:'pcf',single:true,fx:true,meta:{name:'SWEEP PF-16',sub:'Pattern filter',tag:'Filter',face:'linear-gradient(180deg,#1f6f5c,#145142)',hot:'#b9ff5a',kind:'pcf',u:1,cat:'Effects',insIn:'inL',insOut:'outL',stereo:1},make:id=>{
  const U={id,state:null};let el,n=null,knobs=[],bars=[],shown=-1;
  const S=()=>U.state;
  U.load=s=>{U.state=Object.assign({target:'master',steps:Array.from({length:16},(_,i)=>Math.round(SHAPES['Ramp up'](i)*100)),depth:70,res:55,mode:0,glide:30,mix:100},s||{})};
  U.initAudio=ac=>{const G=()=>ac.createGain();
    n={in:G(),f:ac.createBiquadFilter(),f2:ac.createBiquadFilter(),wet:G(),dry:G(),out:G()};
    n.in.connect(n.f);n.f.connect(n.f2);n.f2.connect(n.wet);n.wet.connect(n.out);n.in.connect(n.dry);n.dry.connect(n.out);
    U.io={in:n.in,out:n.out};apply()};
  function apply(){if(!n)return;const st=S();
    n.f.type=n.f2.type=MT[st.mode];n.f.Q.value=0.7+st.res/100*14;n.f2.Q.value=0.7;
    n.dry.gain.value=1-st.mix/100;n.wet.gain.value=st.mix/100*(0.85-st.res/100*0.3)}
  const hzFor=l=>16000*2**(-(1-l)*S().depth/100*7.5);
  U.schedule=(s,t,d,abs)=>{if(!n)return;const p=(abs??s)%16,f=hzFor(S().steps[p]/100),g=0.002+S().glide/100*d*0.8;
    [n.f,n.f2].forEach(x=>{x.frequency.cancelScheduledValues(t);x.frequency.setTargetAtTime(f,t,g)})};
  U.show=(s,a)=>{if(shown>=0&&bars[shown])bars[shown].classList.remove('now');shown=s<0?-1:(a??s)%16;if(shown>=0)bars[shown].classList.add('now')};
  U.audioReady=apply;U.halt=()=>{};
  U.activity=()=>R.playing&&live(U)&&U.state.target?0.5:0;
  U.destroy=()=>{U.io=null;R.rewire()};
  U.onLabel=()=>{if(el)R.insertOpts(el,U)};
  U.mount=host=>{el=host;
    host.innerHTML=`<div class="ear"></div><div class="face">
      <div class="brand"><div><b>SWEEP</b><small>PF-16 Pattern filter</small></div></div>
      <div class="pfsteps" aria-label="Filter steps: drag up and down">${Array.from({length:16},(_,i)=>`<span class="pfb" data-i="${i}"><i></i></span>`).join('')}</div>
      <div class="pfcol"><label class="fsel">Insert on <select data-tg aria-label="Where the filter is inserted"></select></label>
      <label class="fsel">Shape <select data-shape><option value="">Pick</option>${Object.keys(SHAPES).map(k=>`<option>${k}</option>`).join('')}</select></label></div>
      <div class="dk"></div></div><div class="ear"></div>`;
    const dk=host.querySelector('.dk');
    [['depth','Depth',70],['res','Resonance',55],['mode','Mode',0,{min:0,max:2,fmt:v=>MODES[v]}],['glide','Glide',30],['mix','Mix',100]].forEach(([k,lab,def,x])=>knobs.push({k:R.knob(dk,Object.assign({label:lab,aria:'Filter '+lab.toLowerCase(),value:S()[k],def,size:30,onInput:v=>{S()[k]=v;apply()}},x||{},{size:30})),f:()=>S()[k]}));
    bars=[...host.querySelectorAll('.pfb')];const box=host.querySelector('.pfsteps');let drag=false;
    const setAt=e=>{const b=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('.pfb');if(!b||!box.contains(b))return;const r=b.getBoundingClientRect();S().steps[+b.dataset.i]=Math.round(Math.max(0,Math.min(1,(r.bottom-e.clientY)/r.height))*100);paint()};
    box.addEventListener('pointerdown',e=>{e.preventDefault();R.remember();drag=true;box.setPointerCapture(e.pointerId);setAt(e)});
    box.addEventListener('pointermove',e=>{if(drag)setAt(e)});
    box.addEventListener('pointerup',()=>{drag=false;R.save()});
    R.wireInsertSelect(host,U);
    host.querySelector('[data-shape]').addEventListener('change',e=>{const f=SHAPES[e.target.value];if(!f)return;R.remember();S().steps=S().steps.map((_,i)=>Math.round(f(i)*100));e.target.value='';paint();R.save()});
  };
  const paint=()=>bars.forEach((b,i)=>b.style.setProperty('--h',S().steps[i]+'%'));
  U.render=()=>{knobs.forEach(o=>o.k.set(o.f()));paint();R.insertOpts(el,U);apply()};
  U.onRack=()=>{apply();if(el)R.insertOpts(el,U)};
  return U;
}});

/* ---------------- GRIT D-1 ---------------- */
R.defType({type:'grit',single:true,fx:true,meta:{name:'GRIT D-1',sub:'Distortion',tag:'Drive',face:'linear-gradient(180deg,#e0612a,#b4441a)',hot:'#fff1a8',kind:'grit',u:1,cat:'Effects',insIn:'in',insOut:'out'},make:id=>{
  const U={id,state:null};let el,n=null,knobs=[];
  const S=()=>U.state;
  U.load=s=>{U.state=Object.assign({target:'',drive:55,tone:55,lvl:60,mix:100,on:1},s||{})};
  const curve=d=>{const k=2+d/100*60,c=new Float32Array(2048);for(let i=0;i<2048;i++){const x=i/1023.5-1;c[i]=Math.tanh(k*x+(x>0?0.25*d/100:0))/Math.tanh(k)}return c};
  U.initAudio=ac=>{const G=()=>ac.createGain();n={in:G(),pre:G(),sh:ac.createWaveShaper(),tone:ac.createBiquadFilter(),wet:G(),dry:G(),out:G(),an:ac.createAnalyser()};
    n.sh.oversample='4x';n.tone.type='lowpass';n.an.fftSize=512;
    n.in.connect(n.pre);n.pre.connect(n.sh);n.sh.connect(n.tone);n.tone.connect(n.wet);n.wet.connect(n.out);n.in.connect(n.dry);n.dry.connect(n.out);n.in.connect(n.an);
    U.io={in:n.in,out:n.out};apply()};
  function apply(){
    if(!n)return;const st=S();
    n.sh.curve=curve(st.drive);n.pre.gain.value=1+st.drive/100*3;n.tone.frequency.value=700*2**(st.tone/100*4.5);
    const on=!!st.on;n.wet.gain.value=on?st.mix/100*st.lvl/100*1.4:0;n.dry.gain.value=on?1-st.mix/100:1;
  }
  U.audioReady=apply;U.onRack=()=>{apply();if(el)R.insertOpts(el,U)};U.onLabel=()=>{if(el)R.insertOpts(el,U)};U.schedule=()=>{};U.show=()=>{};U.halt=()=>{};
  U.activity=()=>n&&S().on&&live(U)&&S().target?R.peak(n.an):0;
  U.destroy=()=>{U.io=null;R.rewire()};
  U.mount=host=>{el=host;
    host.innerHTML=`<div class="ear"></div><div class="face">
      <div class="brand"><div><b>GRIT</b><small>D-1 Distortion</small></div></div>
      <label class="fsel">Insert on <select data-tg aria-label="Where the distortion is inserted"></select></label>
      <div class="dk"></div>
      <button class="gsw" data-on aria-label="Engage distortion"><i></i>Engage</button></div><div class="ear"></div>`;
    R.wireInsertSelect(host,U);
    const dk=host.querySelector('.dk');
    [['drive','Drive',55],['tone','Tone',55],['lvl','Level',60],['mix','Blend',100]].forEach(([k,lab,def])=>knobs.push({k:R.knob(dk,{label:lab,aria:'Distortion '+lab.toLowerCase(),value:S()[k],def,size:32,onInput:v=>{S()[k]=v;apply()}}),f:()=>S()[k]}));
    host.querySelector('[data-on]').addEventListener('click',()=>{S().on^=1;apply();U.render();R.save()});
  };
  U.render=()=>{knobs.forEach(o=>o.k.set(o.f()));R.insertOpts(el,U);el.querySelector('[data-on]').setAttribute('aria-pressed',!!S().on);apply()};
  return U;
}});

/* ---------------- SPECTRA SA-31 ---------------- */
const BANDS=Array.from({length:31},(_,i)=>20*2**(i/3));
R.defType({type:'spectra',single:true,fx:true,meta:{name:'SPECTRA SA-31',sub:'Spectrum analyser',tag:'Scope',face:'linear-gradient(180deg,#1b1c20,#0f1012)',hot:'#59ffb0',kind:'spectra',u:1,cat:'Effects'},make:id=>{
  const U={id,state:null};let el,cv,raf=0,peaks=new Float32Array(31),hold=new Float32Array(31),buf=null;
  U.load=s=>{U.state=Object.assign({peak:1,slow:0},s||{})};
  U.initAudio=()=>{};U.schedule=()=>{};U.show=()=>{};U.halt=()=>{};U.audioReady=()=>{};
  U.activity=()=>R.nodes&&live(U)?R.peak(R.nodes.an):0;
  U.destroy=()=>cancelAnimationFrame(raf);
  U.mount=host=>{el=host;
    host.innerHTML=`<div class="ear"></div><div class="face">
      <div class="brand"><div><b>SPECTRA</b><small>SA-31 Spectrum analyser</small></div></div>
      <div class="spec"><canvas aria-label="Spectrum of the mix"></canvas><div class="sfreq"><span>20</span><span>100</span><span>1k</span><span>10k</span><span>20k Hz</span></div></div>
      <div class="sbtn"><button class="dbtn" data-pk>Peak hold</button><button class="dbtn" data-sl>Slow</button></div></div><div class="ear"></div>`;
    cv=host.querySelector('canvas');
    host.querySelector('[data-pk]').onclick=()=>{U.state.peak^=1;U.render();R.save()};
    host.querySelector('[data-sl]').onclick=()=>{U.state.slow^=1;U.render();R.save()};
    cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);
  };
  function loop(){
    raf=requestAnimationFrame(loop);if(!cv||!cv.isConnected)return;
    if(!R.playing){if((U.idle=(U.idle||0)+1)>120)return}else U.idle=0;
    const w=cv.clientWidth,h=cv.clientHeight;if(!w)return;
    if(cv.width!==w*2){cv.width=w*2;cv.height=h*2}
    const g=cv.getContext('2d'),N=R.nodes,on=N&&live(U)&&R.mains,SEG=12,cw=cv.width/31,sh=cv.height/SEG;
    if(on){const an=N.spec;if(!buf||buf.length!==an.frequencyBinCount)buf=new Float32Array(an.frequencyBinCount);an.getFloatFrequencyData(buf)}
    const ny=N?N.ac.sampleRate/2:24000,fall=U.state.slow?0.15:0.45;
    g.clearRect(0,0,cv.width,cv.height);
    for(let b=0;b<31;b++){
      let lv=0;
      if(on){const lo=Math.floor(BANDS[b]/2**(1/6)/ny*buf.length),hi=Math.max(lo+1,Math.ceil(BANDS[b]*2**(1/6)/ny*buf.length));let m=-140;for(let i=lo;i<hi&&i<buf.length;i++)m=Math.max(m,buf[i]);lv=Math.max(0,Math.min(1,(m+90)/72))}
      peaks[b]=Math.max(lv,peaks[b]-fall/SEG);if(peaks[b]>=hold[b])hold[b]=peaks[b];else hold[b]=Math.max(0,hold[b]-0.004);
      const n=Math.round(peaks[b]*SEG),hp=Math.round(hold[b]*SEG);
      for(let s=0;s<SEG;s++){const lit=s<n,col=s>=SEG-2?'#ff4b3a':s>=SEG-5?'#ffd23a':'#59ffb0';
        g.fillStyle=lit?col:'#0f2a1e';g.globalAlpha=lit?1:0.6;
        g.fillRect(b*cw+cw*0.12,cv.height-(s+1)*sh+sh*0.15,cw*0.76,sh*0.7)}
      if(U.state.peak&&hp>0){g.globalAlpha=1;g.fillStyle='#fff';g.fillRect(b*cw+cw*0.12,cv.height-hp*sh+sh*0.15,cw*0.76,sh*0.25)}
    }
    g.globalAlpha=1;
  }
  U.render=()=>{el.querySelector('[data-pk]').setAttribute('aria-pressed',!!U.state.peak);el.querySelector('[data-sl]').setAttribute('aria-pressed',!!U.state.slow)};
  return U;
}});
})();
