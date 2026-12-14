"""Skin fitted surfaces to the WP1 bind pose, keeping the original finger influences."""
import bpy
import bmesh
from mathutils import Matrix
from math import hypot, sqrt
import numpy as np


def ramp(v, a, b):
    t=max(0.,min(1.,(v-a)/(b-a)))
    return t*t*(3-2*t)


def merge(a,b,t):
    if t<=0:
        return a
    if t>=1:
        return b
    out={k:v*(1-t) for k,v in a.items()}
    for k,v in b.items():
        out[k]=out.get(k,0.)+v*t
    return out


def neck_weights(co):
    # Near the beard, track the jaw. At the nape distribute the twist
    # through a longer band so the head turn does not hinge on the seam.
    x,y,z=co
    posterior=ramp(y,-.036,.035)
    t=ramp(z,1.483,1.552+.065*posterior)
    return {'Neck':1-t,'Head':t}


def body_weights(co):
    # Distances refer to the metre-scale rest space of Ch42. The transition
    # across the crotch stays on Hips until each trouser leg separates.
    x,y,z=co
    side='Left' if x>=0 else 'Right'
    a=abs(x)
    hips={'Hips':1.}
    if z<.966:
        foot={side+'Foot':1.}
        toes=merge(foot,{side+'ToeBase':1.},ramp(-y,.077,.166)*ramp(z,.15,.035))
        shin=merge(toes,{side+'Leg':1.},ramp(z,.094,.173))
        blended=merge(shin,{side+'UpLeg':1.},ramp(z,.427,.585))
        return merge(blended,hips,ramp(z,.816,.96)*(1-ramp(a,.00,.082)*.13)+
                     (1-ramp(a,.005,.074))*ramp(z,.742,.883)*.66)
    thorax=merge(hips,{'Spine':1.},ramp(z,.961,1.12))
    thorax=merge(thorax,{'Spine1':1.},ramp(z,1.109,1.244))
    thorax=merge(thorax,{'Spine2':1.},ramp(z,1.218,1.382))
    if z<1.205:
        return thorax
    neck=neck_weights(co)
    thorax=merge(thorax,neck,ramp(z,1.429,1.51)*(1-ramp(a,.062,.106)))
    # Let the collar lift along with the clavicle. Keep the front print
    # on the thorax, below the armhole.
    shoulder=ramp(a,.054,.173)*ramp(z,1.284,1.486)
    clav=merge(thorax,{side+'Shoulder':1.},shoulder)
    upper=merge({side+'Arm':1.},{side+'ForeArm':1.},ramp(a,.386,.535))
    hinge=ramp(a,.123+.037*ramp(z,1.45,1.32),.252)*ramp(z,1.236,1.362)
    return merge(clav,upper,hinge)


def transform_vertices(obj,f):
    coords=read_coords(obj)
    dest=np.asarray(f(coords),dtype=np.float32)
    assert dest.shape==coords.shape and np.isfinite(dest).all()
    obj.data.vertices.foreach_set('co',dest.ravel())
    obj.data.update()


def read_coords(o):
    array=np.empty((len(o.data.vertices),3),dtype=np.float32)
    o.data.vertices.foreach_get('co',array.ravel())
    return array


def bind(obj,rig,weights=None,bone=None):
    # The vertices are in Z-up world space before this conversion. Apply the
    # FBX basis once, so Mixamo's centimetre root tracks still work unchanged.
    assert obj.parent is None
    obj.data.transform(rig.matrix_world.inverted()@obj.matrix_world)
    obj.parent=rig
    obj.matrix_parent_inverse=Matrix.Identity(4)
    obj.matrix_basis=Matrix.Identity(4)
    deform=obj.modifiers.new('WP1 Mixamo','ARMATURE')
    deform.object=rig
    def create(name):
        joint='mixamorig:'+name
        if joint not in rig.data.bones:
            raise ValueError('Unmapped joint '+joint)
        return obj.vertex_groups.new(name=joint)
    if bone:
        create(bone).add(list(range(len(obj.data.vertices))),1.,'REPLACE')
        return
    if weights is None or len(weights)!=len(obj.data.vertices):
        raise ValueError('Invalid weight array '+obj.name)
    groups={}
    for i,skin in enumerate(weights):
        ranked=sorted(((v,k) for k,v in skin.items() if v>1e-6),reverse=True)[:4]
        total=sum(v for v,k in ranked)
        if total<1e-6:
            raise ValueError(f'No binding at vertex {i}')
        for v,k in ranked:
            if k not in groups:
                groups[k]=create(k)
            groups[k].add([i],float(v/total),'REPLACE')


def hands_from_base(base,limit=.595):
    """Retain Mixamo surfaces, bind groups and rest vertices through the forearm."""
    obj=base.copy()
    obj.data=base.data.copy()
    obj.name='Fingers'
    bpy.context.collection.objects.link(obj)
    matrix=base.matrix_world.copy()
    obj.parent=None
    obj.matrix_world=Matrix.Identity(4)
    obj.modifiers.clear()
    obj.data.transform(matrix)
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if abs(v.co.x)<limit],context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    weights=[]
    for v in obj.data.vertices:
        w={obj.vertex_groups[g.group].name.split(':')[-1]:g.weight for g in v.groups if g.weight>0}
        weights.append(w)
    obj.vertex_groups.clear()
    obj.data.materials.clear()
    return obj,weights


def spherical_transfer(obj,center,radii,mask,nape=None,collar=None):
    """Sample an analytic round normal field at the actual face vertices.
    Blend only on the facial mask. Keep the crest, ears and nape geometric.
    Store custom split normals in the final skinned object's local basis.
    """
    verts=read_coords(obj)
    world=obj.matrix_world
    transform=np.array(world.to_3x3(),dtype=float)
    coords=verts@transform.T + np.asarray(world.translation)
    radius=np.asarray(radii)
    patch=(coords-np.asarray(center))/radius
    radial=patch/np.maximum(1e-8,np.linalg.norm(patch,axis=1,keepdims=True))
    local=radial@transform
    local/=np.maximum(1e-8,np.linalg.norm(local,axis=1,keepdims=True))
    weights=np.asarray(mask(coords),dtype=float).reshape(-1,1)
    if (weights>.4).sum()<300 or weights.max()>1 or weights.min()<0:
        raise ValueError('Facial transfer mask misses the mesh')
    mesh=obj.data
    n=np.empty_like(verts)
    mesh.vertices.foreach_get('normal',n.ravel())
    out=local*weights+n*(1-weights)
    if nape is not None:
        # Smooth the high aspect ratio triangles of the bridged nape
        # without changing the beard, ear, neck tendon or hair normals.
        x,y,z=coords.T
        def smooth(v,a,b):
            t=np.clip((v-a)/(b-a),0,1)
            return t*t*(3-2*t)
        band=smooth(z,1.472,1.509)*smooth(z,1.600,1.560)*smooth(y,.007,.038)*smooth(abs(x),.077,.059)
        neck=np.column_stack((x,y-nape-.12*(z-1.524),np.full_like(z,-.007)))@transform
        neck/=np.maximum(1e-8,np.linalg.norm(neck,axis=1,keepdims=True))
        out+=.89*band[:,None]*(neck-out)
    if collar is not None:
        # Split normals on the long bridge triangles otherwise form wedges
        # at the throat when the shoulder light crosses the collar seam.
        x,y,z=coords.T
        def ease(value,a,b):
            u=np.clip((value-a)/(b-a),0,1)
            return u*u*(3-2*u)
        dy=y-collar
        radial=np.hypot(x,dy)
        weight=ease(z,1.448,1.495)*ease(z,1.556,1.529)
        weight*=ease(radial,.076,.062)*ease(radial,.028,.043)
        throat=np.column_stack((x,dy,np.full_like(z,-.002)))@transform
        throat/=np.maximum(1e-8,np.linalg.norm(throat,axis=1,keepdims=True))
        out+=.96*weight[:,None]*(throat-out)
    out/=np.maximum(1e-8,np.linalg.norm(out,axis=1,keepdims=True))
    if not np.isfinite(out).all():
        raise ValueError('Invalid normal field')
    mesh.normals_split_custom_set_from_vertices(out.tolist())
    mesh.update()
    return dict(affected=int((weights>.01).sum()),core=int((weights>.4).sum()),
                maxStrength=float(weights.max()),meanStrength=float(weights[weights>.01].mean()),
                splitNormals=mesh.has_custom_normals)
