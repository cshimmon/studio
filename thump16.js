/* THUMP-16 drum computer: punchy, bright, built for house and techno */
Rack.drumType({
  id:'thump',brand:'THUMP-16',sub:'Drum computer',kind:'drum',tag:'Drums',face:'linear-gradient(180deg,#2b5568,#1f4252)',hot:'#ff5a3c',
  inst:[
   {id:'ac',code:'AC',name:'Accent'},
   {id:'bd',code:'BD',name:'Bass drum'},{id:'sd',code:'SD',name:'Snare'},
   {id:'lt',code:'LT',name:'Low tom'},{id:'mt',code:'MT',name:'Mid tom'},{id:'ht',code:'HT',name:'Hi tom'},
   {id:'rs',code:'RS',name:'Rimshot'},{id:'cp',code:'CP',name:'Clap'},
   {id:'ch',code:'CH',name:'Closed hat'},{id:'oh',code:'OH',name:'Open hat'},
   {id:'cr',code:'CR',name:'Crash'},{id:'rd',code:'RD',name:'Ride'}],
  presets:{
   'Four to the floor':{bd:'x...x...x...x...',cp:'....x.......x...',ch:'..x...x...x...x.',ac:'x...x...x...x...'},
   'Classic house':{bd:'x...x...x...x...',cp:'....x.......x...',oh:'..x...x...x...x.',ch:'x.x.x.x.x.x.x.x.',ac:'..x...x...x...x.'},
   'Warehouse techno':{bd:'x...x...x...x...',rs:'...x..x....x..x.',ch:'xxxxxxxxxxxxxxxx',oh:'..x...x...x...x.',rd:'x.x.x.x.x.x.x.x.',ac:'x...x...x...x...'},
   'Breakbeat':{bd:'x.........x..x..',sd:'....x..x.x..x...',ch:'x.x.x.x.x.x.x.x.',oh:'..............x.',ac:'....x.......x...'},
   'Electro':{bd:'x.....x...x.....',sd:'....x.......x...',cp:'............x...',ch:'..x...x...x...xx',lt:'.............x.x',ac:'x...x.......x...'},
   'Tom fill':{bd:'x.......x.......',sd:'....x.......x...',ht:'........xx......',mt:'..........xx....',lt:'............xxx.',cr:'x...............'}},
  start:['Four to the floor','Classic house','Warehouse techno','Breakbeat'],
  density:{bd:.3,sd:.15,lt:.06,mt:.06,ht:.06,rs:.1,cp:.12,ch:.5,oh:.15,cr:.03,rd:.15,ac:.25},
  voices:H=>{
    const {env,osc,noise,filt,metal}=H;let ohG=null;
    const HAT=[205.3,304.4,369.6,522.7,540,800],RIDE=[263,400,527,602,733,1010];
    const tom=base=>(t,v,tm,dm)=>{const dec=0.38*dm,g=env(t,v*0.9,dec),o=osc('sine',base*tm*1.35,t,t+dec+0.05,g);o.frequency.exponentialRampToValueAtTime(base*tm,t+0.12);noise(t,t+0.06,filt('lowpass',3000,0.7,env(t,v*0.12,0.05)))};
    return{
     bd(t,v,tm,dm){const dec=0.5*dm,g=env(t,v*1.1,dec),o=osc('sine',190*tm,t,t+dec+0.05,g);o.frequency.exponentialRampToValueAtTime(48*tm,t+0.09);noise(t,t+0.03,filt('highpass',1800,0.7,env(t,v*0.35,0.012)))},
     sd(t,v,tm,dm){const g=env(t,v*0.55,0.11);osc('triangle',185*tm,t,t+0.15,g);osc('triangle',330*tm,t,t+0.15,g);noise(t,t+0.22*dm+0.05,filt('highpass',1300,0.7,env(t,v*0.75,0.22*dm)))},
     lt:tom(95),mt:tom(140),ht:tom(205),
     rs(t,v,tm,dm){const b=filt('bandpass',1700*tm,3,env(t,v*0.8,0.045*dm));osc('triangle',1720*tm,t,t+0.1,b);osc('square',460*tm,t,t+0.1,b)},
     cp(t,v,tm,dm){const g=H.ac.createGain();g.connect(H.out);const gg=g.gain;gg.setValueAtTime(0.0001,t);
       [0,0.011,0.022].forEach(o=>{gg.setValueAtTime(v,t+o);gg.exponentialRampToValueAtTime(v*0.15,t+o+0.009)});
       gg.setValueAtTime(v*0.9,t+0.031);gg.exponentialRampToValueAtTime(0.0001,t+0.031+0.2*dm);
       noise(t,t+0.3*dm+0.05,filt('bandpass',1150*tm,1.3,g))},
     ch(t,v,tm,dm){if(ohG){ohG.gain.cancelScheduledValues(t);ohG.gain.setTargetAtTime(0.0001,t,0.008)}metal(t,v*0.5,0.055*dm,10000,7000,tm,HAT)},
     oh(t,v,tm,dm){ohG=metal(t,v*0.45,0.38*dm,10000,7000,tm,HAT)},
     cr(t,v,tm,dm){metal(t,v*0.32,1.5*dm,8000,5000,tm,HAT);noise(t,t+1.3*dm,filt('highpass',6000,0.7,env(t,v*0.35,1.2*dm)))},
     rd(t,v,tm,dm){metal(t,v*0.28,1.1*dm,9500,7500,tm,RIDE);osc('sine',3150*tm,t,t+0.7*dm,env(t,v*0.08,0.6*dm))}
    };
  }
});
