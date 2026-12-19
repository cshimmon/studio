/* Studio tools: song mode, automation, sessions, MP3 export, mute keys and MIDI in. */
(()=>{
const R=Rack,$=i=>document.getElementById(i);
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SKEY='shimmonics-sessions',KEY='shedrack-v1';

/* ================= song mode ================= */
R.song={on:false,loop:true,bars:[],pos:0,sel:0};
const pu=()=>R.order.map(R.byId).filter(u=>u&&u.state&&Array.isArray(u.state.pats));
const pname=(u,i)=>i<0?'Mute':u.meta.kind==='drum'?'ABCDEFGH'[i]:String(i+1);
let playBar=-1;
R.onStart=()=>{R.song.pos=0;playBar=-1};
R.onBar=()=>{
  const S=R.song;R.silent.clear();
  if(!S.on||!S.bars.length)return;
  if(S.pos>=S.bars.length){if(S.loop)S.pos=0;else{setTimeout(()=>R.stop(),0);return}}
  const b=S.bars[S.pos];
  pu().forEach(u=>{const v=b[u.id];if(v==null)return;if(v<0)R.silent.add(u.id);else if(u.state.cur!==v){u.state.cur=v;requestAnimationFrame(()=>u.render())}});
  const at=S.pos;setTimeout(()=>{playBar=at;drawSong()},Math.max(0,(R.nodes?0:0)));
  S.pos++;
};
function capture(){const b={};pu().forEach(u=>b[u.id]=u.state.cur);return b}
function drawSong(){
  const S=R.song,box=$('songbars');if(!box)return;
  $('songon').setAttribute('aria-pressed',S.on);$('songloop').setAttribute('aria-pressed',S.loop);
  box.innerHTML=S.bars.length?S.bars.map((b,i)=>`<button class="bar${i===S.sel?' sel':''}${R.playing&&S.on&&i===playBar?' now':''}" data-bar="${i}" aria-label="Bar ${i+1}">${i+1}</button>`).join(''):'<span class="hint">Set up the patterns you want, then press Add bar. Build a song bar by bar.</span>';
  const det=$('songdet'),b=S.bars[S.sel];
  if(!b){det.innerHTML='';return}
  det.innerHTML=`<span class="dl">Bar ${S.sel+1}</span>`+pu().map(u=>`<button class="pp" data-pu="${u.id}" title="Click to change">${esc(u.label)} <b>${pname(u,b[u.id]??u.state.cur)}</b></button>`).join('');
}
function songUI(){
  const host=$('songbar');
  host.innerHTML=`<div class="sgrp"><b>Song</b><button class="pill tog" id="songon" aria-pressed="false">Song mode</button><button class="pill tog" id="songloop" aria-pressed="true">Loop</button>
    <button class="pill" id="songadd">Add bar</button><button class="pill" id="songdup">Duplicate</button><button class="pill" id="songdel">Delete</button></div>
    <div class="bars" id="songbars"></div><div class="songdet" id="songdet"></div>
    <div class="sgrp auto"><b>Automation</b><button class="pill tog rec" id="autorec" aria-pressed="false">Record moves</button><button class="pill tog" id="autoread" aria-pressed="true">Play moves</button>
    <label class="fsel">Loop <select id="autolen"><option value="1">1 bar</option><option value="2">2 bars</option><option value="4">4 bars</option><option value="8">8 bars</option><option value="0">Song length</option></select></label>
    <button class="pill" id="autoclr">Clear moves</button><span class="hint" id="autoinfo"></span></div>`;
  const S=R.song;
  $('songon').onclick=()=>{S.on=!S.on;if(S.on&&!S.bars.length)S.bars.push(capture());drawSong();R.save()};
  $('songloop').onclick=()=>{S.loop=!S.loop;drawSong();R.save()};
  $('songadd').onclick=()=>{S.bars.splice(S.sel+1,0,capture());S.sel=Math.min(S.bars.length-1,S.sel+1);if(S.bars.length===1)S.sel=0;drawSong();R.save()};
  $('songdup').onclick=()=>{const b=S.bars[S.sel];if(!b)return;S.bars.splice(S.sel+1,0,{...b});S.sel++;drawSong();R.save()};
  $('songdel').onclick=()=>{if(!S.bars.length)return;S.bars.splice(S.sel,1);S.sel=Math.max(0,Math.min(S.sel,S.bars.length-1));drawSong();R.save()};
  host.addEventListener('click',e=>{
    const b=e.target.closest('[data-bar]');
    if(b){S.sel=+b.dataset.bar;const bar=S.bars[S.sel];if(!R.playing)pu().forEach(u=>{if(bar[u.id]>=0){u.state.cur=bar[u.id];u.render()}});drawSong();return}
    const p=e.target.closest('[data-pu]');
    if(p){const bar=S.bars[S.sel],u=R.byId(p.dataset.pu);if(!bar||!u)return;const v=bar[u.id]??u.state.cur;bar[u.id]=v>=7?-1:v+1;drawSong();R.save()}
  });
  autoUI();drawSong();
}

/* ================= automation ================= */
R.auto={rec:false,read:true,bars:4,lanes:{}};
const touched={};
const loopLen=()=>(R.auto.bars===0&&R.song.on&&R.song.bars.length?R.song.bars.length:(R.auto.bars||4))*16;
R.ctlInput=(key,v)=>{touched[key]=performance.now();if(R.auto.rec&&R.playing&&R.uiAbs!=null){(R.auto.lanes[key]=R.auto.lanes[key]||{})[R.uiAbs%loopLen()]=v;autoInfo()}};
R.onShow=(s,a)=>{
  if(R.song.on)drawSongNow();
  if(!R.auto.read)return;const pos=a%loopLen(),now=performance.now();
  for(const k in R.auto.lanes){const v=R.auto.lanes[k][pos];if(v==null||now-(touched[k]||0)<350)continue;const f=R.ctls[k];if(f)f(v)}
};
let lastDrawn=-2;function drawSongNow(){if(playBar!==lastDrawn){lastDrawn=playBar;drawSong()}}
function autoInfo(){const n=Object.keys(R.auto.lanes).length,el=$('autoinfo');if(el)el.textContent=n?`${n} control${n>1?'s':''} automated`:''}
function autoUI(){
  const A=R.auto;
  const paint=()=>{$('autorec').setAttribute('aria-pressed',A.rec);$('autoread').setAttribute('aria-pressed',A.read);$('autolen').value=String(A.bars);autoInfo()};
  $('autorec').onclick=()=>{A.rec=!A.rec;if(A.rec)A.read=true;paint();R.save()};
  $('autoread').onclick=()=>{A.read=!A.read;paint();R.save()};
  $('autolen').onchange=e=>{A.bars=+e.target.value;R.save()};
  $('autoclr').onclick=()=>{A.lanes={};paint();R.save()};
  paint();
}

/* ================= sessions + export ================= */
const getSessions=()=>{try{return JSON.parse(localStorage.getItem(SKEY)||'{}')}catch(e){return{}}};
const putSessions=o=>{try{localStorage.setItem(SKEY,JSON.stringify(o));return true}catch(e){return false}};
let dl=null;
function loadSnapshot(snap){try{localStorage.setItem(KEY,JSON.stringify(snap));location.reload()}catch(e){msg('Could not load that session in this browser.')}}
function msg(t){const m=$('sessmsg');if(m)m.textContent=t}
function drawSessions(){
  const o=getSessions(),names=Object.keys(o).sort();
  $('sesslist').innerHTML=names.length?names.map(n=>`<li><span>${esc(n)}</span><small>${new Date(o[n].at||0).toLocaleDateString()}</small><button class="pill" data-load="${esc(n)}">Load</button><button class="pill" data-del="${esc(n)}">Delete</button></li>`).join(''):'<li class="hint">No saved sessions yet.</li>';
}
function sessionUI(){
  const m=$('sessm');
  $('sesssave').onclick=()=>{const n=$('sessname').value.trim();if(!n){msg('Give the session a name first.');return}
    const o=getSessions();o[n]={at:Date.now(),snap:R.snapshot()};msg(putSessions(o)?`Saved "${n}".`:'This browser would not save it.');drawSessions()};
  $('sesslist').addEventListener('click',e=>{const l=e.target.closest('[data-load]'),d=e.target.closest('[data-del]'),o=getSessions();
    if(l&&o[l.dataset.load])loadSnapshot(o[l.dataset.load].snap);
    if(d){delete o[d.dataset.del];putSessions(o);drawSessions()}});
  $('sessexp').onclick=async()=>{
    if(!dl){msg('Saving files is not available in this view. Copy the session code instead.');return}
    const n=($('sessname').value.trim()||'My session').replace(/[^\w \-]/g,'');
    try{await dl.save({filename:n+'.shimmonics.json',data:JSON.stringify(R.snapshot())});msg('Session file saved.')}catch(e){msg(e&&e.code==='declined'?'Save cancelled.':'The file could not be saved.')}};
  $('sesscopy').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(R.snapshot()));msg('Session code copied. Paste it into the box below on another computer.')}catch(e){msg('Copying is blocked here.')}};
  $('sessimp').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const s=JSON.parse(await f.text());if(s&&s.v===2)loadSnapshot(s);else msg('That file is not a Shimmonics session.')}catch(_){msg('That file is not a Shimmonics session.')}};
  $('sesspaste').onclick=()=>{try{const s=JSON.parse($('sesscode').value);if(s&&s.v===2)loadSnapshot(s);else msg('That code is not a Shimmonics session.')}catch(_){msg('That code is not a Shimmonics session.')}};
  $('sessnew').onclick=()=>{loadSnapshot({v:2,mains:true,bpm:124,swing:0,vol:80,order:[],units:[]})};
  $('recbtn').onclick=recordMp3;
  drawSessions();
}

/* ---- MP3 export: capture the master output live, then encode ---- */
let lame=null;
const loadLame=()=>lame||(lame=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.min.js';s.onload=()=>window.lamejs?res(window.lamejs):rej();s.onerror=rej;document.head.appendChild(s)}));
let recording=false;
async function recordMp3(){
  if(recording)return;const st=$('recstat');
  if(!dl){st.textContent='Saving files is not available in this view.';return}
  if(!R.order.length){st.textContent='Add some gear to the rack first.';return}
  if(!R.mains){st.textContent='The mains switch is off.';return}
  const choice=$('reclen').value,bars=choice==='song'?(R.song.on&&R.song.bars.length?R.song.bars.length:0):+choice;
  if(!bars){st.textContent='Song mode is off or the song is empty.';return}
  recording=true;$('recbtn').disabled=true;
  const enc=loadLame().catch(()=>null);
  R.stop();R.wake();const ac=R.ctx(),sp=ac.createScriptProcessor(4096,2,2),L=[],Rr=[];
  sp.onaudioprocess=e=>{L.push(new Float32Array(e.inputBuffer.getChannelData(0)));Rr.push(new Float32Array(e.inputBuffer.getChannelData(1)))};
  R.outNode.connect(sp);sp.connect(ac.destination);
  const secs=bars*16*R.stepDur();R.start();
  const t0=performance.now(),tick=setInterval(()=>{st.textContent=`Recording ${Math.min(secs,(performance.now()-t0)/1000).toFixed(1)} of ${secs.toFixed(1)} s`},200);
  await new Promise(r=>setTimeout(r,secs*1000+60));R.stop();
  st.textContent='Letting the tails ring out...';await new Promise(r=>setTimeout(r,1400));
  clearInterval(tick);sp.disconnect();try{R.outNode.disconnect(sp)}catch(_){}
  const lj=await enc;
  if(!lj){st.textContent='The MP3 encoder could not load.';recording=false;$('recbtn').disabled=false;return}
  st.textContent='Encoding MP3...';await new Promise(r=>setTimeout(r,30));
  const n=L.reduce((a,b)=>a+b.length,0),l=new Int16Array(n),r=new Int16Array(n);let o=0;
  L.forEach((c,i)=>{for(let j=0;j<c.length;j++){l[o+j]=Math.max(-1,Math.min(1,c[j]))*32767;r[o+j]=Math.max(-1,Math.min(1,Rr[i][j]))*32767}o+=c.length});
  const mp3=new lj.Mp3Encoder(2,ac.sampleRate,256),parts=[];
  for(let i=0;i<n;i+=1152){const b=mp3.encodeBuffer(l.subarray(i,i+1152),r.subarray(i,i+1152));if(b.length)parts.push(new Uint8Array(b))}
  const end=mp3.flush();if(end.length)parts.push(new Uint8Array(end));
  const name=(($('sessname')&&$('sessname').value.trim())||'Shimmonics').replace(/[^\w \-]/g,'')+` ${bars} bars.mp3`;
  try{await dl.save({filename:name,data:new Blob(parts)});st.textContent='MP3 saved.'}catch(e){st.textContent=e&&e.code==='declined'?'Save cancelled.':'The MP3 could not be saved.'}
  recording=false;$('recbtn').disabled=false;
}

/* ================= mute keys + MIDI ================= */
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.isContentEditable||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||document.querySelector('.modal:not([hidden])'))return;
  if(/^Digit[1-9]$/.test(e.code)&&R.deskToggle){e.preventDefault();R.deskToggle(+e.code.slice(5)-1)}
});
let midiOn=false;
async function midi(){
  const b=$('midib');
  if(!navigator.requestMIDIAccess){b.textContent='No MIDI';b.title='This browser has no Web MIDI. Try Chrome or Edge.';return}
  try{
    const acc=await navigator.requestMIDIAccess();
    const hook=()=>{let n=0;acc.inputs.forEach(i=>{n++;i.onmidimessage=onMidi});b.textContent=n?`MIDI: ${n} in`:'MIDI: none';b.title=n?[...acc.inputs.values()].map(i=>i.name).join(', ')+'. Notes play the unit you last clicked.':'No MIDI devices found. Plug one in.'};
    acc.onstatechange=hook;hook();midiOn=true;b.setAttribute('aria-pressed','true');
  }catch(e){b.textContent='MIDI blocked';b.title='MIDI is not allowed in this view of the page.'}
}
function onMidi(ev){
  const [st,d1,d2]=ev.data,cmd=st&0xf0;
  const u=R.byId(R.focus)||R.sources()[0];if(!u)return;
  if(cmd===0x90&&d2>0){R.wake();u.noteOn&&u.noteOn(d1,d2/127)}
  else if(cmd===0x80||(cmd===0x90&&d2===0))u.noteOff&&u.noteOff(d1);
}

R.onReset=()=>{drawSong();$('autorec')&&$('autorec').setAttribute('aria-pressed',R.auto.rec);autoInfo()};
R.initStudio=()=>{
  songUI();sessionUI();
  $('sessb').onclick=()=>{$('sessm').hidden=false;drawSessions();$('sessname').focus()};
  $('midib').onclick=()=>{if(!midiOn)midi()};
  /* inside Claude, files go through the downloads capability; hosted anywhere else, a normal browser download works */
  const plain={save:async({filename,data})=>{const b=data instanceof Blob?data:new Blob([data]);const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);return{status:'saved'}}};
  if(!window.claude||!window.claude.use)dl=plain;
  else try{window.claude.use('downloads').then(d=>{dl=d;if(!d){['sessexp','recbtn'].forEach(i=>{const b=$(i);if(b)b.title='Saving files is not available in this view'})}})}catch(e){}
};
})();
