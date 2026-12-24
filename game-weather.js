/* Arar Digital Twin — dynamic atmosphere & weather system */
(()=>{
'use strict';
if(window.__ararWeatherInstalled)return;window.__ararWeatherInstalled=true;
const doc=document,style=doc.createElement('style');
style.textContent=`
#arar-weather-sky{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;--night:0;--warm:0;--fog:0;--rain:0}
#arar-weather-sky .aw-grade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(9,24,58,calc(.48 * var(--night))) 0%,rgba(255,139,65,calc(.24 * var(--warm))) 48%,rgba(15,31,48,calc(.24 * var(--night))) 100%);mix-blend-mode:screen;opacity:.9;transition:background 2s}
#arar-weather-sky .aw-haze{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 78%,rgba(220,226,226,.58),transparent 62%),linear-gradient(180deg,rgba(210,220,226,.02) 0%,rgba(210,220,226,.08) 48%,rgba(205,215,220,.42) 100%);opacity:calc(var(--fog) * .72);transition:opacity 2.5s}
#arar-weather-sky .aw-sun{position:absolute;width:clamp(54px,6vw,88px);aspect-ratio:1;border-radius:50%;left:var(--sun-x,68%);top:var(--sun-y,13%);background:radial-gradient(circle,#fffdf0 0 22%,#ffe8a8 43%,rgba(255,185,100,.18) 68%,transparent 72%);filter:drop-shadow(0 0 16px rgba(255,194,112,.55));opacity:var(--sun-opacity,1);transition:left 2s,top 2s,opacity 2s}
#arar-weather-sky .aw-moon{position:absolute;width:clamp(38px,4vw,58px);aspect-ratio:1;border-radius:50%;left:var(--moon-x,22%);top:var(--moon-y,12%);background:radial-gradient(circle at 35% 35%,#fff 0 10%,#e6e9f4 55%,#b9c6dd 100%);box-shadow:0 0 30px #dce6ff88;opacity:var(--moon-opacity,0)}
#arar-weather-sky .aw-clouds{position:absolute;inset:0;opacity:var(--cloud-opacity,.15);transition:opacity 2s}
#arar-weather-sky .aw-cloud{position:absolute;width:clamp(220px,30vw,440px);height:64px;left:-40%;top:var(--y);border-radius:100px;background:radial-gradient(ellipse at 28% 72%,rgba(255,255,255,.78) 0 18%,transparent 48%),radial-gradient(ellipse at 56% 36%,rgba(250,252,255,.88) 0 22%,transparent 52%),radial-gradient(ellipse at 78% 70%,rgba(232,239,247,.7) 0 20%,transparent 48%);filter:blur(7px);opacity:.9;box-shadow:0 10px 32px rgba(210,222,235,.16);animation:aw-drift var(--speed) linear infinite;animation-delay:var(--delay)}
#arar-weather-sky .aw-cloud.dark{background:radial-gradient(ellipse at 28% 72%,rgba(82,96,113,.86) 0 20%,transparent 50%),radial-gradient(ellipse at 56% 36%,rgba(65,79,98,.9) 0 24%,transparent 54%),radial-gradient(ellipse at 78% 70%,rgba(93,107,124,.8) 0 20%,transparent 50%);filter:blur(9px);opacity:.95}
@keyframes aw-drift{from{transform:translateX(0)}to{transform:translateX(155vw)}}
#arar-weather-rain{position:absolute;inset:0;width:100%;height:100%;opacity:var(--rain);transition:opacity 1.5s}
#arar-weather-lightning{position:absolute;inset:0;background:#eaf5ff;opacity:0}
#arar-weather-sky.aw-flash #arar-weather-lightning{animation:aw-flash .28s ease-out}
@keyframes aw-flash{0%,100%{opacity:0}15%{opacity:.72}35%{opacity:.08}55%{opacity:.48}}
#arar-weather-panel{position:fixed;z-index:99998;top:14px;left:14px;width:min(330px,calc(100vw - 28px));padding:14px;border:1px solid #ffffff35;border-radius:18px;background:linear-gradient(145deg,rgba(13,27,43,.92),rgba(28,45,61,.83));color:#f5f7fb;font:13px Tahoma,Arial,sans-serif;box-shadow:0 14px 45px #0005;backdrop-filter:blur(18px);direction:rtl}
#arar-weather-panel *{box-sizing:border-box}
#arar-weather-panel .aw-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
#arar-weather-panel strong{font-size:14px;color:#ffe0a0}
#arar-weather-panel button{border:1px solid #ffffff26;background:#ffffff12;color:#fff;border-radius:10px;padding:8px 9px;font:inherit;cursor:pointer}
#arar-weather-panel button.active{background:#d79c4b;color:#1c2632;border-color:#f4cf8e;font-weight:bold}
#arar-weather-panel .aw-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#arar-weather-panel .aw-grid button{min-height:38px}
#arar-weather-panel .aw-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:11px 0 5px;color:#dce5ef}
#arar-weather-panel input[type=range]{width:100%;accent-color:#e4b56d}
#arar-weather-panel .aw-time{font-variant-numeric:tabular-nums;color:#ffe0a0;font-weight:bold}
#arar-weather-panel .aw-foot{display:flex;gap:7px;margin-top:9px}
#arar-weather-panel .aw-foot button{flex:1}
#arar-weather-panel .aw-status{font-size:11px;color:#c0ccd9;margin-top:9px;line-height:1.6}
#arar-weather-panel.min{width:auto;padding:9px}
#arar-weather-panel.min .aw-content{display:none}
@media(max-width:600px){#arar-weather-panel{top:auto;bottom:12px;left:10px;width:min(300px,calc(100vw - 20px));padding:10px}#arar-weather-panel .aw-grid button{padding:7px 3px;font-size:12px}}
`;
style.textContent += `\n#world{position:fixed;inset:0;z-index:1}\n.hud{z-index:2}\n#mapView{z-index:3}\n#arar-weather-sky .aw-grade,#arar-weather-sky .aw-haze,#arar-weather-sky .aw-clouds,#arar-weather-sky .aw-sun,#arar-weather-sky .aw-moon{z-index:0}\n`;\ndoc.head.appendChild(style);
const sky=doc.createElement('div');sky.id='arar-weather-sky';sky.innerHTML='<div class="aw-grade"></div><div class="aw-haze"></div><div class="aw-sun"></div><div class="aw-moon"></div><div class="aw-clouds"><i class="aw-cloud" style="--y:12%;--speed:105s;--delay:-35s"></i><i class="aw-cloud" style="--y:28%;--speed:145s;--delay:-90s"></i><i class="aw-cloud dark" style="--y:7%;--speed:125s;--delay:-60s"></i><i class="aw-cloud" style="--y:43%;--speed:170s;--delay:-120s"></i></div><canvas id="arar-weather-rain"></canvas><div id="arar-weather-lightning"></div>';
doc.body.appendChild(sky);
const panel=doc.createElement('section');panel.id='arar-weather-panel';panel.innerHTML='<div class="aw-head"><strong>☀ نظام الطقس والمناخ</strong><button id="aw-min" aria-label="طي لوحة الطقس">−</button></div><div class="aw-content"><div class="aw-row"><span>الحالة الجوية</span><span id="aw-condition">صحو</span></div><div class="aw-grid" id="aw-weather-buttons"><button data-weather="clear" class="active">☀ صحو</button><button data-weather="cloudy">☁ غائم</button><button data-weather="overcast">🌥 كثيف</button><button data-weather="rain">🌧 أمطار</button><button data-weather="storm">⛈ عاصفة</button><button data-weather="fog">🌫 ضباب</button></div><div class="aw-row"><span>الوقت داخل المدينة</span><span class="aw-time" id="aw-clock">07:00</span></div><input id="aw-time-range" type="range" min="0" max="1439" value="420" step="1"><div class="aw-foot"><button id="aw-play">⏸ إيقاف الزمن</button><button id="aw-auto">⟳ دورة تلقائية</button></div><div class="aw-row"><span>كثافة السحب</span><span id="aw-cloud-value">15%</span></div><input id="aw-cloud-range" type="range" min="0" max="100" value="15"><div class="aw-row"><span>شدة الضباب</span><span id="aw-fog-value">0%</span></div><input id="aw-fog-range" type="range" min="0" max="100" value="0"><div class="aw-status" id="aw-status">إضاءة ديناميكية • شروق وغروب • مؤثرات جوية متحركة</div></div>';
doc.body.appendChild(panel);
const $=id=>doc.getElementById(id),rain=$('arar-weather-rain'),ctx=rain.getContext('2d');
let weather='clear',minute=420,auto=true,last=performance.now(),drops=[],cloud=15,fog=0,wind=1;
const labels={clear:'سماء صافية',cloudy:'غيوم متفرقة',overcast:'سماء ملبدة',rain:'أمطار',storm:'عاصفة رعدية',fog:'ضباب كثيف'};
function resize(){const dpr=Math.min(devicePixelRatio||1,2);rain.width=Math.floor(innerWidth*dpr);rain.height=Math.floor(innerHeight*dpr);rain.style.width=innerWidth+'px';rain.style.height=innerHeight+'px';ctx.setTransform(dpr,0,0,dpr,0,0);drops=Array.from({length:weather==='storm'?260:weather==='rain'?170:0},()=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight,l:9+Math.random()*19,v:8+Math.random()*10}))}
function setWeather(w){weather=w;const values={clear:[8,0,0],cloudy:[45,0,0],overcast:[88,0,0],rain:[82,12,1],storm:[100,20,1.5],fog:[55,85,.25]}[w];cloud=values[0];fog=values[1];wind=values[2];$('aw-cloud-range').value=cloud;$('aw-fog-range').value=fog;$('aw-cloud-value').textContent=cloud+'%';$('aw-fog-value').textContent=fog+'%';$('aw-condition').textContent=labels[w];$('aw-status').textContent=labels[w]+' • سرعة الرياح '+(wind?wind.toFixed(1)+'x':'هادئة')+' • مؤثرات حية';panel.querySelectorAll('[data-weather]').forEach(b=>b.classList.toggle('active',b.dataset.weather===w));sky.style.setProperty('--cloud-opacity',cloud/100);sky.style.setProperty('--fog',fog/100);sky.style.setProperty('--rain',w==='rain'?.85:w==='storm'?1:0);resize()}
function setTime(m){minute=(m+1440)%1440;$('aw-time-range').value=minute;minute=Math.floor(minute);const h=Math.floor(minute/60),mm=minute%60;$('aw-clock').textContent=String(h).padStart(2,'0')+':'+String(mm).padStart(2,'0');const t=minute/1440,day=Math.max(0,Math.sin((t-.25)*Math.PI*2)),sunrise=Math.max(0,1-Math.abs(minute-390)/100),sunset=Math.max(0,1-Math.abs(minute-1080)/110),warm=Math.max(sunrise,sunset),night=1-day;sky.style.setProperty('--night',night.toFixed(3));sky.style.setProperty('--warm',warm.toFixed(3));sky.style.setProperty('--sun-x',(8+t*84)+'%');sky.style.setProperty('--sun-y',(47-day*37)+'%');sky.style.setProperty('--sun-opacity',day>.04?1:0);sky.style.setProperty('--moon-opacity',night>.4?Math.min(1,night):0);sky.style.setProperty('--moon-x',(85-t*65)+'%');sky.style.setProperty('--moon-y',(45-Math.max(0,Math.sin((t-.75)*Math.PI*2))*32)+'%');$('aw-status').textContent=(sunrise>.7?'شروق الشمس 🌅':sunset>.7?'غروب الشمس 🌇':night>.75?'ليل وسماء قمرية 🌙':day>.8?'نهار مشمس ☀':'أجواء انتقالية')+' • '+labels[weather]}
function draw(){const w=innerWidth,h=innerHeight;ctx.clearRect(0,0,w,h);if(weather==='rain'||weather==='storm'){ctx.strokeStyle=weather==='storm'?'rgba(205,224,255,.55)':'rgba(205,225,245,.42)';ctx.lineWidth=1;ctx.beginPath();for(const d of drops){ctx.moveTo(d.x,d.y);ctx.lineTo(d.x-wind*4,d.y+d.l);d.y+=d.v*(weather==='storm'?1.7:1);d.x-=wind*4;if(d.y>h+20){d.y=-20;d.x=Math.random()*w}if(d.x< -20)d.x=w+20}ctx.stroke();if(weather==='storm'&&Math.random()<.006){sky.classList.add('aw-flash');setTimeout(()=>sky.classList.remove('aw-flash'),300)}}}
function tick(now){const dt=Math.min((now-last)/1000,.1);last=now;if(auto)setTime(minute+dt*2.4);draw();requestAnimationFrame(tick)}
$('aw-weather-buttons').addEventListener('click',e=>{const b=e.target.closest('[data-weather]');if(b)setWeather(b.dataset.weather)});
$('aw-time-range').addEventListener('input',e=>{auto=false;$('aw-play').textContent='▶ استئناف الزمن';setTime(+e.target.value)});
$('aw-play').onclick=()=>{auto=!auto;$('aw-play').textContent=auto?'⏸ إيقاف الزمن':'▶ استئناف الزمن'};
$('aw-auto').onclick=()=>{auto=true;$('aw-play').textContent='⏸ إيقاف الزمن';setTime(420)};
$('aw-cloud-range').oninput=e=>{cloud=+e.target.value;sky.style.setProperty('--cloud-opacity',cloud/100);$('aw-cloud-value').textContent=cloud+'%'};
$('aw-fog-range').oninput=e=>{fog=+e.target.value;sky.style.setProperty('--fog',fog/100);$('aw-fog-value').textContent=fog+'%'};
$('aw-min').onclick=()=>{panel.classList.toggle('min');$('aw-min').textContent=panel.classList.contains('min')?'+':'−'};
addEventListener('resize',resize);setWeather('clear');setTime(420);resize();requestAnimationFrame(tick);
})();