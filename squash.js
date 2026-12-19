/* SQUASH BC-2: mix bus compressor on the desk's bus insert, with a moving-needle gain reduction VU. */
(()=>{
const R=Rack;
const RATIO=[2,4,10],ATK=[0.1,0.3,1,3,10,30],REL=[0.1,0.3,0.6,1.2,0.25];
const RELL=['0.1 s','0.3 s','0.6 s','1.2 s','Auto'];
const DEF={thr:40,ratio:1,atk:3,rel:4,mk:20,inn:1};
/* gain reduction dB -> needle angle, like a printed VU scale */
const PTS=[[0,50],[1,38],[2,27],[4,10],[6,-6],[8,-18],[10,-28],[14,-40],[20,-50]];
const ang=g=>{g=Math.max(0,Math.min(20,g));for(let i=1;i<PTS.length;i++){const[a,x]=PTS[i-1],[b,y]=PTS[i];if(g<=b)return x+(y-x)*(g-a)/(b-a)}return-50};
R.defType({type:'comp',single:true,fx:true,meta:{name:'SQUASH',sub:'BC-2 Bus compressor',tag:'Comp',face:'linear-gradient(180deg,#ebe5d6,#d6cfbc)',hot:'#ff4b3a',kind:'comp',cat:'Effects'},make:id=>{
const U={id,state:null};
let el,n=null,knobs=[],needle,raf=0,cur=0;
const S=()=>U.state;
U.load=s=>{U.state=Object.assign({...DEF},s||{})};
U.schedule=()=>{};U.show=()=>{};U.halt=()=>{};

U.initAudio=ac=>{
  const N=R.nodes;
  n={c:ac.createDynamicsCompressor(),mk:ac.createGain(),wet:ac.createGain()};
  n.c.knee.value=4;n.wet.gain.value=0;
  N.bus.connect(n.c);n.c.connect(n.mk);n.mk.connect(n.wet);n.wet.connect(N.mfad);
  apply();
};
const live=()=>R.inRack(U.id)&&R.isOn(U.id);
const act=()=>live()&&!!S().inn;
function apply(){
  if(!n)return;
  const st=S(),N=R.nodes,a=act();
  n.c.threshold.value=-st.thr*0.3;n.c.ratio.value=RATIO[st.ratio];
  n.c.attack.value=ATK[st.atk]/1000;n.c.release.value=REL[st.rel];
  n.mk.gain.value=10**((st.mk/100*15)/20);
  N.thru.gain.value=a?0:1;n.wet.gain.value=a?1:0;
}
U.activity=()=>n&&act()?-n.c.reduction/20:0;
U.audioReady=apply;U.onRack=apply;
U.destroy=()=>{cancelAnimationFrame(raf);if(n){R.nodes.bus.disconnect(n.c);n.wet.disconnect();R.nodes.thru.gain.value=1}};

function vuSVG(){
  const cx=110,cy=132,r=98,P=(g,rr)=>{const t=ang(g)*Math.PI/180;return[cx+rr*Math.sin(t),cy-rr*Math.cos(t)]};
  const ticks=[0,1,2,3,4,6,8,10,14,20].map(g=>{const[a,b]=P(g,r),[c,d]=P(g,r-(g%2||g>10?8:12));return`<line x1="${a.toFixed(1)}" y1="${b.toFixed(1)}" x2="${c.toFixed(1)}" y2="${d.toFixed(1)}"/>`}).join('');
  const labs=[0,2,4,6,10,20].map(g=>{const[x,y]=P(g,r-26);return`<text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}">${g}</text>`}).join('');
  const[ax,ay]=P(20,r),[bx,by]=P(0,r);
  return`<svg viewBox="0 6 220 116" aria-hidden="true"><path d="M${ax.toFixed(1)} ${ay.toFixed(1)} A${r} ${r} 0 0 1 ${bx.toFixed(1)} ${by.toFixed(1)}" fill="none" stroke="#1d1d20" stroke-width="1.5"/><g stroke="#1d1d20" stroke-width="1.5">${ticks}</g><g class="vul">${labs}</g><text class="vut" x="110" y="112">Gain reduction dB</text><line class="ndl" x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy-r-4}" stroke="#141416" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="9" fill="#1d1d20"/></svg>`;
}
U.mount=host=>{
  el=host;
  host.innerHTML=`<div class="ear"></div><div class="face">
    <div class="brand"><b>SQUASH</b><small>BC-2 Bus compressor</small></div>
    <div class="vu">${vuSVG()}</div>
    <div class="ck"></div>
    <div class="cinw"><button class="cin" data-in aria-label="Compressor in">In</button><small>Bus insert</small></div>
  </div><div class="ear"></div>`;
  const ck=host.querySelector('.ck');
  [['thr','Threshold',DEF.thr,{fmt:v=>'-'+(v*0.3).toFixed(1)+' dB'}],['ratio','Ratio',DEF.ratio,{min:0,max:2,fmt:v=>RATIO[v]+':1'}],['atk','Attack',DEF.atk,{min:0,max:5,fmt:v=>ATK[v]+' ms'}],['rel','Release',DEF.rel,{min:0,max:4,fmt:v=>RELL[v]}],['mk','Make-up',DEF.mk,{fmt:v=>'+'+(v/100*15).toFixed(1)+' dB'}]].forEach(([k,lab,def,x])=>knobs.push({
    k:R.knob(ck,Object.assign({label:lab,aria:'Compressor '+lab.toLowerCase(),value:S()[k],def,size:42,onInput:v=>{S()[k]=v;apply()}},x)),f:()=>S()[k]}));
  host.querySelector('[data-in]').addEventListener('click',()=>{S().inn^=1;apply();render();R.save()});
  needle=host.querySelector('.ndl');
  const loop=()=>{raf=requestAnimationFrame(loop);const g=n&&act()&&R.mains?-n.c.reduction:0;cur+=(g-cur)*0.2;needle.setAttribute('transform',`rotate(${ang(cur).toFixed(2)} 110 132)`)};
  raf=requestAnimationFrame(loop);
};
function render(){knobs.forEach(o=>o.k.set(o.f()));el.querySelector('[data-in]').setAttribute('aria-pressed',!!S().inn);apply()}
U.render=render;
return U;
}});
})();
