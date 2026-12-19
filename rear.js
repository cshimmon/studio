/* Rear view: turns the rack round to show back panels and cabling.
   Cables come from Rack.connections(), a plain list of {from,to,kind,colour}. That list is the
   single source of truth, so a patchable version can later edit it and drive the audio routing. */
(()=>{
const R=Rack;
const JACK=['#e53935','#1e88e5','#fdd835','#43a047','#f2f2f2','#fb8c00','#8e24aa','#00acc1'];
let stage,rackEl,rearEl,svg,showing=false,busy=false,ro=null;

/* ---------- sockets ---------- */
const sk=(kind,id,name,label)=>`<span class="sk ${kind}" data-s="${id}:${name}"><i></i><small>${label}</small></span>`;
const grp=(title,inner,cls='')=>`<div class="rsec ${cls}">${title?`<h5>${title}</h5>`:''}<div class="rrow">${inner}</div></div>`;
const iec=u=>grp('',sk('iec',u.id,'pwr','AC in')+'<span class="fuse">Fuse T1A</span>','riec');
const fanEl=()=>`<div class="rfan"><svg viewBox="-50 -50 100 100" aria-hidden="true"><g class="blades">${Array.from({length:7},(_,i)=>`<path transform="rotate(${(i*360/7).toFixed(1)})" d="M0-9C10-14 22-26 20-40C12-42 4-38 0-30C-3-22-4-14 0-9z"/>`).join('')}</g><circle r="10" class="hub"/><circle r="4" class="hubc"/></svg><i class="guard"></i></div>`;
const sticker=u=>`<div class="rlabel"><b>${u.meta.name}</b><small>${u.meta.sub}</small><small>Serial SR-${(u.id.length*7919+u.id.charCodeAt(0)*31+(+u.id.split('-').pop()||0)*104729).toString().slice(-6)}</small></div>`;
const REAR={
  drum:u=>iec(u)+grp('MIDI',sk('din nc',u.id,'mi','In')+sk('din nc',u.id,'mo','Out'))+grp('Individual outs',['BD','SD','Toms','Hats'].map((l,i)=>sk('jk nc',u.id,'io'+i,l)).join(''))+grp('Mix',sk('jk on',u.id,'out','Out'))+sticker(u),
  bass:u=>iec(u)+grp('MIDI',sk('din nc',u.id,'mi','In'))+grp('Control',sk('jk nc',u.id,'cv','CV out')+sk('jk nc',u.id,'gt','Gate out'))+grp('Audio',sk('jk on',u.id,'out','Out'))+sticker(u),
  reverb:u=>iec(u)+grp('Inputs',sk('jk',u.id,'inL','L / mono')+sk('jk',u.id,'inR','R'))+grp('Outputs',sk('jk',u.id,'outL','L')+sk('jk',u.id,'outR','R'))+grp('',sk('jk nc',u.id,'fs','Bypass'))+sticker(u),
  synth:u=>iec(u)+grp('MIDI',sk('din nc',u.id,'mi','In')+sk('din nc',u.id,'mo','Out')+sk('din nc',u.id,'mt','Thru'))+grp('',sk('jk nc',u.id,'sus','Sustain'))+grp('Audio',sk('jk on',u.id,'out','Out L / mono')+sk('jk nc',u.id,'outR','R'))+sticker(u),
  pcf:u=>iec(u)+grp('Inputs',sk('jk',u.id,'inL','L')+sk('jk',u.id,'inR','R'))+grp('Outputs',sk('jk',u.id,'outL','L')+sk('jk',u.id,'outR','R'))+grp('',sk('jk nc',u.id,'clk','Clock in'))+sticker(u),
  grit:u=>iec(u)+grp('',sk('jk',u.id,'in','Input'))+grp('',sk('jk',u.id,'out','Output'))+grp('',sk('jk nc',u.id,'exp','Expression'))+sticker(u),
  spectra:u=>iec(u)+grp('Inputs',sk('jk',u.id,'inL','L')+sk('jk',u.id,'inR','R'))+grp('',sk('jk nc',u.id,'thru','Thru'))+sticker(u),
  tube:u=>iec(u)+grp('Inputs',sk('xlr',u.id,'inL','L')+sk('xlr',u.id,'inR','R'))+grp('Outputs',sk('xlr',u.id,'outL','L')+sk('xlr',u.id,'outR','R'))+`<div class="rvent" data-vent="${u.id}" aria-label="Vent slots with the valves glowing behind"><div class="rslots"><div class="rvglass"></div><div class="rgrill"></div></div><small>Valve ventilation</small></div><div class="rhot" role="img" aria-label="Caution: hot surface"><i class="tri" aria-hidden="true"><em>!</em></i><b>Caution</b><span>Hot surface</span><small>Valves run hot. Do not touch.</small></div>`+grp('Sidechain',sk('jk nc',u.id,'sc','Key in')+sk('jk nc',u.id,'link','Link'))+sticker(u),
  delay:u=>iec(u)+grp('Inputs',sk('jk',u.id,'inL','L / mono')+sk('jk',u.id,'inR','R'))+grp('Outputs',sk('jk',u.id,'outL','L')+sk('jk',u.id,'outR','R'))+grp('',sk('jk nc',u.id,'fs','Footswitch'))+sticker(u),
  comp:u=>iec(u)+grp('Inputs',sk('jk',u.id,'inL','L')+sk('jk',u.id,'inR','R'))+grp('Outputs',sk('jk',u.id,'outL','L')+sk('jk',u.id,'outR','R'))+grp('Sidechain',sk('jk nc',u.id,'sc','Key in'))+sticker(u),
  mixer:u=>{
    const n=R.deskChannels?R.deskChannels():6,srcs=R.deskSources();
    const chans=Array.from({length:n},(_,i)=>{const s=srcs[i];return`<div class="rch"><h5>Ch ${i+1}</h5><span class="rtape">${s?esc(s.label):''}</span>${sk('xlr nc',u.id,'mic'+(i+1),'Mic')}${sk('jk',u.id,'ins'+(i+1),'Insert')}${sk('jk',u.id,'line'+(i+1),'Line')}</div>`}).join('');
    return iec(u)
      +grp('Main out',sk('xlr',u.id,'mainL','L')+sk('xlr',u.id,'mainR','R'))+grp('Monitor',sk('jk',u.id,'monL','L')+sk('jk',u.id,'monR','R'))
      +grp('Bus insert',sk('jk',u.id,'insL','Send L')+sk('jk',u.id,'insR','Send R')+sk('jk',u.id,'irL','Ret L')+sk('jk',u.id,'irR','Ret R'))
      +grp('Master insert',sk('jk',u.id,'minsL','Send L')+sk('jk',u.id,'minsR','Send R')+sk('jk',u.id,'mirL','Ret L')+sk('jk',u.id,'mirR','Ret R'))
      +grp('Aux sends',sk('jk',u.id,'aux1','Aux 1')+sk('jk',u.id,'aux2','Aux 2'))
      +grp('Aux returns',sk('jk',u.id,'a1rL','1 L')+sk('jk',u.id,'a1rR','1 R')+sk('jk',u.id,'a2rL','2 L')+sk('jk',u.id,'a2rR','2 R'))
      +`<div class="rchans">${chans}</div>`+sticker(u);
  }
};
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- the patch list ---------- */
R.connections=()=>{
  const C=[],units=R.order.map(R.byId).filter(Boolean),desk=units.find(u=>u.type==='mix');
  units.forEach((u,i)=>C.push(i<8?{from:u.id+':pwr',to:'pc:o'+(i+1),kind:'iec'}:{from:u.id+':pwr',to:'off:Extension',kind:'iec'}));
  C.push({from:'lim:pwr',to:units.length<8?'pc:o'+(units.length+1):'off:Extension',kind:'iec'});
  C.push({from:'pc:mains',to:'off:To the wall',kind:'iec'});
  if(desk){
    const ds=R.deskSources();
    ds.forEach((u,i)=>{if(!u)return;const col=JACK[i%JACK.length],ln=i+1;
      C.push({from:u.id+':out',to:desk.id+':line'+ln,kind:'jack',colour:col,p:{type:'line',unit:u.id,end:'to'}});
      const L=R.inserts(u.id);if(!L.length)return;
      let prev=desk.id+':ins'+ln;L.forEach((x,k)=>{C.push({from:prev,to:x.id+':'+x.meta.insIn,kind:'jack',colour:'#ffb648',p:k===0?{type:'ins',unit:x.id,end:'from'}:null});prev=x.id+':'+x.meta.insOut});
      C.push({from:prev,to:desk.id+':ins'+ln,kind:'jack',colour:'#ffb648'})});
    const M=R.inserts('master');
    if(M.length){const st=M.every(x=>x.meta.stereo);
      [['L','minsL','mirL'],...(st?[['R','minsR','mirR']]:[])].forEach(([side,s0,r0])=>{let prev=desk.id+':'+s0;
        M.forEach((x,k)=>{const io=side==='L'?[x.meta.insIn,x.meta.insOut]:[x.meta.insIn.replace('L','R'),x.meta.insOut.replace('L','R')];
          C.push({from:prev,to:x.id+':'+io[0],kind:'jack',colour:'#ffe14d',p:k===0&&side==='L'?{type:'ins',unit:x.id,end:'from'}:null});prev=x.id+':'+io[1]});
        C.push({from:prev,to:desk.id+':'+r0,kind:'jack',colour:'#ffe14d'})})}
    units.filter(u=>u.meta.aux).forEach(u=>{const a=R.auxOf(u);if(!a)return;const c=a===1?'#b06cff':'#ff6cc4';
      C.push({from:desk.id+':aux'+a,to:u.id+':inL',kind:'jack',colour:c,p:{type:'aux',unit:u.id,end:'from'}});
      C.push({from:u.id+':outL',to:desk.id+':a'+a+'rL',kind:'jack',colour:c});
      C.push({from:u.id+':outR',to:desk.id+':a'+a+'rR',kind:'jack',colour:c})});
    const comp=units.find(u=>u.type==='comp');
    if(comp){[['insL','inL'],['insR','inR']].forEach(([a,b])=>C.push({from:desk.id+':'+a,to:comp.id+':'+b,kind:'jack',colour:'#ff8a3d'}));
      [['outL','irL'],['outR','irR']].forEach(([a,b])=>C.push({from:comp.id+':'+a,to:desk.id+':'+b,kind:'jack',colour:'#ff8a3d'}))}
    C.push({from:desk.id+':mainL',to:'lim:inL',kind:'xlr'},{from:desk.id+':mainR',to:'lim:inR',kind:'xlr'},{from:'lim:outL',to:'off:To monitors',kind:'xlr'},{from:'lim:outR',to:'off:To monitors',kind:'xlr'});
    const sp=units.find(u=>u.type==='spectra');
    if(sp)C.push({from:desk.id+':monL',to:sp.id+':inL',kind:'jack',colour:'#c9ccd1'},{from:desk.id+':monR',to:sp.id+':inR',kind:'jack',colour:'#c9ccd1'});
  }
  return C;
};
/* sockets you can start a new cable from: an unplugged instrument out, or an unpatched send effect */
R.freeEnds=()=>{
  const units=R.order.map(R.byId).filter(Boolean),desk=units.find(u=>u.type==='mix');if(!desk)return[];
  const out=[],ds=R.deskSources();
  R.sources().forEach(u=>{if(ds.includes(u))return;out.push({key:u.id+':out',p:{type:'line',unit:u.id}})});
  units.filter(u=>u.io&&!u.state.target).forEach(u=>out.push({key:u.id+':'+u.meta.insIn,p:{type:'ins',unit:u.id}}));
  units.filter(u=>u.meta.aux&&!R.auxOf(u)).forEach(u=>out.push({key:u.id+':inL',p:{type:'aux',unit:u.id}}));
  return out;
};

/* ---------- build the back ---------- */
function build(){
  if(!rearEl)return;
  const rows=[...rackEl.children].flatMap(c=>c.classList.contains('fill')?[...c.children]:[c]).filter(c=>c.offsetHeight&&!c.classList.contains('dropline'));
  rearEl.style.height=rackEl.offsetHeight+'px';
  rearEl.innerHTML=rows.map(el=>{
    const top=el.offsetTop,h=el.offsetHeight,st=`style="top:${top}px;height:${h}px"`;
    if(el.classList.contains('plate'))return`<div class="rrowu plate ${el.className.replace('plate','')}" ${st}></div>`;
    if(el.classList.contains('lim'))return`<div class="rrowu u1 r-lim" ${st}><div class="ear"></div><div class="rface">
      ${grp('',sk('iec','lim','pwr','AC in'))}${grp('Inputs',sk('xlr','lim','inL','L')+sk('xlr','lim','inR','R'))}${grp('Outputs',sk('xlr','lim','outL','L')+sk('xlr','lim','outR','R'))}
      <div class="rlabel"><b>SHIMMONICS</b><small>ML-2 Master limiter</small></div></div><div class="ear"></div></div>`;
    if(el.classList.contains('pc'))return`<div class="rrowu" ${st}><div class="ear"></div><div class="rface pcr">
      ${grp('Mains in',sk('iec mains','pc','mains','230 V ~'))}
      <div class="rsec rfans" aria-label="Two cooling fans"><h5>Cooling</h5><div class="rrow">${fanEl()}${fanEl()}</div></div>
      ${grp('Switched outlets',Array.from({length:8},(_,i)=>sk('outlet','pc','o'+(i+1),String(i+1))).join(''),'routs')}
      <div class="rlabel"><b>SHIMMONICS</b><small>PC-8 Power conditioner</small><small>13 A max</small></div></div><div class="ear"></div></div>`;
    const u=R.byId(el.id);if(!u)return'';
    return`<div class="rrowu r-${u.type}${u.meta.u===1?' u1':''}${R.min[u.id]?' compact':''}" ${st}><div class="ear"></div><div class="rface">${REAR[u.meta.kind](u)}</div><div class="ear"></div></div>`;
  }).join('')+'<svg class="cables" aria-hidden="true"></svg>';
  svg=rearEl.querySelector('svg.cables');
  if(!busy)draw();
}
function pos(key){
  const e=rearEl.querySelector(`[data-s="${key}"] i`);if(!e)return null;
  const a=e.getBoundingClientRect(),b=rearEl.getBoundingClientRect();
  return{x:a.left-b.left+a.width/2,y:a.top-b.top+a.height/2};
}
let cables=[],anim=0,mouse=null;
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function pathD(c){
  const{s,e,dx,dy}=c;
  if(c.off)return`M${s.x} ${s.y} C${s.x+dx*.6} ${s.y+60+dy*.6} ${e.x+dx} ${e.y-80+dy} ${e.x} ${e.y}`;
  return`M${s.x} ${s.y} C${s.x+dx} ${c.low+dy} ${e.x+dx} ${c.low+dy} ${e.x} ${e.y}`;
}
function bez(c,t){ /* point on the cable, for hit testing */
  const p0=c.s,p3=c.e,p1=c.off?{x:c.s.x+c.dx*.6,y:c.s.y+60+c.dy*.6}:{x:c.s.x+c.dx,y:c.low+c.dy},p2=c.off?{x:c.e.x+c.dx,y:c.e.y-80+c.dy}:{x:c.e.x+c.dx,y:c.low+c.dy},u=1-t;
  return{x:u*u*u*p0.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*p3.x,y:u*u*u*p0.y+3*u*u*t*p1.y+3*u*t*t*p2.y+t*t*t*p3.y};
}
function paint(c){const d=pathD(c);c.els.forEach(p=>p.setAttribute('d',d))}
function stepPhysics(){
  anim=0;let moving=false;
  cables.forEach(c=>{
    const k=c.heavy?.035:.055,damp=c.heavy?.9:.92;
    c.vx=(c.vx-c.dx*k)*damp;c.vy=(c.vy-c.dy*k)*damp;c.dx+=c.vx;c.dy+=c.vy;
    if(Math.abs(c.dx)+Math.abs(c.dy)+Math.abs(c.vx)+Math.abs(c.vy)>.08){moving=true;paint(c)}
    else if(c.dx||c.dy){c.dx=c.dy=c.vx=c.vy=0;paint(c)}
  });
  if(moving)anim=requestAnimationFrame(stepPhysics);
}
const kick=()=>{if(!anim&&!reduce())anim=requestAnimationFrame(stepPhysics)};
function draw(){
  const W=rearEl.offsetWidth,H=rearEl.offsetHeight,NS='http://www.w3.org/2000/svg';
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('width',W);svg.setAttribute('height',H);
  const C=R.connections(),plugs=[],tags={},order={iec:0,xlr:1,jack:2};
  svg.innerHTML='';cables=[];
  const gC=document.createElementNS(NS,'g'),gP=document.createElementNS(NS,'g');svg.append(gC,gP);
  C.sort((a,b)=>order[a.kind]-order[b.kind]).forEach((c,i)=>{
    const s=pos(c.from);if(!s)return;
    const off=c.to.startsWith('off:');let e;
    if(off){const lab=c.to.slice(4);e={x:s.x+(c.kind==='iec'?-30:20)+(i%3)*6,y:H+6};tags[lab]=tags[lab]||{x:e.x,lab}}
    else{e=pos(c.to);if(!e)return}
    const dx=Math.abs(e.x-s.x),sag=Math.min(140,26+dx*0.12+(c.kind==='iec'?10:0));
    const w=c.kind==='iec'?7:c.kind==='xlr'?6:5,col=c.kind==='iec'?'#141414':c.kind==='xlr'?'#2b2b2e':c.colour;
    const mk=(stroke,width,extra)=>{const p=document.createElementNS(NS,'path');p.setAttribute('stroke',stroke);p.setAttribute('stroke-width',width);p.setAttribute('fill','none');p.setAttribute('stroke-linecap','round');Object.entries(extra||{}).forEach(([k,v])=>p.setAttribute(k,v));gC.appendChild(p);return p};
    const els=[mk('#000',w+3,{'stroke-opacity':.55,transform:'translate(0 3)'}),mk(col,w),mk('#fff',1.5,{'stroke-opacity':.18,transform:'translate(-1 -1)'})];
    const cab={s,e,off,low:Math.max(s.y,e.y)+sag,els,heavy:c.kind!=='jack',dx:0,dy:0,vx:0,vy:0,c,col};
    cables.push(cab);paint(cab);
    const ci=cables.length-1;
    [s,off?null:e].forEach((p,k)=>{if(!p)return;
      const grab=c.p&&((c.p.end==='to'&&k===1)||(c.p.end==='from'&&k===0));
      if(grab){plugs.push(`<g class="grab" data-ci="${ci}" tabindex="-1"><circle cx="${p.x}" cy="${p.y}" r="16" fill="#0000"/><circle cx="${p.x}" cy="${p.y}" r="10" fill="#1b1b1d" stroke="${col}" stroke-width="3"/><circle cx="${p.x}" cy="${p.y}" r="4" fill="#cfd2d6"/></g>`);return}
      plugs.push(c.kind==='iec'?`<rect x="${p.x-13}" y="${p.y-10}" width="26" height="20" rx="4" fill="#111" stroke="#3a3a3a"/>`
        :c.kind==='xlr'?`<circle cx="${p.x}" cy="${p.y}" r="13" fill="#1d1d1f" stroke="#5a5a5e" stroke-width="2"/>`
        :`<circle cx="${p.x}" cy="${p.y}" r="10" fill="#1b1b1d" stroke="${col}" stroke-width="3"/><circle cx="${p.x}" cy="${p.y}" r="4" fill="#cfd2d6"/>`)});
  });
  gP.innerHTML=plugs.join('')+Object.values(tags).map(t=>`<text x="${t.x}" y="${H-10}" class="offtag">${esc(t.lab)}</text>`).join('');
}
/* ---------- patching by dragging ---------- */
let drag=null;
function sockets(){return[...rearEl.querySelectorAll('[data-s]')].map(el=>{const i=el.querySelector('i'),a=i.getBoundingClientRect(),b=rearEl.getBoundingClientRect();return{key:el.dataset.s,el,x:a.left-b.left+a.width/2,y:a.top-b.top+a.height/2}})}
function okTarget(p,key){const desk=R.units.find(u=>u.type==='mix');if(!desk)return false;if(p.type==='ins'){const m=key.match(new RegExp('^'+desk.id+':ins(\\d+)$'));return key===desk.id+':minsL'||(!!m&&!!R.deskSources()[+m[1]-1])}return p.type==='line'?new RegExp('^'+desk.id+':line\\d+$').test(key):p.type==='aux'?key===desk.id+':aux1'||key===desk.id+':aux2':false}
function startDrag(ev,p,fixed,col,cab){
  ev.preventDefault();const b=rearEl.getBoundingClientRect(),NS='http://www.w3.org/2000/svg';
  const tmp=document.createElementNS(NS,'g');tmp.innerHTML=`<path stroke="#000" stroke-opacity=".5" stroke-width="8" fill="none" stroke-linecap="round"/><path stroke="${col}" stroke-width="5" fill="none" stroke-linecap="round"/><circle r="10" fill="#1b1b1d" stroke="${col}" stroke-width="3"/>`;
  svg.appendChild(tmp);if(cab)cab.els.forEach(e=>e.style.opacity=.15);
  const sk=sockets().filter(s=>okTarget(p,s.key));sk.forEach(s=>s.el.classList.add('target'));
  drag={p,fixed,tmp,sk,cab,b};rearEl.setPointerCapture(ev.pointerId);moveDrag(ev);
}
function moveDrag(ev){
  const{fixed,tmp,b}=drag,x=ev.clientX-b.left,y=ev.clientY-b.top,low=Math.max(fixed.y,y)+40;
  const d=`M${fixed.x} ${fixed.y} C${fixed.x} ${low} ${x} ${low} ${x} ${y}`;
  tmp.querySelectorAll('path').forEach(p=>p.setAttribute('d',d));const c=tmp.querySelector('circle');c.setAttribute('cx',x);c.setAttribute('cy',y);
  drag.hit=drag.sk.find(s=>Math.hypot(s.x-x,s.y-y)<22)||null;drag.sk.forEach(s=>s.el.classList.toggle('hot',s===drag.hit));
}
function endDrag(){
  const{p,hit,tmp,sk,cab}=drag;tmp.remove();sk.forEach(s=>s.el.classList.remove('target','hot'));if(cab)cab.els.forEach(e=>e.style.opacity='');drag=null;
  if(p.type==='ins'){let pt='';if(hit){if(/:minsL$/.test(hit.key))pt='master';else{const u=R.deskSources()[+hit.key.match(/(\d+)$/)[1]-1];pt=u?u.id:''}}R.setInsert(p.unit,pt);return}
  const n=hit?+hit.key.match(/(\d+)$/)[1]:0;
  if(p.type==='line')R.setLine(p.unit,n);else R.setAux(p.unit,n);
}
function patchDown(ev){
  if(!showing||busy||drag)return;
  const g=ev.target.closest&&ev.target.closest('.grab');
  if(g){const cab=cables[+g.dataset.ci],c=cab.c;startDrag(ev,c.p,c.p.end==='to'?cab.s:cab.e,cab.col,cab);return}
  const s=ev.target.closest&&ev.target.closest('[data-s]');if(!s)return;
  const f=R.freeEnds().find(x=>x.key===s.dataset.s);if(!f)return;
  startDrag(ev,f.p,pos(f.key),f.p.type==='ins'?'#ffb648':f.p.type==='aux'?'#b06cff':JACK[R.sources().indexOf(R.byId(f.p.unit))%JACK.length],null);
}

function sway(){ /* everything swings a little as the rack comes round */
  cables.forEach(c=>{c.vx+=(Math.random()-.5)*(c.heavy?7:11);c.vy+=Math.random()*(c.heavy?4:7)});kick();
}
function brush(ev){
  if(!showing||busy||!cables.length)return;
  const b=rearEl.getBoundingClientRect(),m={x:ev.clientX-b.left,y:ev.clientY-b.top};
  if(mouse){
    const mvx=Math.max(-30,Math.min(30,m.x-mouse.x)),mvy=Math.max(-30,Math.min(30,m.y-mouse.y));
    if(mvx||mvy)cables.forEach(c=>{
      for(let t=.08;t<.95;t+=.07){const p=bez(c,t);if(Math.abs(p.x-m.x)<16&&Math.abs(p.y-m.y)<16){const f=c.heavy?.18:.32;c.vx+=mvx*f;c.vy+=mvy*f;kick();break}}
    });
  }
  mouse=m;
}

/* ---------- flip ---------- */
function flip(){
  if(busy)return;busy=true;
  const next=!showing,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const swap=()=>{showing=next;if(showing)build();else{rearEl.innerHTML='';rearEl.style.height='0px';cables=[]}stage.classList.toggle('back',showing);
    rackEl.inert=showing;R.onFlip&&R.onFlip(showing)};
  if(reduce){busy=false;swap();if(showing)draw();return}
  stage.style.transition='transform .26s ease-in';stage.style.transform='rotateY(90deg)';
  setTimeout(()=>{
    swap();stage.style.transition='none';stage.style.transform='rotateY(-90deg)';
    void stage.offsetWidth;
    stage.style.transition='transform .3s ease-out';stage.style.transform='rotateY(0deg)';
    setTimeout(()=>{stage.style.transition='';stage.style.transform='';busy=false;if(showing){draw();sway()}},320);
  },270);
}
R.flip=flip;
R.isRear=()=>showing;
R.initRear=()=>{
  rackEl=document.getElementById('rack');stage=document.getElementById('stage');
  rearEl=document.createElement('div');rearEl.className='rear';rearEl.setAttribute('aria-label','Back of the rack');
  stage.appendChild(rearEl);
  rearEl.addEventListener('pointermove',e=>{if(drag)moveDrag(e);else brush(e)});
  rearEl.addEventListener('pointerdown',patchDown);
  rearEl.addEventListener('pointerup',()=>{if(drag)endDrag()});
  rearEl.addEventListener('pointercancel',()=>{if(drag){drag.p.type==='line'?0:0;const d=drag;d.tmp.remove();d.sk.forEach(s=>s.el.classList.remove('target','hot'));if(d.cab)d.cab.els.forEach(e=>e.style.opacity='');drag=null}});rearEl.addEventListener('pointerleave',()=>mouse=null);
  R.onLayout=()=>{if(showing)requestAnimationFrame(build)};
  ro=new ResizeObserver(()=>{if(showing)build()});ro.observe(rackEl);
};
})();
