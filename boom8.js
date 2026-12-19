/* BOOM-8 drum box: round, booming, lo-fi. Long sine kicks, cowbell, clave, maracas */
Rack.drumType({
  id:'boom',brand:'BOOM-8',sub:'Rhythm box',kind:'drum',tag:'Boom',cheeks:true,face:'linear-gradient(180deg,#4d5238,#363a27)',hot:'#ff7aa2',
  inst:[
   {id:'ac',code:'AC',name:'Accent'},
   {id:'bd',code:'BD',name:'Boom',k:[['l','Level',80],['t','Tune',50],['d','Decay',60]]},
   {id:'sd',code:'SD',name:'Snare',k:[['l','Level',80],['t','Tone',50],['d','Snappy',50]]},
   {id:'lt',code:'LT',name:'Low tom'},{id:'mt',code:'MT',name:'Mid tom'},{id:'ht',code:'HT',name:'Hi tom'},
   {id:'rs',code:'RS',name:'Rim'},{id:'cp',code:'CP',name:'Clap'},
   {id:'cb',code:'CB',name:'Cowbell'},{id:'cy',code:'CY',name:'Cymbal'},
   {id:'oh',code:'OH',name:'Open hat'},{id:'ch',code:'CH',name:'Closed hat'},
   {id:'ma',code:'MA',name:'Maracas'},{id:'cl',code:'CL',name:'Clave'}],
  presets:{
   'Electro funk':{bd:'x.....x...x..x..',sd:'....x.......x...',ch:'x.x.x.x.x.x.x.x.',cb:'...x......x.....',ac:'x...x.......x...'},
   'Boom bap':{bd:'x......x.x......',sd:'....x.......x...',ch:'x.x.x.x.x.x.x.x.',oh:'..............x.',ac:'....x.......x...'},
   'Bass bounce':{bd:'x......x..x.....',cp:'....x.......x...',ch:'xxxxxxxxxxxxxxxx',ma:'..x...x...x...x.',ac:'x.......x.......'},
   'Trap rolls':{bd:'x.......x..x....',sd:'........x.......',ch:'x.x.x.xxx.x.xxxx',oh:'.......x........',ac:'x.......x.......'},
   'Latin box':{bd:'x..x....x..x....',cl:'x..x..x...x.x...',cb:'x.x.x.x.x.x.x.x.',ma:'xxxxxxxxxxxxxxxx',ht:'......x.......x.',lt:'...........x.x..',ac:'x...x...x...x...'},
   'Slow jam':{bd:'x.........x.....',rs:'....x.......x...',ch:'x...x...x...x...',cy:'x...............',ac:'....x.......x...'}},
  start:['Electro funk','Boom bap','Bass bounce','Latin box'],
  density:{bd:.25,sd:.12,lt:.05,mt:.05,ht:.05,rs:.08,cp:.1,cb:.12,cy:.03,oh:.1,ch:.45,ma:.3,cl:.15,ac:.25},
  voices:H=>{
    const {env,osc,noise,filt,metal}=H;let ohG=null;
    const SIX=[205.3,304.4,369.6,522.7,540,800];
    const tom=base=>(t,v,tm,dm)=>{const dec=0.45*dm,g=env(t,v*0.85,dec),o=osc('sine',base*tm*1.12,t,t+dec+0.05,g);o.frequency.exponentialRampToValueAtTime(base*tm,t+0.08);noise(t,t+0.04,filt('bandpass',base*tm*6,1,env(t,v*0.05,0.03)))};
    return{
     bd(t,v,tm,dm){const dec=1.0*dm,g=env(t,v*1.2,dec),o=osc('sine',62*tm,t,t+dec+0.05,g);o.frequency.setValueAtTime(78*tm,t);o.frequency.exponentialRampToValueAtTime(50*tm,t+0.06);osc('sine',1200,t,t+0.006,env(t,v*0.15,0.005))},
     sd(t,v,tm,dm){const tone=env(t,v*0.5,0.16);osc('sine',238*tm,t,t+0.2,tone);osc('sine',476*tm,t,t+0.2,env(t,v*0.2,0.08));noise(t,t+0.28,filt('highpass',1900,0.7,env(t,v*0.6*dm,0.18*Math.sqrt(dm))))},
     lt:tom(80),mt:tom(120),ht:tom(165),
     rs(t,v,tm,dm){osc('sine',1680*tm,t,t+0.05,env(t,v*0.7,0.02*dm));osc('sine',520*tm,t,t+0.05,env(t,v*0.4,0.025*dm))},
     cp(t,v,tm,dm){const g=H.ac.createGain();g.connect(H.out);const gg=g.gain;gg.setValueAtTime(0.0001,t);
       [0,0.009,0.019].forEach(o=>{gg.setValueAtTime(v*0.9,t+o);gg.exponentialRampToValueAtTime(v*0.1,t+o+0.008)});
       gg.setValueAtTime(v*0.8,t+0.028);gg.exponentialRampToValueAtTime(0.0001,t+0.028+0.25*dm);
       noise(t,t+0.35*dm+0.05,filt('bandpass',1000*tm,1.6,g))},
     cb(t,v,tm,dm){const g=H.ac.createGain();g.connect(H.out);const gg=g.gain;gg.setValueAtTime(0.0001,t);gg.exponentialRampToValueAtTime(v*0.55,t+0.002);gg.exponentialRampToValueAtTime(v*0.15,t+0.03);gg.exponentialRampToValueAtTime(0.0001,t+0.3*dm);
       const b=filt('bandpass',2640*tm,1.2,g);osc('square',540*tm,t,t+0.35*dm,b);osc('square',800*tm,t,t+0.35*dm,b)},
     cy(t,v,tm,dm){metal(t,v*0.3,1.3*dm,9000,6500,tm,SIX);noise(t,t+0.9*dm,filt('highpass',8000,0.7,env(t,v*0.15,0.8*dm)))},
     oh(t,v,tm,dm){ohG=metal(t,v*0.4,0.45*dm,10500,8000,tm,SIX)},
     ch(t,v,tm,dm){if(ohG){ohG.gain.cancelScheduledValues(t);ohG.gain.setTargetAtTime(0.0001,t,0.008)}metal(t,v*0.45,0.045*dm,10500,8000,tm,SIX)},
     ma(t,v,tm,dm){noise(t,t+0.06,filt('highpass',5200*tm,1,env(t,v*0.45,0.035*dm)))},
     cl(t,v,tm,dm){osc('sine',2500*tm,t,t+0.05,env(t,v*0.7,0.025*dm))}
    };
  }
});
