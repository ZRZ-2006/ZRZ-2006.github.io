"""Register the tailored uniform with the donor skeleton and bridge the cut rings."""
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from math import pi
from character_fit import source, solid, slice_surface, boundary, ring_stats, PALETTE, ROOT, CACHE
from character_skin import bind, read_coords, transform_vertices, body_weights, neck_weights
import subprocess
import hashlib


def tailor(body,name):
    # Reference planes in the HY Studio scan. Replace the scan's head and
    # fingers before aligning the remaining sleeves to the Mixamo bind pose.
    slice_surface(body,(0,0,.901),(0,0,1))
    slice_surface(body,(.331,0,0),(1,0,0))
    slice_surface(body,(-.331,0,0),(-1,0,0))
    def smooth(x,a,b):
        t=np.clip((x-a)/(b-a),0,1)
        return t*t*(3-2*t)
    def register(q):
        x,y,z=q.T
        a=abs(x)
        arm=smooth(a,.092,.151)*smooth(z,.755,.801)
        wrist=smooth(a,.286,.331)*arm
        collar=smooth(z,.874,.901)*(1-smooth(a,.043,.078))
        torso=smooth(z,.395,.712)
        s=1.56+.13*torso+(.055*torso if name=='tatum' else 0.)
        px=x*(s+(1.743-s)*arm)
        py=y*1.68+np.interp(z,[0,.07,.18,.34,.52,.59,.69,.82,.89],
            [.007,.03,.002,-.009,-.018,-.023,.001,.006,.003])
        pz=np.interp(z,[0,.053,.08,.185,.353,.425,.515,.591,.65,.752,.815,.852,.881,.901],
            [-.002,.079,.123,.279,.502,.633,.826,.969,1.065,1.237,1.356,1.428,1.478,1.511])
        # Move the seam centers to the base forearm line, without changing
        # which side is the inside of the elbow.
        fore=np.interp(a,[.116,.177,.220,.256,.279,.312,.331],
                       [.016,.015,.016,.015,.010,.006,.0044])
        axis=np.interp(a,[.116,.177,.220,.256,.279,.312,.331],
                       [.856,.849,.851,.852,.851,.849,.849])
        breadth=1.73-wrist*.12+(.16*(1-wrist) if name=='tatum' else 0.)
        py+=arm*((y-fore)*breadth+np.interp(a,[.112,.267,.331],[.029,.043,.039])-py)
        pz+=arm*((z-axis)*breadth+np.interp(a,[.112,.267,.331],[1.429,1.414,1.419])-pz)
        px+=collar*(x*(1.56 if name=='razer' else 1.92)-px)
        py+=collar*((y-.004)*(1.65 if name=='razer' else 1.94)+(-.016 if name=='razer' else .003)-py)
        return np.column_stack((px,py,pz))
    transform_vertices(body,register)


def align_nape(body,head,name):
    # The lower edge of a scanned bust often flares out like a pedestal.
    # Ease just those last millimetres into a common neck cross-section.
    home=name=='razer'
    def fit(q,collar=False):
        x,y,z=q.T
        a,b=(.05,.049) if home else (.061,.059)
        center=(-.016 if home else .005)+(z-1.524)*(.035 if home else .114)
        radial=np.hypot(x/a,(y-center)/b)
        offset=(z-1.524)/(np.where(y>center,.064,.039) if home else np.where(y>center,.070,.042))
        d=np.clip(1-abs(offset),0,1)
        influence=d*d*(3-2*d)*np.clip((1.40-radial)/.23,0,1)*np.clip((radial-.48)/.26,0,1)
        scale=1+(1/np.maximum(radial,.2)-1)*influence
        xpos=x*scale
        ypos=center+(y-center)*scale
        if not home and not collar:
            t=np.clip((1.607-z)/.045,0,1)
            back=np.clip((y-.024)/.03,0,1)*t*t*(3-2*t)
            ypos+=back*(center+b*np.sqrt(np.clip(1-(xpos/a)**2,.0,1))-ypos)
        # Fair the anterior contour into the collar over the whole muscle
        # instead of forcing all the curvature into the last row of vertices.
        if collar:
            t=np.clip((z-1.428)/.083,0,1)
            t=t*t*(3-2*t)
            anterior=-.035-(.031 if home else .020)*t
            if home:
                # Fair the silhouette into the existing neckline before
                # skinning. Avoid a second bulge beneath the chin in profile.
                u=np.clip((z-1.432)/.079,0,1)
                anterior=-.046-.019*u
            u=np.clip(1-abs(xpos)/(a*1.45),0,1)
            blend=u*u*(3-2*u)*np.clip((-.013-ypos)/.017,0,1)
            blend*=np.clip((z-1.43)/.027,0,1)
            ypos+=blend*(anterior+.41*xpos*xpos/a-ypos)
        return np.column_stack((xpos,ypos,z))
    transform_vertices(head,fit)
    transform_vertices(body,lambda q:fit(q,True))


def corners_of(body):
    mesh=body.data
    mesh.calc_loop_triangles()
    verts=read_coords(body)
    loops=np.empty(len(mesh.loops),np.int32)
    mesh.loops.foreach_get('vertex_index',loops)
    tri=np.empty(len(mesh.loop_triangles)*3,np.int32)
    mesh.loop_triangles.foreach_get('loops',tri)
    uv=np.empty((len(mesh.loops),2),np.float32)
    mesh.uv_layers.active.data.foreach_get('uv',uv.ravel())
    return np.column_stack((verts[loops[tri]],uv[tri])).astype('<f4')


def shade_uniform(body,head,name):
    mesh=body.data
    corners=corners_of(body)
    face_corners=corners_of(head)
    corners.tofile(CACHE/(name+'-uv.bin'))
    face_corners.tofile(CACHE/(name+'-face-uv.bin'))
    script=ROOT/'scripts/dress-uv.mjs'
    files=[script,script.parent/'art-pack.mjs',script.parent/'uv-raster.mjs',CACHE/'uniform-albedo.png',CACHE/(name+'-albedo.png'),
           CACHE.parent/('materials/'+name+'-mask.png'),
           CACHE.parent/('materials/'+name+'-albedo.webp')]
    if name in ('tatum','george'):
        files.append(CACHE.parent/('images/'+name+'-ink.png'))
    tag=hashlib.sha256(corners)
    tag.update(face_corners)
    tag.update(PALETTE[name].encode())
    for path in files:
        tag.update(path.read_bytes())
    marker=CACHE/(name+'-dye.sha256')
    albedo,relief=[CACHE/(name+'-'+s+'.png') for s in ['uniform','relief']]
    face_map=CACHE/(name+'-face.png')
    if not (marker.exists() and marker.read_text()==tag.hexdigest() and all(f.exists() for f in [albedo,relief,face_map])):
        subprocess.run(['node',str(script),name,PALETTE[name]],check=True,cwd=ROOT)
        marker.write_text(tag.hexdigest())
    original=next(n for n in head.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE')
    original.image=bpy.data.images.load(str(face_map))
    mat=mesh.materials[0]
    mat.name='Twill_'+name
    nodes=mat.node_tree.nodes
    links=mat.node_tree.links
    tex=next(n for n in nodes if n.type=='TEX_IMAGE')
    shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    tex.image=bpy.data.images.load(str(albedo))
    normals=nodes.new('ShaderNodeTexImage')
    normals.image=bpy.data.images.load(str(relief))
    normals.image.colorspace_settings.name='Non-Color'
    bump=nodes.new('ShaderNodeNormalMap')
    links.new(normals.outputs['Color'],bump.inputs['Color'])
    links.new(bump.outputs['Normal'],shader.inputs['Normal'])


def stitch(bm,aa,bb,axis,slot):
    # Follow the source edge cycles, including unequal length rings. Both
    # directions start near the maximum first coordinate of the cross section.
    def cycle(ids):
        verts=[bm.verts[i] for i in ids]
        xyz=np.array([v.co for v in verts])
        local=xyz[:,[1,2] if axis==0 else [0,1]]
        local-=(local.min(axis=0)+local.max(axis=0))/2
        angle=np.unwrap(np.arctan2(local[:,1],local[:,0]))
        if angle[-1]<angle[0]:
            verts.reverse()
            angle=angle[::-1]
        j=np.argmin(abs(np.angle(np.exp(1j*angle))))
        arc=np.r_[angle[j:],angle[:j]+2*pi]
        arc=np.maximum.accumulate(arc-arc[0])
        arc=np.r_[arc,2*pi]
        return verts[j:]+verts[:j]+[verts[j]],arc
    a,pa=cycle(aa)
    b,pb=cycle(bb)
    i=j=0
    added=[]
    while i<len(aa) or j<len(bb):
        if j==len(bb) or (i<len(aa) and pa[i+1]<pb[j+1]):
            tri=[a[i],a[i+1],b[j]]
            i+=1
        else:
            tri=[a[i],b[j+1],b[j]]
            j+=1
        f=bm.faces.new(tri)
        f.material_index=slot
        f.smooth=True
        added.append(f)
    return added


def join_skin(o,items,material):
    bpy.ops.object.select_all(action='DESELECT')
    for item in [o,*items]:
        item.select_set(True)
        if item.data.uv_layers.active:
            item.data.uv_layers.active.name='Surface'
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.join()
    bpy.context.view_layer.update()
    rings=boundary(o)
    groups={'neck':[], 'left':[], 'right':[]}
    bm=bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(o.matrix_world)
    bm.verts.ensure_lookup_table()
    for r in rings:
        center=sum((bm.verts[i].co for i in r),Vector())/len(r)
        key='neck' if abs(center.x)<.10 else ('left' if center.x>0 else 'right')
        groups[key].append(r)
    print('Join loops',{k:[len(r) for r in pair] for k,pair in groups.items()})
    slot=o.data.materials.find(material.name)
    assert slot>=0
    for name,pair in groups.items():
        if len(pair)!=2:
            raise ValueError('Unmatched seam on '+name)
        stitch(bm,*pair,2 if name=='neck' else 0,slot)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    open_edges=sum(e.is_boundary for e in bm.edges)
    if open_edges:
        raise ValueError(f'{open_edges} edges are open after stitching')
    # A double-walled scan can make the local normal propagation seed
    # the interior. Orient the closed joined mesh by signed volume.
    if bm.calc_volume(signed=True)<0:
        bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
    assert bm.calc_volume(signed=True)>.025
    bm.transform(o.matrix_world.inverted())
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    o.name='Athlete'


def fit_kit(name,head,hands,weights,rig):
    body=source('uniform')
    skin=solid('Skin',PALETTE[name])
    hands.data.materials.append(skin)
    tailor(body,name)
    align_nape(body,head,name)
    ring_stats(body)
    ring_stats(head)
    ring_stats(hands)
    shade_uniform(body,head,name)
    bind(hands,rig,weights=weights)
    bind(body,rig,weights=[body_weights(v.co) for v in body.data.vertices])
    bind(head,rig,weights=[neck_weights(v.co) for v in head.data.vertices])
    bpy.context.view_layer.update()
    join_skin(head,[body,hands],skin)
    return []
