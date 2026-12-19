/* CONSOLE-6 mixing desk: full-width strips, one per sound unit in rack order, named from its tape label.
   EQ, Aux 1 send, pan, mute, solo, fader, meter. Master strip: Aux 1 return, master fader, stereo meter.
   With the desk out of the rack or switched off, every strip is flat at unity and the aux is closed. */
(()=>{
const R=Rack;
const CH={hf:50,mf:50,mff:45,lf:50,snd:0,a2:0,pan:50,fad:75,m:0,s:0};
const FH=240,CAP=46,MINCH=6;
R.deskChannels=()=>Math.max(MINCH,R.deskSources().length);
const db=v=>(v-50)/50*15;
/* console-style fader law: 75 is unity, +12 dB at the top, infinity at the bottom */
const LAW=[[0,-90],[9,-50],[18,-40],[28,-30],[40,-20],[54,-10],[64,-5],[75,0],[88,6],[100,12]];
const pdb=p=>{if(p<=0)return-Infinity;for(let i=1;i<LAW.length;i++){const[a,x]=LAW[i-1],[b,y]=LAW[i];if(p<=b)return x+(y-x)*(p-a)/(b-a)}return 12};
const fg=p=>p<=0?0:10**(pdb(p)/20);
const fdb=p=>{const d=pdb(p);return d===-Infinity||d<=-89?'-inf':(d>0?'+':'')+d.toFixed(1)};
const MARKS=[[100,'12'],[88,'6'],[75,'0'],[64,'5'],[54,'10'],[40,'20'],[28,'30'],[18,'40'],[9,'50'],[0,'\u221e']];
const posY=p=>p/100*(FH-CAP)+CAP/2;
const meterHTML=(n,cls='')=>`<div class="mt ${cls}" aria-hidden="true">${Array.from({length:n},(_,i)=>`<i class="${i>=n-2?'r':i>=n-5?'a':''}"></i>`).join('')}</div>`;

R.defType({type:'mix',single:true,fx:true,meta:{name:'CONSOLE-6',sub:'Mixing desk',tag:'Desk',face:'linear-gradient(180deg,#2a3140,#1c212c)',hot:'#8fe388',kind:'mixer',cat:'Mixing'},make:id=>{
const U={id,state:null};
let el,stripsEl,mk=[],sk=[],sf=[],meters={},mL=[],mR=[],raf=0,lv={},built=null;
const S=()=>U.state;
const ch=cid=>{const c=S().ch;if(!c[cid])c[cid]={...CH};else for(const k in CH)if(typeof c[cid][k]!=='number')c[cid][k]=CH[k];return c[cid]};

U.load=s=>{
  const d={ch:{},ret1:70,ret2:70,mfad:75};
  if(s&&s.ch){d.ch=s.ch;['ret1','ret2','mfad'].forEach(k=>{if(s[k]!=null)d[k]=s[k]})}
  U.state=d;
};
U.initAudio=()=>{};U.schedule=()=>{};U.show=()=>{};

const live=()=>R.inRack(U.id)&&R.isOn(U.id);
function apply(){
  const N=R.nodes;if(!N)return;
  const on=live(),st=S(),srcs=R.sources(),solo=srcs.some(u=>ch(u.id).s),now=N.ac.currentTime;
  const plugged=new Set(R.deskSources().filter(Boolean).map(u=>u.id));
  srcs.forEach(u=>{
    const n=N.strips[u.id];if(!n)return;const c=ch(u.id);
    n.inp.gain.value=(!R.inRack(U.id)||plugged.has(u.id))?1:0;
    if(!on){n.hi.gain.value=0;n.mid.gain.value=0;n.lo.gain.value=0;n.fad.gain.setTargetAtTime(1,now,0.01);n.pan.pan.value=0;n.send.gain.value=0;n.send2.gain.value=0;return}
    n.hi.gain.value=db(c.hf);n.mid.gain.value=db(c.mf);n.mid.frequency.value=300*2**(c.mff/100*4.4);n.lo.gain.value=db(c.lf);
    n.fad.gain.setTargetAtTime((c.m||(solo&&!c.s))?0:fg(c.fad),now,0.01);
    n.pan.pan.value=(c.pan-50)/50;n.send.gain.value=c.snd/100;n.send2.gain.value=(c.a2||0)/100;
  });
  N.ret1.gain.value=on?st.ret1/100*1.2:0;N.ret2.gain.value=on?st.ret2/100*1.2:0;
  N.mfad.gain.setTargetAtTime(on?fg(st.mfad):1,now,0.01);
}
U.activity=()=>R.nodes?R.peak(R.nodes.an):0;
U.audioReady=apply;
U.onRack=()=>{if(el)render();else apply()};
U.onLabel=()=>{if(!el)return;el.querySelectorAll('.strip[data-ch]').forEach(s=>{const u=R.byId(s.dataset.ch);if(u)s.querySelector('.scr').textContent=u.label})};
U.destroy=()=>{cancelAnimationFrame(raf);apply()};

function fader(host,o){
  const w=document.createElement('div');w.className='fdw';
  w.innerHTML=`<div class="fplate"><div class="fd" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="100" style="height:${FH}px"><div class="ft"></div><div class="fc${o.red?' red':''}"></div></div><div class="fsc" style="height:${FH}px">${MARKS.map(([p,t])=>`<i style="bottom:${posY(p)}px">${t}</i>`).join('')}</div></div>`;
  host.appendChild(w);
  const f=w.querySelector('.fd'),cap=f.querySelector('.fc');f.setAttribute('aria-label',o.aria);
  let v=o.value;const ckey=U.id+':'+o.aria;
  const set=(x,emit)=>{v=Math.round(Math.max(0,Math.min(100,x)));cap.style.bottom=(posY(v)-CAP/2)+'px';f.setAttribute('aria-valuenow',v);f.setAttribute('aria-valuetext',fdb(v)+' dB');f.title=fdb(v)+' dB';if(emit){o.onInput(v);if(emit!=='auto')R.ctlInput&&R.ctlInput(ckey,v)}};
  R.ctls[ckey]=x=>set(x,'auto');
  let y0=null,v0=0;
  f.addEventListener('pointerdown',e=>{e.preventDefault();f.setPointerCapture(e.pointerId);f.focus();
    if(e.target!==cap){const r=f.getBoundingClientRect();set((r.bottom-e.clientY-CAP/2)/(FH-CAP)*100,true)}
    y0=e.clientY;v0=v});
  f.addEventListener('pointermove',e=>{if(y0===null)return;set(v0+(y0-e.clientY)/(FH-CAP)*100*(e.shiftKey?.25:1),true)});
  const end=()=>{if(y0!==null){y0=null;R.save()}};
  f.addEventListener('pointerup',end);f.addEventListener('pointercancel',end);
  f.addEventListener('dblclick',()=>{set(75,true);R.save()});
  f.addEventListener('keydown',e=>{const d={ArrowUp:2,ArrowRight:2,ArrowDown:-2,ArrowLeft:-2}[e.key];if(d){e.preventDefault();e.stopPropagation();set(v+d,true);R.save()}});
  set(v);return{set:x=>set(x)};
}

function buildStrips(){
  const ds=R.deskSources(),srcs=ds,key=ds.map(u=>u?u.id:'-').join();
  if(key===built)return;built=key;
  stripsEl.innerHTML='';sk=[];sf=[];meters={};
  Object.keys(S().ch).forEach(k=>{if(!R.byId(k))delete S().ch[k]});
  const n=Math.max(MINCH,ds.length);
  for(let i=0;i<n;i++){const u=ds[i];
    if(!u){stripsEl.insertAdjacentHTML('beforeend',`<div class="strip blankstrip" aria-hidden="true"><div class="scr">Ch ${i+1}</div></div>`);continue}
    const s=document.createElement('div');s.className='strip';s.dataset.ch=u.id;
    s.innerHTML=`<div class="scr"></div><div class="eq"></div><div class="ms"><button class="sqb s" data-so="${u.id}"><span>Solo</span></button><button class="sqb m" data-m="${u.id}"><span>Cut</span></button></div><div class="fm"></div>`;
    s.querySelector('.scr').textContent=u.label;
    s.querySelector('[data-m]').setAttribute('aria-label','Mute '+u.label);s.querySelector('[data-so]').setAttribute('aria-label','Solo '+u.label);
    stripsEl.appendChild(s);
    const eq=s.querySelector('.eq');
    [['hf','HF','hf'],['mf','MF','mf'],['mff','MF freq','mf'],['lf','LF','lf'],['snd','Aux 1','ax'],['a2','Aux 2','ax'],['pan','Pan','pnb']].forEach(([k,lab,cls])=>sk.push({
      k:R.knob(eq,{label:lab,cls,aria:u.label+' '+lab,value:ch(u.id)[k],def:CH[k],size:30,
        fmt:k==='mff'?v=>Math.round(300*2**(v/100*4.4))+' Hz':k==='pan'?v=>v===50?'C':v<50?'L'+(50-v)*2:'R'+(v-50)*2:(k==='snd'||k==='a2')?v=>v+'%':v=>(db(v)>0?'+':'')+db(v).toFixed(1)+' dB',
        onInput:v=>{ch(u.id)[k]=v;apply()}}),f:()=>ch(u.id)[k]}));
    const fm=s.querySelector('.fm');
    sf.push({k:fader(fm,{aria:u.label+' fader',value:ch(u.id).fad,onInput:v=>{ch(u.id).fad=v;apply()}}),f:()=>ch(u.id).fad});
    fm.insertAdjacentHTML('beforeend',meterHTML(16));meters[u.id]=[...fm.querySelectorAll('.mt i')];
  }
}

U.mount=host=>{
  el=host;
  host.innerHTML=`<div class="ear"></div><div class="face">
    <div class="mxh"><div class="brand"><div><b>CONSOLE-6</b><small>Mixing desk</small></div></div><p class="mxnote">Channels appear as you add gear. Aux 1 feeds the delay, Aux 2 is free for new effects.</p></div>
    <div class="mxb"><div class="strips"></div>
      <div class="mstrip"><div class="scr">Master</div><div class="eq one"></div><div class="fm"></div><div class="lrl"><span>L</span><span>R</span></div></div>
    </div>
  </div><div class="ear"></div>`;
  stripsEl=host.querySelector('.strips');
  [['ret1','Aux 1 return','ax'],['ret2','Aux 2 return','ax']].forEach(([k,lab,cls])=>mk.push({k:R.knob(host.querySelector('.eq.one'),{label:lab,cls,aria:lab,value:S()[k],def:70,size:36,fmt:v=>v+'%',onInput:v=>{S()[k]=v;apply()}}),f:()=>S()[k]}));
  const fm=host.querySelector('.mstrip .fm');
  mk.push({k:fader(fm,{aria:'Master fader',red:true,value:S().mfad,onInput:v=>{S().mfad=v;apply()}}),f:()=>S().mfad});
  fm.insertAdjacentHTML('beforeend',meterHTML(16)+meterHTML(16));
  const ms=fm.querySelectorAll('.mt');mL=[...ms[0].querySelectorAll('i')];mR=[...ms[1].querySelectorAll('i')];
  host.addEventListener('click',e=>{
    const m=e.target.closest('[data-m]'),so=e.target.closest('[data-so]');
    if(m)ch(m.dataset.m).m^=1;else if(so)ch(so.dataset.so).s^=1;else return;
    apply();render();R.save();
  });
  cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);
};

const buf=new Float32Array(512);
const peak=an=>{an.getFloatTimeDomainData(buf);let p=0;for(let i=0;i<buf.length;i++){const a=Math.abs(buf[i]);if(a>p)p=a}return p};
function light(key,segs,lvl){const l=Math.max(lvl,(lv[key]||0)-0.5);lv[key]=l;const n=Math.round(l);segs.forEach((s,i)=>s.classList.toggle('on',i<n))}
let idle=0;
function loop(){
  raf=requestAnimationFrame(loop);
  const N=R.nodes,on=live()&&N&&R.mains;
  /* when stopped and the meters have fallen, stop touching the page: saves CPU on slow machines */
  if(!R.playing){if(idle>90)return;idle++}else idle=0;
  const seg=(p,n)=>p<=0?0:Math.max(0,Math.min(n,(20*Math.log10(p)+48)/48*n));
  Object.keys(meters).forEach(k=>{const s=N&&N.strips[k];light(k,meters[k],on&&s?seg(peak(s.an),16):0)});
  light('L',mL,on?seg(peak(N.anL),16):0);light('R',mR,on?seg(peak(N.anR),16):0);
}

function render(){
  buildStrips();
  el.querySelectorAll('.strip[data-ch]').forEach(s=>{const id=s.dataset.ch,c=ch(id);
    s.classList.toggle('vacant',!R.isOn(id));
    s.querySelector('.scr').classList.toggle('ins',R.inserts(id).length>0);
    s.querySelector('[data-m]').setAttribute('aria-pressed',!!c.m);s.querySelector('[data-so]').setAttribute('aria-pressed',!!c.s)});
  mk.forEach(o=>o.k.set(o.f()));sk.forEach(o=>o.k.set(o.f()));sf.forEach(o=>o.k.set(o.f()));
  apply();
}
R.deskToggle=i=>{if(!el||!R.inRack(U.id))return;const u=R.deskSources()[i];if(!u)return;ch(u.id).m^=1;apply();render();R.save()};
U.render=render;
return U;
}});
})();
