import {nextWeather,isRain,weatherDurationSec,WEATHER_MINUTES} from '../../packages/shared-protocol/src/environment.ts';
import assert from 'node:assert/strict';
let seed=987654321;
const rng=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
for(const step of [5,1]){
 const times={},counts={};
 let kind='clear',sec=0,end=-Infinity,gap=Infinity;
 for(let i=0;i<200000;i++){
   const hold=Math.ceil(weatherDurationSec(kind,rng())/step)*step;
   const [min,max]=WEATHER_MINUTES[kind];
   assert(hold>=min*60 && hold<=max*60);
   times[kind]=(times[kind]||0)+hold;
   counts[kind]=(counts[kind]||0)+1;
   sec+=hold;
   if(isRain(kind))end=sec+(step===5?32:28);
   const next=nextWeather(kind,(10.5+sec/60)%24,sec-end>=1800,rng());
   if(isRain(next)){
     assert(kind==='cloudy' && sec-end>=1800);
     gap=Math.min(gap,sec-end);
   }
   kind=next;
 }
 const percent=Object.fromEntries(Object.entries(times).map(([k,t])=>[k,+(100*t/sec).toFixed(3)]));
 console.log(JSON.stringify({step,percent,counts,gap,hours:sec/3600}));
}
