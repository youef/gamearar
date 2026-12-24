"""Extract the villa exterior, building footprints, roads and green areas."""
import bpy, math, json, os
from mathutils import Vector

def rnd(v): return [round(float(x), 4) for x in v]
def color(m): return list(m.diffuse_color[:3]) if m else [0.65,0.6,0.5]
def triangles(me, matrix, mats, shift_y=0):
    me.calc_loop_triangles()
    out=[]
    for tri in me.loop_triangles:
        p=[matrix @ me.vertices[i].co for i in tri.vertices]
        for v in p: v.y-=shift_y
        n=(p[1]-p[0]).cross(p[2]-p[0]).normalized()
        c=color(mats[tri.material_index] if tri.material_index<len(mats) else None)
        for v in p: out.extend(rnd(v)+rnd(n)+rnd(c))
    return out

villa=bpy.data.objects['VILLA_0001']
inv=villa.matrix_world.inverted()
use={'front0','band','front1','panel','panelwin','pilaster','glass','frame','side','side1',
     'sidewin','back','backwin','backdoor','roof','mid','parapet','parapet2','maindoor','roller_box'}
exterior=[]
for o in villa.children:
    name=o.name.split('_',1)[1].rsplit('_',1)[0]
    if o.type=='MESH' and name in use:
        exterior.extend(triangles(o.data,inv @ o.matrix_world,[s.material for s in o.material_slots],6.55))

def hull(points):
    p=sorted(set((round(x,3),round(y,3)) for x,y in points))
    if len(p)<3:return p
    def turn(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    low=[]; high=[]
    for q in p:
        while len(low)>1 and turn(low[-2],low[-1],q)<=0:low.pop()
        low.append(q)
    for q in reversed(p):
        while len(high)>1 and turn(high[-2],high[-1],q)<=0:high.pop()
        high.append(q)
    return low[:-1]+high[:-1]
def rectangle(points):
    h=hull(points)
    if len(h)<3:return None
    best=None
    for a,b in zip(h,h[1:]+h[:1]):
        angle=math.atan2(b[1]-a[1],b[0]-a[0]); c=math.cos(angle); s=math.sin(angle)
        u=[x*c+y*s for x,y in h]; v=[-x*s+y*c for x,y in h]
        w=max(u)-min(u); d=max(v)-min(v); area=w*d
        if best is None or area<best[0]:
            x=(min(u)+max(u))/2; y=(min(v)+max(v))/2
            best=(area,x*c-y*s,x*s+y*c,angle,w,d)
    return best[1:]

buildings=[]
for o in bpy.data.collections['09_BUILDINGS_PROCEDURAL'].objects:
    box=[Vector(v) for v in o.bound_box]
    a=box[0]; b=box[6]; center=o.matrix_world @ ((a+b)*0.5)
    buildings.append([round(center.x,3),round(center.y,3),round(o.rotation_euler.z,5),
                      round(abs((b.x-a.x)*o.scale.x),3),round(abs((b.y-a.y)*o.scale.y),3),
                      round(abs((b.z-a.z)*o.scale.z),3)])
for o in bpy.data.collections['09_BUILDINGS_OSM'].objects:
    if o.type!='MESH':continue
    points=[o.matrix_world @ v.co for v in o.data.vertices]
    rect=rectangle([(p.x,p.y) for p in points])
    if not rect:continue
    x,y,a,w,d=rect
    if w<2 or d<2:continue
    h=max(p.z for p in points)-min(p.z for p in points)
    buildings.append([round(x,3),round(y,3),round(a,5),round(w,3),round(d,3),round(h,3)])

roads=[]
for col in bpy.data.collections:
    if not col.name.startswith(('03_','04_','05_','06_INTERSECTIONS_GAPFIX')):continue
    level=0 if col.name.startswith('05_') else 2 if col.name.startswith('03_') else 1
    for o in col.objects:
        if o.type!='CURVE':continue
        width=float(o.get('width_m', 6 if level==0 else 10))
        for sp in o.data.splines:
            if sp.type!='POLY':continue
            pts=[o.matrix_world @ Vector(p.co[:3]) for p in sp.points]
            if len(pts)>1:roads.append([round(width,2),level,[[round(p.x,2),round(p.y,2),round(p.z,3)] for p in pts]])

# Merge green polygons into spatial tiles.
green={}
for o in bpy.data.collections['12_GREEN_AREAS'].objects:
    if o.type!='MESH':continue
    key=(math.floor(o.location.x/1000),math.floor(o.location.y/1000))
    # Some polygons use world coordinates and have an identity transform.
    if o.location.length<0.01 and len(o.data.vertices):
        p=o.matrix_world @ o.data.vertices[0].co
        key=(math.floor(p.x/1000),math.floor(p.y/1000))
    buf=green.setdefault(key,[])
    buf.extend(triangles(o.data,o.matrix_world,[s.material for s in o.material_slots]))

out={'villa':exterior,'buildings':buildings,'roads':roads,'green':list(green.values())}
path=os.path.join(os.path.dirname(bpy.data.filepath),'hd-source.json')
with open(path,'w',encoding='utf8') as f:json.dump(out,f,separators=(',',':'))
print('HD SOURCE',len(exterior)//27,len(buildings),len(roads),len(green),os.path.getsize(path),flush=True)
