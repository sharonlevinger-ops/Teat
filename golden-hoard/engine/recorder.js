// Rolling recording of the last few seconds of play (ball positions, flipper
// angles, score) at 30 Hz. Feeds the drain replay and the "report a spot" dump.
const HZ = 30;

export class Recorder {
  constructor(seconds = 6) {
    this.max = Math.ceil(seconds * HZ);
    this.frames = [];
    this.acc = 0;
  }
  clear() { this.frames = []; this.acc = 0; }
  // call once per rendered frame with the real elapsed time
  sample(game, dt) {
    if (game.paused || game.state !== 'play') return;
    this.acc += dt;
    if (this.acc < 1 / HZ) return;
    this.acc %= 1 / HZ;
    this.frames.push({
      t: +game.time.toFixed(3),
      balls: game.balls.map((b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, z: b.z, r: b.r, roll: b.roll, ride: b.ride ? b.ride.ramp.id : null, held: !!b.held })),
      fl: game.flippers.map((f) => f.angle),
      L: game.input.left, R: game.input.right,
      score: game.score,
    });
    if (this.frames.length > this.max) this.frames.shift();
  }
  // frames of the last `seconds` seconds (oldest first)
  last(seconds) {
    const n = Math.min(this.frames.length, Math.ceil(seconds * HZ));
    return this.frames.slice(this.frames.length - n);
  }
}
export const RECORD_HZ = HZ;
