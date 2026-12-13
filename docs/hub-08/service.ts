import {strict as assert} from 'node:assert';
import {ServerEnvironmentService} from '../../apps/game-server/src/environment-service';
import {isRain, WEATHER_MINUTES} from '../../packages/shared-protocol/src/environment';
import {EnvironmentCycleController} from '../../packages/engine-core/src/visual/environment-cycle';

const service = new ServerEnvironmentService();
service.dispose();
const boot = service.getSnapshot();
let at = boot.serverNowMs, lastEnd = -Infinity, gap = Infinity, rainCount = 0;
for(let i=0;i<20000;i++) {
  const start = service.getSnapshot(at);
  assert.equal(service.getSnapshot(at+30000).nextWeatherAtMs, start.nextWeatherAtMs);
  const [lo, hi] = WEATHER_MINUTES[start.targetWeather];
  const duration = start.nextWeatherAtMs - at;
  assert(duration>=lo*60000 && duration<=hi*60000);
  at += Math.ceil(duration/5000)*5000;
  service['tick'](at);
  const after = service.getSnapshot(at);
  assert.equal(after.revision, start.revision+1);
  if(isRain(start.targetWeather)) lastEnd = at + after.weatherTransitionSec*1000;
  if(isRain(after.targetWeather)) {
    assert.equal(start.targetWeather,'cloudy');
    gap = Math.min(gap,(at-lastEnd)/1000);
    assert(gap>=1800);
    rainCount++;
  }
}
assert(rainCount>0);
console.log(JSON.stringify({rainCount,gap,stages:20000}));
const offline = new EnvironmentCycleController();
let elapsed=0, prev=offline.getSnapshot().targetWeather, wet=0;
lastEnd=-Infinity;
gap=Infinity;
for(let i=0;i<1000;i++){
  elapsed+=offline['localNextWeatherSec'];
  offline['rainCooldownSec']=Math.max(0,offline['rainCooldownSec']-offline['localNextWeatherSec']+.05);
  offline['localNextWeatherSec']=.05;
  const next=offline.update(.05).snapshot.targetWeather;
  if(isRain(prev))lastEnd=elapsed+28;
  if(isRain(next)){
    assert.equal(prev,'cloudy');
    gap=Math.min(gap,elapsed-lastEnd);
    assert(gap>=1800);
    wet++;
  }
  prev=next;
}
assert(wet>0);
console.log(JSON.stringify({offlineRain:wet,gap,stages:1000}));
