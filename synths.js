/* Three polysynths on the shared synth engine:
   ATLAS W-1 (ROM-style workstation module), HYDRA VX (virtual analogue), TIDE P-6 (warm poly with chorus). */
(()=>{
const R=Rack,st=R.synthStep;
const pct=v=>v+'%';
const DEMO_CHORDS=()=>[st(0,0,1,1,1),st(0,0,1,0,0),st(0,0,0,0,0,1),st(9,-1,2,0,1),st(9,-1,2),st(0,0,0,0,0,1),st(5,-1,1,1,1),st(5,-1,1),st(0,0,0,0,0,1),st(7,-1,1,0,1),st(7,-1,1),st(7,-1,3,1),st(0,0,0,0,0,1),st(4,0,0),st(2,0,0),st(11,-1,0)];

/* ---------------- ATLAS W-1: preset sound engine ---------------- */
const ATLAS_P=[
 {n:'Grand piano',v:'piano',k:{cut:65,atk:2,rel:35,vib:0,stereo:40}},
 {n:'Silk strings',v:'strings',k:{cut:55,atk:55,rel:60,vib:20,stereo:70}},
 {n:'Drawbar organ',v:'organ',k:{cut:70,atk:4,rel:12,vib:35,stereo:30}},
 {n:'Glass bell',v:'bell',k:{cut:80,atk:1,rel:70,vib:0,stereo:60}},
 {n:'Brass section',v:'brass',k:{cut:50,atk:12,rel:25,vib:15,stereo:40}},
 {n:'Choir pad',v:'choir',k:{cut:45,atk:60,rel:70,vib:25,stereo:80}},
 {n:'Fretless bass',v:'bass',k:{cut:40,atk:3,rel:20,vib:10,stereo:0}},
 {n:'Digital pluck',v:'pluck',k:{cut:75,atk:1,rel:30,vib:0,stereo:50}}];
function fm(H,hz,t,len,vel,ratio,index,idec,dest){
  const ac=H.ac,m=ac.createOscillator(),mg=ac.createGain(),c=ac.createOscillator(),end=t+len+3;
  m.frequency.value=hz*ratio;mg.gain.setValueAtTime(hz*index,t);mg.gain.setTargetAtTime(hz*index*0.15,t,idec);
  m.connect(mg);mg.connect(c.frequency);c.frequency.value=hz;c.connect(dest);m.start(t);c.start(t);m.stop(end);c.stop(end);return c;
}
R.synthType({id:'atlas',brand:'ATLAS W-1',sub:'Synth workstation module',tag:'Keys',face:'linear-gradient(180deg,#355a52,#243f39)',hot:'#5fd3ff',base:48,
  knobs:[['cut','Brightness',65],['atk','Attack',2],['rel','Release',35],['vib','Vibrato',0],['stereo','Width',40]],
  patches:ATLAS_P,demo:DEMO_CHORDS,
  voice(H,hz,t,len,vel,k,p){
    const ac=H.ac,a=0.003+k.atk/100*1.2,r=0.05+k.rel/100*2.5,cut=300*2**(k.cut/100*6);
    const pan=ac.createStereoPanner();pan.pan.value=(Math.random()*2-1)*k.stereo/100;
    const lp=H.filt('lowpass',cut,0.7,pan);
    let E;
    const vibr=o=>{if(!k.vib)return;const l=ac.createOscillator(),g=ac.createGain();l.frequency.value=5.2;g.gain.value=hz*0.006*k.vib/100;l.connect(g);g.connect(o.frequency);l.start(t);l.stop(t+len+r+1)};
    if(p.v==='piano'){E=H.amp(t,len,vel*0.5,a,0.9,0.25,r);fm(H,hz,t,len,vel,1,2.2,0.35,lp);fm(H,hz*2.001,t,len,vel,1,0.8,0.2,lp)}
    else if(p.v==='bell'){E=H.amp(t,len,vel*0.4,a,2.5,0.2,r);fm(H,hz,t,len,vel,3.5,3,0.6,lp);fm(H,hz*2,t,len,vel,1.41,1.5,0.4,lp)}
    else if(p.v==='pluck'){E=H.amp(t,len,vel*0.45,a,0.25,0.05,r);fm(H,hz,t,len,vel,2,4,0.08,lp)}
    else if(p.v==='organ'){E=H.amp(t,len,vel*0.18,a,0.05,1,r);[1,2,3,4,6,8].forEach((m,i)=>{const g=ac.createGain();g.gain.value=[1,.8,.5,.45,.25,.3][i];g.connect(lp);vibr(H.osc('sine',hz*m,t,t+len+r+1,g))})}
    else{
      const type=p.v==='choir'?'square':'sawtooth',det=p.v==='strings'||p.v==='choir'?[-9,-3,4,10]:p.v==='brass'?[-5,5]:[0];
      E=H.amp(t,len,vel*(p.v==='bass'?0.5:0.22),a,p.v==='bass'?0.4:0.6,p.v==='bass'?0.5:0.8,r);
      const src=p.v==='choir'?H.filt('bandpass',900,1.4,lp):lp;
      det.forEach(c=>{const o=H.osc(type,hz,t,t+len+r+1,src);o.detune.value=c;vibr(o)});
      if(p.v==='brass'){lp.frequency.setValueAtTime(cut*0.3,t);lp.frequency.linearRampToValueAtTime(cut*1.4,t+0.08);lp.frequency.setTargetAtTime(cut,t+0.08,0.2)}
      if(p.v==='bass')lp.frequency.value=cut*0.6;
    }
    pan.connect(E.g);
  }});

/* ---------------- HYDRA VX: virtual analogue ---------------- */
R.synthType({id:'hydra',brand:'HYDRA VX',sub:'Virtual analogue synth',tag:'Lead',face:'linear-gradient(180deg,#54308f,#381d66)',hot:'#ffe14d',base:48,
  knobs:[['det','Detune',45],['sub','Sub osc',30],['cut','Cutoff',45],['res','Resonance',35],['env','Env amt',55],['dec','Decay',40],['rel','Release',30]],
  patches:[
   {n:'Supersaw lead',k:{det:60,sub:20,cut:55,res:25,env:45,dec:45,rel:35}},
   {n:'Trance pluck',k:{det:45,sub:25,cut:25,res:45,env:75,dec:20,rel:25}},
   {n:'Hoover stab',k:{det:90,sub:60,cut:50,res:20,env:60,dec:35,rel:30}},
   {n:'Analog pad',k:{det:35,sub:15,cut:35,res:15,env:25,dec:80,rel:75}},
   {n:'Reese bass',k:{det:40,sub:70,cut:30,res:20,env:30,dec:40,rel:20}},
   {n:'Acid sync',k:{det:10,sub:0,cut:20,res:80,env:85,dec:25,rel:15}}],
  demo:()=>[st(0,1,0,1,1),st(0,1),st(3,1),st(0,1,0,0,0,1),st(7,0,0,1),st(0,1),st(10,0,0,0,1),st(10,0),st(0,1,0,1),st(3,1),st(5,1,0,0,1),st(5,1),st(7,0,0,1),st(0,0,0,0,0,1),st(3,1),st(2,1)],
  voice(H,hz,t,len,vel,k){
    const ac=H.ac,r=0.03+k.rel/100*2,pad=k.dec>70,a=pad?0.4:0.004;
    const E=H.amp(t,len,vel*0.2,a,0.05+k.dec/100*1.2,pad?0.8:0.45,r),end=t+len+r+1;
    const cut=60*2**(k.cut/100*8),pk=Math.min(17000,cut*(1+k.env/100*18*vel));
    const f1=H.filt('lowpass',cut,0.7+k.res/100*14),f2=H.filt('lowpass',cut,0.6,E.g);f1.connect(f2);
    [f1,f2].forEach(f=>{f.frequency.setValueAtTime(pk,t);f.frequency.setTargetAtTime(cut,t+0.002,0.02+k.dec/100*0.6)});
    const spread=k.det/100*38;[-1,-.5,0,.5,1].forEach(d=>{const o=H.osc('sawtooth',hz,t,end,f1);o.detune.value=d*spread});
    if(k.sub){const g=ac.createGain();g.gain.value=k.sub/100*1.4;g.connect(f1);H.osc('square',hz/2,t,end,g)}
  }});

/* ---------------- TIDE P-6: warm poly with chorus ---------------- */
const CHO=['Off','I','II','I+II'];
R.synthType({id:'tide',brand:'TIDE P-6',sub:'Polyphonic synth',tag:'Poly',face:'linear-gradient(180deg,#4a3a31,#33271f)',hot:'#ff8a3d',base:48,
  knobs:[['saw','Saw',70,pct],['pul','Pulse',40,pct],['sub','Sub',30,pct],['hpf','HPF',10],['cut','Cutoff',50],['res','Resonance',20],['env','Env',40],['atk','Attack',5],['rel','Release',40],['cho','Chorus',2,v=>CHO[v],{min:0,max:3}]],
  patches:[
   {n:'Brass stab',k:{saw:85,pul:0,sub:20,hpf:5,cut:40,res:15,env:60,atk:4,rel:25,cho:1}},
   {n:'Warm pad',k:{saw:60,pul:50,sub:20,hpf:15,cut:40,res:10,env:20,atk:60,rel:70,cho:2}},
   {n:'String machine',k:{saw:90,pul:0,sub:0,hpf:30,cut:55,res:5,env:10,atk:40,rel:55,cho:3}},
   {n:'Hollow bass',k:{saw:20,pul:80,sub:70,hpf:0,cut:30,res:30,env:50,atk:1,rel:15,cho:0}},
   {n:'Glassy arp',k:{saw:30,pul:70,sub:0,hpf:20,cut:55,res:40,env:55,atk:1,rel:30,cho:1}}],
  demo:DEMO_CHORDS,
  demo2:()=>[st(0),st(7),st(0,1),st(3,1),st(7),st(0,1),st(10),st(7),st(5),st(0,1),st(5,1),st(8),st(7),st(3,1),st(2,1),st(7)],
  voice(H,hz,t,len,vel,k){
    const ac=H.ac,a=0.003+k.atk/100*1.5,r=0.04+k.rel/100*2.5,end=t+len+r+1;
    const E=H.amp(t,len,vel*0.24,a,0.6,0.7,r);
    const cut=80*2**(k.cut/100*7.5),pk=Math.min(16000,cut*(1+k.env/100*10));
    const hp=H.filt('highpass',20*2**(k.hpf/100*6),0.7,E.g),lp=H.filt('lowpass',cut,0.7+k.res/100*12,hp);
    lp.frequency.setValueAtTime(pk,t+a*0.5);lp.frequency.setTargetAtTime(cut,t+a,0.3);
    const mix=(type,f,lvl,det)=>{if(!lvl)return;const g=ac.createGain();g.gain.value=lvl/100;g.connect(lp);const o=H.osc(type,f,t,end,g);if(det)o.detune.value=det};
    mix('sawtooth',hz,k.saw,0);mix('square',hz,k.pul*0.8,3);mix('square',hz/2,k.sub,0);
  },
  fx(H,inp,out){ /* bucket-brigade style stereo chorus */
    const ac=H.ac,dry=ac.createGain(),m=ac.createChannelMerger(2),dl=[ac.createDelay(0.05),ac.createDelay(0.05)],lfo=ac.createOscillator(),dg=[ac.createGain(),ac.createGain()],wet=ac.createGain();
    inp.connect(dry);dry.connect(out);
    dl.forEach((d,i)=>{d.delayTime.value=0.0065+i*0.0015;inp.connect(d);d.connect(m,0,i);lfo.connect(dg[i]);dg[i].connect(d.delayTime)});
    const inv=ac.createGain();inv.gain.value=-1;dg[1].disconnect();lfo.connect(inv);inv.connect(dg[1]);dg[1].connect(dl[1].delayTime);
    m.connect(wet);wet.connect(out);lfo.start();
    return{apply(k){const mode=k.cho|0,rate=[0,0.5,0.85,1.0][mode],dep=[0,0.0018,0.0028,0.0012][mode];
      lfo.frequency.value=rate||0.5;dg.forEach(g=>g.gain.value=dep);wet.gain.value=mode?0.85:0;dry.gain.value=mode?0.75:1}};
  }});
})();
