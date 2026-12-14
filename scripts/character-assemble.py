"""Attach scanned surfaces to the original armature. Export a neutral bind pose."""
from pathlib import Path
import bpy
import json
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from character_skin import bind,hands_from_base
from character_fit import fit_head,fit_frames,fit_hat,facial_field,BASE,CACHE,HEAD,STUDIO_HEADS


def assemble(name,study):
    if name not in HEAD and name not in STUDIO_HEADS:
        raise ValueError(name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(ROOT/'.local/mixamo/athlete.fbx'),
        use_anim=False,ignore_leaf_bones=False,use_custom_props=False,
        automatic_bone_orientation=False,use_prepost_rot=True)
    bpy.context.view_layer.update()
    rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    base=next(o for o in bpy.context.scene.objects if o.name=='Ch42_Body1')
    assert len(rig.data.bones)==65
    dest=BASE/('studies' if study else 'rig')
    dest.mkdir(exist_ok=True)
    head=fit_head(name)
    skin=[head]
    parts=[name]
    if name=='razer':
        glasses=fit_frames()
        skin.append(glasses)
        parts.append('frames')
        bind(glasses,rig,bone='Head')
    if study:
        bind(head,rig,bone='Head')
    else:
        from character_uniform import fit_kit
        hands,weights=hands_from_base(base)
        body=fit_kit(name,head,hands,weights,rig)
        skin.extend(body)
        parts.append('uniform')
        if name=='razer':
            hat=fit_hat()
            bind(hat,rig,bone='Head')
            skin.append(hat)
            parts.append('hat')
    bpy.context.view_layer.update()
    face=facial_field(head,name)
    print('Face field',face)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=rig
    for o in [rig,*skin]:
        o.select_set(True)
    bpy.context.view_layer.update()
    result=bpy.ops.export_scene.gltf(filepath=str(dest/(name+'.glb')),export_format='GLB',
       use_selection=True,export_skins=True,export_rest_position_armature=True,export_materials='EXPORT',
       export_animations=False,export_normals=True,export_cameras=False,export_lights=False,export_extras=False)
    if 'FINISHED' not in result:
        raise ValueError('glTF export failure')
    info=dict(name=name,face=face,study=study,
              sources={p:json.loads((CACHE/(p+'.json')).read_text(encoding='utf8')) for p in parts})
    (dest/(name+'.json')).write_text(json.dumps(info,indent=2),encoding='utf8')


args=sys.argv[sys.argv.index('--')+1:]
assemble(args[0],'--study' in args)
