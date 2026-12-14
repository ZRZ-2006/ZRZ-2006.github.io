"""Retarget same-avatar Mixamo captures and bake the court gestures at 60 Hz.

All positions here are in the Mixamo armature frame, in centimetres, with Y up
and Z forward. Rotations in a Pose are relative to the moving parent, independent
of Blender's chosen bind pose. Only the hips translate.
"""
from dataclasses import dataclass
from math import pi, sqrt

import bpy
import numpy as np
from mathutils import Quaternion, Vector

UP = Vector((0, 1, 0))
FORWARD = Vector((0, 0, 1))
RIGHT = Vector((1, 0, 0))
FPS = 60
SOURCES = {
    'swagger-walk': 'Swagger Walk',
    'raised-right': 'Waving',
    'raised-left': 'Waving (Mirror)',
    'shake': 'Shaking Hands 2',
    'crowd-cheer': 'Cheering (Male Cheering With Two Fists Pump)',
    'clapping': 'Clapping (Clap While Standing)',
    'turn': 'Right Turn 90',
    'pump': 'Fist Pump (Pumping A Fist)',
    'jog': 'Jog Forward',
}


@dataclass
class Pose:
    hips: Vector
    rotations: dict

    def mix(self, other, weight):
        return Pose(self.hips.lerp(other.hips, weight), {
            k: q.slerp(other.rotations[k], weight) for k, q in self.rotations.items()
        })


def ease(x):
    x = min(1., max(0., x))
    return x*x*x*(x*(6*x - 15) + 10)


def interval(t, a, b):
    return ease((t-a)/(b-a))


def pulse(t, a, b, c, d):
    return interval(t, a, b) * (1 - interval(t, c, d))


def sample(frames, t):
    t = min(len(frames)-1., max(0., t))
    i = int(t)
    return frames[i].mix(frames[min(i+1, len(frames)-1)], t-i)


class Grounding:
    """Skin the soles using the four largest bone weights used in the GLB."""
    def __init__(self, sk, mesh):
        self.sk = sk
        self.names = [g.name.split(':')[-1] for g in mesh.vertex_groups]
        verts = mesh.data.vertices
        position = np.array([(*v.co, 1.) for v in verts])
        weights = np.zeros((len(verts), len(self.names)))
        for i, v in enumerate(verts):
            for g in sorted(v.groups, key=lambda a: a.weight, reverse=True)[:4]:
                weights[i, g.group] = g.weight
        weights /= weights.sum(axis=1)[:, None]
        mesh_to_arm = sk.rig.matrix_world.inverted() @ mesh.matrix_world
        self.influences = []
        for j, key in enumerate(self.names):
            indices = np.flatnonzero(weights[:,j])
            bind = sk.bones[key].matrix_local.inverted() @ mesh_to_arm
            local = position[indices] @ np.asarray(bind).T
            self.influences.append((key, indices, local*weights[indices, j:j+1]))
        self.height = np.empty(len(verts))

    def apply(self, frames, flight):
        offsets = []
        for p in frames:
            xyz, q = self.sk.world(p)
            self.height.fill(0)
            for key, indices, weighted in self.influences:
                y = np.array([*q[key].to_matrix()[1], xyz[key].y])
                self.height[indices] += weighted @ y
            # Clearance of 0.4 mm accounts for the quantized shoe mesh.
            # During running, preserve the flight phase between foot strikes.
            offset = .04 - self.height.min()
            if flight:
                offset = max(.28, offset)
            offsets.append(offset)
        for p, offset in zip(frames, offsets):
            p.hips.y += float(offset)
        return [float(min(offsets)*10),float(max(offsets)*10)]


def local(bone):
    return bone.parent.matrix_local.inverted() @ bone.matrix_local if bone.parent else bone.matrix_local


def short(bone):
    return bone.name.split(':')[-1] if bone else None


class Skeleton:
    def __init__(self, rig, bones):
        self.rig = rig
        self.bones = bones
        self.parent = {k: short(b.parent) for k, b in bones.items()}
        self.offset = {k: local(b).translation for k, b in bones.items()}
        self.rest = {k: local(b).to_quaternion() for k, b in bones.items()}

    def world(self, pose):
        positions, rotations = {}, {}
        for key, parent in self.parent.items():
            if parent:
                positions[key] = positions[parent] + rotations[parent] @ self.offset[key]
                rotations[key] = rotations[parent] @ pose.rotations[key]
            else:
                positions[key] = pose.hips
                rotations[key] = pose.rotations[key]
        return positions, rotations

    def capture(self, rig, source, name):
        scene = bpy.context.scene
        if abs(scene.render.fps/scene.render.fps_base-FPS) > .001:
            raise ValueError(f'Redownload {name} at {FPS} fps')
        if not rig.animation_data or not rig.animation_data.action:
            raise ValueError(f'Missing animation in {name}')
        if set(self.bones) != set(source):
            raise ValueError(f'Missing or extra joint in {name}')
        # Mixamo omits skin bind matrices from motion-only FBX. Parent-relative
        # link vectors, names, bone lengths and object scale must still coincide.
        if (rig.scale - self.rig.scale).length > 1e-5:
            raise ValueError(f'Incompatible units in {name}')
        for k, b in source.items():
            if b.name != self.bones[k].name or short(b.parent) != self.parent[k]:
                raise ValueError(f'Hierarchy mismatch in {name} at {k}')
            if b.parent and (local(b).translation - self.offset[k]).length > 0.005:
                raise ValueError(f'Joint offset mismatch in {name} at {k}')
            if abs(b.length - self.bones[k].length) > 0.005:
                raise ValueError(f'Length mismatch in {name} at {k}')
        action = rig.animation_data.action
        start, end = action.frame_range
        if end <= start:
            raise ValueError(f'Empty clip in {name}')
        frames = []
        error = 0.
        for n in range(round(start), round(end)+1):
            scene.frame_set(n)
            absolute = {k: rig.pose.bones[b.name].matrix.copy() for k,b in source.items()}
            rotation = {k: mat.to_quaternion() for k,mat in absolute.items()}
            pose = Pose(absolute['Hips'].translation, {
                k: (rotation[p].inverted() @ rotation[k] if p else rotation[k])
                for k, p in self.parent.items()
            })
            projected, _ = self.world(pose)
            error = max(error, max((projected[k] - absolute[k].translation).length for k in projected))
            frames.append(pose)
        if error > .025:
            raise ValueError(f'{name} exceeds 0.25 mm retargeting error: {error*10:.4f} mm')
        print(f'{name}: {len(frames)} frames, worst FK deviation {error*10:.5f} mm')
        return frames, error*10

    def bake(self, name, frames):
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        # Untyped slots are invisible to Blender's glTF single-armature exporter.
        action.slots.new('OBJECT', self.rig.name)

        def curves(path, values):
            for index, series in enumerate(zip(*values)):
                curve = action.fcurves.new(path, index=index)
                points = curve.keyframe_points
                points.add(len(series))
                points.foreach_set('co', [x for i,v in enumerate(series, 1) for x in (i,v)])
                for pt in points:
                    pt.interpolation = 'LINEAR'
                curve.update()

        for k, b in self.bones.items():
            pb = self.rig.pose.bones[b.name]
            pb.rotation_mode = 'QUATERNION'
            inv = self.rest[k].inverted()
            keys = []
            for pose in frames:
                q = inv @ pose.rotations[k]
                if keys and q.dot(keys[-1]) < 0:
                    q.negate()
                keys.append(q)
            curves(pb.path_from_id('rotation_quaternion'), keys)
            if not b.parent:
                curves(pb.path_from_id('location'), [inv @ (p.hips-self.offset[k]) for p in frames])
        return {'name': name, 'duration': (len(frames)-1)/FPS, 'frames': len(frames),
                'channels': len(action.fcurves)}

    def reach(self, pose, side, target, hand_rotation, blend, pole):
        """Solve upper arm and forearm, keeping the captured elbow roll."""
        if blend <= 0:
            return
        arm, fore, hand = [side + k for k in ('Arm','ForeArm','Hand')]
        xyz, q = self.world(pose)
        shoulder = xyz[arm]
        a, b = self.offset[fore].length, self.offset[hand].length
        line = target - shoulder
        d = min(a+b-.45, max(abs(a-b)+.5, line.length))
        forward = line.normalized()
        bend = (pole - forward*pole.dot(forward)).normalized()
        along = (a*a - b*b + d*d) / (2*d)
        elbow = shoulder + forward*along + bend*sqrt(max(0., a*a - along*along))
        wrist = shoulder + forward*d
        turn = (xyz[fore]-shoulder).rotation_difference(elbow-shoulder)
        upper_q = turn @ q[arm]
        lower_base = turn @ q[fore]
        lower_q = (lower_base @ self.offset[hand]).rotation_difference(wrist-elbow) @ lower_base
        # Forearm pronation carries most of the roll. Rotating only the hand
        # would pinch the narrow band of vertices at the wrist.
        twist = (lower_q.inverted() @ hand_rotation).to_swing_twist('Y')[1]
        lower_q = lower_q @ Quaternion(UP, .73*twist)
        for key, rot in [(arm, q[self.parent[arm]].inverted() @ upper_q),
                         (fore, upper_q.inverted() @ lower_q),
                         (hand, lower_q.inverted() @ hand_rotation)]:
            pose.rotations[key] = pose.rotations[key].slerp(rot, blend)

    def check_mirror(self, sources):
        for side, other in [('Left','Right'), ('Right','Left')]:
            clip = sources['raised-'+side.lower()]
            if not all((p[side+'Hand'].y - p[other+'Hand'].y) > 30 for p,_ in map(self.world, clip)):
                raise ValueError(f'{side} hand source is not the expected capture')


def open_hand(pose, side, weight):
    # Separate the four fingers from their resting curl. The thumb abducts
    # across the palm plane rather than curling into the other player's hand.
    sign = 1 if side == 'Left' else -1
    spreads = {'Index': .14, 'Middle': .042, 'Ring': -.06, 'Pinky': -.19}
    for finger in [*spreads, 'Thumb']:
        for joint in range(1, 4):
            k = f'{side}Hand{finger}{joint}'
            if finger == 'Thumb':
                target = Quaternion(FORWARD, sign*(.85, .19, -.05)[joint-1]) @ Quaternion(RIGHT, (-.18, .1, .1)[joint-1])
            else:
                target = Quaternion(FORWARD, sign*spreads[finger] if joint == 1 else 0)
                target @= Quaternion(RIGHT, (.067, .03, .015)[joint-1])
            pose.rotations[k] = pose.rotations[k].slerp(target, weight)


def look_at(sk, pose, direction, weight):
    # Share the gaze turn between neck and head.
    for key, influence in [('Neck', .46), ('Head', 1.)]:
        _, q = sk.world(pose)
        swing = (q['Head'] @ FORWARD).rotation_difference(direction.normalized())
        rot = q[sk.parent[key]].inverted() @ swing @ q[key]
        pose.rotations[key] = pose.rotations[key].slerp(rot, weight*influence)


def greeting(sk, raw, side, dap=False):
    sign = 1 if side == 'Left' else -1
    wave = raw['raised-'+side.lower()]
    neutral = raw['pump'][0]
    end = 88 if dap else 56
    closed = raw['pump'][67]
    frames = []
    for t in range(end+1):
        # Stationary stance so this upper-body overlay can be applied over a
        # moving lower body. Sample the shoulder roll up to the end of the wave.
        pose = sample(wave, max(0, t-6)*.81)
        lift = pulse(t, 0, 19, 30, 56)
        stance = sample(raw['shake'], t*2.7) if dap else neutral
        upper = stance.mix(pose, lift)
        for k in pose.rotations:
            if k == 'Hips' or any(s in k for s in ['Leg', 'Foot', 'Toe']):
                continue
            pose.rotations[k] = upper.rotations[k]
        # Right and left slaps meet at frame 26. Keep the fingers clear of
        # the opposite player's body through the entire windup and recovery.
        drive = pulse(t, 14, 26, 26, 36)
        close = interval(t, 31, 47) if dap else 0
        tap = pulse(t, 43, 56, 56, 67) if dap else 0
        ik = pulse(t, 0, 10, 64, 84) if dap else pulse(t, 0, 10, 46, 56)
        h = 163 if dap else 159
        ready = pulse(t, 5, 19, 35, 51)
        reach = Vector((sign*(39-5*ready-4*drive), 108+(h-113)*ready+5*drive, 13+11*ready+(14.89 if sign>0 else 14.87)*drive))
        fist = Vector((sign*(26+4*tap), 130+2*tap, 17+13.138*tap))
        palm_rot = Quaternion(FORWARD, -.045*sign) @ Quaternion(RIGHT, .063)
        # In the first arc the thumb leads. In the second arc the palm opens.
        ready_rot = Quaternion(RIGHT, 1.5) @ Quaternion(UP, -sign*1.5)
        palm_rot = ready_rot.slerp(palm_rot, pulse(t, 4, 20, 34, 50))
        fist_rot = Quaternion(UP, .045) @ Quaternion(RIGHT, pi/2-.12) @ Quaternion(UP, pi/2)
        sk.reach(pose, side, reach.lerp(fist, close), palm_rot.slerp(fist_rot, close),
                 ik, Vector((sign*.74, -1, -.24)))
        open_hand(pose, side, pulse(t, 5, 17, 34, 48))
        if dap:
            for k in pose.rotations:
                if k.startswith('RightHand') and k != 'RightHand':
                    pose.rotations[k] = pose.rotations[k].slerp(closed.rotations[k], pulse(t, 32, 47, 66, 82))
        look_at(sk, pose, Vector((sign*.6, -.15*tap, .82)), pulse(t, 0, 16, end-22, end))
        frames.append(pose)
    return frames


def salute(sk, raw):
    turn = raw['turn']
    frames = turn.copy()
    # The captured turn ends facing the sideline. Align the next recording
    # with that exact root frame and keep the planted feet through the salute.
    pivot = turn[-1]
    for t in range(1, 142):
        p = sample(raw['pump'], t+12)
        lift = pulse(t, 18, 46, 60, 85)
        height = pulse(t, 25, 47, 48, 64)
        target = Vector((-33-3*height, 168+8*height, 20-4*height))
        sk.reach(p, 'Right', target, Quaternion(UP, 1.94) @ Quaternion(RIGHT, .12),
                 lift, Vector((-1, 0, .35)))
        look_at(sk, p, Vector((.07, .16, 1)), pulse(t, 8, 40, 75, 125))
        for key in p.rotations:
            if key == 'Hips' or any(s in key for s in ['Leg', 'Foot', 'Toe']):
                p.rotations[key] = pivot.rotations[key]
        p.hips = pivot.hips
        frames.append(pivot.mix(p, interval(t, 0, 13)))
    return frames


CLAPS = [0, 17, 34, 52, 69]


def applause(sk, raw):
    # The stock motion leaves air between the hands on this avatar. Keep the
    # captured rhythm and elbows, guiding the palms only around each beat.
    frames = []
    for t, p in enumerate(raw['clapping']):
        pose = sample(raw['clapping'], t)
        xyz, _ = sk.world(p)
        gap = min(abs(t-hit) for hit in CLAPS)
        weight = 1-interval(gap, 0, 7)
        for side, sign in [('Right',-1),('Left',1)]:
            target = Vector((-4+sign*3.124, 126.5, 26))
            rot = Quaternion(RIGHT, .84) @ Quaternion(UP, -sign*pi/2) @ Quaternion(RIGHT, .063)
            pole = xyz[side+'ForeArm'] - xyz[side+'Arm']
            sk.reach(pose, side, target, rot, weight, pole)
            open_hand(pose, side, weight)
        frames.append(pose)
    return frames


def compose(sk, raw):
    sk.check_mirror(raw)
    # Markers are zero-based, identical to the timeline in a GLTFLoader clip.
    yield 'swagger-walk', raw['swagger-walk'], ['swagger-walk'], {}
    for side in ['Left','Right']:
        yield ('high-five-'+side.lower(), greeting(sk, raw, side),
               ['raised-'+side.lower(),'pump'], {'palm':26})
    yield ('star-dap', greeting(sk, raw, 'Right', True),
           ['raised-right','shake','pump'], {'palm':26, 'knuckles':56})
    yield 'crowd-cheer', raw['crowd-cheer'], ['crowd-cheer'], {}
    yield 'clapping', applause(sk, raw), ['clapping'], {'beats': CLAPS}
    yield ('turnaround-fist-pump', salute(sk, raw), ['turn','pump'],
           {'planted':len(raw['turn'])-1, 'salute':len(raw['turn'])+46})
    yield 'tunnel-jog', raw['jog'], ['jog'], {}
