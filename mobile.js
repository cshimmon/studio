/* Phone and small-tablet mode. Switches on only for touch screens with a small display, so the desktop
   layout is untouched. Adds: a sideways prompt in portrait, a compact top bar with a Menu sheet, a slide-out
   gear drawer, a row of unit tabs to jump around the rack, the rack scaled to fit, big touch sliders for
   knobs, and a Shift latch for the Shift-click features. */
(()=>{
const R=Rack,$=i=>document.getElementById(i),root=document.documentElement;
const mq=matchMedia('(pointer:coarse) and (max-width:1100px), (pointer:coarse) and (max-height:600px)');
R.isMob=()=>mq.matches;
R.shift=false;

/* ---------- touch slider for knobs ---------- */
let ts=null;
R.touchKnob=o=>{
  if(!R.isMob())return;
  ts=o;const m=$('tks');
  $('tkl').textContent=o.label;
  const r=$('tkr');r.min=o.min;r.max=o.max;r.step=1;r.value=o.get();show();
  m.hidden=false;openedAt=performance.now();
};
let openedAt=0;
function show(){if(!ts)return;$('tkv').textContent=ts.fmt?ts.fmt(+$('tkr').value):$('tkr').value}

/* ---------- build the mobile chrome ---------- */
function build(){
  const hdr=document.querySelector('.hdr');
  hdr.insertAdjacentHTML('afterbegin','<button class="mobonly mbtn2" id="mgear" aria-label="Open the equipment shelf">Gear</button>');
  hdr.insertAdjacentHTML('beforeend',`<div class="mobonly mright"><button class="mbtn2" id="mshift" aria-pressed="false" title="Acts like holding Shift: tap a drum to mute it, tap a step for a flam">Shift</button><button class="mbtn2" id="mmenu" aria-label="Open the menu">Menu</button></div>`);
  document.querySelector('.hdr .logo').insertAdjacentHTML('afterend','<nav class="mobonly utabs" id="utabs" aria-label="Jump to a unit"></nav>');
  document.body.insertAdjacentHTML('beforeend',`
  <div class="mobonly turnme" id="turnme"><div><svg viewBox="0 0 64 64" aria-hidden="true"><rect x="20" y="6" width="24" height="44" rx="4"/><path d="M8 40a24 24 0 0 0 24 18" /><path d="M8 52v-12h12"/></svg><h2>Turn your phone sideways</h2><p>Shimmonics needs the extra width. On Android you can also go full screen.</p><button class="big" id="fsb2">Full screen</button></div></div>
  <div class="mobonly drawerbg" id="drawerbg"></div>
  <div class="modal" id="mmenum" hidden role="dialog" aria-modal="true" aria-label="Menu"><div class="mbox msheet">
    <div class="mhead"><h2>Menu</h2><button class="pill" data-close>Close</button></div>
    <div class="mgrid">
      <button class="pill" data-proxy="undo">Undo</button><button class="pill" data-proxy="turn">Rear view</button>
      <button class="pill" id="msong">Song and automation</button><button class="pill" data-proxy="sessb">Session</button>
      <button class="pill" data-proxy="midib">MIDI</button><button class="pill" data-proxy="helpb">Help</button>
      <button class="pill" id="fsb">Full screen</button><button class="pill" id="mminall">Fold all units</button>
      <button class="pill danger" data-proxy="resetb">Reset rack</button>
    </div>
    <h3>Tempo, swing and volume</h3><div class="mknobs" id="mknobs"></div>
  </div></div>
  <div class="tks" id="tks" hidden role="dialog" aria-label="Adjust control">
    <div class="tkbox"><div class="tkh"><b id="tkl"></b><span id="tkv"></span></div>
    <input type="range" id="tkr" aria-label="Value">
    <div class="tkb"><button class="pill" id="tkreset">Reset</button><button class="pill" id="tkdone">Done</button></div></div>
  </div>`);
  $('tkr').addEventListener('input',()=>{ts&&ts.set(+$('tkr').value);show()});
  $('tkreset').onclick=()=>{if(!ts)return;ts.set(ts.def);$('tkr').value=ts.def;show();R.save()};
  $('tkdone').onclick=()=>{$('tks').hidden=true;ts=null;R.save()};
  /* the tap that opened the sheet also fires a click; ignore it so the sheet doesn't close straight away */
  $('tks').addEventListener('click',e=>{if(e.target.id==='tks'&&performance.now()-openedAt>400)$('tkdone').click()});
  const shelf=$('shelf');
  const drawer=o=>{shelf.classList.toggle('open',o);$('drawerbg').classList.toggle('on',o)};
  $('mgear').onclick=()=>drawer(!shelf.classList.contains('open'));
  $('drawerbg').onclick=()=>drawer(false);
  shelf.addEventListener('click',e=>{if(R.isMob()&&e.target.closest('[data-add]'))setTimeout(()=>{drawer(false);jumpTo(R.order[R.order.length-1])},60)});
  $('mmenu').onclick=()=>{$('mmenum').hidden=false};
  $('mmenum').addEventListener('click',e=>{
    const p=e.target.closest('[data-proxy]');
    if(p){$('mmenum').hidden=true;$(p.dataset.proxy).click();return}
    if(e.target===$('mmenum')||e.target.closest('[data-close]'))$('mmenum').hidden=true});
  $('msong').onclick=()=>{$('mmenum').hidden=true;document.body.classList.toggle('songopen')};
  $('mminall').onclick=()=>{$('mmenum').hidden=true;const all=R.order.every(id=>R.min[id]);R.order.forEach(id=>R.setMin(id,!all))};
  const fs=()=>{const el=root;(el.requestFullscreen?el.requestFullscreen():Promise.reject()).then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape').catch(()=>{})).catch(()=>{});$('mmenum').hidden=true};
  $('fsb').onclick=fs;$('fsb2').onclick=fs;
  $('mshift').onclick=()=>{R.shift=!R.shift;$('mshift').setAttribute('aria-pressed',R.shift)};
  document.getElementById('songbar').insertAdjacentHTML('afterbegin','<button class="mobonly pill mclose" id="msongx">Close</button>');
  $('msongx').onclick=()=>document.body.classList.remove('songopen');
  /* tempo, swing and master in the menu: reuse the header knobs' values */
  const mk=$('mknobs');
  R.knob(mk,{label:'Tempo',min:60,max:200,value:R.bpm,def:124,size:44,onInput:v=>{R.bpm=v;$('bpmv').textContent=v;R.units.forEach(u=>u.onTempo&&u.onTempo())}});
  R.knob(mk,{label:'Swing',min:0,max:60,value:R.swing,def:0,size:44,fmt:v=>v+'%',onInput:v=>R.swing=v});
  R.knob(mk,{label:'Master',value:R.vol,def:80,size:44,onInput:v=>R.setVol(v)});
  document.querySelector('.tempo').addEventListener('click',()=>{if(!R.isMob())return;R.touchKnob({label:'Tempo',min:60,max:200,def:124,get:()=>R.bpm,fmt:v=>v+' BPM',set:v=>{R.bpm=v;$('bpmv').textContent=v;R.units.forEach(u=>u.onTempo&&u.onTempo())}})});
  $('utabs').addEventListener('click',e=>{const b=e.target.closest('[data-u]');if(b)jumpTo(b.dataset.u)});
}
function jumpTo(id){
  const s=document.getElementById(id);if(!s)return;
  if(R.min[id])R.setMin(id,false);
  const top=s.getBoundingClientRect().top+scrollY-(document.querySelector('.topbar').offsetHeight)-6;
  scrollTo({top,behavior:'smooth'});
}
function tabs(){
  const t=$('utabs');if(!t)return;
  t.innerHTML=R.order.length?R.order.map(R.byId).filter(Boolean).map(u=>`<button class="utab" data-u="${u.id}">${u.label.replace(/[<>&"]/g,'')}</button>`).join(''):'<span class="hint">Tap Gear to add equipment</span>';
}
function fit(){
  const z=R.isMob()?Math.min(1,(innerWidth-12)/1090):1;
  root.style.setProperty('--rz',z.toFixed(3));
}
function apply(){root.classList.toggle('mob',R.isMob());fit();tabs()}

const prevLayout=R.onLayout;
R.initMobile=()=>{
  build();apply();
  mq.addEventListener('change',apply);addEventListener('resize',fit);
  const ol=R.onLayout;R.onLayout=()=>{ol&&ol();tabs()};
  const rl=R.relabel;R.relabel=(id,t)=>{rl(id,t);tabs()};
};
})();
