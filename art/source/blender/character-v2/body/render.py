"""Pose and light character-v2.blend for review renders.

  blender -b character-v2.blend -P body/render.py -- <out dir> [shot ...]
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

POSES = {
    # New rest pose: arms and legs close to where they hang, so standing and walking barely bend the shoulders.
    'bind': dict(clavicle_l=(1, .03, -.22), clavicle_r=(-1, .03, -.22), thigh_l=(.045, -.02, -1), calf_l=(.03, .03, -1),
                 thigh_r=(-.045, -.02, -1), calf_r=(-.03, .03, -1), upperarm_l=(.42, .02, -1), lowerarm_l=(.26, -.22, -1),
                 upperarm_r=(-.42, .02, -1), lowerarm_r=(-.26, -.22, -1)),
    # Weight on his right leg: that hip high, the shoulders tipped the other way, the left knee eased, both arms bent a little.
    'stand': dict(pelvis=(3.4, 4, (-.022, 0, -.014)), spine=-6.2, head=2.4, look=6,
                  feet=dict(l=((.112, -.070, .086), 12), r=((-.092, .022, .086), 7)),
                  upperarm_l=(.17, .09, -1), lowerarm_l=(.02, -.24, -1), hand_l=(.0, -.20, -1),
                  upperarm_r=(-.15, .04, -1), lowerarm_r=(-.03, -.17, -1), hand_r=(.0, -.12, -1), curl=1),
    # Push-off: the rear heel is up and the toes stay flat on the floor.
    'stride': dict(pelvis=(1.5, -6, (0, 0, -.047)), spine=-1.5, head=0,
                   feet=dict(l=((.112, -.250, .086), 6), r=((-.104, .285, .147), 6, 36)),
                   upperarm_l=(.17, .34, -1), lowerarm_l=(.04, -.02, -1), hand_l=(.0, .02, -1),
                   upperarm_r=(-.17, -.26, -1), lowerarm_r=(.02, -.66, -1), hand_r=(.06, -.62, -1), curl=1.1),
    'sit': dict(thigh_l=(.16, -1, -.05), calf_l=(.02, .06, -1), thigh_r=(-.16, -1, -.05), calf_r=(-.02, -.10, -1),
                upperarm_l=(.17, -.15, -1), lowerarm_l=(-.14, -1, -.44), hand_l=(-.06, -1, -.24),
                upperarm_r=(-.17, -.15, -1), lowerarm_r=(.14, -1, -.44), hand_r=(.06, -1, -.24), curl=.7, grounded=True),
    'reach': dict(thigh_l=(.025, -.03, -1), calf_l=(.01, .05, -1), thigh_r=(-.055, .01, -1), calf_r=(-.03, .06, -1),
                  upperarm_l=(.17, .05, -1), lowerarm_l=(.03, -.22, -1), hand_l=(.0, -.20, -1),
                  upperarm_r=(-.22, -1, .05), lowerarm_r=(.05, -1, .22), hand_r=(.08, -1, .15), curl=.8),
}
POSES['turn'] = {**POSES['stand'], 'look': 35, 'head': 12}  # head over the shoulder and down, to test collar and nape
ORDER = ['thigh', 'calf', 'foot', 'clavicle', 'upperarm', 'lowerarm', 'hand']


def aim(rig, name, direction):
    """Swing a bone so it points along a world direction."""
    bpy.context.view_layer.update()
    bone = rig.pose.bones[name]
    turn = (bone.tail - bone.head).rotation_difference(Vector(direction))
    head = bone.head.copy()
    bone.matrix = Matrix.Translation(head) @ turn.to_matrix().to_4x4() @ Matrix.Translation(-head) @ bone.matrix


def spin(rig, name, angle, axis):
    """Turn a bone about its own head by degrees around a world axis."""
    bpy.context.view_layer.update()
    bone = rig.pose.bones[name]
    turn = Matrix.Rotation(math.radians(angle), 4, Vector(axis))
    bone.matrix = Matrix.Translation(bone.head) @ turn @ Matrix.Translation(-bone.head) @ bone.matrix
    bpy.context.view_layer.update()


def plant(rig, side, ankle, toe):
    """Bend hip and knee so the ankle lands on a point, knee over the toes."""
    bpy.context.view_layer.update()
    thigh, calf = rig.pose.bones[f'thigh_{side}'], rig.pose.bones[f'calf_{side}']
    a, b = thigh.length, calf.length
    line = Vector(ankle) - thigh.head
    reach = min(line.length, a + b - 1e-4)
    line.normalize()
    ahead = Vector((math.sin(toe) * (1 if side == 'l' else -1), -math.cos(toe), 0))
    ahead = (ahead - line * ahead.dot(line)).normalized()
    along = (a * a - b * b + reach * reach) / (2 * reach)
    knee = thigh.head + line * along + ahead * math.sqrt(max(a * a - along * along, 0))
    aim(rig, f'thigh_{side}', knee - thigh.head)
    bpy.context.view_layer.update()
    aim(rig, f'calf_{side}', Vector(ankle) - calf.head)


def pose(rig, name):
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix()
    bpy.context.view_layer.update()
    if name == 'rest':
        return
    spec = POSES[name]
    root = rig.pose.bones['pelvis']
    if 'pelvis' in spec:
        roll, yaw, shift = spec['pelvis']
        spin(rig, 'pelvis', roll, (0, 1, 0))
        spin(rig, 'pelvis', yaw, (0, 0, 1))
        root.matrix = Matrix.Translation(shift) @ root.matrix
        for bone in ('spine_01', 'spine_02', 'spine_03'):
            spin(rig, bone, spec['spine'] / 3, (0, 1, 0))
            spin(rig, bone, -yaw * .6, (0, 0, 1))
        spin(rig, 'neck_01', spec['head'], (0, 1, 0))
        spin(rig, 'neck_01', yaw * .8 + spec.get('look', 0), (0, 0, 1))
    for side, (ankle, toe, *_) in spec.get('feet', {}).items():
        plant(rig, side, ankle, math.radians(toe))
    for part in ORDER:
        for side in 'lr':
            key = f'{part}_{side}'
            if key in spec:
                aim(rig, key, spec[key])
            elif part == 'foot':
                # Keep the sole flat with the toes slightly out.
                bpy.context.view_layer.update()
                bone = rig.pose.bones[key]
                _, toe, *lift = spec['feet'][side] if 'feet' in spec else (0, 6)
                turn = Matrix.Rotation(0 if name == 'bind' else math.radians(toe if side == 'l' else -toe), 4, 'Z')
                heel = Matrix.Rotation(math.radians(lift[0] if lift else 0), 4, 'X')
                bone.matrix = Matrix.Translation(bone.head) @ turn @ heel @ bone.bone.matrix_local.to_3x3().to_4x4()
                if lift:
                    bpy.context.view_layer.update()
                    ball = rig.pose.bones[f'ball_{side}']
                    ball.matrix = Matrix.Translation(ball.head) @ turn @ ball.bone.matrix_local.to_3x3().to_4x4()
    bpy.context.view_layer.update()
    if 'grounded' in spec:  # lower the hips until the soles touch the floor
        foot = min((rig.pose.bones[f'foot_{side}'] for side in 'lr'), key=lambda b: b.head.z)
        root.matrix = Matrix.Translation((0, 0, foot.bone.head_local.z - foot.head.z)) @ root.matrix
        bpy.context.view_layer.update()
    if 'curl' not in spec:
        return
    for side in 'lr':
        hand = rig.pose.bones[f'hand_{side}']
        inward = -1 if side == 'l' else 1
        # Turn the palms towards the thighs, the thumbs slightly in front.
        axis = (hand.tail - hand.head).normalized()
        want = Vector((inward * .25, -1, 0)) if name != 'sit' and axis.z < -.4 else Vector((inward, 0, .25))
        want = want - axis * want.dot(axis)
        for bone_name, share in ((f'lowerarm_{side}', .45), (f'hand_{side}', 1)):
            bpy.context.view_layer.update()
            knuckles = rig.pose.bones[f'index_01_{side}'].head - rig.pose.bones[f'pinky_01_{side}'].head
            flat = knuckles - axis * knuckles.dot(axis)
            angle = math.degrees(flat.angle(want)) * (1 if flat.cross(want).dot(axis) > 0 else -1) * share
            spin(rig, bone_name, angle, rig.pose.bones[bone_name].tail - rig.pose.bones[bone_name].head)
        relax_hand(rig, side, spec['curl'])
    bpy.context.view_layer.update()


def relax_hand(rig, side, amount):
    """Fingers close together, curling a little more from index to little finger, thumb beside the index."""
    bones = rig.pose.bones
    head = lambda name: bones[f'{name}_{side}'].head.copy()
    axis = (head('middle_01') - bones[f'hand_{side}'].head).normalized()
    radial = head('index_01') - head('pinky_01')
    radial = (radial - axis * radial.dot(axis)).normalized()
    palm = radial.cross(axis) * (-1 if side == 'l' else 1)
    for finger, fan, curl in (('index', 2, (13, 14, 6)), ('middle', 0, (17, 18, 8)), ('ring', -2, (21, 22, 9)), ('pinky', -5, (25, 26, 11))):
        first = bones[f'{finger}_01_{side}']
        now = first.tail - first.head
        now = (now - palm * now.dot(palm)).normalized()
        goal = axis * math.cos(math.radians(fan)) + radial * math.sin(math.radians(fan))
        spin(rig, first.name, math.degrees(now.angle(goal, 0)) * (1 if now.cross(goal).dot(palm) > 0 else -1), palm)
        for joint, angle in enumerate(curl, 1):
            bone = bones[f'{finger}_0{joint}_{side}']
            along = (bone.tail - bone.head).normalized()
            spin(rig, bone.name, angle * amount, along.cross(palm))
    for name, goal in (('thumb_01', axis * .74 + radial * .52 + palm * .42), ('thumb_02', axis * .93 + radial * .16 + palm * .30), ('thumb_03', axis * .97 - radial * .02 + palm * .22)):
        aim(rig, f'{name}_{side}', goal)


def lamp(name, place, target, energy, size, colour, specular=1):
    light = bpy.data.lights.new(name, 'AREA')
    light.energy, light.size, light.color, light.specular_factor = energy, size, colour, specular
    obj = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = place
    obj.rotation_euler = (Vector(target) - Vector(place)).to_track_quat('-Z', 'Y').to_euler()


def stage(mode):
    scene = bpy.context.scene
    for obj in [o for o in bpy.data.objects if o.type in ('LIGHT', 'CAMERA') or o.name.startswith('Review')]:
        bpy.data.objects.remove(obj)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 48
    scene.eevee.use_raytracing = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    world = bpy.data.worlds.new('Review')
    world.use_nodes = True
    scene.world = world
    sky = world.node_tree.nodes['Background']
    target = (0, 0, 1.1)
    if mode == 'studio':
        sky.inputs[0].default_value, sky.inputs[1].default_value = (.60, .63, .68, 1), .60
        lamp('Key', (2.0, -3.0, 2.8), target, 170, 1.5, (1, .96, .90))
        lamp('Fill', (-2.8, -2.2, 1.7), target, 50, 2.5, (.88, .93, 1), .08)  # else the lenses mirror the softbox
        lamp('Rim', (-1.5, 2.8, 2.6), target, 95, 1.1, (1, 1, 1))
        lamp('Back', (2.0, 2.6, 2.3), target, 80, 1.4, (1, .98, .95))
        floor, rough = (.36, .36, .37, 1), .7
    else:
        sky.inputs[0].default_value, sky.inputs[1].default_value = (.12, .19, .40, 1), .8
        lamp('Lamp', (2.4, -2.3, 2.6), target, 110, .5, (1, .62, .30))
        lamp('Sky', (-2.2, -2.6, 3.0), target, 55, 3, (.45, .60, 1))
        lamp('Window', (-1.9, 2.5, 2.2), target, 100, .6, (1, .60, .28))
        lamp('Dusk', (2.0, 2.5, 2.8), target, 70, 2, (.42, .55, 1))
        floor, rough = (.05, .055, .07, 1), .28
    bpy.ops.mesh.primitive_plane_add(size=40)
    ground = bpy.context.object
    ground.name = 'Review floor'
    material = bpy.data.materials.new('Review floor')
    material.use_nodes = True
    shader = material.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = floor
    shader.inputs['Roughness'].default_value = rough
    ground.data.materials.append(material)


def shoot(path, azimuth, target, distance, size, lens=75, pitch=4):
    scene = bpy.context.scene
    camera = bpy.data.cameras.new('Review')
    obj = bpy.data.objects.new('Review', camera)
    scene.collection.objects.link(obj)
    camera.lens, camera.sensor_fit, camera.sensor_height, camera.clip_start = lens, 'VERTICAL', 36, .02
    a, e = math.radians(azimuth), math.radians(pitch)
    target = Vector(target)
    obj.location = target + distance * Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    obj.rotation_euler = (target - obj.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = obj
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


FULL, BODY = (0, 0, .87), dict(distance=4.6, size=(620, 1300))
SHOTS = {  # pose, azimuth, target, options
    'front': ('stand', 0, FULL, BODY), 'side': ('stand', 90, FULL, BODY), 'back': ('stand', 180, FULL, BODY),
    'three-quarter': ('stand', 35, FULL, BODY), 'back-quarter': ('stand', 150, FULL, BODY),
    'face': ('stand', 22, (0, -.05, 1.60), dict(distance=1.15, size=(1000, 1100), lens=90, pitch=2)),
    'face-front': ('stand', 0, (0, -.05, 1.60), dict(distance=1.15, size=(1000, 1100), lens=90, pitch=0)),
    'head-back': ('stand', 155, (0, -.05, 1.60), dict(distance=1.15, size=(1000, 1100), lens=90, pitch=14)),
    'head-side': ('stand', 90, (0, -.05, 1.60), dict(distance=1.15, size=(1000, 1100), lens=90, pitch=2)),
    'torso': ('stand', 15, (0, 0, 1.22), dict(distance=1.7, size=(1100, 1200), lens=75, pitch=2)),
    'waist': ('stand', 12, (0, 0, .97), dict(distance=.9, size=(1100, 900), lens=75, pitch=-4)),
    'feet': ('stand', 40, (0, 0, .13), dict(distance=1.3, size=(1100, 800), lens=75, pitch=12)),
    'heel': ('stand', 165, (0, 0, .13), dict(distance=1.3, size=(1100, 800), lens=75, pitch=12)),
    'stride': ('stride', 60, FULL, dict(distance=4.6, size=(900, 1300))),
    'stride-front': ('stride', 10, FULL, BODY),
    'seated': ('sit', 48, (0, -.15, .66), dict(distance=3.8, size=(1000, 1200))),
    'seated-side': ('sit', 95, (0, -.15, .66), dict(distance=3.8, size=(1000, 1200))),
    'seated-front': ('sit', 8, (0, -.15, .60), dict(distance=3.4, size=(1000, 1200), pitch=-2)),
    'hand': ('stand', 55, (.24, -.05, .82), dict(distance=.8, size=(900, 1000), lens=80, pitch=5)),
    'seated-back': ('sit', 150, (0, 0, .75), dict(distance=2.8, size=(1000, 1200), pitch=14)),
    'reach-back': ('reach', 160, (0, 0, 1.1), dict(distance=2.6, size=(1000, 1200), pitch=12)),
    'reach': ('reach', -50, (0, -.2, .87), dict(distance=4.6, size=(900, 1300))),
}


def seat():
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, .10, .205))
    box = bpy.context.object
    box.name = 'Review seat'
    box.scale = (.46, .46, .41)
    box.data.materials.append(bpy.data.materials['Review floor'])


def main(out, names):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    rig = bpy.data.objects['Rig']
    modes = [m for m in ('studio', 'blue') if m in names] or ['studio', 'blue']
    names = [n for n in names if n in SHOTS] or list(SHOTS)
    for mode in modes:
        stage(mode)
        for name in names:
            position, azimuth, target, options = SHOTS[name]
            pose(rig, position)
            for old in [o for o in bpy.data.objects if o.name.startswith('Review seat')]:
                bpy.data.objects.remove(old)
            if name in ('seated', 'seated-back'):  # the other seated views show the cloth underneath
                seat()
            shoot(out / f'{name}{"" if mode == "studio" else "-blue"}.png', azimuth, target, **options)


if __name__ == '__main__':
    arguments = sys.argv[sys.argv.index('--') + 1:]
    main(arguments[0], arguments[1:])
