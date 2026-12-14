"""Fit scanned portraits to the common Mixamo bind space."""
from pathlib import Path
import json
import hashlib
import math
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from character_skin import read_coords, transform_vertices, ramp, body_weights, spherical_transfer

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'.local/wp2'
CACHE=BASE/'fit'
PALETTE={'razer':'ecb38e','tatum':'d18a58','george':'bd7044','white':'d18453',
         'pritchard':'efa784','hauser':'efb28e','queta':'633423'}
STUDIO_HEADS={
    # width / depth / height / y offset / oblique cut at neck center
    'george':(.308,.316,.320,-.006,.204),
    'white':(.273,.32,.312,-.007,.206),
    'pritchard':(.295,.337,.316,-.005,.208),
    'hauser':(.32,.343,.320,-.004,.220),
    'queta':(.312,.318,.326,-.006,.211)}
HEAD={'razer': dict(dx=.015,sx=.278,dy=-.015,sy=.285,z=1.478,sz=.281),
      'tatum': dict(dx=0,sx=.274,dy=.001,sy=.282,z=1.481,sz=.269)}


def source(name):
    info=json.loads((CACHE/(name+'.json')).read_text(encoding='utf8'))
    master=CACHE/(name+'.blend')
    with master.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=info['cacheSha256']:
            raise ValueError('Changed fit cache '+name)
    if info['cleanup']['boundaryEdges']>100 or not info.get('albedoResolution'):
        raise ValueError('Unsafe master for fitting '+name)
    with bpy.data.libraries.load(str(master),link=False) as (available,loaded):
        loaded.objects=['sculpt_'+name]
    obj=loaded.objects[0]
    bpy.context.collection.objects.link(obj)
    obj.data.uv_layers.active.name='Surface'
    bpy.context.view_layer.update()
    return obj


def slice_surface(o,where,normal,inside=False):
    bm=bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
        dist=1e-7,plane_co=where,plane_no=normal,clear_inner=inside,clear_outer=not inside)
    cut=[v for v in bm.verts if abs((v.co-Vector(where)).dot(Vector(normal)))<1.e-6]
    bmesh.ops.remove_doubles(bm,verts=cut,dist=.000025)
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()


def remove_plinth(o):
    # A hollow bust is one piece before cutting. After the cut, keep only
    # the surface connected to the crown and discard the internal liner.
    bm=bmesh.new()
    bm.from_mesh(o.data)
    top=max(bm.verts,key=lambda v:v.co.z)
    top.tag=True
    visited=[top]
    for v in visited:
        for e in v.link_edges:
            other=e.other_vert(v)
            if not other.tag:
                other.tag=True
                visited.append(other)
    if len(visited)<.53*len(bm.verts):
        raise ValueError('Disconnected cranium on '+o.name)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.tag],context='VERTS')
    # Close small non-manifold cracks and the inner return when the shell
    # is connected above the cut. Only the outside contour joins the neck.
    loose=[e for e in bm.edges if not e.link_faces]
    if loose:bmesh.ops.delete(bm,geom=loose,context='EDGES')
    fins=[e for e in bm.edges if len(e.link_faces)>2]
    if fins:
        tiny=set()
        for e in fins:
            for f in e.link_faces:
                if any(other.is_boundary for other in f.edges):tiny.add(f)
        if tiny:bmesh.ops.delete(bm,geom=list(tiny),context='FACES')
    edges={e for e in bm.edges if e.is_boundary}
    loops=[]
    while edges:
        current=[edges.pop()]
        for edge in current:
            for v in edge.verts:
                for neighbor in v.link_edges:
                    if neighbor in edges:
                        edges.remove(neighbor)
                        current.append(neighbor)
        loops.append(current)
    loops.sort(key=lambda c:sum(e.calc_length() for e in c),reverse=True)
    for inner in loops[1:]:
        fill=bmesh.ops.holes_fill(bm,edges=inner,sides=0)
        uv=bm.loops.layers.uv.active
        if uv:
            for f in fill['faces']:
                for loop in f.loops:loop[uv].uv=(0.,0.)
        if len(inner)>50:
            # Recess the hidden cap inside the head.
            for v in set(v for e in inner for v in e.verts):v.co.z+=.012
        if fill['faces']:bmesh.ops.triangulate(bm,faces=fill['faces'])
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()


def fit_head(name):
    obj=source(name)
    if name in STUDIO_HEADS:
        sx,sy,sz,dy,cut=STUDIO_HEADS[name]
        slice_surface(obj,(0,0,cut),(0,-.24,1),True)
        remove_plinth(obj)
        def fit(q):
            x,y,z=q.T
            pos=y*sy+dy
            if name in ('white','hauser','pritchard'):
                neck=np.clip((cut+.25-z)/.19,0,1)
                neck=neck*neck*(3-2*neck)
                pos-=neck*(.020 if name=='pritchard' else .011)
            return np.column_stack((x*sx,pos,1.54+(z-cut)*sz))
        transform_vertices(obj,fit)
        obj.name='HeadSculpt'
        ring_stats(obj)
        return obj
    spec=HEAD[name]
    def replace(v):
        a=v.copy()
        a[:,0]=(v[:,0]+spec['dx'])*spec['sx']
        a[:,1]=v[:,1]*spec['sy']+spec['dy']
        a[:,2]=v[:,2]*spec['sz']+spec['z']
        return a
    transform_vertices(obj,replace)
    # Avoid cutting through the chin on the front of the sloping scan base.
    slice_surface(obj,(0,spec['dy'],1.535 if name=='razer' else 1.540),(0,-.205,1),True)
    obj.name='HeadSculpt'
    return obj


def facial_field(obj,name):
    # Ellipsoidal source of shading directions independent of hair, eyelids
    # or a particular browser's default normal reconstruction.
    def smooth(v,a,b):
        m=np.clip((v-a)/(b-a),0,1)
        return m*m*(3-2*m)
    def mask(coords):
        x,y,z=coords.T
        win=smooth(y,-.021,-.074)*smooth(abs(x),.079,.057)*smooth(z,1.539,1.577)
        win*=smooth(z,1.704 if name=='razer' else 1.732,1.653 if name=='razer' else 1.693)
        # Under the nose and lips retain some contour under a moving key.
        features=smooth(abs(x),.031,.009)*smooth(z,1.56,1.60)*smooth(z,1.66,1.629)
        return (.74-.27*features)*win
    return spherical_transfer(obj,(0,-.008,1.634),(.092,.116,.115),mask,
                              nape=None if name=='razer' else .005,
                              collar={'razer':-.016,'tatum':.005}.get(name))


def boundary(obj):
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    pairs=[tuple(v.index for v in e.verts) for e in bm.edges if e.is_boundary]
    bm.free()
    adjacent={}
    for a,b in pairs:
        adjacent.setdefault(a,[]).append(b)
        adjacent.setdefault(b,[]).append(a)
    groups=[]
    while adjacent:
        start=next(iter(adjacent))
        ids=[start]
        while True:
            links=adjacent.pop(ids[-1])
            if len(links)!=2:
                raise ValueError('Open or branched boundary '+obj.name)
            nxt=next((p for p in links if p in adjacent),None)
            if nxt is None:
                break
            ids.append(nxt)
        groups.append(ids)
    return sorted(groups,key=len,reverse=True)


def ring_stats(o):
    v=read_coords(o)
    for ids in boundary(o):
        q=v[ids]
        print(o.name,'cut',len(ids),q.min(axis=0).round(4),q.max(axis=0).round(4))


def solid(title,colour,roughness=.73,alpha=1.):
    material=bpy.data.materials.new(title)
    material.use_nodes=True
    node=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    def channel(i):
        x=int(colour[i:i+2],16)/255.
        return ((x+.055)/1.055)**2.4 if x>.04045 else x/12.92
    node.inputs['Base Color'].default_value=tuple(channel(i) for i in (0,2,4))+(1.,)
    node.inputs['Roughness'].default_value=roughness
    if alpha<1:
        node.inputs['Alpha'].default_value=alpha
        material.surface_render_method='BLENDED'
        material.use_backface_culling=True
    return material


def fit_hat():
    obj=source('hat')
    obj.name='CowboyHat'
    def place(q):
        x,y,z=q.T
        return np.column_stack(((y+.002)*.465,-x*.445-.009,1.701+.401*z+.019*x))
    transform_vertices(obj,place)
    return obj


def fit_frames():
    obj=source('frames')
    obj.name='Acetate'
    mesh=obj.data
    # The generated lens and acetate share topology. Assign transmissive
    # material by the rebaked surface ID. Preserve all original rim geometry.
    img=next(n.image for n in mesh.materials[0].node_tree.nodes if n.type=='TEX_IMAGE')
    w,h=img.size
    pixels=np.empty(w*h*4,dtype=np.float32)
    img.pixels.foreach_get(pixels)
    pixels=pixels.reshape(h,w,4)
    uvs=mesh.uv_layers.active.data
    mesh.materials.clear()
    mesh.materials.append(solid('Black acetate','141314',.27))
    mesh.materials.append(solid('Optical glass','b9ddd4',.14,.052))
    for face in mesh.polygons:
        p=face.center
        u,v=sum((uvs[i].uv for i in face.loop_indices),Vector((0.,0.)))/len(face.loop_indices)
        if p.y<-.147 and abs(p.x)>.033 and pixels[int(v*h)%h,int(u*w)%w,1]>.26:
            face.material_index=1
    def temples(q):
        x,y,z=q.T
        a=q.copy()
        f=np.maximum(0,y+.12)
        a[:,0]=.178*(x+.001)+np.sign(x)*(.037*f+.004*np.clip(1-((y-.45)/.35)**2,0,1))
        a[:,1]=-.1165+.146*(y+.205)
        a[:,2]=1.619+.175*z-.008*f
        return a
    transform_vertices(obj,temples)
    return obj
