"""Build a separate visual review from Blender Studio's CC0 bundle v1.4.1.

Run with Blender in background mode, with auto-execution disabled:
blender -b human_base_meshes_bundle.blend --disable-autoexec --python build_study.py -- OUTPUT
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree

OUTPUT = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
OUTPUT.mkdir(parents=True, exist_ok=True)
options = sys.argv[sys.argv.index("--") + 2:]
MOTION = Path(options[0]).resolve() if options else None
if MOTION:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "character-production"))
    sys.dont_write_bytecode = True
    from wardrobe import finish
    from retarget import retarget
    from batch import batch_details
body_source = bpy.data.objects["GEO-body_male_realistic"]
body_mesh = body_source.data.copy()
eye_sources = [
    (eye.data.copy(), eye.matrix_world.copy())
    for eye in body_source.children if ".eye." in eye.name
]
origin = body_source.matrix_world.translation.copy()
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.view_settings.view_transform = "AgX"


def material(name, rgb, roughness, metal=0, bump=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    if bump:
        noise = mat.node_tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 270
        relief = mat.node_tree.nodes.new("ShaderNodeBump")
        relief.inputs["Strength"].default_value = .24
        relief.inputs["Distance"].default_value = bump
        mat.node_tree.links.new(noise.outputs["Fac"], relief.inputs["Height"])
        mat.node_tree.links.new(relief.outputs["Normal"], shader.inputs["Normal"])
    return mat


skin = material("Warm skin | neutral study", (.38, .188, .115), .51, bump=.001)
skin.node_tree.nodes["Principled BSDF"].inputs["Subsurface Weight"].default_value = .07
cotton = material("Hoodie | brushed charcoal cotton", (.026, .028, .033), .83, bump=.003)
cargo = material("Trousers | graphite twill", (.019, .022, .028), .79, bump=.002)
hair = material("Hair | espresso", (.013, .008, .006), .58, bump=.002)
orange = material("Trim | burnt orange", (.57, .132, .027), .54)
rib = material("Cuff and hem | ribbed knit", (.016, .018, .022), .87, bump=.0025)
cream = material("Sneakers | chalk leather", (.68, .64, .55), .52, bump=.002)
metal = material("Hardware | anodized graphite", (.026, .028, .032), .34, .56)
thread = material("Thread | charcoal", (.053, .056, .062), .88)
sole = material("Sneakers | gum rubber", (.32, .096, .033), .72)


def object_for(mesh, name):
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def smooth_range(value, start, end):
    t = max(0, min(1, (value - start) / (end - start)))
    return t * t * (3 - 2 * t)


def arm_point(point):
    p = point.copy()
    direction = math.copysign(1, p.x)
    shoulder_x, shoulder_z = .175, 1.365
    weight = smooth_range(abs(p.x), .164, .283) * smooth_range(p.z, .58, .71)
    angle = math.radians(19) * weight * direction
    dx, dz = p.x - shoulder_x * direction, p.z - shoulder_z
    p.x = shoulder_x * direction + math.cos(angle) * dx + math.sin(angle) * dz
    p.z = shoulder_z - math.sin(angle) * dx + math.cos(angle) * dz
    return p


def sleeve_mask(p):
    return smooth_range(abs(p.x), .17, .31) * smooth_range(p.z, .71, .95)


def hoodie_mask(p):
    return smooth_range(p.z, .88, .96) * (1 - smooth_range(p.z, 1.398, 1.43))


def shoe_width(p):
    return (1 - smooth_range(p.z, .071, .125)) * .010


body = object_for(body_mesh, "SRUJAN | continuous anatomical base and garment study")
materials = [mat.copy() for mat in (skin, cotton, cargo, cream, sole, rib)]
body_mesh.materials.clear()
for mat in materials:
    body_mesh.materials.append(mat)
points = [v.co.copy() for v in body_mesh.vertices]
normals = [v.normal.copy() for v in body_mesh.vertices]

# Cloth follows continuous human topology. Extra ease is strongest at the
# shoulder, calf and forearm and tapers to the ribbing and shoe openings.
for vertex, p, normal in zip(body_mesh.vertices, points, normals):
    hoodie = hoodie_mask(p)
    sleeve = sleeve_mask(p)
    hand = abs(p.x) > .385 and p.z < .93
    area = max(hoodie, sleeve) if not hand else 0
    folds = .004 * math.sin(87 * p.z + 13 * p.y + 18 * p.x)
    folds += .003 * math.sin(113 * p.z - 39 * p.x)
    trousers = smooth_range(p.z, .10, .18) * (1 - smooth_range(p.z, .88, .97))
    if abs(p.x) > .24 and p.z > .70:
        trousers = 0
    radial = Vector((normal.x, normal.y, normal.z * .16))
    vertex.co = arm_point(p + radial * (area * (.021 + folds) + trousers * (.013 + folds) + shoe_width(p)))
    vertex.co.z += .010
# Select the base fabric and skin materials on the connected mesh.
def surface_index(p):
    hand = abs(p.x) > .386 and p.z < .93
    if p.z < .017:
        return 4
    if p.z < .105:
        return 3
    if not hand and (hoodie_mask(p) > .45 or sleeve_mask(p) > .48):
        return 5 if p.z < .965 or (abs(p.x) > .354 and p.z < 1.035) else 1
    if p.z < .965 and not hand and abs(p.x) < .27:
        return 2
    return 0


color = body_mesh.color_attributes.new(name="Garment and skin", type="FLOAT_COLOR", domain="POINT")
skin_pigment = Vector(materials[0].diffuse_color)
cotton_pigment = Vector(materials[1].diffuse_color)
for i, point in enumerate(points):
    index = surface_index(point)
    pigment = materials[index].diffuse_color
    if MOTION and 1.390 < point.z < 1.470 and index in (0, 1):
        # The bound opening dips at the front. Blend against its rim on
        # the connected neck surface so there is no jagged skin fringe.
        front = 1 - smooth_range(point.y, -.085, -.020)
        opening = 1.449 - .027 * front
        skin_amount = smooth_range(point.z, opening - .010, opening + .009)
        pigment = cotton_pigment.lerp(skin_pigment, skin_amount)
    color.data[i].color = pigment
for mat in materials:
    vertex_color = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    vertex_color.layer_name = color.name
    mat.node_tree.links.new(vertex_color.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
for face in body_mesh.polygons:
    p = sum((points[i] for i in face.vertices), Vector()) / len(face.vertices)
    face.material_index = surface_index(p)
    face.use_smooth = True
body_mesh.update()
sub = body.modifiers.new("Garment and face surface preview", "SUBSURF")
sub.levels = sub.render_levels = 1

# Keep the source eye shape and assign simple physically based eye surfaces.
sclera = material("Eyes | sclera", (.65, .58, .49), .25)
iris = material("Eyes | warm brown iris", (.076, .036, .014), .23)
pupil = material("Eyes | pupil", (.008, .005, .003), .2)
for index, (mesh, matrix) in enumerate(eye_sources):
    model = object_for(mesh, f"Eye {index + 1}")
    center = matrix.translation - origin + Vector((0, 0, .010))
    for v in mesh.vertices:
        v.co = matrix @ v.co - origin + Vector((0, 0, .010))
    mesh.materials.clear()
    for mat in (sclera, iris, pupil):
        mesh.materials.append(mat)
    for face in mesh.polygons:
        p = face.center - center
        distance = math.hypot(p.x, p.z)
        face.material_index = (2 if distance < .0027 else 1) if p.y < -.009 and distance < .0058 else 0
        face.use_smooth = True


def mesh_part(name, verts, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    for face in mesh.polygons:
        face.use_smooth = True
    return object_for(mesh, name)


def line(name, points, width, mat):
    path = bpy.data.curves.new(name, "CURVE")
    path.dimensions = "3D"
    path.resolution_u = 6 if MOTION else 10
    path.bevel_resolution = 1 if MOTION else 2
    path.bevel_depth = width
    path.use_fill_caps = True
    spline = path.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for item, point in zip(spline.bezier_points, points):
        item.co = point
        item.handle_left_type = item.handle_right_type = "AUTO"
    path.materials.append(mat)
    return object_for(path, name)


# Project a continuous hairline onto the sculpt and model swept locks as
# shallow relief in the shell, so every lock stays attached to the scalp.
head = BVHTree.FromPolygons(points, [tuple(face.vertices) for face in body_mesh.polygons])
crown = Vector((0, -.034, 1.605))
scalp_verts = []
scalp_faces = []
columns, rows = (84, 33) if MOTION else (100, 37)
for j in range(rows):
    t = j / (rows - 1)
    for i in range(columns):
        azimuth = i * math.tau / columns
        front = (1 - math.sin(azimuth)) / 2
        edge = 2.15 - 1.19 * front ** 1.4
        tilt = .012 + t * edge
        direction = Vector((math.cos(azimuth)*math.sin(tilt),
                            math.sin(azimuth)*math.sin(tilt), math.cos(tilt)))
        hit, normal, _, _ = head.ray_cast(crown+direction*.35, -direction, .35)
        if hit is None:
            raise RuntimeError("Scalp sample missed the head")
        ridge = math.sin(18*azimuth + 12*tilt + math.sin(azimuth*3))
        detail = .0039 * ridge * math.sin(math.pi*t)**.65
        lift = .001 + (1-t**4)*(.010 + .018*front) + detail
        scalp_verts.append(hit + normal*lift + Vector((-.015*(1-t)**2, 0, .010)))
        if j:
            left = (j-1)*columns+i
            right = (j-1)*columns+(i+1)%columns
            scalp_faces.append((left, left+columns, right+columns, right))
scalp_faces.append(tuple(range(columns)))
mesh_part("Hair | swept sculpt over anatomical scalp", scalp_verts, scalp_faces, hair)

for side in (-1, 1):
    line("Brow", [(side*.018,-.133,1.609),(side*.028,-.136,1.614),
                 (side*.042,-.131,1.616),(side*.056,-.115,1.609)], .0035, hair)
    line("Orange drawcord", [(side*.037,-.118,1.389), (side*.035,-.15,1.332),
                            (side*.046,-.158,1.262), (side*.043,-.155,1.225)], .0023, orange)
    line("Pocket welt", [(side*.126,-.119,1.048),(side*.105,-.133,1.012),
                         (side*.085,-.136,.979)], .0021, thread)
line("Hood | bound neckline", [(-.074,-.051,1.423),(-.042,-.101,1.409),(0,-.11,1.406),
                             (.042,-.101,1.409),(.074,-.051,1.423),(.063,.045,1.424),
                             (0,.069,1.432),(-.063,.045,1.424),(-.074,-.051,1.423)], .014, rib)
line("Hood | draped fold", [(-.132,.057,1.377),(-.108,.109,1.388),(-.073,.139,1.346),
                           (0,.159,1.327),(.073,.139,1.346),(.108,.109,1.388),(.132,.057,1.377)], .027, cotton)
line("Headphone band", [(-.092,-.055,1.375),(-.103,.049,1.396),(0,.113,1.395),
                         (.103,.049,1.396),(.092,-.055,1.375)], .009, metal)
for side in (-1, 1):
    line("Headphone ring", [(side*.092 + .026*math.cos(i*math.tau/24), -.099,
                            1.377 + .026*math.sin(i*math.tau/24)) for i in range(25)], .003, orange)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=(side*.092,-.078,1.377))
    cup = bpy.context.object
    cup.name = "Headphone | graphite earcup"
    cup.scale = (.034,.022,.034)
    cup.data.materials.append(metal)
    for face in cup.data.polygons:
        face.use_smooth = True

surface = BVHTree.FromPolygons([v.co.copy() for v in body_mesh.vertices],
                               [tuple(p.vertices) for p in body_mesh.polygons])
pose_details = []
for side, suffix in ((-1, "R"), (1, "L")):
    def shoe_point(x, y):
        hit, _, _, _ = surface.ray_cast(Vector((x,y,.17)), Vector((0,0,-1)), .15)
        return hit + Vector((0,0,.003)) if hit is not None else None

    for row in range(0 if MOTION else 5):
        y = -.100 + .012 * row
        x = side * (.191 - .0028*row)
        lace_points = [shoe_point(x+offset, y) for offset in (-.016, 0, .016)]
        if all(point is not None for point in lace_points):
            cord = line("Sneaker | cotton lace", lace_points, .0017, thread)
            pose_details.append((cord, "Foot."+suffix))

    # A bellows pocket follows the thigh under the relaxed side seam.
    pocket_vertices = []
    pocket_faces = []
    for j in range(5):
        v = j / 4
        for i in range(5):
            u = i / 4
            y = -.052 + .100 * u
            z = .665 + .145 * v
            hit, _, _, _ = surface.ray_cast(Vector((side*.25,y,z)), Vector((-side,0,0)), .15)
            if hit is None:
                raise RuntimeError("Cargo pocket sample missed the trousers")
            hit.x += side * (.003 + .013 * math.sin(math.pi*u)*math.sin(math.pi*v))
            pocket_vertices.append(hit)
            if i and j:
                idx = j*5+i
                face = (idx-6, idx-5, idx, idx-1)
                pocket_faces.append(tuple(reversed(face)) if side < 0 else face)
    pocket = mesh_part("Cargo | bellows pocket", pocket_vertices, pocket_faces, cargo)
    solid = pocket.modifiers.new("Fabric backing", "SOLIDIFY")
    solid.thickness = .002
    pose_details.append((pocket, "Thigh."+suffix))
    edge_points = [pocket_vertices[i] + Vector((side*.002,0,0)) for i in (20,21,22,23,24)]
    flap = line("Cargo | stitched flap", edge_points, .0021, thread)
    pose_details.append((flap, "Thigh."+suffix))

if MOTION:
    pose_details.extend(finish(surface, line, mesh_part, cotton, rib, thread, orange, cream, sole, metal))
    for vertex, p in zip(body_mesh.vertices, points):
        if p.z < .126:
            weight = 1 - smooth_range(p.z, .097, .126)
            side = math.copysign(1, p.x)
            vertex.co.x += (.176*side - vertex.co.x) * weight * .43
            vertex.co.y += (-.030 - vertex.co.y) * weight * .38
            vertex.co.z += max(0, .022 - vertex.co.z) * weight
    body_mesh.update()

def lettering(label, value, location, size, rotation):
    data = bpy.data.curves.new(label, "FONT")
    data.body = value
    data.size = size
    data.align_x = "CENTER"
    data.materials.append(orange)
    obj = object_for(data, label)
    obj.location = location
    obj.rotation_euler = rotation


lettering("Studio chest mark", "S/OS", (-.093,-.121,1.265), .022, (math.pi/2,0,0))
lettering("Studio back mark", "/S", (0,.139,1.235), .043, (math.pi/2,0,math.pi))

# Candidate rig uses soft weight transitions across knees, hips and elbows.
rig_data = bpy.data.armatures.new("Tailoring and seated-pose skeleton")
rig = object_for(rig_data, "Candidate skeleton")
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")

def bone(name, head, tail, parent=None):
    item = rig_data.edit_bones.new(name)
    item.head, item.tail = head, tail
    if parent:
        item.parent = rig_data.edit_bones[parent]


bone("Pelvis", (0,.025,.94), (0,.025,1.1))
bone("Chest", (0,.025,1.1), (0,.018,1.40), "Pelvis")
if MOTION:
    bone("Head", (0,-.043,1.437), (0,-.040,1.605), "Chest")
for side, suffix in ((1,"L"),(-1,"R")):
    h, k, a = (side*.106,.035,.932), (side*.127,.004,.509), (side*.174,.045,.115)
    bone("Thigh."+suffix, h, k, "Pelvis")
    bone("Shin."+suffix, k, a, "Thigh."+suffix)
    bone("Foot."+suffix, a, (side*.187,-.125,.051), "Shin."+suffix)
    shoulder = arm_point(Vector((side*.171,.018,1.372)))
    elbow = arm_point(Vector((side*.288,-.017,1.132)))
    wrist = arm_point(Vector((side*.391,-.049,.938)))
    bone("Arm."+suffix, shoulder, elbow, "Chest")
    bone("Forearm."+suffix, elbow, wrist, "Arm."+suffix)
    if MOTION:
        palm = arm_point(Vector((side*.410,-.067,.859)))
        bone("Hand."+suffix, wrist, palm, "Forearm."+suffix)
bpy.ops.object.mode_set(mode="OBJECT")

groups = {b.name: body.vertex_groups.new(name=b.name) for b in rig_data.bones}
for i, p in enumerate(points):
    suffix = "L" if p.x > 0 else "R"
    # The arms and outer thighs share an X range in the A-pose. Separate
    # them below the waist so trouser panels never follow the forearms.
    arm_edge = .29 - .12 * smooth_range(p.z, 1.02, 1.34) if MOTION else .17
    if MOTION and p.z > 1.416:
        head = smooth_range(p.z, 1.416, 1.477)
        weights = {"Chest": 1-head, "Head": head}
    elif abs(p.x) > arm_edge and p.z > .68:
        arm = smooth_range(abs(p.x), arm_edge, max(.254, arm_edge + .046))
        fore = smooth_range(abs(p.x), .275, .329)
        hand = 1 - smooth_range(p.z, .907, .964) if MOTION else 0
        weights = {"Chest": 1-arm, "Arm."+suffix: arm*(1-fore), "Forearm."+suffix: arm*fore*(1-hand)}
        if MOTION:
            weights["Hand."+suffix] = arm*fore*hand
    else:
        thigh = 1 - smooth_range(p.z, .873, 1.03)
        shin = 1 - smooth_range(p.z, .468, .554)
        foot = 1 - smooth_range(p.z, .081, .15)
        chest = smooth_range(p.z, 1.02, 1.23)
        weights = {"Pelvis": (1-thigh)*(1-chest), "Chest": (1-thigh)*chest,
                   "Thigh."+suffix: thigh*(1-shin), "Shin."+suffix: thigh*shin*(1-foot),
                   "Foot."+suffix: thigh*shin*foot}
    for name, value in weights.items():
        if value > .0001:
            groups[name].add([i], value, "REPLACE")
deform = body.modifiers.new("Prototype skin", "ARMATURE")
deform.object = rig
deform.use_deform_preserve_volume = True
bpy.context.view_layer.objects.active = body
bpy.ops.object.modifier_move_up(modifier=deform.name)
body.parent = rig
for obj in list(scene.objects):
    if obj in (body, rig):
        continue
    obj.parent = rig
bpy.context.view_layer.update()
if MOTION:
    for obj in rig.children:
        if obj == body or any(obj == detail for detail, _ in pose_details):
            continue
        joint = "Head" if obj.name.startswith(("Eye ", "Hair", "Brow")) else "Chest"
        pose_details.append((obj, joint))
for obj, joint in pose_details:
    transform = obj.matrix_world.copy()
    obj.parent_type = "BONE"
    obj.parent_bone = joint
    bpy.context.view_layer.update()
    obj.matrix_world = transform

# Portrait and seated framing use fixed studio key, fill and rim.
world = bpy.data.worlds.new("Studio ambient")
world.node_tree.nodes["Background"].inputs[0].default_value = (.16,.19,.24,1)
world.node_tree.nodes["Background"].inputs[1].default_value = .25
scene.world = world

def area(name, at, color, energy, size, target):
    light = bpy.data.lights.new(name,"AREA")
    light.color, light.energy, light.shape, light.size = color, energy, "DISK", size
    obj = object_for(light,name)
    obj.location = at
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()

area("Warm portrait key", (-2.1,-3,3.2), (1,.82,.66), 415, 2.4, (0,0,.99))
area("Cool fill", (2,-1,2.3), (.67,.78,1), 210, 2.1, (0,0,1.1))
area("Warm rim", (1.1,1.5,2.55), (1,.57,.32), 320, 1.6, (0,0,1.05))
bpy.ops.mesh.primitive_plane_add(size=200)
ground = bpy.context.object
ground.name = "Neutral backdrop"
ground.location.z = -.004
ground.data.materials.append(material("Backdrop", (.052,.054,.061), .85))
cam = object_for(bpy.data.cameras.new("Review camera"), "Review camera")
cam.data.type = "ORTHO"
scene.camera = cam
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 650, 760
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"

def frame(at, aim, scale):
    cam.location = at
    cam.rotation_euler = (Vector(aim)-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.data.ortho_scale = scale

frame((.18,-4,1.1), (0,0,.894), 1.95)
bpy.context.preferences.filepaths.save_version = 0
bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
for name, at, aim, scale in [
    ("front",(.13,-4,1.09),(0,0,.89),1.94),
    ("side",(4,-.04,1.03),(0,0,.89),1.94),
    ("back",(.1,4,1.04),(0,0,.89),1.94),
    ("face",(.28,-2,1.63),(0,-.064,1.589),.37),
]:
    frame(at,aim,scale)
    scene.render.filepath = str(OUTPUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)

for side in (() if MOTION else ("L","R")):
    for name, angle in (("Thigh", -1.44), ("Shin",1.31), ("Foot",.12), ("Forearm",-.62), ("Arm",-.13)):
        pb = rig.pose.bones[f"{name}.{side}"]
        pb.rotation_mode = "QUATERNION"
        axis = pb.bone.matrix_local.to_3x3().inverted() @ Vector((1,0,0))
        pb.rotation_quaternion = Quaternion(axis, angle)
if MOTION:
    scene.render.fps = 60
    sub.show_viewport = False
    retarget(rig, MOTION, scene)
    sub.show_viewport = True
    idle = rig.animation_data.nla_tracks.get("SeatedIdle")
    idle.mute = False
    scene.frame_set(int(idle.strips[0].frame_start) + 1)
else:
    rig.location.z = -.425
bpy.context.view_layer.update()
evaluated = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
if MOTION:
    rig.location.z -= .49
else:
    rig.location.z -= min((evaluated.matrix_world @ v.co).z for v in evaluated.data.vertices)
bpy.context.view_layer.update()
# Presentation seat keeps the study separate from the game's interaction anchors.
bpy.ops.mesh.primitive_cube_add(size=1, location=(0,.084,.405))
seat = bpy.context.object
seat.name = "Seated-pose support"
seat.dimensions = (.52,.48,.12)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bevel = seat.modifiers.new("Rounded edges", "BEVEL")
bevel.width, bevel.segments = .045, 4
seat.data.materials.append(metal)
frame((1.48,-3,1.42),(0,-.13,.69),1.53)
scene.render.filepath = str(OUTPUT / "seated.png")
bpy.ops.render.render(write_still=True)

if MOTION:
    rig.location.z = 0
    for track in rig.animation_data.nla_tracks:
        track.mute = track.name != "Idle"
else:
    for pb in rig.pose.bones:
        pb.keyframe_insert(data_path="rotation_quaternion", frame=30)
        pb.rotation_quaternion = Quaternion()
        pb.keyframe_insert(data_path="rotation_quaternion", frame=1)
    rig.keyframe_insert(data_path="location", frame=30)
    rig.location.z = 0
    rig.keyframe_insert(data_path="location", frame=1)
    rig.animation_data.action.name = "Review poses | standing to seated"
seat.hide_render = True
seat.hide_viewport = True
scene.frame_set(0 if MOTION else 1)
frame((.18,-4,1.1), (0,0,.894), 1.95)
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / ("character-production.blend" if MOTION else "character-study.blend")), compress=True)

# The review GLB uses the base topology, no cameras, lights or stage furniture.
if MOTION:
    batch_details(rig, body)
    rig.rotation_euler.z = math.pi
    bpy.context.view_layer.update()
    render_meshes = list(rig.children)
    for mesh in render_meshes:
        transform = mesh.matrix_world.copy()
        mesh.parent = None
        mesh.matrix_world = transform
    for track in rig.animation_data.nla_tracks:
        track.mute = False
else:
    body.parent = None
    render_meshes = [body, *rig.children]
bpy.ops.object.select_all(action="DESELECT")
for obj in [rig, *render_meshes]:
    obj.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=str(OUTPUT / ("character-production.glb" if MOTION else "character-study.glb")),
    export_format="GLB",
    use_selection=True,
    export_apply=False,
    export_vertex_color="ACTIVE",
    export_animations=True,
    export_animation_mode="NLA_TRACKS" if MOTION else "ACTIONS",
)
