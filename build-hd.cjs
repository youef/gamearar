const fs=require('fs'),src=JSON.parse(fs.readFileSync('hd-source.json','utf8'));
const meshes=[src.villa], objects=[];
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d)};
const round=n=>Math.round(n*1000)/1000;
function tri(buf,a,b,c,col){
  const n=norm(cross(sub(b,a),sub(c,a))).map(round);
  for(const p of [a,b,c])buf.push(...p.map(round),...n,...col);
}
function quad(buf,a,b,c,d,col){tri(buf,a,b,c,col);tri(buf,a,c,d,col)}
function box(buf,x,y,z,w,d,h,col){
  const a=x-w/2,b=x+w/2,c=y-d/2,e=y+d/2,t=z+h;
  quad(buf,[a,c,z],[b,c,z],[b,c,t],[a,c,t],col);
  quad(buf,[b,e,z],[a,e,z],[a,e,t],[b,e,t],col);
  quad(buf,[a,e,z],[a,c,z],[a,c,t],[a,e,t],col);
  quad(buf,[b,c,z],[b,e,z],[b,e,t],[b,c,t],col);
  quad(buf,[a,c,t],[b,c,t],[b,e,t],[a,e,t],col);
}
const stone=[.72,.60,.44], trim=[.89,.82,.68], dark=[.40,.31,.21],glass=[.055,.13,.18],wood=[.25,.12,.045];
function apron(v){quad(v,[-10.4,-9.9,.008],[10.6,-9.9,.008],[10.6,10.1,.008],[-10.4,10.1,.008],[.35,.26,.17])}
apron(meshes[0]);
function villaMedium(){
  const v=[];
  box(v,0,0,0,18,14,8,stone);
  box(v,0,0,3.9,18.4,14.4,.24,trim);
  box(v,0,0,7.9,18.7,14.7,.28,trim);
  for(const x of [-9,9])box(v,x,0,8.1,.24,14.4,.65,stone);
  for(const y of [-7,7])box(v,0,y,8.1,18,.24,.65,stone);
  for(const y of [-7.05,7.05])for(const x of [-6,-3,0,3,6])for(const z of [1,4.8]){
    box(v,x,y,z,1.7,.13,2.2,trim);
    box(v,x,y+(y<0?-.08:.08),z+.16,1.35,.08,1.87,glass);
  }
  for(const x of [-9.05,9.05])for(const y of [-4.5,0,4.5])for(const z of [1,4.8]){
    box(v,x,y,z,.12,1.65,2.2,trim);
    box(v,x+(x<0?-.08:.08),y,z+.16,.08,1.3,1.87,glass);
  }
  box(v,0,-7.25,.05,1.5,.18,2.8,wood);
  for(const x of [-9.8,9.8])box(v,x,1,0,.22,17,1.7,stone);
  for(const x of [-6.4,6.4])box(v,x,-7.5,0,6.7,.23,1.7,stone);
  apron(v);return v;
}
// Entrance gates and boundary walls on the detailed villa.
for(const x of [-9.8,9.8])box(meshes[0],x,1,0,.22,17,1.7,stone);
for(const x of [-6.4,6.4]){
  box(meshes[0],x,-7.5,0,6.7,.23,1.7,stone);
  box(meshes[0],x,-7.5,1.65,6.9,.3,.12,trim);
}
for(const x of [-2.35,2.35])box(meshes[0],x,-7.5,0,.32,.34,2.1,trim);
box(meshes[0],0,-7.5,.08,4.4,.11,1.7,wood);
meshes.push(villaMedium());
const far=[];
box(far,0,0,0,18,14,8,stone);box(far,0,0,7.8,18.6,14.6,.55,trim);
for(const x of [-5,0,5])box(far,x,-7.03,4.7,1.8,.09,2,glass);
apron(far);
meshes.push(far);
// A reusable, subdivided terrain tile. Elevation is applied in the vertex shader.
const terrain=[];
for(let i=0;i<20;i++)for(let j=0;j<20;j++){
  let x=-500+i*50,y=-500+j*50;
  quad(terrain,[x,y,0],[x+50,y,0],[x+50,y+50,0],[x,y+50,0],[.48,.34,.20]);
}
meshes.push(terrain);
function tree(palm){
  const v=[],trunk=[.21,.12,.058],leaf=[.14,.29,.11];
  const sides=7;
  for(let i=0;i<sides;i++){
    let a=i*Math.PI*2/sides,b=(i+1)*Math.PI*2/sides;
    quad(v,[Math.cos(a)*.19,Math.sin(a)*.19,0],[Math.cos(b)*.19,Math.sin(b)*.19,0],
      [Math.cos(b)*.11,Math.sin(b)*.11,4.8],[Math.cos(a)*.11,Math.sin(a)*.11,4.8],trunk);
  }
  if(palm){
    for(let i=0;i<12;i++){
      let a=i*Math.PI/6,c=Math.cos(a),s=Math.sin(a),u=[-s*.35,c*.35,0];
      let p=[c*1.7,s*1.7,5.6],tip=[c*3.3,s*3.3,4.8],base=[0,0,4.8];
      tri(v,base,add(p,u),p,leaf);tri(v,base,p,sub(p,u),leaf);
      tri(v,add(p,u),tip,p,leaf);tri(v,p,tip,sub(p,u),leaf);
    }
  }else{
    const rings=[[3.6,1],[4.8,2],[6.1,1.6],[6.8,.45]];
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<8;i++){
      const p=(k,n)=>[Math.cos(n*Math.PI/4)*rings[k][1],Math.sin(n*Math.PI/4)*rings[k][1],rings[k][0]];
      quad(v,p(j,i),p(j,i+1),p(j+1,i+1),p(j+1,i),leaf);
    }
  }
  return v;
}
meshes.push(tree(true),tree(false));
// Ground projection of the villa roof in the direction of the sun.
const shadow=[];
const outline=[[-9,-7],[9,-7],[14,-3.5],[14,10.5],[ -4,10.5],[-9,7]];
for(let i=1;i<outline.length-1;i++){
  const p=q=>[q[0],q[1],.055];
  tri(shadow,p(outline[0]),p(outline[i]),p(outline[i+1]),[.07,.065,.05]);
}
meshes.push(shadow);
const lamp=[],metal=[.20,.23,.22],lampGlass=[.78,.72,.51];
for(let i=0;i<6;i++){
  const a=i*Math.PI/3,b=(i+1)*Math.PI/3;
  quad(lamp,[Math.cos(a)*.11,Math.sin(a)*.11,0],[Math.cos(b)*.11,Math.sin(b)*.11,0],
    [Math.cos(b)*.065,Math.sin(b)*.065,6],[Math.cos(a)*.065,Math.sin(a)*.065,6],metal);
}
box(lamp,.65,0,5.85,1.4,.10,.10,metal);
box(lamp,1.3,0,5.72,.75,.27,.16,metal);
box(lamp,1.3,0,5.70,.6,.22,.035,lampGlass);
meshes.push(lamp);
function transform(x,y,z,angle=0,sx=1,sy=1,sz=1){
  const c=Math.cos(angle),s=Math.sin(angle);
  return [c*sx,s*sx,0,0,-s*sy,c*sy,0,0,0,0,sz,0,x,y,z,1].map(round);
}
function instance(id,x,y,z,a,sx,sy,sz,halfW,halfD,h,kind){
  const c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),wx=c*halfW+s*halfD,wy=s*halfW+c*halfD;
  objects.push([id,transform(x,y,z,a,sx,sy,sz),[round(x-wx),round(y-wy),z],[round(x+wx),round(y+wy),round(z+h)],kind]);
}
const occupied=new Map(),key=(x,y)=>Math.floor(x/60)+','+Math.floor(y/60);
for(const [x,y,a,w,d,h] of src.buildings){
  const sx=Math.min(w*.94,45)/20,sy=Math.min(d*.94,45)/19.1,sz=Math.min(1.7,Math.max(.75,h/8.6));
  instance(0,x,y,.03,a,sx,sy,sz,10*sx,9.55*sy,8.6*sz,'villa');
  const k=key(x,y);if(!occupied.has(k))occupied.set(k,[]);occupied.get(k).push([x,y,Math.hypot(w,d)/2]);
}
for(let x=-25;x<25;x++)for(let y=-20;y<20;y++)
  instance(3,x*1000+500,y*1000+500,0,0,1,1,1,500,500,0,'terrain');
function tileMesh(buf,kind){
  if(!buf.length)return;
  const id=meshes.length;meshes.push(buf);
  let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<buf.length;i+=9)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],buf[i+j]);hi[j]=Math.max(hi[j],buf[i+j])}
  objects.push([id,transform(0,0,0),lo.map(round),hi.map(round),kind]);
}
for(const buf of src.green)tileMesh(buf,'land');
const roads=src.roads,grid=new Map(),cell=(x,y)=>Math.floor(x/100)+','+Math.floor(y/100);
for(let ri=0;ri<roads.length;ri++){
  const [w,l,p]=roads[ri];
  for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/45)||1;
    const seg={a,b,w,ri};
    for(let j=0;j<=n;j++){
      const k=cell(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n);
      if(!grid.has(k))grid.set(k,[]);grid.get(k).push(seg);
    }
  }
}
function junction(x,y,ri){
  const cx=Math.floor(x/100),cy=Math.floor(y/100);
  for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const s of grid.get((cx+u)+','+(cy+v))||[]){
    if(s.ri===ri)continue;
    const dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1],t=Math.max(0,Math.min(1,((x-s.a[0])*dx+(y-s.a[1])*dy)/(dx*dx+dy*dy||1)));
    if(Math.hypot(x-s.a[0]-dx*t,y-s.a[1]-dy*t)<s.w/2+2.2)return true;
  }
  return false;
}
let seed=91317;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function treeFree(x,y){
  const cx=Math.floor(x/60),cy=Math.floor(y/60);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(const [a,b,r] of occupied.get((cx+i)+','+(cy+j))||[])
    if(Math.hypot(x-a,y-b)<r+2)return false;
  return true;
}
const tiles=new Map();
function tile(x,y){const k=Math.floor(x/1000)+','+Math.floor(y/1000);if(!tiles.has(k))tiles.set(k,[]);return tiles.get(k)}
const asphalt=[.065,.072,.075],pave=[.43,.37,.28],curb=[.59,.55,.46],paint=[.83,.78,.59];
function ribbon(buf,a,b,n,l,r,z,col){
  const p=(q,t)=>[q[0]+n[0]*t,q[1]+n[1]*t,q[2]+z];
  quad(buf,p(a,l),p(b,l),p(b,r),p(a,r),col);
}
for(let ri=0;ri<roads.length;ri++){
  const [w,level,p]=roads[ri];let treeNext=20+random()*30,lampNext=15+random()*40;
  for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.1)continue;
    const n=[-(b[1]-a[1])/len,(b[0]-a[0])/len],steps=Math.ceil(len/25);
    for(let j=0;j<steps;j++){
      const point=t=>a.map((v,k)=>v+(b[k]-v)*t),A=point(j/steps),B=point((j+1)/steps);
      const x=(A[0]+B[0])/2,y=(A[1]+B[1])/2,buf=tile(x,y),z=.035+level*.025;
      ribbon(buf,A,B,n,-w/2,w/2,z,asphalt);
      if(!junction(x,y,ri)){
        for(const side of [-1,1]){
          const l=side*w/2,r=side*(w/2+(level?1.5:1.0));
          ribbon(buf,A,B,n,l,r,z+.12,pave);
          ribbon(buf,A,B,n,l,l+side*.16,z+.135,curb);
        }
        if(level>0&&w>=8){
          ribbon(buf,A,B,n,-w/2+.22,-w/2+.34,z+.018,paint);
          ribbon(buf,A,B,n,w/2-.34,w/2-.22,z+.018,paint);
          const seg=Math.hypot(B[0]-A[0],B[1]-A[1]),count=Math.max(1,Math.floor(seg/10));
          for(let k=0;k<count;k++){
            const p0=A.map((v,t)=>v+(B[t]-v)*(k/count)),p1=A.map((v,t)=>v+(B[t]-v)*Math.min(1,(k+.38)/count));
            ribbon(buf,p0,p1,n,-.085,.085,z+.015,paint);
          }
        }
      }
      lampNext-=len/steps;
      if(level&&lampNext<=0){
        lampNext=45+random()*20;
        const side=random()<.5?-1:1,tx=x+n[0]*side*(w/2+1.1),ty=y+n[1]*side*(w/2+1.1);
        if(!junction(x,y,ri)&&treeFree(tx,ty))
          instance(7,tx,ty,(A[2]+B[2])/2+z+.12,Math.atan2(-n[1]*side,-n[0]*side),1,1,1,1.8,1.8,6.1,'lamp');
      }
      treeNext-=len/steps;
      if(treeNext<=0){
        treeNext=level?24+random()*12:55+random()*40;
        if(!junction(x,y,ri))for(const side of [-1,1]){
          const tx=x+n[0]*side*(w/2+2.3),ty=y+n[1]*side*(w/2+2.3),sc=.75+random()*.5;
          if(treeFree(tx,ty))instance(random()<.74?4:5,tx,ty,.03,random()*6.28,sc,sc,sc,3.4*sc,3.4*sc,7*sc,'tree');
        }
      }
    }
  }
}
for(const buf of tiles.values())tileMesh(buf,'road');
fs.writeFileSync('game-scene-hd.json',JSON.stringify({meshes,objects,roads,hd:true}));
console.log('HD scene:',meshes.length,'meshes,',objects.length,'instances');
