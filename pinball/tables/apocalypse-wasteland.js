// ============================================================================
//  SKULL APOCALYPSE — Post-Apocalyptic Wasteland table
//  The playfield art IS the reference image (tables/apocalypse/*). Every
//  collider below is placed in that image's pixel coordinates, so the physics
//  lines up with the picture. The engine knows nothing about this table.
// ============================================================================

const W = 704, TOP = 228, BOTTOM = 1505;   // visible part of the image
const CX = 345;                             // centre between the flippers
const ASSET = (f) => new URL('./apocalypse/' + f, import.meta.url).href;

// ---------------------------------------------------------------------------
//  Geometry (image pixel coordinates)
// ---------------------------------------------------------------------------
const LANE_X0 = 608, LANE_X1 = 645;
const arc = (cx, cy, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });

const SKULL = [[258, 440], [256, 330], [268, 268], [300, 234], [350, 226], [400, 234], [432, 268], [444, 330], [440, 440], [415, 470], [378, 488], [322, 488], [288, 470]];
const MOUTH = { x0: 324, x1: 376, y0: 487, y1: 514 };
const DROPS = {
  drop1: [[351, 566], [375, 611], [327, 611]],   // small WARNING triangle
  drop2: [[392, 551], [411, 588], [373, 588]],   // dark WARNING triangle
  drop3: [[351, 619], [379, 669], [323, 669]],   // big WARNING triangle
};
const BIO = {
  bio1: [[228, 770], [262, 770], [264, 810], [228, 810]],   // left radiation box
  bio2: [[429, 789], [460, 789], [460, 829], [429, 829]],   // right radiation shield
  bio3: [[337, 676], [365, 676], [365, 711], [337, 711]],   // green barrel
};
const BUILDINGS = {
  bldL: [[222, 470], [262, 456], [300, 520], [302, 580], [255, 586], [222, 560]],
  bldR: [[436, 420], [475, 428], [495, 470], [490, 550], [442, 563], [410, 558], [412, 470]],
  bldMR: [[532, 712], [590, 702], [604, 742], [600, 775], [536, 775]],
};
const LEFT_RAMP = [[252, 705], [232, 650], [205, 590], [185, 530], [176, 487], [152, 452], [116, 470], [100, 530], [105, 620], [135, 700], [160, 780], [156, 860], [140, 945]];
const RIGHT_RAMP = [[465, 650], [490, 600], [520, 530], [536, 476], [565, 450], [595, 480], [590, 560], [545, 640], [507, 730], [510, 820], [545, 880], [552, 945]];
const LAVA_BOX = [113, 251];   // where tables/apocalypse/lava.png sits on the art

function build(b) {
  // outer boundary: left wall, rounded top corners, shooter lane outer wall
  b.wall([[70, 1330], [70, 860], [72, 600], [98, 470], [98, 320], ...arc(185, 320, 87, Math.PI, Math.PI * 1.5), [560, 233], ...arc(560, 318, 85, Math.PI * 1.5, Math.PI * 2), [LANE_X1, 1335]], { style: 'none', e: 0.32 });
  b.wall([[LANE_X0, 1335], [LANE_X0, 350]], { style: 'none', e: 0.3 });
  b.wall([[LANE_X0, 1335], [LANE_X1, 1335]], { style: 'none' });
  b.gate('laneGate', LANE_X0, 352, LANE_X1, 322, [-0.62, -0.785]);

  // statues (bumps on the side walls)
  b.wall([[73, 655], [112, 690], [120, 735], [92, 790], [71, 800]], { style: 'none', e: 0.5 });
  b.wall([[LANE_X0, 645], [588, 690], [LANE_X0, 735]], { style: 'none', e: 0.5 });

  // inlane / outlane guides (follow the flipper's top edge)
  b.wall([[110, 960], [110, 1114], [225, 1178]], { style: 'none', e: 0.25 });
  b.wall([[574, 960], [574, 1114], [465, 1178]], { style: 'none', e: 0.25 });
  b.post('postL', 110, 960, 5); b.post('postR', 574, 960, 5);

  // flippers (the art's white scrap flippers)
  const fl = { len: 75, r0: 13, r1: 8, rest: 0.52, up: -0.46, upSpeed: 33, downSpeed: 21, e: 0.4 };
  b.flipper('flipL', Object.assign({ x: 238, y: 1200, side: 'L' }, fl));
  b.flipper('flipR', Object.assign({ x: 452, y: 1200, side: 'R' }, fl));

  // slingshots: first edge is the rubber kicker
  b.sling('slingL', [178, 985], [238, 1123], [168, 1095]);
  b.sling('slingR', [516, 985], [456, 1123], [528, 1097]);

  // cyborg skull boss + mouth scoop
  b.block('skull', SKULL, { e: 0.45 });
  b.hole('mouth', { x0: MOUTH.x0, x1: MOUTH.x1, y0: MOUTH.y0, y1: MOUTH.y1, open: false, holdX: CX + 5, holdY: 445 });

  // WARNING drop targets (the yellow triangles) guard the way to the mouth
  for (const [id, pts] of Object.entries(DROPS)) b.dropShape(id, pts);

  // gear spinners
  b.spinner('gearL', 172, 357, 40);
  b.spinner('gearR', 527, 352, 40);

  // radiation pop bumpers
  b.bumper('barrel1', 303, 630, 21);   // orange radiation sign
  b.bumper('barrel2', 403, 630, 20);   // yellow barrel
  b.bumper('barrel3', 427, 584, 16);   // small radiation sign

  // biohazard standup targets
  for (const [id, pts] of Object.entries(BIO)) b.targetShape(id, pts);

  // ruined buildings
  for (const [id, pts] of Object.entries(BUILDINGS)) b.block(id, pts);

  // ramps: road (left, Industrial) and highway (right)
  b.ramp('industrial', { mouth: [231, 712, 273, 698], path: LEFT_RAMP, minSpeed: 600, speed: 1400, exitSpeed: 480 });
  b.ramp('highway', { mouth: [445, 642, 485, 658], path: RIGHT_RAMP, minSpeed: 600, speed: 1750, exitSpeed: 760 });

  // rollovers (the orange slots) + statue kickback
  b.rollover('outL', 90, 1040, 13);
  b.rollover('inL', 140, 1040, 13);
  b.rollover('inR', 552, 1040, 13);
  b.rollover('outR', 591, 1040, 13);
  b.rollover('kickback', 90, 1150, 14);
}

// ---------------------------------------------------------------------------
//  Rules
// ---------------------------------------------------------------------------
const SURVIVAL = [{ t: 0, m: 1 }, { t: 20, m: 2 }, { t: 45, m: 3 }, { t: 80, m: 5 }];
const fmt = (n) => n.toLocaleString('en-US');
const DROP_IDS = Object.keys(DROPS), BIO_IDS = Object.keys(BIO), BLD_IDS = Object.keys(BUILDINGS);

const rules = {
  ballSaveSecs: 10,
  tiltPerNudge: 34,

  init(g) {
    g.vars = {
      kickback: true, locks: 0, meltdownReady: false, multiball: false, mbName: '',
      jackpot: 2_000_000, nuclearLevel: 0, eye: 0, survivalT: 0, survivalIdx: 0,
      combo: { last: null, t: -99, n: 0 }, comboLit: null,
      stats: { ramps: 0, bio: 0, drops: 0, blds: 0, spins: 0 },
      dropResetPending: false,
    };
  },

  ballStart(g) {
    const v = g.vars;
    v.survivalT = 0; v.survivalIdx = 0; g.mult = 1;
    v.stats = { ramps: 0, bio: 0, drops: 0, blds: 0, spins: 0 };
    v.combo = { last: null, t: -99, n: 0 }; v.comboLit = null;
  },

  update(g, dt) {
    const v = g.vars;
    v.eye = Math.max(0, v.eye - dt * 1.6);
    // SURVIVAL MODE: keeping a ball alive climbs the multiplier
    const live = g.balls.some((b) => b.x < LANE_X0 && !b.dead);
    if (live && !g.tilted) {
      v.survivalT += dt;
      const next = SURVIVAL[v.survivalIdx + 1];
      if (next && v.survivalT >= next.t) {
        v.survivalIdx++; g.mult = next.m;
        g.sfx.play('mult'); g.flash('#38f8e0', 0.3);
        g.message(['SURVIVAL', 'MULTIPLIER ' + next.m + 'X'], 2, { prio: 4 });
      }
    }
    if (v.comboLit && g.time - v.combo.t > 5) v.comboLit = null;
    g.el.mouth.open = DROP_IDS.every((id) => g.el[id].down);
    if (v.dropResetPending) tryResetDrops(g);
  },

  hit(g, el, ball) {
    const v = g.vars, S = v.stats;
    switch (el.kind) {
      case 'bumper': g.addScore(5130); break;
      case 'sling': g.addScore(1010); break;
      case 'drop': {
        g.addScore(15000); S.drops++;
        if (DROP_IDS.every((id) => g.el[id].down)) {
          g.addScore(50000); v.eye = 1; g.sfx.play('skull'); g.shake(6);
          g.message(['SKULL MOUTH', v.meltdownReady ? 'OPEN - MELTDOWN!' : 'OPEN - LOCK ' + (v.locks + 1)], 2, { prio: 4 });
        }
        break;
      }
      case 'target': {
        g.addScore(25000); S.bio++;
        if (!el.lit) {
          el.lit = true;
          const bios = BIO_IDS.map((id) => g.el[id]);
          if (bios.every((t) => t.lit)) {
            v.nuclearLevel++;
            const pts = g.addScore(1_000_000 + 250_000 * (v.nuclearLevel - 1));
            g.sfx.play('jackpot'); g.flash('#b6ff3a', 0.5); g.shake(10);
            g.sparks(ball.x, ball.y, '#d6ff4a', 30, 420);
            g.message(['NUCLEAR JACKPOT', fmt(pts)], 2.6, { blink: true, prio: 6, color: '#d6ff4a' });
            bios.forEach((t) => (t.lit = false));
            if (!v.multiball && !v.meltdownReady) {
              v.meltdownReady = true;
              g.after(2.7, () => g.message(['MELTDOWN READY', 'SHOOT THE SKULL'], 2.2, { prio: 4 }));
            }
          }
        }
        break;
      }
      case 'block':
        if (el.id === 'skull') { g.addScore(2500); v.eye = Math.max(v.eye, 0.7); break; }
        g.addScore(7500); S.blds++;
        if (!el.lit) {
          el.lit = true;
          const blds = BLD_IDS.map((id) => g.el[id]);
          if (blds.every((x) => x.lit)) {
            blds.forEach((x) => (x.lit = false));
            g.addScore(250000);
            const was = v.kickback; v.kickback = true;
            g.message(['CITY SCAVENGED', was ? '+250,000' : 'KICKBACK LIT'], 2, { prio: 4 });
            g.sfx.play('mult');
          }
        }
        break;
      default: break;
    }
  },

  spinnerTick(g) { g.addScore(2500); g.vars.stats.spins++; },

  rollover(g, s, b) {
    const v = g.vars;
    if (s.id === 'inL' || s.id === 'inR') g.addScore(5000);
    else if (s.id === 'outL' || s.id === 'outR') g.addScore(25000);
    else if (s.id === 'kickback' && v.kickback && !g.tilted && b.vy > 0) {
      v.kickback = false;
      b.y = 1128; b.vx = 0; b.vy = -1750;
      g.sfx.play('kickback'); g.shake(8); g.flash('#ff7a1a', 0.2);
      g.message(['STATUE', 'KICKBACK!'], 1.5, { prio: 5 });
    }
  },

  rampComplete(g, r) {
    const v = g.vars;
    v.stats.ramps++;
    const pts = g.addScore(r.id === 'highway' ? 100000 : 75000);
    // SCAVENGER COMBO: alternate Highway <-> Industrial within 5 seconds
    if (v.combo.last && v.combo.last !== r.id && g.time - v.combo.t < 5) {
      v.combo.n++;
      const c = g.addScore(250000 * v.combo.n);
      g.sfx.play('jackpot'); g.flash('#ffb020', 0.25);
      g.message(['SCAVENGER COMBO x' + (v.combo.n + 1), fmt(c)], 2, { prio: 5, color: '#ffc240' });
    } else {
      v.combo.n = 0;
      g.message([r.id === 'highway' ? 'HIGHWAY OVERPASS' : 'INDUSTRIAL RAMP', fmt(pts)], 1.4, { prio: 2 });
    }
    v.combo.last = r.id; v.combo.t = g.time;
    v.comboLit = r.id === 'highway' ? 'industrial' : 'highway';
  },

  hole(g, hole, b) {
    if (hole.id !== 'mouth') return false;
    const v = g.vars;
    v.eye = 1; g.sfx.play('skull'); g.shake(10);
    if (v.multiball) {
      const pts = g.addScore(v.jackpot); v.jackpot += 500000;
      g.sfx.play('jackpot'); g.flash('#ff2a2a', 0.4);
      g.message(['SKULL JACKPOT', fmt(pts)], 2.2, { blink: true, prio: 7, color: '#ff5050' });
      g.holdBall(b, hole, 0.7, ejectFromMouth);
      return true;
    }
    if (v.meltdownReady) { v.meltdownReady = false; startMultiball(g, b, hole, 'NUCLEAR MELTDOWN'); return true; }
    v.locks++;
    g.addScore(500000);
    if (v.locks >= 3) { v.locks = 0; startMultiball(g, b, hole, 'DOOMSDAY'); return true; }
    g.sfx.play('lock');
    g.message(['SKULL LOCK', v.locks + ' / 3'], 1.8, { prio: 5 });
    g.holdBall(b, hole, 1.4, ejectFromMouth, () => { v.dropResetPending = true; });
    return true;
  },

  multiballEnd(g) {
    const v = g.vars;
    if (!v.multiball) return;
    v.multiball = false; v.jackpot = 2_000_000; v.dropResetPending = true;
    g.message([v.mbName, 'MULTIBALL OVER'], 1.8, { prio: 4 });
  },

  bonus(g) {
    const s = g.vars.stats, m = g.mult;
    const items = [
      { label: 'RAMPS x' + s.ramps, value: s.ramps * 25000 },
      { label: 'RADIATION x' + s.bio, value: s.bio * 10000 },
      { label: 'RUINS x' + s.blds, value: s.blds * 7500 + s.drops * 5000 },
      { label: 'GEARS x' + s.spins, value: s.spins * 300 },
    ].filter((i) => i.value > 0);
    if (m > 1 && items.length) items.push({ label: 'SURVIVAL BONUS ' + m + 'X', value: items.reduce((a, i) => a + i.value, 0) * (m - 1) });
    return items;
  },
};

function ejectFromMouth() { return { x: CX + 5 + (Math.random() - 0.5) * 10, y: 503, vx: (Math.random() - 0.5) * 360, vy: 430 }; }

function tryResetDrops(g) {
  const v = g.vars;
  if (v.multiball) { v.dropResetPending = false; return; }
  if (g.balls.some((b) => b.x > 300 && b.x < 420 && b.y > 470 && b.y < 690)) return; // wait until the lane is clear
  v.dropResetPending = false;
  DROP_IDS.forEach((id) => { const d = g.el[id]; d.down = false; d.segs.forEach((s) => (s.active = true)); });
}

function startMultiball(g, b, hole, name) {
  const v = g.vars;
  v.multiball = true; v.mbName = name; v.jackpot = 2_000_000;
  g.sfx.play('multiball'); g.shake(16); g.flash(name === 'DOOMSDAY' ? '#ff2a2a' : '#b6ff3a', 0.8);
  g.message([name, 'MULTIBALL'], 3, { blink: true, prio: 8, color: name === 'DOOMSDAY' ? '#ff5050' : '#d6ff4a' });
  g.holdBall(b, hole, 2.0, ejectFromMouth);
  for (let i = 0; i < 2; i++) {
    g.after(2.6 + i * 0.8, () => {
      if (!v.multiball || g.state !== 'play') return;
      const e = ejectFromMouth(); g.addBall(e.x, e.y, e.vx, e.vy); g.sfx.play('launch'); g.shake(5);
    });
  }
  g.ballSaveUntil = g.time + 15;
}

// ---------------------------------------------------------------------------
//  Artwork: the image + light/animation overlays
// ---------------------------------------------------------------------------
function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); }
function glow(ctx, x, y, r, rgb, a) {
  if (a <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${Math.min(1, a)})`); g.addColorStop(0.45, `rgba(${rgb},${Math.min(1, a) * 0.45})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
const centroid = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];

function drawStatic(ctx, g) {
  ctx.fillStyle = '#0b0706'; ctx.fillRect(0, TOP, W, BOTTOM - TOP);
  const pf = g.assets.playfield;
  if (pf) ctx.drawImage(pf, 0, TOP, W, BOTTOM - TOP);
  // shooter lane cut into the right rail
  const lg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0);
  lg.addColorStop(0, 'rgba(0,0,0,0.75)'); lg.addColorStop(0.5, 'rgba(30,22,18,0.55)'); lg.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = lg; ctx.fillRect(LANE_X0, 330, LANE_X1 - LANE_X0, 1005);
  ctx.strokeStyle = 'rgba(200,190,170,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(LANE_X0, 350); ctx.lineTo(LANE_X0, 1335); ctx.moveTo(LANE_X1, 330); ctx.lineTo(LANE_X1, 1335); ctx.stroke();
  ctx.save(); ctx.translate((LANE_X0 + LANE_X1) / 2, 1000); ctx.rotate(-Math.PI / 2);
  ctx.font = 'bold 18px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,120,30,0.6)'; ctx.fillText('LAUNCH ▶', 0, 0); ctx.restore();
}

function drawDynamic(ctx, g, t) {
  const v = g.vars, el = g.el, A = g.assets;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  // the painted lava glows and breathes (mask cut from the art's lava pixels)
  if (A.lava) {
    ctx.globalAlpha = 0.32 + 0.22 * Math.sin(t * 2.2) + 0.1 * Math.sin(t * 5.3);
    ctx.drawImage(A.lava, LAVA_BOX[0], LAVA_BOX[1]);
    ctx.globalAlpha = 1;
  }

  // skull eyes
  const pulse = Math.max(0.35, 0.45 + 0.2 * Math.sin(t * 4) + v.eye * 0.9 + (v.multiball ? 0.35 * Math.sin(t * 14) : 0));
  for (const ex of [310, 393]) glow(ctx, ex, 343, 26 + v.eye * 18, '255,30,20', pulse * 0.8);
  // mouth: orange when open, toxic green when meltdown is ready / multiball
  if (el.mouth.open || v.meltdownReady || v.multiball) {
    const col = v.meltdownReady || v.multiball ? '120,255,60' : '255,120,20';
    glow(ctx, 350, 440, 60, col, 0.35 + 0.25 * Math.sin(t * 6));
  }
  // lock lights under the jaw
  for (let i = 0; i < 3; i++) {
    const on = v.locks > i || (v.multiball && Math.sin(t * 10 + i) > 0);
    glow(ctx, 328 + i * 22, 525, on ? 14 : 6, '255,40,30', on ? 0.9 : 0.25);
  }
  // drop targets glow while standing
  for (const id of DROP_IDS) {
    const d = el[id], [x, y] = centroid(d.pts);
    if (!d.down) glow(ctx, x, y, 26, '255,210,40', 0.18 + 0.08 * Math.sin(t * 3 + x));
  }
  ctx.restore();
  // ...and sink into a dark slot when knocked down
  for (const id of DROP_IDS) {
    const d = el[id];
    if (!d.down) continue;
    ctx.save(); poly(ctx, d.pts); ctx.closePath(); ctx.fillStyle = 'rgba(12,8,4,0.72)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,40,0.6)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  // biohazard targets
  for (const id of BIO_IDS) {
    const s = el[id], [x, y] = centroid(s.pts);
    glow(ctx, x, y, 34, '190,255,60', s.lit ? 0.75 + 0.2 * Math.sin(t * 7) : s.flash * 0.9);
  }
  // bumpers
  for (const id of ['barrel1', 'barrel2', 'barrel3']) {
    const b = el[id];
    glow(ctx, b.x, b.y, b.r * 2.4, '216,255,74', b.flash * 1.1 + 0.08);
    if (b.flash > 0.05) { ctx.strokeStyle = `rgba(230,255,120,${b.flash})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 5 + (1 - b.flash) * 14, 0, 7); ctx.stroke(); }
  }
  // slings
  for (const id of ['slingL', 'slingR']) {
    const s = el[id];
    if (s.flash > 0.05) {
      ctx.strokeStyle = `rgba(255,190,90,${s.flash})`; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
    }
  }
  // buildings light their windows
  for (const id of BLD_IDS) {
    const b = el[id], [x, y] = centroid(BUILDINGS[id]);
    glow(ctx, x, y, 46, '255,170,60', (b.lit ? 0.3 : 0) + b.flash * 0.6);
  }
  // ramp entrances (combo shot flashes)
  for (const r of g.builder.ramps) {
    const s = r.sensor, mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
    const on = v.comboLit === r.id && Math.sin(t * 10) > -0.2;
    glow(ctx, mx, my, 38, r.id === 'highway' ? '60,250,230' : '255,150,40', on ? 0.85 : r.flash * 0.8);
  }
  // survival multiplier = the three teal discs; shoot again + kickback = the round discs
  [[309, 1091, 2], [352, 1081, 3], [396, 1093, 5]].forEach(([x, y, m]) => glow(ctx, x, y, 30, '60,240,220', g.mult >= m ? 0.85 : 0.05));
  glow(ctx, 280, 1147, 30, '255,110,40', g.time < g.ballSaveUntil && Math.sin(t * 9) > -0.4 ? 0.8 : 0);
  glow(ctx, 423, 1150, 30, '255,150,40', v.kickback ? 0.55 + 0.2 * Math.sin(t * 4) : 0);
  if (v.kickback) glow(ctx, 100, 688, 10, '255,140,40', 0.6 + 0.3 * Math.sin(t * 5)); // statue eyes
  for (const id of ['outL', 'inL', 'inR', 'outR']) glow(ctx, el[id].x, el[id].y, 20, '255,230,150', el[id].flash);
  ctx.restore();

  // rotating gears (cut from the art)
  for (const id of ['gearL', 'gearR']) {
    const s = el[id], img = A[id]; if (!img) continue;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
    if (Math.abs(s.spin) > 6) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,160,60,${Math.min(0.6, Math.abs(s.spin) / 40)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 8, 0, 7); ctx.stroke(); ctx.restore(); }
  }

  // plunger
  const P = g.table.plunger, py = P.restY + g.plunger.pull * P.maxPull;
  ctx.save(); ctx.strokeStyle = '#a7a39b'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 0; i <= 18; i++) { const y = py + 6 + (1330 - py - 6) * i / 18; ctx.lineTo(i % 2 ? LANE_X1 - 6 : LANE_X0 + 6, y); }
  ctx.stroke();
  const pg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0); pg.addColorStop(0, '#5a3a22'); pg.addColorStop(0.5, '#c07a3a'); pg.addColorStop(1, '#4a2a16');
  ctx.fillStyle = pg; ctx.fillRect(LANE_X0 + 3, py, LANE_X1 - LANE_X0 - 6, 9);
  if (g.plunger.pull > 0.02) { ctx.fillStyle = `rgba(255,${200 - g.plunger.pull * 150 | 0},40,0.9)`; ctx.fillRect(LANE_X0 - 6, py - 70 * g.plunger.pull, 3, 70 * g.plunger.pull); }
  ctx.restore();

  // drain smoke (drifts over the painted smoke)
  for (let i = 0; i < 6; i++) {
    const ph = (t * 0.22 + i / 6) % 1, x = CX + 5 + Math.sin(i * 2.3 + t * 0.7) * 16, y = 1240 - ph * 150, r = 12 + ph * 26;
    ctx.fillStyle = `rgba(170,160,150,${0.14 * (1 - ph)})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
}

// flippers: sprites cut from the art, rotated around the pivot
const FLIP_ART = { flipL: { x0: 220, y0: 1182 }, flipR: { x0: 376, y0: 1182 } };
function drawFlippers(ctx, g) {
  for (const f of g.flippers) {
    const img = g.assets[f.id], art = FLIP_ART[f.id];
    const rot = (f.angle - f.rest) * (f.side === 'L' ? 1 : -1);
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(rot);
    if (img) {
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 4;
      ctx.drawImage(img, art.x0 - f.x, art.y0 - f.y);
    } else { ctx.fillStyle = '#eee'; ctx.fillRect(0, -6, f.len * (f.side === 'L' ? 1 : -1), 12); }
    ctx.restore();
  }
}

function drawHudFrame(c, w, h, assets) {
  if (assets.hud) c.drawImage(assets.hud, 0, 0, w, h);
  else { c.fillStyle = '#2a1a12'; c.fillRect(0, 0, w, h); }
}

// ---------------------------------------------------------------------------
export default {
  id: 'apocalypse-wasteland',
  name: 'Skull Apocalypse',
  subtitle: 'Post-Apocalyptic Wasteland',
  width: W, height: BOTTOM,
  view: { y0: TOP, y1: BOTTOM },
  ballsPerGame: 3,
  drainY: 1350,
  physics: { gravity: 1550, ballRadius: 14, substepHz: 720, maxSpeed: 4200, drag: 0.05 },
  plunger: { x0: LANE_X0, x1: LANE_X1, restY: 1292, maxPull: 36, minSpeed: 700, maxSpeed: 3000 },
  theme: { led: '#7ff2e0', accent: '#ff5a1c', bg: '#0b0706' },
  assets: {
    playfield: ASSET('playfield.jpg'), hud: ASSET('hud-frame.jpg'),
    flipL: ASSET('flipL.png'), flipR: ASSET('flipR.png'), gearL: ASSET('gearL.png'), gearR: ASSET('gearR.png'), lava: ASSET('lava.png'),
  },
  hud: {
    multLabel: (m) => 'Survival Multiplier: ' + m + 'X',
    ballText: (n) => 'BALL ' + n,
    drawFrame: drawHudFrame,
    // the frame image is 704x190; its LED window sits at this rectangle
    frame: { w: 704, h: 190, display: [52, 30, 652, 158] },
  },
  help: [
    'צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני',
    'כדור במסילה: החזיקו בצד ימין למתיחת הקפיץ ושחררו לשיגור',
    'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT',
    'הפילו את 3 משולשי האזהרה כדי לפתוח את פה הגולגולת (Skull Lock)',
    '3 מטרות קרינה = NUCLEAR JACKPOT ומכין את Meltdown Multiball',
    'כביש ימין ↔ רמפה שמאל ברצף = Scavenger Combo',
    'שמירה על הכדור בחיים מעלה את ה-Survival Multiplier: ‎2X → 3X → 5X',
    'כל הבניינים ההרוסים מדליקים מחדש את ה-Kickback של הפסל',
  ],
  build,
  rules,
  art: { drawStatic, drawDynamic, drawFlippers },
};
