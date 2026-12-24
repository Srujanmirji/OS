// Walks every frame of each building's entrance and exit in Node: timing, speed, reach, and room between him and the door.
import assert from 'node:assert/strict';
import console from 'node:console';
import { buildings } from '../src/universe/buildings.ts';
import { doors, handleAt, handOf, momentOf, startEntering, startLeaving, walkInLeft, WALK_IN_TIME } from '../src/universe/entrance.ts';

const DT = 1 / 120;
const BODY = 0.2;
const SHOULDER = 0.19;
const ARM = 0.61;
const starts = [[0, 1.6, 0], [0, 4, 0], [2.3, 1.2, 1.2], [-2.3, 1.2, -1.2], [1.2, 0.6, Math.PI], [0.2, 0.45, 0]];
const report = {};

/** Distance on the floor from a point to the segment between two others. */
function gap([x, z], [ax, az], [bx, bz]) {
  const [dx, dz] = [bx - ax, bz - az];
  const share = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - share * dx, z - az - share * dz);
}

function walk(passage, name, door) {
  let previous = momentOf(passage, 0);
  let [fastest, spin, room, stretch] = [0, 0, Infinity, 0];
  const order = [previous.phase];
  for (let time = DT; time < passage.marks.done; time += DT) {
    const now = momentOf(passage, time);
    for (const value of Object.values(now)) assert.ok(typeof value === 'string' || Number.isFinite(value), `${name} breaks at ${time}`);
    fastest = Math.max(fastest, Math.hypot(now.x - previous.x, now.z - previous.z) / DT);
    spin = Math.max(spin, Math.abs(now.yaw - previous.yaw) / DT);
    if (door.kind === 'swing') {
      const [hingeX, hingeZ] = door.leaves[0].hinge;
      const edge = handleAt(door, now.open);
      room = Math.min(room, gap([now.x, now.z], [hingeX, hingeZ], [edge.x, edge.z]));
      if (now.hand > 0.98) {
        const side = handOf(door) === 'R' ? SHOULDER : -SHOULDER;
        const shoulder = [now.x + Math.cos(now.yaw) * side, now.z - Math.sin(now.yaw) * side];
        stretch = Math.max(stretch, Math.hypot(edge.x - shoulder[0], edge.z - shoulder[1], 0.2));
      }
    } else if (Math.abs(now.z - door.leaves[0].hinge[1]) < 0.3) {
      assert.ok(now.open > 0.75, `${name}: the glass is only ${now.open.toFixed(2)} open as he passes.`);
    }
    if (now.phase !== order.at(-1)) order.push(now.phase);
    previous = now;
  }
  return { seconds: passage.marks.done, fastest, spin, room, stretch, order };
}

for (const { id, size: [, , depth] } of buildings) {
  const [front, door] = [depth / 2, doors[id]];
  for (const [index, [x, out, yaw]] of starts.entries()) {
    const name = `${id} from ${x}, ${out}`;
    const seen = walk(startEntering(id, front, { x, z: front + out, yaw, speed: 0 }), name, door);
    if (!index) {
      report[id] = seen;
      assert.ok(seen.seconds > 1.8 && seen.seconds <= 2.8, `${name} takes ${seen.seconds.toFixed(2)} s.`);
    }
    assert.ok(seen.seconds < 4, `${name} takes ${seen.seconds.toFixed(2)} s.`);
    assert.ok(seen.fastest < 4, `${name} reaches ${seen.fastest.toFixed(2)} m/s.`);
    assert.ok(seen.room > BODY, `${name}: ${seen.room.toFixed(2)} m between him and the leaf.`);
    assert.ok(seen.stretch < ARM, `${name}: the handle gets ${seen.stretch.toFixed(2)} m away while he holds it.`);
    assert.deepEqual(seen.order, door.kind === 'swing' ? ['approach', 'reach', 'open', 'cover'] : ['approach', 'cover']);
  }
  const out = walk(startLeaving(id, front, { x: 0, z: front + 1.6 }), `${id} way out`, door);
  report[id].out = out.seconds;
  assert.ok(out.seconds < 2.4 && out.fastest < 4, `${id} way out: ${out.seconds.toFixed(2)} s at up to ${out.fastest.toFixed(2)} m/s.`);
  assert.equal(momentOf(startLeaving(id, front, { x: 0, z: front + 1.6 }), 99).open, 0);
}
assert.ok(walkInLeft(0) > 1 && walkInLeft(WALK_IN_TIME) === 0);
console.log(JSON.stringify(report, (_, value) => (typeof value === 'number' ? +value.toFixed(2) : value), 1));
