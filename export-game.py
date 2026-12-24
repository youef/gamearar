"""Export the current Blender city to a compact instanced WebGL scene."""
import bpy, json, math, os, time

scene = bpy.context.scene
deps = bpy.context.evaluated_depsgraph_get()
meshes, objects, cache = [], [], {}
start = time.time()
def rounded(v):
    return [round(float(x), 4) for x in v]

def export_mesh(me, mats):
    me.calc_loop_triangles()
    vertices = []
    for tri in me.loop_triangles:
        mat = mats[tri.material_index] if tri.material_index < len(mats) else None
        color = list(mat.diffuse_color[:3]) if mat else [0.6, 0.6, 0.6]
        normal = tri.normal
        for idx in tri.vertices:
            vertices.extend(rounded(me.vertices[idx].co))
            vertices.extend(rounded(normal))
            vertices.extend(rounded(color))
    if not vertices:
        return None
    meshes.append(vertices)
    return len(meshes)-1

for o in scene.objects:
    if o.type not in {'MESH','CURVE'} or o.hide_render:
        continue
    if any(c.name.startswith(('18_', '19_', '22_')) for c in o.users_collection):
        continue
    kind = 'other'
    cols = [c.name for c in o.users_collection]
    if any(c.startswith(('09_', '13_','14_')) for c in cols): kind = 'building'
    if any(c.startswith('01_') for c in cols): kind = 'terrain'
    if any(c.startswith(('07_', '08_', '15_')) for c in cols): kind = 'ground'
    if any(c.startswith(('03_', '04_', '05_', '06_', '10_', '11_')) for c in cols): kind = 'road'
    if o.type == 'MESH':
        mats = [slot.material for slot in o.material_slots]
        key = (o.data.as_pointer(), tuple(m.name if m else '' for m in mats))
        if key not in cache:
            cache[key] = export_mesh(o.data, mats)
        idx = cache[key]
    else:
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        idx = export_mesh(me, [slot.material for slot in ev.material_slots])
        ev.to_mesh_clear()
    if idx is None: continue
    matrix = o.matrix_world
    # WebGL expects column-major matrices.
    transform = [round(matrix[r][c], 5) for c in range(4) for r in range(4)]
    corners = [matrix @ __import__('mathutils').Vector(p) for p in o.bound_box]
    lo = [min(p[i] for p in corners) for i in range(3)]
    hi = [max(p[i] for p in corners) for i in range(3)]
    objects.append([idx, transform, rounded(lo), rounded(hi), kind])

out = os.path.join(os.path.dirname(bpy.data.filepath), 'game-scene.json')
with open(out, 'w', encoding='utf-8') as f:
    json.dump({'meshes':meshes, 'objects':objects}, f, separators=(',',':'))
print('GAME EXPORT',len(meshes),len(objects),os.path.getsize(out),'seconds',time.time()-start)
