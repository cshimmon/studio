/* SNAPSHOT S-12: 12-bit style sampler. Load any audio file (or drop one on the unit), then play it from
   8 pads on the step sequencer, either chopped into 8 slices or pitched across the pads.
   The loaded sample is kept in this browser's IndexedDB so it comes back next time. */
(()=>{
const R=Rack,PADS=8,SEMI=[0,2,3,5,7,8,10,12];
const DB='shedrack-samples';
const idb=(mode,fn)=>new Promise((res,rej)=>{try{const o=indexedDB.open(DB,1);o.onupgradeneeded=()=>o.result.createObjectStore('s');
  o.onsuccess=()=>{const tx=o.result.transaction('s',mode),r=fn(tx.objectStore('s'));tx.oncomplete=()=>res(r&&r.result);tx.onerror=()=>rej(tx.error)};o.onerror=()=>rej(o.error)}catch(e){rej(e)}});
const putS=(k,v)=>idb('readwrite',s=>s.put(v,k)).catch(()=>{});
const getS=k=>idb('readonly',s=>s.get(k)).catch(()=>null);
function demo(ac){ /* a built-in chord-and-noise phrase so the pads do something before you load a file */
  const sr=ac.sampleRate,n=sr*2,b=ac.createBuffer(1,n,sr),d=b.getChannelData(0),notes=[57,60,64,67,69,72,76,79];
  for(let s=0;s<PADS;s++){const f=440*2**((notes[s]-69)/12),o=s*n/PADS;
    for(let i=0;i<n/PADS;i++){const t=i/sr,e=Math.exp(-t*6);d[o+i]=(Math.sin(2*Math.PI*f*t)*0.6+Math.sin(4*Math.PI*f*t)*0.25+(s%2?(Math.random()*2-1)*0.15*Math.exp(-t*30):0))*e*0.8}}
  return b;
}
Rack.drumType({
  id:'snapshot',brand:'SNAPSHOT S-12',sub:'12-bit sampler',kind:'drum',tag:'Sampler',cat:'Samplers',
  face:'linear-gradient(180deg,#c9c3b2,#a9a291)',hot:'#e2483c',
  inst:[{id:'ac',code:'AC',name:'Accent'},...Array.from({length:PADS},(_,i)=>({id:'p'+(i+1),code:'P'+(i+1),name:'Pad '+(i+1),k:[['l','Level',80],['t','Tune',50],['d','Length',70]]}))],
  presets:{
   'Steady slices':{p1:'x...x...x...x...',p2:'..x...x...x...x.',p3:'....x.......x...',ac:'x...x...x...x...'},
   'Chop up':{p1:'x.....x.x.......',p2:'..x.......x.....',p3:'....x.......x...',p4:'.....x.....x..x.',p5:'...x.........x..',ac:'x.......x.......'},
   'Melody':{p1:'x.......x.......',p3:'..x.......x.....',p5:'....x.......x...',p6:'......x.........',p8:'..............x.',ac:'x...x...x...x...'},
   'Stutter':{p1:'xxxx....xx..x...',p4:'....xxxx....xx..',ac:'x...x...x...x...'}},
  start:['Steady slices','Chop up','Melody'],
  density:{p1:.2,p2:.15,p3:.15,p4:.12,p5:.12,p6:.1,p7:.1,p8:.1,ac:.25},
  post(ac,inp,out){ /* 12-bit and slightly dull, like an old rack sampler */
    const sh=ac.createWaveShaper(),c=new Float32Array(8192);
    for(let i=0;i<8192;i++){const x=i/4095.5-1;c[i]=Math.round(x*2048)/2048}
    sh.curve=c;const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=14000;
    inp.connect(sh);sh.connect(lp);lp.connect(out);
  },
  voices:H=>{
    const V={};
    for(let i=0;i<PADS;i++)V['p'+(i+1)]=(t,v,tm,dm)=>{
      const b=H.store.buf;if(!b)return;const ac=H.ac,st=H.state(),chop=st.mode!=='pitch';
      const s=ac.createBufferSource();s.buffer=b;
      const rate=tm*(chop?1:2**(SEMI[i]/12));s.playbackRate.value=rate;
      const slice=b.duration/PADS,off=chop?i*slice:0,maxLen=chop?slice:b.duration,len=Math.max(0.03,maxLen*Math.min(1,dm*0.7))/rate;
      const g=ac.createGain();g.gain.setValueAtTime(v,t);g.gain.setValueAtTime(v,t+len*0.85);g.gain.linearRampToValueAtTime(0,t+len);
      s.connect(g);g.connect(H.out);s.start(t,off,len*rate+0.01);s.stop(t+len+0.02);
    };
    return V;
  },
  ready(H){
    H.store.buf=demo(H.ac);
    getS(H.unit.id).then(rec=>{if(rec&&rec.data)H.ac.decodeAudioData(rec.data.slice(0)).then(b=>{H.store.buf=b;H.store.name=rec.name;H.refresh&&H.refresh()}).catch(()=>{})});
  },
  extra(tools,H){
    tools.insertAdjacentHTML('afterbegin',`<label class="tb loadbtn"><input type="file" accept="audio/*" hidden>Load sample</label><button class="tb" data-mode>Chop</button>`);
    const inp=tools.querySelector('input[type=file]'),mode=tools.querySelector('[data-mode]'),host=tools.closest('.unit');
    const load=async f=>{if(!f)return;R.wake();const data=await f.arrayBuffer();
      try{const b=await H.ac.decodeAudioData(data.slice(0));H.store.buf=b;H.store.name=f.name;H.state().file=f.name;putS(H.unit.id,{name:f.name,data});H.refresh&&H.refresh();R.save()}
      catch(e){H.store.err='That file could not be read as audio';H.refresh&&H.refresh()}};
    inp.addEventListener('change',()=>load(inp.files[0]));
    host.addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files')){e.preventDefault();e.stopPropagation();host.classList.add('fileover')}});
    host.addEventListener('dragleave',()=>host.classList.remove('fileover'));
    host.addEventListener('drop',e=>{if(!e.dataTransfer.files.length)return;e.preventDefault();e.stopPropagation();host.classList.remove('fileover');load(e.dataTransfer.files[0])});
    mode.addEventListener('click',()=>{R.remember();H.state().mode=H.state().mode==='pitch'?'chop':'pitch';H.refresh();R.save()});
    H.refresh=()=>{const st=H.state(),lcd=host.querySelector('.dr-lcd');mode.textContent=st.mode==='pitch'?'Pitch':'Chop';mode.setAttribute('aria-pressed',st.mode==='pitch');
      const nm=H.store.err||(H.store.name||st.file||'Demo phrase');let s=lcd.querySelector('.smp');if(!s){s=document.createElement('span');s.className='smp';lcd.appendChild(s)}s.textContent=String(nm).toUpperCase().slice(0,22)};
  },
  onRender(H){H.refresh&&H.refresh()}
});
})();
