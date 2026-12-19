/* CLOCKWORK LD-1: early-digital style drum computer. Crisp, gritty 8-bit-ish voices with percussion. */
Rack.drumType({
  id:'clockwork',brand:'CLOCKWORK LD-1',sub:'Digital drum computer',kind:'drum',tag:'Beats',cat:'Rhythm',
  face:'linear-gradient(180deg,#2d2a26,#1c1a17)',hot:'#ffd23a',
  inst:[
   {id:'ac',code:'AC',name:'Accent'},
   {id:'bd',code:'BD',name:'Bass'},{id:'sd',code:'SD',name:'Snare'},{id:'rs',code:'RS',name:'Rimshot'},
   {id:'cp',code:'CP',name:'Claps'},{id:'ch',code:'CH',name:'Hi-hat'},{id:'oh',code:'OH',name:'Open hat'},
   {id:'lt',code:'LT',name:'Low tom'},{id:'ht',code:'HT',name:'Hi tom'},
   {id:'cl',code:'CL',name:'Low conga'},{id:'cg',code:'CG',name:'Hi conga'},
   {id:'cb',code:'CB',name:'Cowbell'},{id:'cs',code:'CS',name:'Cabasa'},{id:'tb',code:'TB',name:'Tambourine'}],
  presets:{
   'Funk 82':{bd:'x..x..x...x..x..',sd:'....x.......x...',ch:'x.xxx.x.x.xxx.x.',cs:'..x...x...x...x.',ac:'x...x...x...x...'},
   'Synth pop':{bd:'x...x...x...x...',sd:'....x.......x...',cp:'....x.......x...',ch:'x.x.x.x.x.x.x.x.',tb:'..x...x...x...x.',ac:'x...x...x...x...'},
   'Disco':{bd:'x...x...x...x...',sd:'....x.......x...',oh:'..x...x...x...x.',ch:'x...x...x...x...',tb:'xxxxxxxxxxxxxxxx',ac:'..x...x...x...x.'},
   'Latin groove':{bd:'x.....x.x.....x.',rs:'..x..x....x..x..',cl:'x..x....x..x....',cg:'...x.x.x...x.x.x',cb:'x.x.xx.xx.x.xx.x',cs:'xxxxxxxxxxxxxxxx',ac:'x.......x.......'},
   'Ballad':{bd:'x.......x.x.....',rs:'....x.......x...',ch:'x.x.x.x.x.x.x.x.',ac:'....x.......x...'},
   'Tom break':{bd:'x.......x.......',sd:'....x.......x...',ht:'........x.x.....',lt:'..........x.x.xx',ch:'x.x.x.x.........'}},
  start:['Funk 82','Synth pop','Disco','Latin groove'],
  density:{bd:.25,sd:.12,rs:.08,cp:.08,ch:.45,oh:.08,lt:.05,ht:.05,cl:.1,cg:.12,cb:.1,cs:.3,tb:.2,ac:.25},
  post(ac,inp,out){ /* reduced-resolution grit, like early sampled drums */
    const sh=ac.createWaveShaper(),c=new Float32Array(4096);
    for(let i=0;i<4096;i++){const x=i/2047.5-1;c[i]=Math.round(x*48)/48}
    sh.curve=c;const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=11000;
    inp.connect(sh);sh.connect(lp);lp.connect(out);
  },
  voices:H=>{
    const {env,osc,noise,filt,metal}=H;let ohG=null;
    const HAT=[317,442,523,611,733,887];
    const tom=base=>(t,v,tm,dm)=>{const g=env(t,v*0.9,0.3*dm),o=osc('triangle',base*tm*1.6,t,t+0.35*dm,g);o.frequency.exponentialRampToValueAtTime(base*tm,t+0.06)};
    const conga=base=>(t,v,tm,dm)=>{const g=env(t,v*0.8,0.18*dm),o=osc('sine',base*tm*1.25,t,t+0.25*dm,g);o.frequency.exponentialRampToValueAtTime(base*tm,t+0.03);noise(t,t+0.02,filt('bandpass',2400,2,env(t,v*0.2,0.012)))};
    return{
     bd(t,v,tm,dm){const g=env(t,v*1.15,0.32*dm),o=osc('sine',120*tm,t,t+0.4*dm,g);o.frequency.exponentialRampToValueAtTime(52*tm,t+0.05);noise(t,t+0.015,filt('lowpass',4000,0.7,env(t,v*0.3,0.01)))},
     sd(t,v,tm,dm){osc('triangle',210*tm,t,t+0.1,env(t,v*0.5,0.07));noise(t,t+0.3*dm,filt('bandpass',3500*tm,0.6,env(t,v*0.85,0.18*dm)))},
     rs(t,v,tm,dm){const b=filt('bandpass',2000*tm,4,env(t,v*0.9,0.03*dm));osc('square',1900*tm,t,t+0.05,b)},
     cp(t,v,tm,dm){const g=H.ac.createGain();g.connect(H.out);const gg=g.gain;gg.setValueAtTime(0.0001,t);
       [0,0.008,0.017,0.026].forEach(o=>{gg.setValueAtTime(v*0.9,t+o);gg.exponentialRampToValueAtTime(v*0.12,t+o+0.007)});
       gg.setValueAtTime(v*0.7,t+0.034);gg.exponentialRampToValueAtTime(0.0001,t+0.034+0.14*dm);
       noise(t,t+0.25*dm,filt('bandpass',1500*tm,1.1,g))},
     ch(t,v,tm,dm){if(ohG){ohG.gain.cancelScheduledValues(t);ohG.gain.setTargetAtTime(0.0001,t,0.006)}metal(t,v*0.45,0.035*dm,9000,7000,tm,HAT)},
     oh(t,v,tm,dm){ohG=metal(t,v*0.4,0.3*dm,9000,7000,tm,HAT)},
     lt:tom(110),ht:tom(180),cl:conga(190),cg:conga(290),
     cb(t,v,tm,dm){const b=filt('bandpass',1800*tm,2,env(t,v*0.5,0.15*dm));osc('square',587*tm,t,t+0.2*dm,b);osc('square',845*tm,t,t+0.2*dm,b)},
     cs(t,v,tm,dm){noise(t,t+0.08,filt('highpass',6500*tm,1.2,env(t,v*0.45,0.05*dm)))},
     tb(t,v,tm,dm){metal(t,v*0.25,0.16*dm,8500,6000,tm*1.3,HAT);noise(t,t+0.18*dm,filt('highpass',7500,1,env(t,v*0.3,0.12*dm)))}
    };
  }
});
