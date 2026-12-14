"""WP1. Import a Mixamo skin and its own actions, fail on broken finger chains."""
import argparse
import hashlib
import json
import struct
import sys
from pathlib import Path

import bpy

SIDES = ("Left", "Right")
FINGERS = ("Thumb", "Index", "Middle", "Ring", "Pinky")
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from motion_library import FPS, SOURCES, Grounding, Skeleton, compose


def name_map(rig):
    bones = {bone.name.split(":")[-1]: bone for bone in rig.data.bones}
    if len(bones) != len(rig.data.bones):
        raise ValueError("Ambiguous joint names on " + rig.name)
    for name in ["Hips", "Spine", "Neck", "Head"] + [
        side + bone for side in SIDES
        for bone in ("Shoulder", "Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot", "ToeBase")
    ]:
        if name not in bones:
            raise ValueError("Skeleton is missing " + name)
    return bones


def check_hands(rig, meshes):
    bones = name_map(rig)
    weighted = {
        mesh.vertex_groups[group.group].name
        for mesh in meshes for vert in mesh.data.vertices
        for group in vert.groups if group.weight > 0.0001
    }
    joints = []
    for side in SIDES:
        wrist = side + "Hand"
        for finger in FINGERS:
            parent = bones[wrist]
            for index in (1, 2, 3):
                key = f"{wrist}{finger}{index}"
                child = bones.get(key)
                if child is None or child.parent != parent or child.name not in weighted:
                    raise ValueError(f"{key} must have a continuous chain and nonzero skin weights")
                joints.append(child.name)
                parent = child
    return joints


def import_fbx(path, animate):
    before = set(bpy.data.objects)
    result = bpy.ops.import_scene.fbx(
        filepath=str(path), use_anim=animate, use_image_search=False,
        use_custom_props=False, automatic_bone_orientation=False,
        ignore_leaf_bones=False, use_prepost_rot=True,
    )
    objects = set(bpy.data.objects) - before
    rigs = [o for o in objects if o.type == 'ARMATURE']
    if result != {'FINISHED'} or len(rigs) != 1:
        raise ValueError(f"Expected one armature in {path.name}")
    return rigs[0], objects


def attach_action(base, name, path):
    """Same-avatar clips only. Reject rest-pose mismatch instead of distorting hands."""
    rig, objects = import_fbx(path, True)
    target = name_map(base)
    source = name_map(rig)
    if not rig.animation_data or not rig.animation_data.action:
        raise ValueError(f"No action in {path.name}")
    action = rig.animation_data.action
    if action.frame_range[1] <= action.frame_range[0]:
        raise ValueError(f"Empty action in {path.name}")
    for key, joint in source.items():
        if key not in target or target[key].name != joint.name:
            raise ValueError(f"Download {name} on the same avatar. Mismatched bone {key}")
        delta = target[key].matrix_local.inverted_safe() @ joint.matrix_local
        if delta.translation.length > 0.01 or delta.to_quaternion().angle > 0.002:
            raise ValueError(f"Different bind pose in {name} at {key}")
    if not any(c.data_path.startswith('pose.bones[') and len(c.keyframe_points) > 1
               for c in action.fcurves):
        raise ValueError(f"No animated bones in {path.name}")
    action.name = name
    action.use_fake_user = True
    duration = (action.frame_range[1] - action.frame_range[0]) / bpy.context.scene.render.fps
    for obj in objects:
        bpy.data.objects.remove(obj, do_unlink=True)
    return {"name": name, "duration": duration, "channels": len(action.fcurves)}


def build_library(base, meshes, actions):
    sk = Skeleton(base, name_map(base))
    shoes = next(m for m in meshes if m.name.endswith('_Sneakers'))
    ground = Grounding(sk, shoes)
    raw, provenance, clips = {}, {}, []
    for name, path in actions.items():
        before = set(bpy.data.actions)
        rig, objs = import_fbx(path, True)
        raw[name], worst_error = sk.capture(rig, name_map(rig), name)
        provenance[name] = {
            'mixamo': SOURCES[name], 'file': path.name, 'fps': FPS,
            'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
            'frames': len(raw[name]), 'maxRetargetErrorMm': worst_error,
        }
        for obj in objs:
            bpy.data.objects.remove(obj, do_unlink=True)
        for action in set(bpy.data.actions)-before:
            bpy.data.actions.remove(action)
    for name, frames, sources, markers in compose(sk, raw):
        clearance = ground.apply(frames, name == 'tunnel-jog')
        clip = sk.bake(name, frames)
        clip.update(sources=sources, markers=markers, fps=FPS, groundingShiftMm=clearance)
        if 'palm' in markers:
            clip['partner'] = {
                'translationMetres': [.60 if name.endswith('left') else -.60, 0., .831],
                'yawDegrees': 180, 'side': 'Left' if name.endswith('left') else 'Right',
            }
        clip['rootTravelMetres'] = list((frames[-1].hips - frames[0].hips) * .01)
        clips.append(clip)
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = max(c['frames'] for c in clips)
    bpy.context.scene.frame_set(1)
    return clips, provenance


def convert(folder, out, sample):
    base_path = sample if sample else folder / 'athlete.fbx'
    actions = {'validation': sample} if sample else {name: folder / f'{name}.fbx' for name in SOURCES}
    inputs = [base_path, *actions.values()]
    missing = [p.name for p in inputs if not p.is_file()]
    if missing:
        raise FileNotFoundError("Missing FBX inputs: " + ", ".join(missing))
    if not sample and len(set(hashlib.sha256(p.read_bytes()).digest() for p in inputs)) != len(inputs):
        raise ValueError("Duplicate FBX files in the motion library")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    base, objects = import_fbx(base_path, False)
    meshes = [o for o in objects if o.type == 'MESH' and o.find_armature() == base]
    if not meshes:
        raise ValueError("Base FBX must be downloaded with skin")
    fingers = check_hands(base, meshes)
    if sample:
        clips = [attach_action(base, 'validation', sample)]
        provenance = {}
    else:
        clips, provenance = build_library(base, meshes, actions)
    base.animation_data_create()
    base.animation_data.action = bpy.data.actions[clips[0]['name']]
    # Blender 4.4+ will otherwise silently skip the active, newly assigned action.
    base.animation_data.action_slot = base.animation_data.action.slots[0]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [base, *meshes]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = base
    bpy.context.view_layer.update()
    out.mkdir(parents=True, exist_ok=True)
    result = bpy.ops.export_scene.gltf(
        filepath=str(out / 'library.glb'), export_format='GLB', use_selection=True,
        export_skins=True, export_rest_position_armature=True, export_materials='EXPORT',
        export_animations=True, export_animation_mode='ACTIONS', export_anim_single_armature=True,
        export_force_sampling=True, export_frame_range=False, export_anim_slide_to_zero=True,
        export_cameras=False, export_lights=False, export_extras=False,
    )
    if result != {'FINISHED'}:
        raise RuntimeError('glTF export failed')
    with (out / 'library.glb').open('rb') as glb:
        header = glb.read(20)
        document = json.loads(glb.read(struct.unpack_from('<I', header, 12)[0]))
    exported = {clip['name'] for clip in document.get('animations', []) if clip['channels']}
    expected = {clip['name'] for clip in clips}
    if exported != expected:
        raise RuntimeError(f'Expected {sorted(expected)} but exported {sorted(exported)}')
    report = {
        'validationOnly': bool(sample), 'blender': bpy.app.version_string,
        'base': base_path.name, 'jointCount': len(base.data.bones),
        'vertices': sum(len(m.data.vertices) for m in meshes),
        'baseSha256': hashlib.sha256(base_path.read_bytes()).hexdigest(),
        'weightedFingerJoints': fingers, 'sources': provenance, 'clips': clips,
    }
    (out / 'audit.json').write_text(json.dumps(report, indent=2), encoding='utf8')
    print('FBX conversion', len(fingers), 'weighted finger joints,', len(clips), 'actions')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--sample', type=Path, help='Isolated importer test with a single animated FBX')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    # Raw motion assets stay outside site output, including validation files.
    local = ROOT / '.local'
    convert(local / 'mixamo', local / ('validation' if args.sample else 'rig'),
            args.sample.resolve() if args.sample else None)
