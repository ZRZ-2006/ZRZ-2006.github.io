"""Export the original generated character with torso and head pivots for peeking."""
import bpy
import sys
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from character_fit import BASE,source,solid
from character_skin import ramp

bpy.ops.wm.read_factory_settings(use_empty=True)
lucky=source('lucky')
lucky.name='Lucky'
lucky.data.materials.append(solid('Irish linen','faf5eb'))
for face in lucky.data.polygons:
    x,y,z=face.center
    if .535<z<.717 and abs(x)>.161-.064*ramp(z,.505,.64):
        face.material_index=1
rig=bpy.data.objects.new('Mascot',bpy.data.armatures.new('Lucky'))
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
last=None
for label,lo,hi in [('Base',0.,.55),('Torso',.55,.785),('Head',.785,.965)]:
    joint=rig.data.edit_bones.new(label)
    joint.head=(0,0,lo)
    joint.tail=(0,0,hi)
    if last:
        joint.parent=last
        joint.use_connect=True
    last=joint
bpy.ops.object.mode_set(mode='OBJECT')
lucky.parent=rig
lucky.modifiers.new('Peek','ARMATURE').object=rig
groups=[lucky.vertex_groups.new(name=s) for s in ['Base','Torso','Head']]
for v in lucky.data.vertices:
    x,y,z=v.co
    shoulder=ramp(abs(x),.08,.165)
    torso=ramp(z,.462,.64)*(1-shoulder)+shoulder*ramp(z,.36,.433)
    head=ramp(z,.764,.815)
    for g,w in zip(groups,[1-torso,torso*(1-head),torso*head]):
        if w>1e-6:g.add([v.index],w,'REPLACE')
lucky.select_set(True)
bpy.context.view_layer.update()
dest=BASE/'rig'
dest.mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(dest/'lucky.glb'),export_format='GLB',use_selection=True,
    export_skins=True,export_animations=False,export_normals=True,export_cameras=False,export_lights=False)
