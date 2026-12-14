"""Prepare high-poly image-to-3D masters for fitting. Work in metre-like Z-up coordinates."""
from pathlib import Path
import bpy
import bmesh
import numpy as np
import hashlib
import json
import sys
import time
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / '.local/wp2'
MASTER = BASE / 'masters'
CACHE = BASE / 'fit'
TARGETS = {'razer': 198000, 'tatum': 129000, 'uniform': 151000, 'frames': 24500, 'hat': 52000}
REFERENCES = {'razer': 'razer-nospecs', 'tatum': 'tatum-head', 'uniform':'uniform-fit',
              'frames': 'frames-open', 'hat': 'cowboy-hat'}
STUDIO={'george':155000,'white':84000,'pritchard':85000,'hauser':85000,'queta':104000,'lucky':120000}
TARGETS.update(STUDIO)
REFERENCES.update({p:p+('-head' if p!='lucky' else '-sculpt') for p in STUDIO})


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def activate(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def bounds(mesh):
    array = np.empty((len(mesh.vertices),3), dtype=np.float32)
    mesh.vertices.foreach_get('co',array.ravel())
    return [array.min(axis=0).tolist(), array.max(axis=0).tolist()]


def stats(mesh):
    return dict(vertices=len(mesh.vertices),triangles=len(mesh.loop_triangles),bounds=bounds(mesh))


def weld_surface(master):
    """Hy3D splits the mesh into thousands of UV charts. Reindex by position
    before collapse or chart boundaries turn into open, disconnected triangles."""
    raw=master.data
    n=len(raw.polygons)
    assert len(raw.loops)==3*n
    xyz=np.empty((len(raw.vertices),3),dtype=np.float32)
    raw.vertices.foreach_get('co',xyz.ravel())
    uv_to_pos=np.empty(3*n,dtype=np.int32)
    raw.loops.foreach_get('vertex_index',uv_to_pos)
    unique,idx=np.unique(xyz,axis=0,return_inverse=True)
    indices=idx.reshape(-1)[uv_to_pos].astype(np.int32)
    geo=bpy.data.meshes.new('Retopology')
    geo.vertices.add(len(unique))
    geo.vertices.foreach_set('co',unique.ravel())
    geo.loops.add(len(indices))
    geo.loops.foreach_set('vertex_index',indices)
    geo.polygons.add(n)
    geo.polygons.foreach_set('loop_start',np.arange(0,3*n,3,dtype=np.int32))
    geo.update(calc_edges=True)
    geo.validate()
    obj=bpy.data.objects.new(master.name+'_fit',geo)
    bpy.context.collection.objects.link(obj)
    print('Position weld:',len(xyz),'->',len(unique),flush=True)
    activate(obj)
    return obj


def transfer_albedo(master,obj,part):
    size={'hat':2048,'frames':1024}.get(part,4096)
    # Repack the reduced mesh, retaining detail across the high-poly UV cuts.
    activate(obj)
    obj.data.uv_layers.new(name='Surface')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.12, island_margin=.0027,margin_method='ADD',
                             area_weight=.15,correct_aspect=True,scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('Unwrapped',part,flush=True)
    if part in STUDIO:
        # The orthographic texture plates are authored against the original
        # mesh. Bake in normalized rest space, before the armature is attached.
        sys.path.insert(0,str(ROOT/'scripts'))
        from character_uniform import corners_of
        corners_of(obj).tofile(CACHE/(part+'-chart.bin'))
        if not (BASE/'images'/(part+'-projection.png')).exists():
            return 0
        subprocess.run(['node',str(ROOT/'scripts/paint-sculpt.mjs'),part],cwd=ROOT,check=True)
        target=bpy.data.materials.new(part+'_Surface')
        target.use_nodes=True
        obj.data.materials.append(target)
        tree=target.node_tree
        tex=tree.nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(str(CACHE/(part+'-albedo.png')))
        bsdf=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
        tree.links.new(tex.outputs[0],bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value=.78
        return size
    for mat in master.data.materials:
        tree=mat.node_tree
        bsdf=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
        tex=bsdf.inputs['Base Color'].links[0].from_socket
        emitter=tree.nodes.new('ShaderNodeEmission')
        tree.links.new(tex,emitter.inputs[0])
        output=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
        tree.links.new(emitter.outputs[0],output.inputs[0])
    target=bpy.data.materials.new(part+'_Surface')
    target.use_nodes=True
    obj.data.materials.append(target)
    tree=target.node_tree
    dest=tree.nodes.new('ShaderNodeTexImage')
    img=bpy.data.images.new(part+'_BaseColor',width=size,height=size,alpha=False)
    img.colorspace_settings.name='sRGB'
    dest.image=img
    tree.nodes.active=dest
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=1
    scene.render.bake.use_selected_to_active=True
    master.select_set(True)
    depth={'frames':.0016,'uniform':.003,'hat':.003,'razer':.0095}.get(part,.0038)
    status=bpy.ops.object.bake(type='EMIT',margin=8,margin_type='EXTEND',
        use_selected_to_active=True,cage_extrusion=depth,max_ray_distance=depth*2.5,use_clear=True)
    if 'FINISHED' not in status:
        raise RuntimeError('No albedo on '+part)
    img.filepath_raw=str(CACHE/(part+'-albedo.png'))
    img.file_format='PNG'
    img.save()
    img.pack()
    bsdf=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    tree.links.new(dest.outputs[0],bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value=.77
    return size


def strip_islands(bm,part):
    """Drop disconnected dust, never drop the arms or rims on an accessory."""
    for v in bm.verts:
        v.tag = False
    remove, sizes = [], []
    for start in bm.verts:
        if start.tag:
            continue
        start.tag = True
        found = [start]
        for v in found:
            for e in v.link_edges:
                o = e.other_vert(v)
                if not o.tag:
                    o.tag = True
                    found.append(o)
        sizes.append(len(found))
        if len(found)<(10 if part=='frames' else 24):
            remove.extend(found)
    if remove:
        bmesh.ops.delete(bm,geom=remove,context='VERTS')
    return dict(components=len(sizes),largest=sorted(sizes,reverse=True)[:10],dust=len(remove))


def clean(mesh,part):
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-8)
    islands=strip_islands(bm,part)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    islands['boundaryEdges']=sum(e.is_boundary for e in bm.edges)
    islands['degenerates']=sum(f.calc_area()<1e-16 for f in bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate()
    mesh.update()
    return islands


def prepare(part):
    path = BASE/'studio'/part/'shape.glb' if part in STUDIO else MASTER / (part+'.glb')
    if not path.is_file():
        raise FileNotFoundError(path)
    info = dict(masterSha256=digest(path),part=part,source=path.name,blender=bpy.app.version_string,
                inputImage=REFERENCES[part]+'.png',inputSha256=digest(BASE/'images'/(REFERENCES[part]+'.png')))
    if part in STUDIO:
        request=json.loads((path.parent/'request.json').read_text(encoding='utf8'))
        assert request['source']==info['inputSha256'] and request['outputs'][0]['sha256']==info['masterSha256']
        info['generation']=request
    start=time.monotonic()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path),import_pack_images=True,merge_vertices=True)
    items=[obj for obj in bpy.context.scene.objects if obj.type=='MESH']
    if not items or any(obj.find_armature() for obj in items):
        raise ValueError('Expected a static high-resolution mesh')
    for obj in items:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=items[0]
    if len(items)>1:
        bpy.ops.object.join()
    obj=bpy.context.view_layer.objects.active
    world=obj.matrix_world.copy()
    obj.parent=None
    obj.matrix_world=world
    activate(obj)
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    obj.name='sculpt_'+part
    obj.data.name=part+'_retained'
    info['sourceMesh']=stats(obj.data)
    maps={}
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type=='TEX_IMAGE' and node.image:
                image=node.image
                maps[image.name]=list(image.size)
    info['images']=maps
    info['uvLayers']=[uv.name for uv in obj.data.uv_layers]
    print('Loaded',info,flush=True)
    if part not in STUDIO and (not info['uvLayers'] or not maps):
        raise ValueError('Missing surface texture or UV layer')
    CACHE.mkdir(exist_ok=True,parents=True)
    master=obj
    master.name='high_'+part
    if part in STUDIO:
        obj=master
        low,high=[np.array(p) for p in bounds(obj.data)]
        center=(low+high)*.5
        center[2]=low[2]
        xyz=np.empty((len(obj.data.vertices),3),dtype=np.float32)
        obj.data.vertices.foreach_get('co',xyz.ravel())
        xyz[:]=(xyz-center)/(high[2]-low[2])
        obj.data.vertices.foreach_set('co',xyz.ravel())
        obj.data.validate()
        obj.data.update()
    else:
        obj=weld_surface(master)
    obj.name='sculpt_'+part
    info['welded']=stats(obj.data)
    triangles=info['welded']['triangles']
    if triangles>TARGETS[part]:
        dec=obj.modifiers.new('Preserve sculpt ridges','DECIMATE')
        dec.decimate_type='COLLAPSE'
        dec.ratio=TARGETS[part]/triangles
        dec.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=dec.name)
    info['cleanup']=clean(obj.data,part)
    print('Clean',info['cleanup'],flush=True)
    if info['cleanup']['boundaryEdges']>100:
        raise ValueError('Open edges after reduction. Do not fit this mesh.')
    bpy.ops.object.shade_smooth()
    info['fittedSource']=stats(obj.data)
    if info['fittedSource']['triangles']<3000:
        raise ValueError('Suspiciously sparse source mesh')
    info['albedoResolution']=transfer_albedo(master,obj,part)
    if part in STUDIO:
        if not info['albedoResolution']:raise FileNotFoundError('Missing color projection for '+part)
        info['projectionSha256']=digest(BASE/'images'/(part+'-projection.png'))
    for o in list(bpy.context.scene.objects):
        if o!=obj:
            bpy.data.objects.remove(o,do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.context.preferences.filepaths.save_version=0
    CACHE.mkdir(exist_ok=True,parents=True)
    target=CACHE/(part+'.blend')
    bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=False)
    info['cacheSha256']=digest(target)
    info['seconds']=round(time.monotonic()-start,2)
    (CACHE/(part+'.json')).write_text(json.dumps(info,indent=2),encoding='utf8')
    print('Prepared',part,info['fittedSource'],info['cleanup'],info['seconds'],flush=True)


if __name__=='__main__':
    for name in sys.argv[sys.argv.index('--')+1:]:
        prepare(name)
