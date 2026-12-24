"""Run inside Blender (Text Editor > Open > Run Script) with arar_osm.blend open.
Checks and joins the road network, then replaces buildings with the villa design. Saves arar_final.blend."""
import bpy, json, os, math, collections, random

base = os.path.dirname(bpy.data.filepath); sc = bpy.context.scene
els = json.load(open(os.path.join(base, "arar_osm.json"), encoding="utf-8"))["elements"]
tags = {str(e["id"]): e["tags"] for e in els if e["type"] == "way"}
LON, LAT = sc["origin_lonlat"]; KX = 111320 * math.cos(math.radians(LAT)); KY = 110900
xy = lambda g: ((g["lon"] - LON) * KX, (g["lat"] - LAT) * KY)

def drop(prefixes):
    for c in [c for c in bpy.data.collections if c.name.startswith(prefixes)]:
        bpy.data.batch_remove(list(c.objects)); bpy.data.collections.remove(c)

def newcol(name):
    c = bpy.data.collections.new(name); sc.collection.children.link(c); return c

# 1) remove old buildings first: it makes every later step much faster
print("1/4 removing old buildings")
SPECIAL = {"mosque", "school", "hospital", "government", "public", "university", "college", "commercial", "retail", "terminal"}
drop(("09_BUILDINGS_PROCEDURAL", "09_BUILDINGS_V", "06_INTERSECTIONS"))
keep, old = [], []
for c in [c for c in bpy.data.collections if c.name == "09_BUILDINGS_OSM"]:
    for o in c.objects:
        t = tags.get(o.get("osm_id", ""), {})
        (keep if t.get("amenity") or t.get("building") in SPECIAL else old).append(o)
bpy.data.batch_remove(old)

# 2) roads: levels, junction patches, small gaps
print("2/4 checking roads")
objs = {o["osm_id"]: o for o in bpy.data.objects if o.type == "CURVE" and "osm_id" in o}
SKIP = {"footway", "path", "pedestrian", "steps", "cycleway", "proposed", "construction"}
ways = []
for e in els:
    o = objs.get(str(e.get("id"))); h = e["tags"].get("highway")
    if e["type"] == "way" and o and h and h not in SKIP:
        ways.append((o, [xy(g) for g in e["geometry"]], h, e["tags"]))
key = lambda p: (round(p[0], 1), round(p[1], 1))
bridge = lambda t: any(t.get(x) not in (None, "no") for x in ("bridge", "tunnel"))
deg, at, par, grid = collections.Counter(), {}, {}, {}
def find(a):
    while par.setdefault(a, a) != a:
        par[a] = par[par[a]]; a = par[a]
    return a
for i, (o, p, h, t) in enumerate(ways):
    k0 = h.split("_")[0]
    z = 0.6 if bridge(t) else 0.24 if k0 in ("motorway", "trunk", "primary") else 0.22 if k0 in ("secondary", "tertiary") else 0.2
    for suffix, level in (("", z), ("_SW", 0.08), ("_CL", z + 0.04)):
        c = bpy.data.objects.get(o.name + suffix)
        if c:
            for q in c.data.splines[0].points: q.co.z = level
    for j, q in enumerate(p):
        k = key(q); deg[k] += 1 if j in (0, len(p) - 1) else 2
        at.setdefault(k, []).append((o["width_m"], z, o.name, i))
        if j: par[find(key(p[j - 1]))] = find(k)
    for a, b in zip(p, p[1:]):
        n = int(math.dist(a, b) / 20) + 1
        for s in range(n + 1):
            cell = (int((a[0] + (b[0] - a[0]) * s / n) // 50), int((a[1] + (b[1] - a[1]) * s / n) // 50))
            grid.setdefault(cell, set()).add((i, a, b))

def near(p):
    c = (int(p[0] // 50), int(p[1] // 50))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for j, a, b in grid.get((c[0] + dx, c[1] + dy), ()):
                vx, vy = b[0] - a[0], b[1] - a[1]
                t = max(0, min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy or 1)))
                q = (a[0] + t * vx, a[1] + t * vy)
                yield math.dist(p, q), q, j, a

before = len({find(k) for k in deg})
gapcol = newcol("06_INTERSECTIONS_GAPFIX"); gaps = 0
for k, d in deg.items():
    i = at[k][0][3]
    if d != 1 or bridge(ways[i][3]): continue
    found = [n for n in near(k) if n[2] != i and not bridge(ways[n[2]][3])]
    if not found: continue
    dist, q, j, a = min(found, key=lambda n: n[0])
    if not 0.3 < dist < 6: continue
    gaps += 1; par[find(k)] = find(key(a))
    cu = ways[i][0].data.copy(); cu.splines.clear(); s = cu.splines.new("POLY"); s.points.add(1)
    for pt, v in zip(s.points, (k, q)):
        pt.co = (v[0], v[1], at[k][0][1], 1); pt.tilt = math.pi / 2
    g = bpy.data.objects.new("CONNECTOR_%04d" % gaps, cu); gapcol.objects.link(g)
    g["verification"] = "NEEDS_VERIFICATION"; g["gap_m"] = round(dist, 1)

me = bpy.data.meshes.new("JUNCTION_DISC")
me.from_pydata([(math.cos(i * math.tau / 20), math.sin(i * math.tau / 20), 0) for i in range(20)], [], [list(range(20))])
me.materials.append(bpy.data.materials["Asphalt"])
count, col, kinds = 0, None, collections.Counter()
for k, lst in at.items():
    names = {x[2] for x in lst}
    if len(names) < 2: continue
    if count % 800 == 0: col = newcol("06_INTERSECTIONS_%02d" % (count // 800))
    count += 1
    o = bpy.data.objects.new("INTERSECTION_%05d" % count, me); col.objects.link(o)
    r = max(x[0] for x in lst) / 2
    o.location = (k[0], k[1], max(x[1] for x in lst) + 0.006); o.scale = (r, r, 1)
    d = deg[k]; kind = "JOIN" if d < 3 else "T_3WAY" if d == 3 else "CROSS_4WAY" if d == 4 else "MULTI"
    kinds[kind] += 1
    o["Intersection_ID"] = o.name; o["Intersection_Type"] = kind; o["name_ar"] = "تقاطع"; o["name_en"] = "Intersection"
    o["Connected_Roads"] = ",".join(sorted(names)); o["verification"] = "NEEDS_VERIFICATION"
sizes = collections.Counter(find(k) for k in deg)
report = dict(roads=len(ways), junctions=dict(kinds), gaps_fixed=gaps, networks_before=before,
              networks_after=len(sizes), largest_network_share=round(sizes.most_common(1)[0][1] / len(deg), 3))

# 3) one light exterior mesh of the villa, shared by every building
print("3/4 building villa mesh")
verts, faces, mats, slot = [], [], [], []
USE = {"front0", "band", "front1", "panel", "panelwin", "pilaster", "glass", "frame", "side", "side1",
       "sidewin", "back", "backwin", "backdoor", "roof", "mid", "parapet", "parapet2", "maindoor", "roller_box"}
def add(vs, fs, material):
    n = len(verts); verts.extend(vs); faces.extend([[n + i for i in f] for f in fs])
    if material not in mats: mats.append(material)
    slot.extend([mats.index(material)] * len(fs))
template = bpy.data.objects["VILLA_0001"]
for o in template.children:
    name = o.name.split("_", 1)[1].rsplit("_", 1)[0]
    if name in USE:
        l = o.location
        add([(v.co.x + l.x, v.co.y + l.y, v.co.z + l.z) for v in o.data.vertices],
            [list(p.vertices) for p in o.data.polygons], o.data.materials[0])
F = [(3,2,1,0), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]
for x0, x1 in ((3.6, 8.8), (-8.8, -3.6)):
    add([(x, y, z) for z in (0.03, 3.0) for x, y in ((x0, -.06), (x1, -.06), (x1, .02), (x0, .02))], F, bpy.data.materials["V_Roller"])
lod = bpy.data.meshes.new("VILLA_LOD")
lod.from_pydata(verts, [], faces)
for m in mats: lod.materials.append(m)
for p, s in zip(lod.polygons, slot): p.material_index = s
lod.update()

# 4) place villas along real streets without touching roads or each other
print("4/4 placing villas")
HA, HB, DEPTH = 10.3, 8.4, 7.9
taken = {}
def cell(p): return (int(p[0] // 60), int(p[1] // 60))
def overlaps(c, u, ha, hb):
    cx, cy = cell(c)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for c2, u2, a2, b2 in taken.get((cx + dx, cy + dy), ()):
                d = (c2[0] - c[0], c2[1] - c[1])
                for ax in (u, (-u[1], u[0]), u2, (-u2[1], u2[0])):
                    r1 = ha * abs(ax[0]*u[0] + ax[1]*u[1]) + hb * abs(ax[1]*u[0] - ax[0]*u[1])
                    r2 = a2 * abs(ax[0]*u2[0] + ax[1]*u2[1]) + b2 * abs(ax[1]*u2[0] - ax[0]*u2[1])
                    if abs(d[0]*ax[0] + d[1]*ax[1]) > r1 + r2: break
                else:
                    return True
    return False
def take(c, u, ha, hb): taken.setdefault(cell(c), []).append((c, u, ha, hb))
for o in keep:
    pts = [(v.co.x, v.co.y) for v in o.data.vertices]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    take(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2), (1, 0), (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2)
for k in (1, 2, 3):
    v = bpy.data.objects["VILLA_%04d" % k]; a = v.rotation_euler.z; u = (math.cos(a), math.sin(a))
    take((v.location.x - u[1] * DEPTH, v.location.y + u[0] * DEPTH), u, HA, HB)

def on_road(c, u):
    n = (-u[1], u[0])
    for i in range(-4, 5):
        for j in range(-3, 4):
            p = (c[0] + u[0]*HA*i/4 + n[0]*HB*j/3, c[1] + u[1]*HA*i/4 + n[1]*HB*j/3)
            if any(d < ways[w][0]["width_m"] / 2 + 1.5 for d, q, w, a in near(p)): return True
    return False

total, col = 0, None
for o, p, h, t in ways:
    if h not in ("residential", "living_street", "unclassified", "tertiary", "secondary") or bridge(t): continue
    w = o["width_m"]
    for a, b in zip(p, p[1:]):
        L = math.dist(a, b)
        if L < 2 * HA: continue
        d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); s = HA + 2
        while s <= L - HA:
            for side in (1, -1):
                out = (-d[1] * side, d[0] * side)          # away from the road
                u = (out[1], -out[0])                      # villa local +X, local +Y = out
                front = (a[0] + d[0]*s + out[0]*(w/2 + 4.5), a[1] + d[1]*s + out[1]*(w/2 + 4.5))
                c = (front[0] + out[0] * DEPTH, front[1] + out[1] * DEPTH)
                if overlaps(c, u, HA, HB) or on_road(c, u): continue
                if total % 800 == 0:
                    col = newcol("09_BUILDINGS_V_%03d" % (total // 800)); print("   villas:", total)
                total += 1
                v = bpy.data.objects.new("BUILDING_V_%05d" % total, lod); col.objects.link(v)
                v.location = (front[0], front[1], 0); v.rotation_euler.z = math.atan2(u[1], u[0])
                v["Building_ID"] = v.name; v["name_ar"] = "فيلا دوبلكس"; v["name_en"] = "Duplex villa"
                v["villa_lod"] = 1; v["data_source"] = "PROCEDURAL"; v["verification"] = "NEEDS_VERIFICATION"
                take(c, u, HA, HB)
            s += 2 * HA + 1
report.update(villas=total, special_buildings_kept=len(keep))

# play mode: G turns the nearest villa into a full enterable one
t = bpy.data.texts.get("arar_play.py")
if t and "def enter" not in t.as_string():
    enter = '''    def enter(self):
        near=[(math.hypot(o.location.x-self.pos.x,o.location.y-self.pos.y),o.name) for c in bpy.data.collections if c.name.startswith("09_BUILDINGS_V") for o in c.objects]
        if not near or min(near)[0]>25: return
        old=bpy.data.objects[min(near)[1]]; col=bpy.data.collections["23_SAUDI_VILLAS"]
        root=bpy.data.objects.new("VILLA_"+old.name,None); col.objects.link(root)
        root.location=old.location; root.rotation_euler=old.rotation_euler
        parts=[]
        for src in bpy.data.objects["VILLA_0001"].children:
            o=src.copy(); col.objects.link(o); o.parent=root; parts.append(o)
            if "closed" in o:
                z,r=o["closed"]; o.location.z=z; o.rotation_euler.z=r; o["open"]=0
        for items in self.solid.values():
            items[:]=[i for i in items if i[3:]!=(old.name,)]
        bpy.data.objects.remove(old); bpy.context.view_layer.update()
        for o in parts:
            if "door" in o:
                o["closed"]=[o.location.z,o.rotation_euler.z]; self.doors.append(o)
            else:
                if o.get("solid"): add(self.solid,poly(o))
                if o.get("walk"): add(self.walk,poly(o))
'''
    s = t.as_string()
    s = s.replace("    def modal", enter + "    def modal", 1)
    s = s.replace('if event.type=="R": self.use()', 'if event.type=="G": self.enter()\n            elif event.type=="R": self.use()')
    s = s.replace('else: add(self.solid,poly(o))', 'else: add(self.solid,poly(o)+((o.name,) if "villa_lod" in o else ()))')
    s = s.replace("for p,lo,hi in items)", "for p,lo,hi,*_ in items)").replace("R=door", "R=door  G=enter")
    t.clear(); t.write(s)
    exec(compile(s, "arar_play.py", "exec"), {"__name__": "arar_play"})

json.dump(report, open(os.path.join(base, "roads_check.json"), "w"), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base, "arar_final.blend"))
print("DONE", report)
