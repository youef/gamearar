/* Arar Digital Twin — lightweight 3D traffic & signal system */
(()=>{'use strict';
if(window.__ararTrafficInstalled)return;window.__ararTrafficInstalled=true;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let cars=[],signals=[],markings=[],ready=false,last=performance.now(),phase=0,baseRender=null;
const colors=[[.82,.12,.08],[.08,.28,.68],[.88,.78,.52],[.12,.42,.30],[.78,.78,.76],[.12,.13,.15],[.65,.24,.10]];
const len2=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function routeLength(p){let n=0;for(let i=1;i<p.length;i++)n+=len2(p[i-1],p[i]);return n}
function pointAt(route,d){
 const p=route.points;let left=((d%route.length)+route.length)%route.length;
 for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],l=len2(a,b);if(left<=l||i===p.length-1){const t=l?left/l:0;return {x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t,z:(a[2]||0)+((b[2]||0)-(a[2]||0))*t,dx:(b[0]-a[0])/(l||1),dy:(b[1]-a[1])/(l||1)}}left-=l}
 return null;
}
function distPointSeg(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)}
function intersection(a,b,c,d){
 const x1=a[0],y1=a[1],x2=b[0],y2=b[1],x3=c[0],y3=c[1],x4=d[0],y4=d[1];
 const den=(x1-x2)*(y3-y4)-(y1-y2)*(x3-x4);if(Math.abs(den)<.001)return null;
 const t=((x1-x3)*(y3-y4)-(y1-y3)*(x3-x4))/den,u=-((x1-x2)*(y1-y3)-(y1-y2)*(x1-x3))/den;
 if(t<.08||t>.92||u<.08||u>.92)return null;
 return [x1+t*(x2-x1),y1+t*(y2-y1)];
}
function build(){
 if(ready||!scene||!actorGroup||!gl)return false;
 const origin=spawn||[0,0],raw=scene.roads||[];
 const all=raw.map(([width,level,points],i)=>({width,level,points,length:routeLength(points),i})).filter(r=>r.width>=5&&r.length>220&&r.points.length>1);
 if(!all.length)return false;
 all.sort((a,b)=>Math.hypot(a.points[0][0]-origin[0],a.points[0][1]-origin[1])-Math.hypot(b.points[0][0]-origin[0],b.points[0][1]-origin[1]));
 let chosen=all.filter(r=>r.points.some(p=>distPointSeg(origin,p,p)<2600)).slice(0,14);
 if(chosen.length<4)chosen=all.slice(0,Math.min(14,all.length));
 cars=[];
 const count=Math.min(12,Math.max(6,chosen.length));
 for(let i=0;i<count;i++){
  const route=chosen[i%chosen.length],lane=(i%2?1:-1)*Math.min(1.8,route.width*.22);
  cars.push({route,d:(route.length/count)*(i+Math.floor(i/2)*.7),speed:5.5+(i%4)*1.4,lane,color:colors[i%colors.length],reverse:i%2===1,blink:i%3===0});
 }
 signals=[];
 const candidates=[];
 for(let i=0;i<chosen.length;i++)for(let j=i+1;j<chosen.length;j++){
  const A=chosen[i],B=chosen[j];
  for(let a=1;a<A.points.length;a++)for(let b=1;b<B.points.length;b++){
   const q=intersection(A.points[a-1],A.points[a],B.points[b-1],B.points[b]);
   if(q&&Math.hypot(q[0]-origin[0],q[1]-origin[1])<3200&&!candidates.some(s=>Math.hypot(s.x-q[0],s.y-q[1])<45)){
    const v=A.points[a].slice(0,2).map((n,k)=>n-A.points[a-1][k]),l=Math.hypot(...v)||1;
    candidates.push({x:q[0],y:q[1],z:roadFloor(q[0],q[1],Infinity),yaw:Math.atan2(v[1]/l,v[0]/l),offset:Math.min(8,A.width*.35)});
   }
  }
 }
 signals=candidates.slice(0,8).map((s,i)=>({...s,offset:s.offset*(i%2?1:-1)}));
 markings=[];
 for(const route of chosen){const step=Math.max(28,Math.min(42,route.width*3));for(let d=step/2;d<route.length;d+=step){const p=pointAt(route,d);if(p)markings.push(model([p.x,p.y,roadFloor(p.x,p.y,Infinity)+.10],[6,.13,.035],Math.atan2(p.dy,p.dx)));}}
 for(const s of signals){for(let i=-2;i<=2;i++){const x=s.x+Math.cos(s.yaw)*i*1.8,y=s.y+Math.sin(s.yaw)*i*1.8;markings.push(model([x,y,roadFloor(x,y,Infinity)+.12],[1.05,Math.max(4,s.offset*2.4),.045],s.yaw+Math.PI/2));}}
 ready=true;
 return true;
}
function cubeAt(x,y,z,scale,angle,color){
 gl.uniform3fv(actorTint,color);
 drawGroup(actorGroup,new Float32Array(model([x,y,z],scale,angle||0)),1);
}
function local(car,x,y,z){
 const c=Math.cos(car.angle),s=Math.sin(car.angle);
 return [car.x+x*c-y*s,car.y+x*s+y*c,car.z+z];
}
function drawCar(car){
 const body=car.color,angle=car.angle;
 cubeAt(car.x,car.y,car.z+.78,[5.1,2.25,1.05],angle,body);
 const roof=local(car, -.15,0,1.48);
 cubeAt(...roof,[2.75,1.82,.78],angle,[.12,.16,.19]);
 const glass=local(car,.25,0,1.52);
 cubeAt(...glass,[1.35,1.84,.54],angle,[.22,.34,.39]);
 for(const x of [-1.55,1.55])for(const y of [-1.18,1.18]){
  const w=local(car,x,y,.28);cubeAt(...w,[.92,.28,.62],angle,[.035,.04,.045]);
 }
 const front=local(car,2.58,0,.72);
 cubeAt(...front,[.12,1.42,.2],angle,[.98,.88,.58]);
 const rear=local(car,-2.58,0,.72);
 cubeAt(...rear,[.12,1.42,.2],angle,[.78,.035,.025]);
}
function drawSignal(s,index){
 const {x,y,z,yaw}=s,side=yaw+Math.PI/2,dx=Math.cos(side)*s.offset,dy=Math.sin(side)*s.offset;
 const poleZ=z+3.1;
 cubeAt(x+dx,y+dy,z+1.55,[.16,.16,3.1],0,[.18,.2,.2]);
 cubeAt(x+dx,y+dy,poleZ,[.58,.48,1.32],yaw,[.055,.065,.07]);
 const cycle=(phase+index*2.4)%12,red=cycle<5.1,amber=cycle>=5.1&&cycle<6.2,green=cycle>=6.2;
 cubeAt(x+dx,y+dy-.255,poleZ+.38,[.25,.08,.25],yaw,red?[1,.035,.02]:[.17,.025,.02]);
 cubeAt(x+dx,y+dy-.255,poleZ,[.25,.08,.25],yaw,amber?[1,.48,.015]:[.2,.09,.01]);
 cubeAt(x+dx,y+dy-.255,poleZ-.38,[.25,.08,.25],yaw,green?[.02,.95,.18]:[.015,.18,.04]);
}
function trafficFrame(){
 if(!ready)return;
 const now=performance.now(),dt=Math.min(.06,(now-last)/1000);last=now;phase=(phase+dt)%12;
 for(const car of cars){
  const ahead=pointAt(car.route,car.reverse?car.route.length-car.d-12:car.d+12);
  const stop=signals.some((s,i)=>{const near=ahead&&Math.hypot(ahead.x-s.x,ahead.y-s.y)<18;const red=((phase+i*2.4)%12)<5.1;return near&&red});
  car.d+=car.speed*dt*(stop?.08:1);
  const p=pointAt(car.route,car.reverse?car.route.length-car.d:car.d);if(!p)continue;
  if(car.reverse){p.dx=-p.dx;p.dy=-p.dy}
  const nx=-p.dy,ny=p.dx;
  car.x=p.x+nx*car.lane;car.y=p.y+ny*car.lane;car.z=roadFloor(car.x,car.y,Infinity)+.07;
  car.angle=Math.atan2(p.dy,p.dx);
 }
 gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);
 if(markings.length){gl.uniform3fv(actorTint,[.88,.86,.75]);drawGroup(actorGroup,new Float32Array(markings.flatMap(m=>Array.from(m))),markings.length)}
 for(let i=0;i<signals.length;i++)drawSignal(signals[i],i);
 for(const car of cars)drawCar(car);
}
function attach(){
 if(!build()){requestAnimationFrame(attach);return}
 if(typeof render==='function'){
  baseRender=render;
  render=function(){baseRender();trafficFrame()};
 }
 window.__ararTraffic={cars,signals,get active(){return ready}};
}
requestAnimationFrame(attach);
})();