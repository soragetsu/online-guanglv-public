/** 看板只展示去重汇总，不向浏览器提供玩家身份或相册内容。 */
export const canyonDashboard = `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Cpath fill=%22%23166559%22 d=%22M1 28L13 4L20 17L24 10L31 28Z%22/%3E%3C/svg%3E"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>靖西双峡 · 运营看板</title>
<style>
body{background:#edf4ef;color:#133e39;font:16px/1.6 system-ui;margin:0}
main{max-width:760px;margin:auto;padding:4vh 5vw}h1{font-size:clamp(24px,5vw,36px);margin:0}
small{letter-spacing:.12em;color:#227867}p{font-size:14px;color:#476661}
article{background:#fff;border-radius:22px;padding:14px 24px;box-shadow:0 14px 36px #173f3110}
section{padding:12px 0;border-bottom:1px solid #e7efed}section:last-child{border:0}
b{float:right;font-variant-numeric:tabular-nums}div{height:7px;background:#e2f2ee;margin-top:7px;border-radius:5px}
i{display:block;height:100%;background:#168578;border-radius:inherit}section:nth-last-child(-n+2) i{background:#c28339}
</style>
<main><small>网上广旅　／　一键游广西 · 模拟运营</small>
<h1>古龙山与通灵大峡谷</h1>
<p id="status">正在读取数据…</p>
<article id="rows"></article>
<p>按账号累计去重，百分比为抵达双峡后完成该项的人数占全部到访人数的比例。两条游线可分别完成，领券和模拟核销支持回港后操作。</p>
</main>
<script>
async function refresh(){
 const status=document.getElementById('status');
 try {
 const res=await fetch('/api/admin/stats',{cache:'no-store'});
 const {canyon,onlineTotal}=await res.json();
 document.getElementById('rows').replaceChildren(...canyon.map(r=>{
 const row=document.createElement('section'), v=document.createElement('b'),
 track=document.createElement('div'), bar=document.createElement('i');
 v.textContent=r.users+' 人　'+(100*r.conversion).toFixed(1)+'%';
 bar.style.width=(100*r.conversion)+'%';track.append(bar);
 row.append(v,r.label,track);return row;
 }));
 status.textContent='全站在线 '+onlineTotal+' 人　·　更新于 '+new Date().toLocaleTimeString('zh-CN')+'　·　每 5 秒刷新';
 }catch{status.textContent='暂时无法同步，将自动重试';}
}
refresh();setInterval(refresh,5000);
</script></html>`;
