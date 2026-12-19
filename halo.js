/* HALO R-8: 1U digital reverb on the desk's Aux 2. Eight presets built as generated impulse responses,
   crossfaded when you step between them. Decay, pre-delay, tone and level. */
(()=>{
const R=Rack;
const PRE=[
 {n:'Small room',len:.6,br:.55,pd:.004,er:1},
 {n:'Vocal plate',len:2.1,br:.9,pd:.008,dense:1},
 {n:'Grand hall',len:3.2,br:.45,pd:.024,er:1},
 {n:'Stone chamber',len:1.7,br:.35,pd:.012,er:1},
 {n:'Cathedral',len:6.2,br:.28,pd:.04},
 {n:'Gated snare',len:.32,br:.7,pd:.002,gate:1},
 {n:'Spring tank',len:2.4,br:.6,pd:.003,spring:1},
 {n:'Ambience',len:.9,br:.65,pd:.006}];
const DEF={p:2,dec:50,pd:30,tone:60,lvl:75};
function makeIR(ac,p,mult){
  const sr=ac.sampleRate,len=Math.max(.15,p.len*mult),n=Math.floor(sr*len),b=ac.createBuffer(2,n,sr);
  for(let ch=0;ch<2;ch++){
    const d=b.getChannelData(ch);let y=0;
    for(let i=0;i<n;i++){
      const t=i/sr,x=Math.random()*2-1;
      const a=p.br*(1-0.7*t/len)+0.02;y+=a*(x-y);
      let env=p.gate?(t<len*0.85?1:Math.max(0,1-(t-len*0.85)/(len*0.15))):10**(-3*t/len);
      let v=(p.dense?x*0.35+y*0.65:y)*env;
      if(p.spring)v+=Math.sin(2*Math.PI*(2200+900*Math.sin(t*9))*t)*0.25*env*Math.exp(-t*1.5);
      d[i]=v;
    }
    if(p.er)[.007,.013,.019,.029,.037,.047].forEach((tt,k)=>{const i=Math.floor((tt+ch*.003)*sr*mult**.3);if(i<n)d[i]+=(k%2?-1:1)*(0.7-k*0.09)});
    let pk=0;for(let i=0;i<n;i++)pk=Math.max(pk,Math.abs(d[i]));const g=pk?0.9/pk:1;for(let i=0;i<n;i++)d[i]*=g*0.5;
  }
  return b;
}
R.defType({type:'reverb',single:true,fx:true,meta:{name:'HALO',sub:'R-8 Digital reverb',tag:'Reverb',face:'linear-gradient(180deg,#2457b8,#173d86)',hot:'#ffb648',kind:'reverb',u:1,aux:2,cat:'Effects'},make:id=>{
const U={id,state:null};
let el,n=null,knobs=[],side=0,regen=0,led,raf=0;
const S=()=>U.state;
U.load=s=>{U.state=Object.assign({...DEF},s||{})};
U.schedule=()=>{};U.show=()=>{};U.halt=()=>{};
const mult=()=>0.25+S().dec/100*1.75;

U.initAudio=ac=>{
  const N=R.nodes,G=()=>ac.createGain();
  n={inG:G(),pre:ac.createDelay(1),cv:[ac.createConvolver(),ac.createConvolver()],xg:[G(),G()],tone:ac.createBiquadFilter(),out:G(),an:ac.createAnalyser()};
  n.tone.type='lowpass';n.an.fftSize=256;n.xg[1].gain.value=0;
  n.inG.connect(n.an);n.inG.connect(n.pre);
  n.cv.forEach((c,i)=>{n.pre.connect(c);c.connect(n.xg[i]);n.xg[i].connect(n.tone)});
  n.tone.connect(n.out);
  n.cv[0].buffer=makeIR(ac,PRE[S().p],mult());
  apply();
};
const live=()=>R.inRack(U.id)&&R.isOn(U.id);
let wired=0;
function unwire(){if(!wired)return;const N=R.nodes;try{N['aux'+wired].disconnect(n.inG)}catch(e){}try{n.out.disconnect(N['ret'+wired])}catch(e){}wired=0}
function wire(){const a=R.inRack(U.id)?R.auxOf(U):0;if(a===wired)return;unwire();if(a){const N=R.nodes;N['aux'+a].connect(n.inG);n.out.connect(N['ret'+a]);wired=a}if(el)lbl()}
function lbl(){const d=el.querySelector('.din');if(d)d.lastChild.textContent=wired?'Aux '+wired+' in':'Not patched'}
function apply(){
  if(!n)return;wire();
  const st=S(),now=R.nodes.ac.currentTime,on=live();
  n.pre.delayTime.setTargetAtTime(PRE[st.p].pd+st.pd/100*0.12,now,0.03);
  n.tone.frequency.value=900*2**(st.tone/100*4.3);
  n.inG.gain.value=on?1:0;n.out.gain.setTargetAtTime(on?st.lvl/100*1.4:0,now,0.03);
}
function load(){ /* build the new space on the idle convolver and crossfade to it */
  if(!n)return;const ac=R.nodes.ac,now=ac.currentTime,nx=1-side;
  n.cv[nx].buffer=makeIR(ac,PRE[S().p],mult());
  n.xg[nx].gain.cancelScheduledValues(now);n.xg[side].gain.cancelScheduledValues(now);
  n.xg[nx].gain.setTargetAtTime(1,now,0.04);n.xg[side].gain.setTargetAtTime(0,now,0.04);side=nx;
}
U.activity=()=>n?R.peak(n.an):0;
U.audioReady=apply;U.onRack=apply;
U.destroy=()=>{cancelAnimationFrame(raf);if(n)unwire()};

function screen(){
  const st=S(),p=PRE[st.p];
  el.querySelector('.hn').textContent=String(st.p+1).padStart(2,'0')+' '+p.n.toUpperCase();
  el.querySelector('.hd').textContent=(p.len*mult()).toFixed(1)+' s';
  el.querySelectorAll('.hpl i').forEach((d,i)=>d.classList.toggle('on',i===st.p));
}
function step(d){S().p=(S().p+d+PRE.length)%PRE.length;load();apply();screen();R.save()}
U.mount=host=>{
  el=host;
  host.innerHTML=`<div class="ear"></div><div class="face">
    <div class="brand"><div><b>HALO</b><small>R-8 Digital reverb</small></div></div>
    <div class="hscr"><span class="hn"></span><span class="hd"></span></div>
    <div class="hpr"><button class="hbtn" data-d="-1" aria-label="Previous preset">&lsaquo;</button><span class="hpl" aria-hidden="true">${'<i></i>'.repeat(PRE.length)}</span><button class="hbtn" data-d="1" aria-label="Next preset">&rsaquo;</button></div>
    <div class="hk"></div>
    <span class="din"><i></i>Aux 2 in</span>
  </div><div class="ear"></div>`;
  const hk=host.querySelector('.hk');
  [['dec','Decay',DEF.dec,v=>Math.round((0.25+v/100*1.75)*100)+'%'],['pd','Pre-delay',DEF.pd,v=>Math.round(v/100*120)+' ms'],['tone','Tone',DEF.tone],['lvl','Level',DEF.lvl]].forEach(([k,lab,def,fmt])=>knobs.push({
    k:R.knob(hk,{label:lab,aria:'Reverb '+lab.toLowerCase(),value:S()[k],def,size:32,fmt,onInput:v=>{S()[k]=v;apply();if(k==='dec'){screen();clearTimeout(regen);regen=setTimeout(load,160)}}}),f:()=>S()[k]}));
  host.querySelectorAll('[data-d]').forEach(b=>b.addEventListener('click',()=>step(+b.dataset.d)));
  led=host.querySelector('.din i');
  const buf=new Float32Array(256);
  const loop=()=>{raf=requestAnimationFrame(loop);let p=0;if(n&&live()){n.an.getFloatTimeDomainData(buf);for(const x of buf)p=Math.max(p,Math.abs(x))}led.classList.toggle('on',p>0.01)};
  raf=requestAnimationFrame(loop);
};
function render(){knobs.forEach(o=>o.k.set(o.f()));screen();if(n){load();apply()}}
U.render=render;
return U;
}});
})();
