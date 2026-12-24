'use strict';
const $ = id => document.getElementById(id);
const canvas = $('map'), ctx = canvas.getContext('2d'), overlay = $('actors'), ac = overlay.getContext('2d');
const state = {x:0,y:0,scale:0,angle:0,tilt:0.58,playing:false,vehicle:null,ready:false};
let data, width=0, height=0, dpr=1, dirty=true, graph=new Map(), segments=new Map(), names=[], last=0;
const layers = () => ({roads:$('layerRoads').checked, buildings:$('layerBuildings').checked, areas:$('layerAreas').checked, labels:$('layerLabels').checked});
const fmt = n => Math.round(n).toLocaleString('ar-SA');
const major = k => ['motorway','trunk','primary','secondary'].includes(k);
function resize(){
  const r=canvas.getBoundingClientRect();
  width=r.width; height=r.height; dpr=Math.min(devicePixelRatio||1,2);
  for(const c of [canvas,overlay]){c.width=Math.round(width*dpr);c.height=Math.round(height*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ac.setTransform(dpr,0,0,dpr,0,0);
  if(!state.scale)resetView();dirty=true;
}
function resetView(){
  state.x=0;state.y=0;state.angle=0;state.tilt=0.58;
  state.scale=Math.min(width/14500,height/9000);
  updateMode();dirty=true;
}
function project(x,y,z=0){
  const dx=x-state.x,dy=y-state.y,c=Math.cos(state.angle),s=Math.sin(state.angle);
  return [width/2+(dx*c+dy*s)*state.scale,
    height/2-(-dx*s+dy*c)*state.scale*Math.cos(state.tilt)-z*state.scale*Math.sin(state.tilt)];
}
function unproject(x,y){
  const u=(x-width/2)/state.scale,v=-(y-height/2)/(state.scale*Math.cos(state.tilt));
  const c=Math.cos(state.angle),s=Math.sin(state.angle);
  return [state.x+u*c-v*s,state.y+u*s+v*c];
}
function bounds(f){
  let b=[Infinity,Infinity,-Infinity,-Infinity];
  for(const [x,y] of f.p){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)}
  f.b=b;
}
function visible(f,box){const b=f.b;return b[0]<=box[2]&&b[2]>=box[0]&&b[1]<=box[3]&&b[3]>=box[1]}
function viewport(){
  const p=[unproject(-70,-100),unproject(width+70,-100),unproject(-70,height+70),unproject(width+70,height+70)];
  return [Math.min(...p.map(a=>a[0])),Math.min(...p.map(a=>a[1])),Math.max(...p.map(a=>a[0])),Math.max(...p.map(a=>a[1]))];
}
function path(points,z=0,close=false){
  ctx.beginPath();
  points.forEach(([x,y],i)=>{const [a,b]=project(x,y,z);if(i)ctx.lineTo(a,b);else ctx.moveTo(a,b)});
  if(close)ctx.closePath();
}
const areaColors={residential:'#284447',industrial:'#35484a',park:'#345447',forest:'#355447',orchard:'#375a48',wood:'#355447',grass:'#385747',pitch:'#39594b',water:'#28545e',reservoir:'#28545e',farmland:'#394c40',valley:'#2b4141'};
function drawGrid(box){
  const step=state.scale<0.08?1000:state.scale<0.3?250:50;
  ctx.strokeStyle='#a7c0ad13';ctx.lineWidth=1;
  ctx.beginPath();
  for(let x=Math.ceil(box[0]/step)*step;x<=box[2];x+=step){let a=project(x,box[1]),b=project(x,box[3]);ctx.moveTo(...a);ctx.lineTo(...b)}
  for(let y=Math.ceil(box[1]/step)*step;y<=box[3];y+=step){let a=project(box[0],y),b=project(box[2],y);ctx.moveTo(...a);ctx.lineTo(...b)}
  ctx.stroke();
}
function drawRoad(r,casing){
  path(r.p);
  const big=major(r.kind), w=Math.max(big?2.2:r.kind==='tertiary'?1.45:0.75,r.w*state.scale);
  ctx.lineWidth=w+(casing?(big?2.1:1):0);
  ctx.strokeStyle=casing?'#172e31':big?'#c59b57':r.kind==='tertiary'?'#819492':'#607b7a';
  ctx.stroke();
}
function drawBuilding(b){
  const h=Math.min(100,Math.max(3,b.h)), p=b.p;
  if(state.tilt>0.05&&state.scale>0.025){
    for(let i=0;i<p.length;i++){
      const a=p[i],q=p[(i+1)%p.length],v=[project(...a),project(...q),project(q[0],q[1],h),project(a[0],a[1],h)];
      ctx.beginPath();v.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
      ctx.fillStyle=i%2?'#526c6b':'#405a5a';ctx.fill();
    }
  }
  path(p,h,true);ctx.fillStyle=b.kind==='mosque'?'#d6b575':'#92a5a0';ctx.fill();
  if(state.scale>0.15){ctx.strokeStyle='#263e40';ctx.lineWidth=0.8;ctx.stroke()}
}
function label(text,x,y,large=false){
  ctx.font=large?'bold 25px Tahoma, Arial':'bold 12px Tahoma, Arial';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.lineWidth=large?5:3;ctx.strokeStyle='#203638';ctx.strokeText(text,x,y);
  ctx.fillStyle=large?'#f3e2b6':'#dce4d9';ctx.fillText(text,x,y);
}
function draw(){
  if(!width||!height)return;
  ctx.fillStyle='#243d3e';ctx.fillRect(0,0,width,height);
  const g=ctx.createRadialGradient(width*.48,height*.45,10,width*.48,height*.45,Math.max(width,height)*.75);
  g.addColorStop(0,'#304a48');g.addColorStop(1,'#1c3336');ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
  const box=viewport(), l=layers();
  if(data){
    if(l.areas){
      for(const a of data.areas){if(!visible(a,box))continue;path(a.p,0,true);ctx.fillStyle=areaColors[a.kind]||'#304847';ctx.fill();ctx.strokeStyle='#47615a';ctx.lineWidth=.65;ctx.stroke()}
      for(const a of data.water){if(!visible(a,box))continue;path(a.p);ctx.lineWidth=Math.max(1,4*state.scale);ctx.strokeStyle='#437580';ctx.stroke()}
    }
    drawGrid(box);
    ctx.lineJoin='round';ctx.lineCap='round';
    if(l.roads){
      const rr=data.roads.filter(r=>visible(r,box));
      for(const group of [rr.filter(r=>!major(r.kind)),rr.filter(r=>major(r.kind))]){
        for(const r of group)drawRoad(r,true);
        for(const r of group)drawRoad(r,false);
      }
    }
    if(l.buildings){
      const bb=data.buildings.filter(b=>visible(b,box));
      bb.sort((a,b)=>project(...a.p[0])[1]-project(...b.p[0])[1]);
      for(const b of bb)drawBuilding(b);
    }
    if(l.labels){
      const used=[];
      function place(text,x,y){
        if(x<45||x>width-45||y<68||y>height-32)return;
        const w=Math.min(180,text.length*7+16);
        if(used.some(a=>Math.abs(a[0]-x)<(a[2]+w)/2&&Math.abs(a[1]-y)<24))return;
        used.push([x,y,w]);label(text,x,y);
      }
      if(state.scale<0.13){const [x,y]=project(0,0);label('عرعر',x,y,true);used.push([x,y,75])}
      for(const a of data.labels){const [x,y]=project(...a.p);place(a.name,x,y-8)}
      const roadNames=new Set();
      if(state.scale>0.055)for(const r of data.roads){
        if(!r.name||!major(r.kind)||!visible(r,box))continue;
        if(roadNames.has(r.name))continue;
        const p=r.p[Math.floor(r.p.length/2)], [x,y]=project(...p);
        if(x>45&&x<width-45&&y>75&&y<height-35){place(r.name,x,y-7);roadNames.add(r.name)}
      }
    }
  }else drawGrid(box);
  const target=90/state.scale, power=Math.pow(10,Math.floor(Math.log10(target)));
  const val=[1,2,5,10].map(n=>n*power).reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target)?b:a);
  $('scaleLine').style.width=(val*state.scale)+'px';
  $('scaleText').textContent=val>=1000?(val/1000)+' km':val+' m';
  $('compass').querySelector('svg').style.transform='rotate('+(-state.angle*180/Math.PI)+'deg)';
  dirty=false;
}
function nodeKey(p){return Math.round(p[0]*10)+','+Math.round(p[1]*10)}
function buildGraph(){
  const drivable=new Set(['motorway','trunk','primary','secondary','tertiary','residential','unclassified','service','living_street','track']);
  for(const r of data.roads){
    if(!drivable.has(r.kind))continue;
    for(let i=1;i<r.p.length;i++){
      const a=r.p[i-1],b=r.p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<0.1)continue;
      const edge={a,b,len,ak:nodeKey(a),bk:nodeKey(b)};
      const add=(key,forward)=>{if(!graph.has(key))graph.set(key,[]);graph.get(key).push({edge,forward})};
      add(edge.ak,true);if(!r.one)add(edge.bk,false);
      const steps=Math.ceil(len/100);
      for(let j=0;j<=steps;j++){
        const x=a[0]+(b[0]-a[0])*j/steps,y=a[1]+(b[1]-a[1])*j/steps,k=Math.floor(x/100)+','+Math.floor(y/100);
        if(!segments.has(k))segments.set(k,new Set());segments.get(k).add(edge);
      }
    }
  }
}
function nearest(x,y,radius){
  let best=null,dist=radius;
  const n=Math.ceil(radius/100),cx=Math.floor(x/100),cy=Math.floor(y/100);
  for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const e of segments.get((cx+i)+','+(cy+j))||[]){
    const dx=e.b[0]-e.a[0],dy=e.b[1]-e.a[1],t=Math.max(0,Math.min(1,((x-e.a[0])*dx+(y-e.a[1])*dy)/(e.len*e.len)));
    const d=Math.hypot(x-e.a[0]-t*dx,y-e.a[1]-t*dy);
    if(d<dist){dist=d;best={edge:e,forward:true,t:t*e.len}}
  }
  return best;
}
function vehiclePos(){
  const v=state.vehicle;if(!v)return null;
  const t=v.forward?v.t/v.edge.len:1-v.t/v.edge.len;
  return [v.edge.a[0]+(v.edge.b[0]-v.edge.a[0])*t,v.edge.a[1]+(v.edge.b[1]-v.edge.a[1])*t];
}
function advance(distance){
  let v=state.vehicle;if(!v)return;
  for(let i=0;i<100&&distance>0;i++){
    const left=v.edge.len-v.t;
    if(distance<left){v.t+=distance;break}
    distance-=left;
    const key=v.forward?v.edge.bk:v.edge.ak, options=(graph.get(key)||[]).filter(o=>o.edge!==v.edge);
    if(options.length){
      const next=options[Math.floor(Math.random()*options.length)];
      v.edge=next.edge;v.forward=next.forward;v.t=0;
    }else{v.t=0;v.forward=!v.forward}
  }
}
function drawActor(){
  ac.clearRect(0,0,width,height);
  const p=vehiclePos();if(!p)return;
  const [x,y]=project(...p),v=state.vehicle;
  if(x<-20||x>width+20||y<-20||y>height+20)return;
  const a=project(...v.edge.a),b=project(...v.edge.b),ang=Math.atan2(b[1]-a[1],b[0]-a[0])+(v.forward?0:Math.PI);
  ac.save();ac.translate(x,y);ac.fillStyle='#e8b85b33';ac.beginPath();ac.arc(0,0,16,0,Math.PI*2);ac.fill();
  ac.rotate(ang);ac.fillStyle='#f7cd72';ac.strokeStyle='#503b1e';ac.lineWidth=1.5;
  ac.beginPath();ac.roundRect(-9,-5,18,10,3);ac.fill();ac.stroke();
  ac.fillStyle='#476368';ac.fillRect(2,-3.5,3,7);ac.restore();
}
function setPlaying(on){
  state.playing=on;
  $('playText').textContent=on?'إيقاف مؤقت':'تشغيل المحاكاة';
  $('playIcon').textContent=on?'Ⅱ':'▶';
  $('simState').textContent=on?'قيد التشغيل':'متوقفة';
  $('simDot').classList.toggle('muted',!on);
}
function updateMode(){
  $('mode').querySelector('span').textContent=state.tilt?'ثلاثي الأبعاد':'ثنائي الأبعاد';
}
function zoom(factor,x=width/2,y=height/2){
  const a=unproject(x,y);
  state.scale=Math.max(0.0008,Math.min(3,state.scale*factor));
  const b=unproject(x,y);state.x+=a[0]-b[0];state.y+=a[1]-b[1];dirty=true;
}
function point(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
let drag=null;
canvas.addEventListener('pointerdown',e=>{
  const [x,y]=point(e);drag={x,y,sx:x,sy:y,rotate:e.shiftKey||e.button===2,moved:false};
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(!drag)return;
  const [x,y]=point(e);
  if(Math.hypot(x-drag.sx,y-drag.sy)>4)drag.moved=true;
  if(drag.moved){
    canvas.classList.add('dragging');
    if(drag.rotate){state.angle+=(x-drag.x)*0.008}
    else{const a=unproject(drag.x,drag.y),b=unproject(x,y);state.x+=a[0]-b[0];state.y+=a[1]-b[1]}
    dirty=true;
  }
  drag.x=x;drag.y=y;
});
canvas.addEventListener('pointerup',e=>{
  if(drag&&!drag.moved&&state.ready){
    const [x,y]=unproject(...point(e)),v=nearest(x,y,Math.max(20,18/state.scale));
    if(v){state.vehicle=v;drawActor()}
  }
  drag=null;canvas.classList.remove('dragging');
});
canvas.addEventListener('pointercancel',()=>{drag=null;canvas.classList.remove('dragging')});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*0.0014),...point(e))},{passive:false});
canvas.addEventListener('keydown',e=>{
  const shifts={ArrowUp:[0,80],ArrowDown:[0,-80],ArrowLeft:[-80,0],ArrowRight:[80,0]};
  if(shifts[e.key]){e.preventDefault();const [dx,dy]=shifts[e.key],a=unproject(width/2,height/2),b=unproject(width/2+dx,height/2-dy);state.x+=b[0]-a[0];state.y+=b[1]-a[1];dirty=true}
  if(e.key==='+'||e.key==='=')zoom(1.5);if(e.key==='-')zoom(1/1.5);
});
$('zoomIn').onclick=()=>zoom(1.6);$('zoomOut').onclick=()=>zoom(1/1.6);
$('reset').onclick=()=>{resetView()};
$('fit').onclick=()=>{
  if(!data)return;
  const all=[...data.roads,...data.buildings,...data.areas,...data.water];
  const b=all.reduce((a,f)=>[Math.min(a[0],f.b[0]),Math.min(a[1],f.b[1]),Math.max(a[2],f.b[2]),Math.max(a[3],f.b[3])],[Infinity,Infinity,-Infinity,-Infinity]);
  state.x=(b[0]+b[2])/2;state.y=(b[1]+b[3])/2;state.angle=0;state.tilt=0;
  state.scale=Math.min(width/(b[2]-b[0]),height/(b[3]-b[1]))*0.85;
  updateMode();dirty=true;
};
$('compass').onclick=()=>{state.angle=0;dirty=true};
$('mode').onclick=()=>{state.tilt=state.tilt?0:0.58;updateMode();dirty=true};
for(const id of ['layerRoads','layerBuildings','layerAreas','layerLabels'])$(id).onchange=()=>{dirty=true};
$('speed').oninput=()=>{$('speedValue').textContent=$('speed').value+' كم/س'};
$('play').onclick=()=>{
  if(!state.ready)return;
  if(!state.playing){
    if(!state.vehicle)state.vehicle=nearest(state.x,state.y,5000);
    if(!state.vehicle)return;
    if($('follow').checked){[state.x,state.y]=vehiclePos();state.scale=Math.max(state.scale,0.45);dirty=true}
  }
  setPlaying(!state.playing);
};
$('search').addEventListener('input',()=>{
  const q=$('search').value.trim(),out=$('results');out.replaceChildren();
  if(!q||!state.ready){out.hidden=true;return}
  const found=names.filter(n=>n.name.includes(q)).slice(0,8);
  if(!found.length){const el=document.createElement('button');el.textContent='لا توجد نتائج';out.append(el)}
  for(const n of found){
    const el=document.createElement('button');el.textContent=n.name;
    el.onclick=()=>{state.x=n.p[0];state.y=n.p[1];state.scale=Math.max(state.scale,0.25);$('search').value=n.name;out.hidden=true;dirty=true};out.append(el);
  }
  out.hidden=false;
});
document.addEventListener('click',e=>{if(!e.target.closest('.search-wrap'))$('results').hidden=true});
function frame(now){
  const dt=Math.min(0.1,(now-(last||now))/1000);last=now;
  if(state.playing){
    advance(Number($('speed').value)/3.6*dt);
    if($('follow').checked){[state.x,state.y]=vehiclePos();dirty=true}
  }
  if(dirty){draw();drawActor()}else if(state.playing)drawActor();
  requestAnimationFrame(frame);
}
new ResizeObserver(resize).observe(canvas);
resize();requestAnimationFrame(frame);
fetch('map-data.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(d=>{
  data=d;
  for(const group of ['roads','buildings','areas','water'])for(const f of data[group])bounds(f);
  const unique=new Map();
  for(const n of data.labels)if(n.name&&!unique.has(n.name))unique.set(n.name,n);
  for(const r of data.roads)if(r.name&&!unique.has(r.name))unique.set(r.name,{name:r.name,p:r.p[Math.floor(r.p.length/2)]});
  names=[{name:'عرعر',p:[0,0]},...unique.values()];
  buildGraph();state.ready=true;
  $('roadCount').textContent=fmt(data.roads.length);$('buildingCount').textContent=fmt(data.buildings.length);$('areaCount').textContent=fmt(data.areas.length);
  dirty=true;
}).catch(()=>{$('mapHint').textContent='تعذر تحميل البيانات. شغّل الموقع عبر خادم الويب.'});
