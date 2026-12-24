'use strict';
const $=id=>document.getElementById(id), canvas=$('world');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
if(!gl){$('load').textContent='المتصفح لا يدعم WebGL 2. افتح الملف في Chrome أو Edge حديث.'}
const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,k)=>a.map(v=>v*k), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(Math.hypot(...a)||1));
function mm(a,b){
  const o=new Float32Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];
  return o;
}
function perspective(f,aspect,n,far){
  const t=1/Math.tan(f/2),d=1/(n-far);
  return [t/aspect,0,0,0,0,t,0,0,0,0,(far+n)*d,-1,0,0,2*far*n*d,0];
}
function look(eye,target){
  const z=norm(sub(eye,target)),x=norm(cross([0,0,1],z)),y=cross(z,x);
  return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
}
function model(pos,scale=[1,1,1],yaw=0,rx=0){
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(rx),b=Math.sin(rx);
  return [c*scale[0],s*scale[0],0,0,-s*a*scale[1],c*a*scale[1],b*scale[1],0,
    s*b*scale[2],-c*b*scale[2],a*scale[2],0,...pos,1];
}
let scene,groups=[],walls=new Map(),surfaces=new Map(),largeSurfaces=[],playing=false,mapOpen=false,spawn=[0,0],pos=[0,0,0],yaw=0,pitch=0.36,vy=0,grounded=true,moving=false,clock=0,last=0;
let keys={},drag=null,miniStamp=0,overviewBounds=[0,0,1,1];
let spawnYaw=0,firstPerson=false,quality='high';
let roadGrid=new Map();
const gridSize=60, cell=(x,y)=>Math.floor(x/gridSize)+','+Math.floor(y/gridSize);
function unpack(buffer){
  const u=new Uint32Array(buffer),f=new Float32Array(buffer);
  if(u[0]!==0x31334448)throw Error('Invalid world data');
  const nm=u[1],no=u[2],nr=u[3],meshes=[],objects=[],kinds=['villa','terrain','land','tree','road','lamp'];
  let p=4;
  for(let i=0;i<nm;i++){const n=u[p++];meshes.push(f.subarray(p,p+n));p+=n}
  for(let i=0;i<no;i++){
    const id=u[p++],kind=kinds[u[p++]],m=f.subarray(p,p+16);p+=16;
    const a=Array.from(f.subarray(p,p+3)),b=Array.from(f.subarray(p+3,p+6));p+=6;
    objects.push([id,m,a,b,kind]);
  }
  const roads=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,p*4,nr)));
  return {meshes,objects,roads,hd:true};
}
function indexRoads(){
  for(const [width,level,p] of scene.roads)for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(len/35)||1;
    const seg={a,b,width,level};
    for(let j=0;j<=n;j++){
      const k=cell(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n);
      if(!roadGrid.has(k))roadGrid.set(k,new Set());roadGrid.get(k).add(seg);
    }
  }
}
function roadFloor(x,y,ceiling){
  let z=0,cx=Math.floor(x/gridSize),cy=Math.floor(y/gridSize);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const s of roadGrid.get((cx+i)+','+(cy+j))||[]){
    const {a,b,width,level}=s,dx=b[0]-a[0],dy=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
    const d=Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);
    const h=a[2]+(b[2]-a[2])*t+.035+level*.025+(d>width/2?.12:0);
    if(d<width/2+(level?1.5:1)&&h<=ceiling)z=Math.max(z,h);
  }
  return z;
}
function shader(type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
}
function terrainHeight(x,y){
  let t=Math.max(0,Math.min(1,(Math.hypot(x,y)-10000)/13000));t=t*t*(3-2*t);
  return Math.sin(x*.0013+Math.sin(y*.0009))*2.5+Math.sin(y*.0018-x*.0005)*1.8+
    Math.sin(x*.003+y*.002)*.7+t*(Math.sin(x*.00065-y*.00045)*12+Math.sin(y*.0009)*6);
}
let program, uniforms;
function initGL(){
  const vs=shader(gl.VERTEX_SHADER,`#version 300 es
  precision highp float; precision highp int;
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 color;
  layout(location=3) in mat4 m;
  uniform mat4 vp; uniform vec3 eye; uniform vec3 tint; uniform int surface;
  out vec3 col; out float dist; out vec3 wp; out vec3 wn; out vec3 base;
  float height(vec2 p){
    float t=smoothstep(10000.0,23000.0,length(p));
    return sin(p.x*.0013+sin(p.y*.0009))*2.5+sin(p.y*.0018-p.x*.0005)*1.8+
      sin(p.x*.003+p.y*.002)*.7+t*(sin(p.x*.00065-p.y*.00045)*12.0+sin(p.y*.0009)*6.0);
  }
  void main(){
    vec4 w=m*vec4(p,1.0); vec3 normal=normalize(mat3(m)*n);
    w.z+=height(w.xy);
    if(surface==1){
      float h=height(w.xy);
      normal=normalize(vec3(h-height(w.xy+vec2(1,0)),h-height(w.xy+vec2(0,1)),1));
    }
    if(normal.z<-.75 && surface!=0)normal=-normal;
    float light=0.48+0.52*max(dot(normal,normalize(vec3(-0.5,-0.35,0.8))),0.0);
    float variation=fract(sin(dot(m[3].xy,vec2(.0131,.0173)))*43758.5453);
    vec3 material=color*tint;
    if(surface==0 && color.r>color.b*1.2)material*=mix(vec3(.89,.91,.95),vec3(1.08,1.01,.91),variation);
    base=material;col=pow(max(material,vec3(0.001)),vec3(0.72))*light;
    wp=w.xyz;wn=normal;dist=length(w.xyz-eye); gl_Position=vp*w;
  }`);
  const fs=shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float; precision highp int;
  in vec3 col; in float dist; in vec3 wp; in vec3 wn; in vec3 base;
  uniform int surface; uniform vec3 eye; out vec4 outColor;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
  }
  void main(){
    vec3 c=col;
    float close=1.0-smoothstep(90.0,350.0,dist);
    if(surface==1){
      float broad=noise(wp.xy*.0018)*.55+noise(wp.xy*.012)*.3+noise(wp.xy*.055)*.15;
      c*=mix(vec3(.76,.77,.73),vec3(1.18,1.10,.94),broad);
      float ripple=sin(wp.x*2.5+wp.y*1.1+noise(wp.xy*.18)*6.0);
      c*=1.0+close*(.035*ripple+.10*(noise(wp.xy*3.0)-.5));
    }else if(surface==2){
      float grain=noise(wp.xy*5.0);
      c*=.94+.12*noise(wp.xy*.23)+close*(grain-.5)*.22;
      if(base.r>.2){
        vec2 f=fract(wp.xy*1.7);
        float joint=step(.96,f.x)+step(.96,f.y);
        c*=1.0-close*.12*min(joint,1.0);
      }
    }else if(surface==3){
      c*=.88+.22*noise(wp.xy*.08)+close*.12*(noise(wp.xy*2.0)-.5);
    }else{
      float grain=noise(wp.xy*2.0+wp.z*vec2(.7,1.3));
      c*=1.0+close*(grain-.5)*.12;
      if(base.b>base.r*1.35){
        float fres=pow(1.0-abs(dot(normalize(eye-wp),normalize(wn))),2.0);
        c+=vec3(.09,.15,.19)*fres;
      }else if(abs(wn.z)<.3){
        float seam=step(.97,fract(wp.z*1.4));
        c*=1.0-close*seam*.07;
      }
    }
    float fog=1.0-exp(-pow(dist/7500.0,1.45));
    outColor=vec4(mix(c,vec3(0.70,0.80,0.83),min(fog,0.98)),surface==4 ? .30 : 1.0);
  }`);
  program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  uniforms={vp:gl.getUniformLocation(program,'vp'),eye:gl.getUniformLocation(program,'eye'),surface:gl.getUniformLocation(program,'surface')};
  actorTint=gl.getUniformLocation(program,'tint');
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
}
function makeGroup(vertices){
  const vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,vertices instanceof Float32Array?vertices:new Float32Array(vertices),gl.STATIC_DRAW);
  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)}
  gl.bindBuffer(gl.ARRAY_BUFFER,ibo);
  for(let i=0;i<4;i++){gl.enableVertexAttribArray(3+i);gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,64,i*16);gl.vertexAttribDivisor(3+i,1)}
  return {vao,vbo,ibo,count:vertices.length/9,items:[],buffer:null,n:0};
}
function cube(){
  const out=[],faces=[
    [[1,0,0],[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]]],
    [[-1,0,0],[[-1,1,-1],[-1,-1,-1],[-1,-1,1],[-1,1,1]]],
    [[0,1,0],[[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]]],
    [[0,-1,0],[[1,-1,-1],[1,-1,1],[-1,-1,1],[-1,-1,-1]]],
    [[0,0,1],[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]],
    [[0,0,-1],[[-1,1,-1],[1,1,-1],[1,-1,-1],[-1,-1,-1]]]];
  for(const [n,p] of faces)for(const i of [0,1,2,0,2,3])out.push(...mul(p[i],0.5),...n,1,1,1);
  return out;
}
let actorGroup,actorColors=[];
function initScene(parsed){
  scene=parsed;initGL();
  groups=scene.meshes.map(makeGroup);
  let sx=0,sy=0,count=0,lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
  for(const o of scene.objects){
    const [id,m,a,b,kind]=o, center=mul(add(a,b),0.5),radius=Math.hypot(...sub(b,a))/2;
    groups[id].kind=kind;
    groups[id].items.push({m,center,radius,kind});
    if(!scene.hd&&(kind==='road'||kind==='ground'||(kind==='other'&&b[2]-a[2]<1))){
      const surface={id,m,a,b};
      const x0=Math.floor(a[0]/gridSize),x1=Math.floor(b[0]/gridSize),y0=Math.floor(a[1]/gridSize),y1=Math.floor(b[1]/gridSize);
      if((x1-x0+1)*(y1-y0+1)>150)largeSurfaces.push(surface);
      else for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
        const k=x+','+y;if(!surfaces.has(k))surfaces.set(k,[]);surfaces.get(k).push(surface);
      }
    }
    if((kind==='building'||kind==='villa')&&b[2]-a[2]>2&&b[0]-a[0]<300&&b[1]-a[1]<300){
      sx+=center[0];sy+=center[1];count++;
      const w={a,b};
      for(let x=Math.floor(a[0]/gridSize);x<=Math.floor(b[0]/gridSize);x++)
        for(let y=Math.floor(a[1]/gridSize);y<=Math.floor(b[1]/gridSize);y++){
          const k=x+','+y;if(!walls.has(k))walls.set(k,[]);walls.get(k).push(w);
        }
    }
    if(kind==='road'||kind==='building'||kind==='villa')for(let j=0;j<2;j++){lo[j]=Math.min(lo[j],a[j]);hi[j]=Math.max(hi[j],b[j])}
  }
  overviewBounds=[lo[0],lo[1],hi[0],hi[1]];
  const mid=count?[sx/count,sy/count]:[0,0];
  let best=Infinity,chosen=null;
  if(scene.hd){
    indexRoads();
    for(const [w,l,p] of scene.roads)for(const q of p){
      if(blocked(q[0],q[1],q[2]+.1))continue;
      let near=null,dist=Infinity;
      for(const wall of new Set(nearby(q[0],q[1]))){
        const dx=Math.max(wall.a[0]-q[0],0,q[0]-wall.b[0]),dy=Math.max(wall.a[1]-q[1],0,q[1]-wall.b[1]);
        const d=Math.hypot(dx,dy);if(d<dist){dist=d;near=wall}
      }
      if(!near||dist<2||dist>35)continue;
      const score=Math.abs(dist-12)+Math.hypot(q[0]-mid[0],q[1]-mid[1])/3000;
      if(score<best){best=score;chosen=q.slice(0,2);
        spawnYaw=Math.atan2((near.a[0]+near.b[0])/2-q[0],(near.a[1]+near.b[1])/2-q[1])}
    }
  }
  for(const o of scene.objects){
    if(scene.hd)break;
    if(o[4]!=='road'||Math.hypot(o[3][0]-o[2][0],o[3][1]-o[2][1])>1800)continue;
    const [id,m]=o,v=scene.meshes[id];
    for(let i=0;i<v.length;i+=27){
      const p=worldPoint(m,v[i],v[i+1],v[i+2]);
      if(blocked(p[0],p[1],p[2]+.1))continue;
      let near=null,dist=Infinity;
      for(const wall of new Set(nearby(p[0],p[1]))){
        const dx=Math.max(wall.a[0]-p[0],0,p[0]-wall.b[0]);
        const dy=Math.max(wall.a[1]-p[1],0,p[1]-wall.b[1]);
        const d=Math.hypot(dx,dy);
        if(d<dist){dist=d;near=wall}
      }
      if(!near||dist<2||dist>35)continue;
      const score=Math.abs(dist-12)+Math.hypot(p[0]-mid[0],p[1]-mid[1])/3000;
      if(score<best){
        best=score;chosen=p.slice(0,2);
        spawnYaw=Math.atan2((near.a[0]+near.b[0])/2-p[0],(near.a[1]+near.b[1])/2-p[1]);
      }
    }
  }
  spawn=chosen||safeNear(mid);reset();
  if(scene.hd){groups[1].items=groups[0].items;groups[2].items=groups[0].items;groups[6].items=groups[0].items}
  for(const g of groups)g.buffer=new Float32Array(g.items.length*16);
  actorGroup=makeGroup(cube());
  $('load').textContent='العالم جاهز · '+count.toLocaleString('ar-SA')+' مبنى';
  $('start').disabled=false;
  drawOverview();
}
function nearby(x,y){
  const out=[],cx=Math.floor(x/gridSize),cy=Math.floor(y/gridSize);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)out.push(...(walls.get((cx+i)+','+(cy+j))||[]));
  return out;
}
function blocked(x,y,z){
  const r=0.34;
  return nearby(x,y).some(w=>x+r>w.a[0]&&x-r<w.b[0]&&y+r>w.a[1]&&y-r<w.b[1]&&z+1.75>w.a[2]&&z+0.2<w.b[2]);
}
function worldPoint(m,x,y,z){
  return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
}
function groundAt(x,y,ceiling=Infinity){
  if(scene.hd)return roadFloor(x,y,ceiling);
  let h=-6;
  const candidates=[...(surfaces.get(cell(x,y))||[]),...largeSurfaces];
  for(const o of candidates){
    const {a,b,m,id}=o;
    if(x<a[0]||x>b[0]||y<a[1]||y>b[1]||a[2]>ceiling)continue;
    const v=scene.meshes[id];
    for(let i=0;i<v.length;i+=27){
      const p=worldPoint(m,v[i],v[i+1],v[i+2]),q=worldPoint(m,v[i+9],v[i+10],v[i+11]),r=worldPoint(m,v[i+18],v[i+19],v[i+20]);
      const den=(q[1]-r[1])*(p[0]-r[0])+(r[0]-q[0])*(p[1]-r[1]);
      if(Math.abs(den)<0.00001)continue;
      const u=((q[1]-r[1])*(x-r[0])+(r[0]-q[0])*(y-r[1]))/den;
      const w=((r[1]-p[1])*(x-r[0])+(p[0]-r[0])*(y-r[1]))/den;
      if(u>=-.001&&w>=-.001&&u+w<=1.001){
        const z=u*p[2]+w*q[2]+(1-u-w)*r[2];if(z<=ceiling&&z>h)h=z;
      }
    }
  }
  return h;
}
function safeNear(p){
  if(!blocked(p[0],p[1],0.6))return p;
  for(let r=2;r<2000;r+=2)for(let a=0;a<Math.PI*2;a+=0.3){
    const q=[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r];if(!blocked(...q,0.6))return q;
  }
  return [0,0];
}
function reset(){
  pos=[...spawn,groundAt(...spawn)+0.04];vy=0;yaw=spawnYaw;pitch=0.36;grounded=true;
}
function start(){if(!scene)return;playing=true;$('welcome').hidden=true;canvas.focus()}
function toggleMap(on){
  if(!scene)return;
  mapOpen=on;$('mapView').style.display=on?'flex':'none';keys={};
  if(on)drawOverview();
}
function resize(){
  const cap=quality==='high'?1.7:quality==='medium'?1.2:1;
  const d=Math.min(devicePixelRatio||1,cap),w=Math.round(innerWidth*d),h=Math.round(innerHeight*d);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  if(gl)gl.viewport(0,0,w,h);
}
function update(dt){
  let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
  let s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
  const n=Math.hypot(f,s)||1;f/=n;s/=n;
  const speed=keys.ShiftLeft||keys.ShiftRight?9:4.5;
  const dx=(Math.sin(yaw)*f+Math.cos(yaw)*s)*speed*dt,dy=(Math.cos(yaw)*f-Math.sin(yaw)*s)*speed*dt;
  moving=!!(f||s);
  if(!blocked(pos[0]+dx,pos[1],pos[2]))pos[0]+=dx;
  if(!blocked(pos[0],pos[1]+dy,pos[2]))pos[1]+=dy;
  if(keys.Space&&grounded&&!jumpHeld){vy=5.7;grounded=false;jumpHeld=true}
  if(!keys.Space)jumpHeld=false;
  const floor=groundAt(pos[0],pos[1],pos[2]+0.65)+0.04;
  vy-=15*dt;pos[2]+=vy*dt;
  if(pos[2]<=floor){pos[2]=floor;vy=0;grounded=true}
  clock+=dt*(moving?10:2);
}
let jumpHeld=false;
function drawGroup(g,buffer,n){
  if(!n)return;
  gl.bindVertexArray(g.vao);gl.bindBuffer(gl.ARRAY_BUFFER,g.ibo);
  gl.bufferData(gl.ARRAY_BUFFER,buffer,gl.DYNAMIC_DRAW);
  gl.drawArraysInstanced(gl.TRIANGLES,0,g.count,n);
}
function actor(){
  const batch=[],c=Math.cos(yaw),s=Math.sin(yaw),bob=moving?Math.abs(Math.sin(clock))*0.055:0;
  const base=pos[2]+bob;
  function part(local,scale,color,rx=0){
    const [x,y,z]=local,p=[pos[0]+x*c+y*s,pos[1]-x*s+y*c,base+z];
    batch.push([model(p,scale,-yaw,rx),color]);
  }
  const swing=moving?Math.sin(clock)*0.65:0;
  part([-.14,0,.42],[.21,.25,.75],[.08,.16,.19],swing);
  part([.14,0,.42],[.21,.25,.75],[.08,.16,.19],-swing);
  part([0,0,1.08],[.57,.31,.65],[.11,.42,.34]);
  part([-.39,0,1.05],[.19,.22,.59],[.11,.42,.34],-swing);
  part([.39,0,1.05],[.19,.22,.59],[.11,.42,.34],swing);
  part([0,-.21,1.12],[.41,.2,.46],[.75,.47,.13]);
  part([0,0,1.58],[.34,.34,.36],[.71,.49,.31]);
  part([0,0,1.78],[.39,.39,.17],[.84,.69,.35]);
  for(const [m,color] of batch){
    // A uniform tint keeps the shared cube geometry reusable.
    gl.uniform3fv(actorTint,color);
    drawGroup(actorGroup,new Float32Array(m),1);
  }
}
let actorTint;
function render(){
  resize();
  const dir=[Math.sin(yaw),Math.cos(yaw),0],dist=7.2;
  const target=[pos[0]+dir[0]*1.1,pos[1]+dir[1]*1.1,pos[2]+1.1];
  let eye=firstPerson?[pos[0]+dir[0]*.15,pos[1]+dir[1]*.15,pos[2]+1.65]:
    [pos[0]-dir[0]*dist*Math.cos(pitch),pos[1]-dir[1]*dist*Math.cos(pitch),pos[2]+1.3+dist*Math.sin(pitch)];
  if(firstPerson){target[0]=eye[0]+dir[0]*10;target[1]=eye[1]+dir[1]*10;target[2]=eye[2]-Math.tan(pitch)*10}
  for(let t=0.15;!firstPerson&&t<1;t+=0.04){
    const q=add(target,mul(sub(eye,target),t));
    if(blocked(q[0],q[1],q[2]-1.2)){eye=add(target,mul(sub(eye,target),Math.max(.12,t-.06)));break}
  }
  const eyeWorld=eye.slice(),targetWorld=target.slice();
  eyeWorld[2]+=terrainHeight(eye[0],eye[1]);targetWorld[2]+=terrainHeight(target[0],target[1]);
  const vp=mm(perspective(Math.PI/3,canvas.width/canvas.height,.35,24000),look(eyeWorld,targetWorld));
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(program);gl.uniformMatrix4fv(uniforms.vp,false,vp);gl.uniform3fv(uniforms.eye,eyeWorld);
  gl.uniform3f(actorTint,1,1,1);
  const forward=norm(sub(target,eye)),right=norm(cross(forward,[0,0,1])),aspect=canvas.width/canvas.height;
  function visibleItem(o,max){
    const x=o.center[0]-eye[0],y=o.center[1]-eye[1],z=o.center[2]-eye[2];
    const d=Math.hypot(x,y,z),depth=x*forward[0]+y*forward[1]+z*forward[2];
    if(d-o.radius>max||depth < -o.radius-15)return -1;
    const side=Math.abs(x*right[0]+y*right[1]+z*right[2]);
    if(side>Math.max(0,depth)*.59*aspect+o.radius*1.7+15)return -1;
    return d;
  }
  const counts=[0,0,0];
  for(const o of groups[0].items){
    const d=visibleItem(o,11000);if(d<0)continue;
    const near=quality==='high'?110:quality==='medium'?65:30;
    const medium=quality==='high'?380:quality==='medium'?230:110;
    const lod=d<near?0:d<medium?1:2,g=groups[lod];
    g.buffer.set(o.m,counts[lod]++*16);
  }
  gl.uniform1i(uniforms.surface,0);
  for(let i=0;i<3;i++)drawGroup(groups[i],groups[i].buffer.subarray(0,counts[i]*16),counts[i]);
  for(let i=3;i<groups.length;i++){
    if(i===6)continue;
    const g=groups[i];
    let n=0;
    for(const o of g.items){
      const factor=quality==='high'?1:quality==='medium'?.8:.55;
      const max=(o.kind==='tree'?1400:o.kind==='lamp'?900:o.kind==='road'||o.kind==='land'?5200:11000)*factor;
      if(visibleItem(o,max)<0)continue;
      g.buffer.set(o.m,n*16);n++;
    }
    const surface=g.kind==='terrain'?1:g.kind==='road'?2:g.kind==='land'?3:0;
    gl.uniform1i(uniforms.surface,surface);
    drawGroup(g,g.buffer.subarray(0,n*16),n);
  }
  const shadows=groups[6];let sn=0;
  if(quality!=='low')for(const o of shadows.items)if(visibleItem(o,quality==='high'?420:200)>=0){shadows.buffer.set(o.m,sn++*16)}
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.uniform1i(uniforms.surface,4);drawGroup(shadows,shadows.buffer.subarray(0,sn*16),sn);
  gl.depthMask(true);gl.disable(gl.BLEND);
  gl.uniform1i(uniforms.surface,0);
  if(!firstPerson)actor();
}
let mapCenter=[0,0],mapScale=1,mapW=0,mapH=0;
function mapTransform(ctx,w,h,c,scale){
  return (x,y)=>[w/2+(x-c[0])*scale,h/2-(y-c[1])*scale];
}
function paintMap(ctx,w,h,center,scale,mini=false){
  ctx.fillStyle='#263e3e';ctx.fillRect(0,0,w,h);
  const at=mapTransform(ctx,w,h,center,scale);
  if(scene.hd){
    let paths;
    if(mini){
      const segs=new Set(),cx=Math.floor(center[0]/gridSize),cy=Math.floor(center[1]/gridSize);
      for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)for(const s of roadGrid.get((cx+i)+','+(cy+j))||[])segs.add(s);
      paths=[...segs].map(s=>[s.width,s.level,[s.a,s.b]]);
    }else paths=scene.roads;
    for(const [rw,l,p] of paths){
      ctx.beginPath();p.forEach((q,i)=>{const v=at(q[0],q[1]);if(i)ctx.lineTo(...v);else ctx.moveTo(...v)});
      ctx.strokeStyle=l?'#b99c65':'#738b82';ctx.lineWidth=Math.max(.65,rw*scale);ctx.stroke();
    }
    ctx.fillStyle='#9da98c';
    const buildings=mini?nearby(center[0],center[1]):scene.objects.filter(o=>o[4]==='villa').map(o=>({a:o[2],b:o[3]}));
    for(const b of buildings){
      const a=at(b.a[0],b.b[1]),q=at(b.b[0],b.a[1]);
      ctx.fillRect(a[0],a[1],Math.max(1,q[0]-a[0]),Math.max(1,q[1]-a[1]));
    }
    const [x,y]=at(pos[0],pos[1]);
    ctx.save();ctx.translate(x,y);ctx.rotate(yaw);ctx.fillStyle='#ffda85';
    ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,6);ctx.lineTo(0,3);ctx.lineTo(-6,6);ctx.closePath();ctx.fill();ctx.restore();
    ctx.fillStyle='#eadbb3';ctx.font='bold 12px Arial';ctx.fillText('N',10,15);return;
  }
  const list=mini
    ? [...new Set([...largeSurfaces,...(surfaces.get(cell(center[0],center[1]))||[]),
       ...[-2,-1,0,1,2].flatMap(i=>[-2,-1,0,1,2].flatMap(j=>surfaces.get((Math.floor(center[0]/gridSize)+i)+','+(Math.floor(center[1]/gridSize)+j))||[]))])]
    : scene.objects.filter(o=>o[4]==='road').map(o=>({id:o[0],m:o[1],a:o[2],b:o[3]}));
  ctx.lineWidth=1;
  for(const o of list){
    const v=scene.meshes[o.id],m=o.m;
    if(mini&&(o.b[0]<center[0]-w/scale||o.a[0]>center[0]+w/scale||o.b[1]<center[1]-h/scale||o.a[1]>center[1]+h/scale))continue;
    ctx.beginPath();
    for(let i=0;i<v.length;i+=27){
      for(let j=0;j<3;j++){
        const p=worldPoint(m,v[i+j*9],v[i+j*9+1],v[i+j*9+2]),q=at(p[0],p[1]);
        if(j)ctx.lineTo(...q);else ctx.moveTo(...q);
      }
      ctx.closePath();
    }
    ctx.fillStyle='#a48b5b';ctx.fill();
  }
  ctx.fillStyle='#77928a';
  const buildings=mini?nearby(center[0],center[1]):scene.objects.filter(o=>o[4]==='building').map(o=>({a:o[2],b:o[3]}));
  for(const b of buildings){
    const a=at(b.a[0],b.b[1]),q=at(b.b[0],b.a[1]);
    ctx.fillRect(a[0],a[1],Math.max(mini?1:0.8,q[0]-a[0]),Math.max(mini?1:0.8,q[1]-a[1]));
  }
  const [x,y]=at(pos[0],pos[1]);
  ctx.save();ctx.translate(x,y);ctx.rotate(yaw);
  ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,6);ctx.lineTo(0,3);ctx.lineTo(-6,6);ctx.closePath();
  ctx.fillStyle='#ffda85';ctx.strokeStyle='#47361d';ctx.lineWidth=1.5;ctx.fill();ctx.stroke();ctx.restore();
  ctx.fillStyle='#eadbb3';ctx.font='bold 12px Arial';ctx.fillText('N',10,15);
}
function drawOverview(){
  if(!scene)return;
  const c=$('overview'),r=c.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);
  if(!r.width||!r.height)return;
  mapW=r.width;mapH=r.height;c.width=mapW*d;c.height=mapH*d;
  const ctx=c.getContext('2d');ctx.setTransform(d,0,0,d,0,0);
  paintMap(ctx,mapW,mapH,mapCenter,mapScale);
}
function openMap(){
  if(!scene)return;
  const b=overviewBounds;
  mapCenter=[(b[0]+b[2])/2,(b[1]+b[3])/2];
  $('mapView').style.display='flex';
  const r=$('overview').getBoundingClientRect();
  mapScale=Math.min(r.width/(b[2]-b[0]),r.height/(b[3]-b[1]))*.9;
  toggleMap(true);
}
function drawMini(){
  const c=$('mini'),ctx=c.getContext('2d');
  paintMap(ctx,c.width,c.height,pos,0.8,true);
  $('coord').textContent='X '+Math.round(pos[0])+' · Y '+Math.round(pos[1]);
}
$('overview').addEventListener('click',e=>{
  const r=e.currentTarget.getBoundingClientRect(),x=mapCenter[0]+(e.clientX-r.left-r.width/2)/mapScale,y=mapCenter[1]-(e.clientY-r.top-r.height/2)/mapScale;
  const p=safeNear([x,y]);pos=[...p,groundAt(...p)+0.04];vy=0;grounded=true;toggleMap(false);drawMini();
});
$('overview').addEventListener('wheel',e=>{
  e.preventDefault();const r=e.currentTarget.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
  const x=mapCenter[0]+dx/mapScale,y=mapCenter[1]-dy/mapScale;
  mapScale=Math.max(.005,Math.min(2,mapScale*Math.exp(-e.deltaY*.0015)));
  mapCenter=[x-dx/mapScale,y+dy/mapScale];drawOverview();
},{passive:false});
$('start').onclick=start;
$('mapBtn').onclick=openMap;
$('closeMap').onclick=()=>toggleMap(false);
$('reset').onclick=()=>{reset();drawMini()};
$('cameraBtn').onclick=()=>{firstPerson=!firstPerson;$('cameraBtn').textContent=firstPerson?'كاميرا الشخص الثالث C':'كاميرا الشخص الأول C'};
$('quality').onchange=()=>{quality=$('quality').value};
$('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.()};
addEventListener('keydown',e=>{
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&playing)e.preventDefault();
  if(e.repeat&&['KeyM','Escape'].includes(e.code))return;
  if(e.code==='KeyM'&&playing){if(mapOpen)toggleMap(false);else openMap();return}
  if(e.code==='KeyC'&&playing&&!e.repeat){$('cameraBtn').onclick();return}
  if(e.code==='Escape'&&mapOpen){toggleMap(false);return}
  keys[e.code]=true;
  if(!playing&&scene&&['KeyW','KeyA','KeyS','KeyD'].includes(e.code))start();
});
addEventListener('keyup',e=>{keys[e.code]=false});
addEventListener('blur',()=>{keys={};drag=null});
canvas.tabIndex=0;
canvas.addEventListener('pointerdown',e=>{
  if(!playing||mapOpen)return;
  drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(!drag)return;
  yaw+=(e.clientX-drag[0])*.006;pitch=Math.max(-.03,Math.min(1.15,pitch+(e.clientY-drag[1])*.005));
  drag=[e.clientX,e.clientY];
});
for(const event of ['pointerup','pointercancel'])canvas.addEventListener(event,()=>{drag=null});
for(const b of document.querySelectorAll('#touch button')){
  const k=b.dataset.key;
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys[k]=true});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>{keys[k]=false});
}
function loop(now){
  const dt=Math.min(.04,(now-(last||now))/1000);last=now;
  if(scene&&gl){
    if(playing&&!mapOpen)update(dt);
    render();
    if(now-miniStamp>250){drawMini();miniStamp=now}
  }
  requestAnimationFrame(loop);
}
async function boot(){
  if(!gl)return;
  try{
    const bytes=Uint8Array.from(atob($('sceneData').textContent.trim()),c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buffer=await new Response(stream).arrayBuffer();
    initScene(unpack(buffer));requestAnimationFrame(loop);
  }catch(e){$('load').textContent='تعذر تحميل العالم: '+e.message;console.error(e)}
}
boot();
