"""WP2 kit atlas. Front U 0..0.5, rear U 0.5..1, V increases up the body."""
import json
from pathlib import Path
import bpy

OUT = Path(__file__).resolve().parents[1] / '.local/wp2/materials'
SIZE = 2048


def linear(hex_colour):
    def convert(pair):
        x = int(pair, 16) / 255
        return x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4
    return tuple(convert(hex_colour[i:i+2]) for i in (0, 2, 4)) + (1.,)


def atlas():
    # Two independent UV islands for the unfolded front and rear panels.
    mesh = bpy.data.meshes.new("Kit UV layout")
    vertices, faces, coordinates = [], [], []
    for side in range(2):
        faces.append(tuple(range(side * 4, side * 4 + 4)))
        for u, v in [(0, 0), (1, 0), (1, 1), (0, 1)]:
            vertices.append((1.1 * side + u, 2 * v, 0))
            coordinates.append(((u + side) * .5, v))
    mesh.from_pydata(vertices, [], faces)
    layer = mesh.uv_layers.new(name='Kit')
    for loop in mesh.loops:
        layer.data[loop.index].uv = coordinates[loop.vertex_index]
    item = bpy.data.objects.new('Jersey print master', mesh)
    bpy.context.scene.collection.objects.link(item)
    bpy.context.view_layer.objects.active = item
    item.select_set(True)
    return item


def bake(item, kit):
    name = kit['id']
    mat = bpy.data.materials.new(name + ' twill')
    mat.use_nodes = True
    item.data.materials.clear()
    item.data.materials.append(mat)
    nodes = mat.node_tree.nodes
    nodes.clear()
    link = mat.node_tree.links.new
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(OUT / (name + '-mask.png')))
    tex.image.colorspace_settings.name = 'Non-Color'
    tex.interpolation = 'Closest'
    rgb = nodes.new('ShaderNodeSeparateColor')
    link(tex.outputs[0], rgb.inputs[0])
    dyes = nodes.new('ShaderNodeMixRGB')
    dyes.inputs[1].default_value = linear(kit['base'])
    dyes.inputs[2].default_value = linear(kit['letters'])
    link(rgb.outputs[0], dyes.inputs[0])
    thread = nodes.new('ShaderNodeMath')
    thread.operation = 'MULTIPLY_ADD'
    thread.inputs[1].default_value = -.23
    link(rgb.outputs[2], thread.inputs[0])
    link(rgb.outputs[1], thread.inputs[2])
    emission = nodes.new('ShaderNodeEmission')
    link(dyes.outputs[0], emission.inputs[0])
    link(thread.outputs[0], emission.inputs[1])
    link(emission.outputs[0], nodes.new('ShaderNodeOutputMaterial').inputs[0])
    target = nodes.new('ShaderNodeTexImage')
    target.image = bpy.data.images.new(name, width=SIZE, height=SIZE, alpha=False)
    target.image.colorspace_settings.name = 'sRGB'
    nodes.active = target
    if 'FINISHED' not in bpy.ops.object.bake(type='EMIT', margin=0, use_clear=True):
        raise RuntimeError('Cannot bake ' + name)
    target.image.file_format = 'PNG'
    target.image.filepath_raw = str(OUT / (name + '-albedo.png'))
    target.image.save()
    print('Baked', name, list(target.image.size))


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 1
scene.render.bake.use_selected_to_active = False
template = atlas()
for record in json.loads((OUT / 'kits.json').read_text(encoding='utf-8')):
    bake(template, record)
