/* LONGTAIL D-1: 1U tempo-synced digital delay on the desk's Aux 1. Mono or ping-pong, tone, modulation. */
(()=>{
const R=Rack;
const TIMES=[{l:'1/16',m:.25},{l:'1/8 TRI',m:1/3},{l:'1/8',m:.5},{l:'1/8 DOT',m:.75},{l:'1/4',m:1},{l:'1/4 DOT',m:1.5},{l:'1/2',m:2}];
const DEF={t:3,fb:40,tone:60,mod:20,lvl:80,pp:1};
R.defType({type:'delay',single:true,fx:true,meta:{name:'LONGTAIL',sub:'D-1 Digital delay',tag:'Delay',face:'linear-gradient(180deg,#3b4147,#2b3035)',hot:'#7fe0ff',kind:'delay',u:1,aux:1,cat:'Effects'},make:id=>{
const U={id,state:null};
let el,n=null,knobs=[],led,raf=0;
const S=()=>U.state;
U.load=s=>{U.state=Object.assign({...DEF},s||{})};
U.schedule=()=>{};U.show=()=>{};

U.initAudio=ac=>{
  const N=R.nodes,G=()=>ac.createGain();
  n={inG:G(),dA:ac.createDelay(3),dB:ac.createDelay(3),tA:ac.createBiquadFilter(),tB:ac.createBiquadFilter(),
     sA:G(),xA:G(),fB:G(),toR:G(),mrg:ac.createChannelMerger(2),out:G(),lfo:ac.createOscillator(),dep:G(),an:ac.createAnalyser()};
  n.tA.type=n.tB.type='lowpass';n.an.fftSize=256;
  n.inG.connect(n.an);
  n.inG.connect(n.dA);n.dA.connect(n.tA);
  n.tA.connect(n.sA);n.sA.connect(n.dA);          // mono feedback
  n.tA.connect(n.xA);n.xA.connect(n.dB);          // ping-pong across
  n.dB.connect(n.tB);n.tB.connect(n.fB);n.fB.connect(n.dA);
  n.tA.connect(n.mrg,0,0);n.tA.connect(n.toR);n.toR.connect(n.mrg,0,1);n.tB.connect(n.mrg,0,1);
  n.mrg.connect(n.out);
  n.lfo.frequency.value=0.45;n.lfo.connect(n.dep);n.dep.connect(n.dA.delayTime);n.dep.connect(n.dB.delayTime);n.lfo.start();
  apply();
};
const live=()=>R.inRack(U.id)&&R.isOn(U.id);
const secs=()=>60/R.bpm*TIMES[S().t].m;
let wired=0;
function unwire(){if(!wired)return;const N=R.nodes;try{N['aux'+wired].disconnect(n.inG)}catch(e){}try{n.out.disconnect(N['ret'+wired])}catch(e){}wired=0}
function wire(){const a=R.inRack(U.id)?R.auxOf(U):0;if(a===wired)return;unwire();if(a){const N=R.nodes;N['aux'+a].connect(n.inG);n.out.connect(N['ret'+a]);wired=a}if(el)lbl()}
function lbl(){const d=el.querySelector('.din');if(d)d.lastChild.textContent=wired?'Aux '+wired+' in':'Not patched'}
function apply(){
  if(!n)return;wire();
  const st=S(),now=R.nodes.ac.currentTime,on=live(),t=secs(),fb=st.fb/100*0.9,pp=!!st.pp;
  n.dA.delayTime.setTargetAtTime(t,now,0.05);n.dB.delayTime.setTargetAtTime(t,now,0.05);
  n.tA.frequency.value=n.tB.frequency.value=600*2**(st.tone/100*4.5);
  n.sA.gain.value=pp?0:fb;n.xA.gain.value=pp?1:0;n.fB.gain.value=pp?fb:0;n.toR.gain.value=pp?0:1;
  n.dep.gain.value=st.mod/100*0.004;
  n.inG.gain.value=on?1:0;n.out.gain.setTargetAtTime(on?st.lvl/100:0,now,0.02);
}
U.activity=()=>n?R.peak(n.an):0;
U.audioReady=apply;U.onTempo=()=>{apply();if(el)lcd()};U.onRack=apply;
U.halt=()=>{};
U.destroy=()=>{cancelAnimationFrame(raf);if(n){unwire();n.lfo.stop()}};

function lcd(){
  const st=S();
  el.querySelector('.dt').textContent=TIMES[st.t].l+(st.pp?'  PP':'');
  el.querySelector('.dm').textContent=Math.round(secs()*1000)+' ms';
}
U.mount=host=>{
  el=host;
  host.innerHTML=`<div class="ear"></div><div class="face">
    <div class="brand"><div><b>LONGTAIL</b><small>D-1 Digital delay</small></div></div>
    <div class="lcd dlcd"><span class="dt"></span><span class="dm"></span></div>
    <div class="dk"></div>
    <button class="dbtn" data-pp>Ping-pong</button>
    <span class="din"><i></i>Aux 1 in</span>
  </div><div class="ear"></div>`;
  const dk=host.querySelector('.dk');
  [['t','Time',DEF.t,{min:0,max:6,fmt:v=>TIMES[v].l}],['fb','Feedback',DEF.fb],['tone','Tone',DEF.tone],['mod','Mod',DEF.mod],['lvl','Level',DEF.lvl]].forEach(([k,lab,def,x])=>knobs.push({
    k:R.knob(dk,Object.assign({label:lab,aria:'Delay '+lab.toLowerCase(),value:S()[k],def,size:32,onInput:v=>{S()[k]=v;apply();lcd()}},x||{})),f:()=>S()[k]}));
  host.querySelector('[data-pp]').addEventListener('click',()=>{S().pp^=1;apply();render();R.save()});
  led=host.querySelector('.din i');
  const buf=new Float32Array(256);
  const loop=()=>{raf=requestAnimationFrame(loop);let p=0;if(n&&live()){n.an.getFloatTimeDomainData(buf);for(const x of buf)p=Math.max(p,Math.abs(x))}led.classList.toggle('on',p>0.01)};
  raf=requestAnimationFrame(loop);
};
function render(){
  knobs.forEach(o=>o.k.set(o.f()));
  el.querySelector('[data-pp]').setAttribute('aria-pressed',!!S().pp);
  lcd();apply();
}
U.render=render;
return U;
}});
})();
