"""How the Company's panorama is laid out: shared by the render, the picture and the drum that carries it.

Angles are degrees left of the far wall, and degrees of elevation. The middle of the view gets the pixels: the sky, the
street below and the far sides are seldom looked at, so they are squeezed.
"""
LEFT, RIGHT, LOW, HIGH = 160, -70, -42, 24
EYE = 1.6  # Height of the panorama's camera above the office floor.
# (angle, angle, pixels per degree against the middle's)
ACROSS = ((160, 82, .42), (82, -48, 1), (-48, -70, .5))
UP = ((-42, -15, .45), (-15, 14, 1), (14, 24, .4))


def share(bands, angle):
    """Where an angle falls in the picture, 0 to 1."""
    total = sum(abs(b - a) * weight for a, b, weight in bands)
    done = 0
    for a, b, weight in bands:
        t = min(1, max(0, (angle - a) / (b - a)))
        done += t * abs(b - a) * weight
    return done / total


def stops(bands, step):
    """Angles for the drum's columns or rows, with one on every seam."""
    angles = [bands[0][0]]
    for a, b, _ in bands:
        count = max(1, round(abs(b - a) / step))
        angles += [a + (b - a) * i / count for i in range(1, count + 1)]
    return angles


def picture_size(width):
    ratio = sum(abs(b - a) * w for a, b, w in UP) / sum(abs(b - a) * w for a, b, w in ACROSS)
    return width, round(width * ratio / 2) * 2
