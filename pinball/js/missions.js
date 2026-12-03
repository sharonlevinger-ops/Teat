// Mission system (tables that define L.MISSIONS): enter the start hole to begin the next mission,
// finish its goal before the timer runs out. Each mission: points + a bonus-multiplier step.
// All missions done = the table's final mission mode (double scoring for a while + a big award).
import * as L from './layout.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');

export const hasMissions = () => Array.isArray(L.MISSIONS) && L.MISSIONS.length > 0;
const remaining = (g) => L.MISSIONS.filter((m) => !g.missionsDone.includes(m.id));
export const nextMission = (g) => (hasMissions() ? remaining(g)[0] || null : null);

// the start hole was entered: begin the next mission if none is running
export function onStartHole(g) {
  if (!hasMissions() || g.mission || !g.live || g.practice) return false;
  const m = nextMission(g);
  if (!m) return false;
  g.mission = { id: m.id, count: 0, t: m.time };
  const n = L.MISSIONS.indexOf(m) + 1;
  g.ui.message(`משימה ${n}/${L.MISSIONS.length}: ${m.name}`, `${m.text} · ${m.time} שניות`, '#ffb347', 2.2);
  g.sound.play('lock');
  g.world.fx('missionStart', { i: n - 1 });
  return true;
}

// a game event happened (ramp, orbit, bumper, drop, shield, hole:<id>)
export function onEvent(g, type) {
  if (!g.mission || !g.live) return;
  const m = L.MISSIONS.find((x) => x.id === g.mission.id);
  if (!m || m.event !== type) return;
  g.mission.count++;
  if (g.mission.count < m.goal) { g.sound.play('target'); return; }
  complete(g, m);
}

function complete(g, m) {
  g.mission = null;
  g.missionsDone.push(m.id);
  const v = g.addScore(m.reward);
  g.bonusX = Math.min(g.bonusMax, g.bonusX + 1);
  g.ui.message(`${m.name}: הושלמה!`, `+${fmt(v)} · בונוס x${g.bonusX}`, '#9fff8a', 2.2);
  g.sound.play('jackpot'); g.world.fx('lightshow');
  g.world.fx('missionDone', { i: L.MISSIONS.indexOf(m) });
  if (!remaining(g).length) finale(g);
}

// every mission done: the table's final mission mode
function finale(g) {
  const f = L.MISSION_FINAL || { name: 'כל המשימות', time: 30, reward: 1000000 };
  const v = g.addScore(f.reward);
  g.streakT = Math.max(g.streakT, f.time); g.world.fx('streak', { on: true });
  g.ui.message(`${f.name}!`, `+${fmt(v)} · ${f.time} שניות של ניקוד כפול`, '#ff7a3a', 3);
  g.sound.play('multiball'); g.world.fx('missionFinale');
  g.achieve('missions');
  g.missionsDone = []; // a new round of missions can begin
}

export function update(g, dt) {
  if (!g.mission || !g.live) return;
  g.mission.t -= dt;
  if (g.mission.t <= 0) {
    const m = L.MISSIONS.find((x) => x.id === g.mission.id);
    g.mission = null;
    g.ui.message('המשימה נכשלה', `${m.name} · נסו שוב ב${L.TEXT.mine}`, '#ff8a6a', 1.4);
    g.sound.play('rampFail');
    g.world.fx('missionFail');
  }
}

// the ball is over: a running mission is lost (it can be started again)
export function onBallEnd(g) { g.mission = null; }

// goal line text while a mission runs, or the next mission to start
export function goal(g) {
  if (!hasMissions()) return null;
  if (g.mission) {
    const m = L.MISSIONS.find((x) => x.id === g.mission.id);
    return `🎯 ${m.name}: ${g.mission.count}/${m.goal} · ${Math.ceil(g.mission.t)} שנ׳`;
  }
  return null;
}
export function idleHint(g) {
  const m = nextMission(g);
  if (!m) return null;
  return `🎯 ${L.TEXT.mine}: משימה ${L.MISSIONS.indexOf(m) + 1}/${L.MISSIONS.length} – ${m.name}`;
}
