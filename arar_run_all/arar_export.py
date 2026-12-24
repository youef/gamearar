"""Run inside Blender with arar_final.blend open (Text Editor > Run Script).
Creates <project>/arar_export: GLB/FBX files for other platforms plus a walkable web world."""
import bpy, json, os, math, sys

base = os.path.dirname(bpy.data.filepath)
out = os.path.join(base, "arar_export"); os.makedirs(out, exist_ok=True)
main = bpy.context.scene
everything = list(bpy.data.objects)
lod = bpy.data.meshes.get("VILLA_LOD")
if lod is None:
    raise RuntimeError("Run arar_fix.py first (VILLA_LOD not found)")

def scene_export(name, objects, fbx=False):
    # selection based, so it also works in background mode (no window)
    for o in list(main.collection.all_objects):
        if o.select_get(): o.select_set(False)
    tmp = bpy.data.collections.new("EXPORT"); main.collection.children.link(tmp)
    for o in objects: tmp.objects.link(o)
    bpy.context.view_layer.update()
    for o in objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + ".glb"), export_format="GLB",
                              use_selection=True, export_extras=True, export_yup=True)
    if fbx:
        bpy.ops.export_scene.fbx(filepath=os.path.join(out, name + ".fbx"), use_selection=True,
                                 use_custom_props=True)
    bpy.data.collections.remove(tmp)

def new(name, data):
    return bpy.data.objects.new(name, data)

# 1) static world, merged per material and per 1 km tile
print("1/4 world")
tiles = {}
def face(pts, m):
    k = (int(pts[0][0] // 1000), int(pts[0][1] // 1000), m.name)
    v, f = tiles.setdefault(k, ([], []))
    f.append(list(range(len(v), len(v) + len(pts)))); v.extend(pts)
buildings, palms, special = [], [], []
for o in everything:
    if o.parent or o.name.startswith(("LABEL", "P_", "PLAYER")): continue
    if o.type == "MESH" and o.data == lod:
        buildings.append([round(o.location.x, 2), round(o.location.y, 2), round(o.rotation_euler.z, 4)])
    elif o.type == "MESH" and o.data.name.startswith("PALM"):
        palms.append([round(o.location.x, 1), round(o.location.y, 1)])
    elif o.type == "MESH" and not o.data.name.startswith("LAMP"):
        mw = o.matrix_basis
        co = [tuple(mw @ v.co) for v in o.data.vertices]
        for p in o.data.polygons:
            face([co[i] for i in p.vertices], o.data.materials[p.material_index])
        if "fp" in o: special.append(json.loads(o["fp"]))
    elif o.type == "CURVE" and o.data.extrude > 0:
        h = o.data.extrude; m = o.data.materials[0]
        for s in o.data.splines:
            p = [(q.co.x, q.co.y, q.co.z) for q in s.points]
            if s.use_cyclic_u: p.append(p[0])
            for a, b in zip(p, p[1:]):
                dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy)
                if not L: continue
                nx, ny = -dy / L * h, dx / L * h
                face([(a[0]-nx, a[1]-ny, a[2]), (b[0]-nx, b[1]-ny, b[2]),
                      (b[0]+nx, b[1]+ny, b[2]), (a[0]+nx, a[1]+ny, a[2])], m)
world = []
for n, (k, (v, f)) in enumerate(tiles.items()):
    me = bpy.data.meshes.new("W%d" % n); me.from_pydata(v, [], f)
    me.materials.append(bpy.data.materials[k[2]]); me.update()
    world.append(new("TILE_%d_%d_%s" % k, me))
scene_export("arar_world", world, fbx=True)

# 2) villa models
print("2/4 villa")
parts = []
for src in bpy.data.objects["VILLA_0001"].children:
    o = src.copy(); o.parent = None; o.name = "F_" + src.name
    if "closed" in o:
        o.location.z, o.rotation_euler.z = o["closed"][0], o["closed"][1]
        del o["closed"]
    parts.append(o)
scene_export("villa_full", parts, fbx=True)
bpy.data.batch_remove(parts)
one = new("VILLA_LOD", lod); scene_export("villa_lod", [one], fbx=True); bpy.data.objects.remove(one)
palm_mesh = bpy.data.meshes.get("PALM")
if palm_mesh:
    one = new("PALM_ONE", palm_mesh); scene_export("palm", [one]); bpy.data.objects.remove(one)

for k in (1, 2, 3):
    v = bpy.data.objects.get("VILLA_%04d" % k)
    if v: buildings.append([round(v.location.x, 2), round(v.location.y, 2), round(v.rotation_euler.z, 4)])

# 3) whole city in one file for game engines (buildings share one mesh)
print("3/4 full city")
city = list(world)
for i, (x, y, a) in enumerate(buildings):
    o = new("B_%05d" % i, lod); o.location = (x, y, 0); o.rotation_euler.z = a; city.append(o)
scene_export("arar_city_full", city)
bpy.data.batch_remove(city)

data = dict(buildings=buildings, palms=palms, special=special,
            spawn=list(main.get("spawn", [0, 0, 0])), attribution="Map data © OpenStreetMap contributors (ODbL)")
json.dump(data, open(os.path.join(out, "city.json"), "w", encoding="utf-8"))

# 4) web world
print("4/4 web world")
HTML = r"""<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>عالم عرعر</title>
<style>body{margin:0;overflow:hidden;font-family:Arial}#ui{position:fixed;top:10px;right:10px;background:#000a;color:#fff;padding:10px 14px;border-radius:8px}
#c{position:fixed;bottom:6px;left:8px;font-size:12px}</style></head><body>
<div id="ui">جارٍ التحميل…</div><div id="c" dir="ltr">© OpenStreetMap contributors</div>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const ui=document.getElementById('ui');
const R=new THREE.WebGLRenderer({antialias:true});R.setSize(innerWidth,innerHeight);R.setPixelRatio(Math.min(devicePixelRatio,1.5));document.body.appendChild(R.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9cc4ea);scene.fog=new THREE.Fog(0x9cc4ea,500,1800);
const cam=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,0.1,2500);
scene.add(new THREE.HemisphereLight(0xffffff,0xa08060,1.8));
const sun=new THREE.DirectionalLight(0xffe2bd,2);sun.position.set(300,500,200);scene.add(sun);
addEventListener('resize',()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();R.setSize(innerWidth,innerHeight)});
const L=new GLTFLoader(),load=f=>L.loadAsync(f).then(g=>g.scene);
try{
const [world,lod,full,data]=await Promise.all([load('arar_world.glb'),load('villa_lod.glb'),load('villa_full.glb'),fetch('city.json').then(r=>r.json())]);
world.traverse(o=>{if(o.isMesh)o.material.side=THREE.DoubleSide});scene.add(world);
const palm=data.palms.length?await load('palm.glb'):null;
const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),UP=new THREE.Vector3(0,1,0),ONE=new THREE.Vector3(1,1,1);
function instances(model,list){
  model.updateMatrixWorld(true);const cells=new Map(),where=[];
  list.forEach((b,i)=>{const k=Math.floor(b[0]/400)+','+Math.floor(b[1]/400);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(i)});
  model.traverse(m=>{if(!m.isMesh)return;for(const ids of cells.values()){
    const im=new THREE.InstancedMesh(m.geometry,m.material,ids.length);
    ids.forEach((id,n)=>{const b=list[id];M.compose(new THREE.Vector3(b[0],0,-b[1]),Q.setFromAxisAngle(UP,b[2]||0),ONE).multiply(m.matrixWorld);
      im.setMatrixAt(n,M);(where[id]||=[]).push([im,n,M.clone()])});
    im.computeBoundingSphere();scene.add(im)}});
  return where}
const where=instances(lod,data.buildings);
if(palm)instances(palm,data.palms);
const show=(i,on)=>where[i].forEach(([im,n,m])=>{im.setMatrixAt(n,on?m:new THREE.Matrix4().makeScale(0,0,0));im.instanceMatrix.needsUpdate=true});
const grid=new Map();
data.buildings.forEach((b,i)=>{const k=Math.floor(b[0]/50)+','+Math.floor(b[1]/50);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i)});
function near(x,y){const out=[];for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)out.push(...(grid.get((Math.floor(x/50)+a)+','+(Math.floor(y/50)+b))||[]));return out}
const local=(b,x,y)=>{const c=Math.cos(b[2]),s=Math.sin(b[2]),dx=x-b[0],dy=y-b[1];return[dx*c+dy*s,-dx*s+dy*c]};
let active=null;
function setActive(i){
  if(active&&active.i===i)return;
  if(active){scene.remove(active.g);show(active.i,true);active=null}
  if(i===null)return;
  const b=data.buildings[i],g=full.clone(true);g.position.set(b[0],0,-b[1]);g.rotation.y=b[2];
  const solid=[],walk=[],doors=[];
  g.children.forEach(o=>{if(!o.isMesh)return;o.geometry.computeBoundingBox();o.updateMatrix();
    const u=o.userData,box=o.geometry.boundingBox.clone().applyMatrix4(o.matrix);
    if(u.door)doors.push({o,open:false,y:o.position.y,r:o.rotation.y});else{if(u.solid)solid.push(box);if(u.walk)walk.push(box)}});
  show(i,false);scene.add(g);active={i,g,b,solid,walk,doors}}
let px=data.spawn[0],py=data.spawn[1],pz=0,yaw=data.spawn[2],pitch=0;
const keys={};
addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE')use()});
addEventListener('keyup',e=>keys[e.code]=false);
R.domElement.addEventListener('click',()=>R.domElement.requestPointerLock());
addEventListener('mousemove',e=>{if(document.pointerLockElement){yaw-=e.movementX*0.0025;pitch=Math.max(-1.4,Math.min(1.4,pitch-e.movementY*0.0025))}});
function use(){
  if(!active)return;const [x,y]=local(active.b,px,py);let best=null,bd=3.2;
  for(const d of active.doors){const c=new THREE.Box3().copy(d.o.geometry.boundingBox).applyMatrix4(d.o.matrix).getCenter(new THREE.Vector3());
    const dist=Math.hypot(c.x-x,-c.z-y);if(dist<bd&&Math.abs(c.y-pz-1.3)<2){bd=dist;best=d}}
  if(!best)return;
  const open=!best.open;
  for(const d of active.doors){
    const same=best.o.userData.door==='lift'?d.o.userData.door==='lift'&&Math.abs(d.o.position.x-best.o.position.x)<0.01
      :d.o.userData.door==='swing'&&d.o.position.x===best.o.position.x&&d.o.position.z===best.o.position.z&&Math.abs(d.y-best.y)<0.01;
    if(same)d.open=open}}
const R2=0.25,offs=[[R2,0],[-R2,0],[0,R2],[0,-R2]];
function inPoly(x,y,p){let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[j],[c,d]=p[i];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)r=!r}return r}
function blocked(x,y){
  for(const[ox,oy]of offs){const X=x+ox,Y=y+oy;
    for(const i of near(X,Y)){if(active&&active.i===i)continue;const[u,v]=local(data.buildings[i],X,Y);if(Math.abs(u)<10.1&&v>-0.35&&v<16)return true}
    for(const p of data.special)if(Math.abs(p[0][0]-X)<150&&inPoly(X,Y,p))return true;
    if(active){const[u,v]=local(active.b,X,Y);
      const hit=b=>b.max.y>pz+0.45&&b.min.y<pz+1.7&&u>b.min.x&&u<b.max.x&&-v>b.min.z&&-v<b.max.z;
      if(active.solid.some(hit))return true;
      for(const d of active.doors)if(hit(d.o.geometry.boundingBox.clone().applyMatrix4(d.o.matrix)))return true}}
  return false}
ui.innerHTML='انقر للنظر بالفأرة<br>WASD المشي · Shift الجري · F سيارة · E الأبواب · Esc تحرير الفأرة';
let last=performance.now();
R.setAnimationLoop(now=>{
  const dt=Math.min((now-last)/1000,0.1);last=now;
  const f=(keys.KeyW?1:0)-(keys.KeyS?1:0),s=(keys.KeyD?1:0)-(keys.KeyA?1:0),v=keys.KeyF?20:keys.ShiftLeft?6:2.5;
  const dx=(-Math.sin(yaw)*f+Math.cos(yaw)*s)*v*dt,dy=(Math.cos(yaw)*f+Math.sin(yaw)*s)*v*dt,n=Math.floor(Math.max(Math.abs(dx),Math.abs(dy))/0.15)+1;
  for(let k=0;k<n;k++){if(!blocked(px+dx/n,py))px+=dx/n;if(!blocked(px,py+dy/n))py+=dy/n;
    let top=0;if(active){const[u,w]=local(active.b,px,py);for(const b of active.walk)if(b.max.y<=pz+0.45&&u>b.min.x&&u<b.max.x&&-w>b.min.z&&-w<b.max.z)top=Math.max(top,b.max.y)}pz=top}
  let best=null,bd=40;
  for(const i of near(px,py)){const b=data.buildings[i],d=Math.hypot(b[0]-Math.sin(b[2])*8-px,b[1]+Math.cos(b[2])*8-py);if(d<bd){bd=d;best=i}}
  if(!active||Math.hypot(active.b[0]-Math.sin(active.b[2])*8-px,active.b[1]+Math.cos(active.b[2])*8-py)>bd+4)setActive(bd<30?best:null);
  if(active)for(const d of active.doors){const u=d.o.userData,t=Math.min(dt*5,1);
    if(u.door==='swing')d.o.rotation.y+=((d.r+(d.open?u.angle:0))-d.o.rotation.y)*t;else d.o.position.y+=((d.y+(d.open?u.lift:0))-d.o.position.y)*t;
    d.o.updateMatrix()}
  cam.position.set(px,pz+1.65,-py);cam.rotation.set(pitch,yaw,0,'YXZ');R.render(scene,cam)});
}catch(e){ui.textContent='تعذر التحميل: '+e.message;console.error(e)}
</script></body></html>"""
open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(HTML)
with open(os.path.join(out, "start.bat"), "w") as f:
    f.write('@echo off\ncd /d "%%~dp0"\nstart "" http://localhost:8000\n"%s" -m http.server 8000 --bind 127.0.0.1\npause\n' % sys.executable)
print("DONE", out, "villas:", len(buildings))
