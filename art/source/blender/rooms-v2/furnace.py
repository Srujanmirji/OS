"""The calibration room: grey walls, bare lamps and a marker. It proves the encoding and units, see STYLE.md."""
SIZE = (12, 5, 12.6)
ID = "furnace"
LIGHTMAP_PX = {"high": 1024, "low": 512}


def shell(room, finish="Test grey"):
    width, height, depth = room.size
    x, y = width / 2, depth / 2
    corners = [(-x, -y), (x, -y), (x, y), (-x, y)]
    room.slab(finish, corners, 0)
    room.slab(finish, corners, height, down=True)
    for side, span in (("back", width), ("front", width), ("left", depth), ("right", depth)):
        with room.wall(side):
            room.panel(finish, 0, 0, span, height)


def build(room):
    shell(room)
    room.box("Test grey", (2, 2, 0.5), (1, 1, 1), 0.05, omit="bottom")
    room.lamp((-2, 1, 3), 120, (1, .7, .4), radius=0.05, avatar=True)
    room.spotlight((2.5, 0, 4.6), (2.5, 2, 0), 200, 60, 0.3, (.5, .7, 1), key=True)
