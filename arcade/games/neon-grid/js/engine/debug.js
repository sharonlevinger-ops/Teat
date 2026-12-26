// Developer overlay (DEBUG in feel.js): hitboxes, ball speed vectors, FPS and state.
// Keys: D overlay on/off · S slow motion · F freeze · G one frame forward.
export function createDebug(game) {
  let on = true, slow = false, frozen = false, step = false, fps = 60;
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'd') on = !on; else if (k === 's') slow = !slow; else if (k === 'f') frozen = !frozen; else if (k === 'g') step = true;
  });
  return {
    time(dt) {
      if (dt > 0) fps += (1 / dt - fps) * 0.05;
      if (step) { step = false; return 1 / 60; }
      return frozen ? 0 : slow ? dt * 0.2 : dt;
    },
    draw(ctx) {
      if (!on) return;
      ctx.save(); ctx.lineCap = 'round';
      for (const s of game.world.segments) {
        ctx.strokeStyle = !s.active ? 'rgba(130,130,130,.5)' : s.oneWay ? 'rgba(255,220,60,.8)' : s.kick ? 'rgba(255,80,80,.8)' : 'rgba(80,255,120,.7)';
        ctx.lineWidth = Math.max(1, s.r * 2); ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
      }
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(80,200,255,.9)';
      for (const c of game.world.circles) { ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.stroke(); }
      ctx.strokeStyle = '#fff';
      for (const b of game.balls) {
        ctx.beginPath(); ctx.arc(b.x, b.y, game.ballRadius, 0, Math.PI * 2); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.vx * 0.08, b.y + b.vy * 0.08); ctx.stroke();
      }
      const b = game.balls[0], V = game.table.view || { x: 0, y: 0 };
      ctx.fillStyle = '#fff'; ctx.font = '700 15px monospace'; ctx.textAlign = 'left';
      ctx.fillText(`${fps.toFixed(0)} FPS  ${game.state}${game.paused ? ' (paused)' : ''}  ${b ? `${b.mode} ${Math.hypot(b.vx, b.vy).toFixed(0)}` : ''}${slow ? '  SLOW' : ''}${frozen ? '  FROZEN' : ''}`, (V.x || 0) + 12, (V.y || 0) + 24);
      ctx.restore();
    },
  };
}
