// Showcase look for tables with ART.showcase (Dragon Mountain: 'volcano').
// - a volcanic world around the cabinet: red sky, cracked basalt with glowing seams, lava rivers,
//   rocks and crags, a distant erupting volcano, braziers, the knights' tents and banners
// - toys on the table: a 3D volcano over the drawn one, a dragon perched on its lair,
//   the knights' camp, the forge chimney, and a stone rim around the upper deck
// - insert lights: bonus multiplier ladder 2X..10X, neon edges on slings / inlanes / funnel, mission inserts
// Everything is procedural (no extra image files) and built only for showcase tables.
import * as THREE from 'three';
import * as L from './layout.js';
import * as T from './textures.js';

const NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=0.5; } return s; }`;

const rnd = T.rand;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const ctex = (c, repeat) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
};

// flowing lava (rivers, crater): fbm scrolled along the ribbon
function lavaMaterial(speed = 0.6) {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, speed: { value: speed } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float time, speed; varying vec2 vUv; ${NOISE}
      void main(){
        vec2 p = vec2(vUv.x*3.0, vUv.y*22.0 - time*speed);
        float n = fbm(p) * 0.7 + fbm(p*2.3 + vec2(time*0.15, 0.0)) * 0.5;
        float h = smoothstep(0.25, 0.9, n);
        vec3 col = mix(vec3(0.22,0.02,0.0), vec3(1.0,0.32,0.02), h);
        col = mix(col, vec3(1.0,0.86,0.4), smoothstep(0.82, 1.0, h));
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        gl_FragColor = vec4(mix(vec3(0.06,0.02,0.01), col, edge), 1.0);
      }`,
    toneMapped: false,
  });
}

// a flat ribbon along a path in the XZ plane (u across, v along)
function ribbon(pts, width, y) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = -dz, nz = dx, w = width * (0.8 + 0.4 * Math.sin(i * 0.7));
    pos.push(pts[i][0] - nx * w / 2, y, pts[i][1] - nz * w / 2, pts[i][0] + nx * w / 2, y, pts[i][1] + nz * w / 2);
    uv.push(0, i / (pts.length - 1), 1, i / (pts.length - 1));
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- the world around the cabinet
export function buildVolcanoWorld(world, Particles) {
  const scene = world.scene;
  // sky: ash-red dome with a glowing horizon
  {
    const [c, g] = canvas(1024, 512);
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#0c0204'); gr.addColorStop(0.45, '#2a0905'); gr.addColorStop(0.72, '#6e1d0b'); gr.addColorStop(0.8, '#c4471a'); gr.addColorStop(0.86, '#3a0f07'); gr.addColorStop(1, '#120403');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,${180 + rnd() * 60},${120 + rnd() * 80},${0.25 + rnd() * 0.5})`; g.fillRect(rnd() * 1024, rnd() * 200, 1.5, 1.5); }
    for (let i = 0; i < 40; i++) { // ash clouds
      const x = rnd() * 1024, y = 140 + rnd() * 200, r = 40 + rnd() * 120;
      const cg = g.createRadialGradient(x, y, 0, x, y, r); cg.addColorStop(0, 'rgba(30,8,6,0.55)'); cg.addColorStop(1, 'rgba(30,8,6,0)');
      g.fillStyle = cg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), new THREE.MeshBasicMaterial({ map: ctex(c), side: THREE.BackSide, fog: false }));
    scene.add(sky);
  }
  scene.fog = new THREE.Fog(0x1c0a06, 14, 46);
  scene.background = new THREE.Color(0x120604);
  // reflections for the chrome: warm lava light from below and the sides
  {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x2a0d08, side: THREE.BackSide })));
    const panel = (c, x, y, z, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    panel(0xffb070, -6, 12, 4, 8); panel(0xff5a1a, 8, -4, -6, 7); panel(0xffd8a0, 0, 10, 10, 6); panel(0xff7a2a, -8, -6, 6, 6);
    const pm = new THREE.PMREMGenerator(world.renderer);
    scene.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
  }
  // basalt ground with glowing seams
  const groundMat = (() => {
    const N = 512; const [c, g] = canvas(N, N); const [e, ge] = canvas(N, N);
    const id = g.createImageData(N, N), ie = ge.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const n = T.fbm(x / 32, y / 32, 5, 16), m = T.fbm(x / 9 + 50, y / 9, 3, 57);
      const crack = Math.abs(((n * 5) % 1) - 0.5) < 0.016 ? 1 : 0; // thin glowing seams
      const i = (y * N + x) * 4, v = 16 + n * 26 + m * 12;
      id.data[i] = v * 1.05; id.data[i + 1] = v * 0.85; id.data[i + 2] = v * 0.78; id.data[i + 3] = 255;
      ie.data[i] = crack * 255; ie.data[i + 1] = crack * 90; ie.data[i + 2] = crack * 10; ie.data[i + 3] = 255;
    }
    g.putImageData(id, 0, 0); ge.putImageData(ie, 0, 0);
    return new THREE.MeshStandardMaterial({ map: ctex(c, 18), emissiveMap: ctex(e, 18), emissive: 0xff5a18, emissiveIntensity: 0.8, roughness: 0.95 });
  })();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.1; ground.receiveShadow = true;
  scene.add(ground);
  // lava rivers winding past both sides of the cabinet
  const lavaMat = lavaMaterial(0.5);
  const river = (side, phase) => {
    const pts = []; for (let z = -34; z <= 12; z += 0.6) pts.push([side * (6.4 + Math.sin(z * 0.28 + phase) * 1.3 + Math.max(0, -z - 10) * 0.25), z]);
    const m = new THREE.Mesh(ribbon(pts, 1.5, -1.08), lavaMat); scene.add(m);
    const glow = new THREE.Mesh(ribbon(pts, 4.2, -1.07), new THREE.MeshBasicMaterial({ color: 0xff4a10, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    scene.add(glow);
    return pts;
  };
  const riverL = river(-1, 0.4), riverR = river(1, 2.1);
  const nearRiver = (x, z) => [riverL, riverR].some((r) => r.some(([rx, rz]) => Math.hypot(rx - x, rz - z) < 2.0));
  // rocks and crags
  {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2c2420, roughness: 0.95, flatShading: true });
    const N = 150, rocks = new THREE.InstancedMesh(geo, mat, N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    let k = 0, guard = 0;
    while (k < N && guard++ < 5000) {
      const a = rnd() * Math.PI * 2, r = 6 + rnd() * 34, x = Math.cos(a) * r, z = Math.sin(a) * r - 6;
      if ((Math.abs(x) < 5.4 && z > -10 && z < 12) || nearRiver(x, z)) continue;
      const s = 0.25 + rnd() * (r > 20 ? 2.2 : 0.9);
      p.set(x, -1.1 + s * 0.3, z); q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3)); sc.set(s, s * (0.6 + rnd() * 0.6), s);
      rocks.setMatrixAt(k++, m4.compose(p, q, sc));
    }
    rocks.count = k; scene.add(rocks);
    const crag = new THREE.MeshStandardMaterial({ color: 0x1e1714, roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (0.9 + rnd() * 1.2), r = 30 + rnd() * 14, h = 5 + rnd() * 10;
      const m = new THREE.Mesh(new THREE.ConeGeometry(1.5 + rnd() * 2.5, h, 5), crag);
      m.position.set(Math.cos(a) * r, -1.1 + h / 2, Math.sin(a) * r - 6); m.rotation.y = rnd() * 3; scene.add(m);
    }
  }
  // distant volcano with a glowing crater and lava streaks
  const crater = new THREE.Group(); crater.position.set(8, -1.1, -40); scene.add(crater);
  {
    const prof = [[16, 0], [12, 4], [8, 8.5], [4.6, 12], [3.6, 13], [3.0, 12.4]].map(([r, h]) => new THREE.Vector2(r, h));
    const cone = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), new THREE.MeshStandardMaterial({ color: 0x241a16, roughness: 1, flatShading: true }));
    crater.add(cone);
    const lip = new THREE.Mesh(new THREE.CircleGeometry(3.1, 24).rotateX(-Math.PI / 2), lavaMaterial(0.25)); lip.position.y = 12.5; crater.add(lip);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ map: T.softDot(), color: 0xff5a1a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    glow.position.y = 14; crater.add(glow); crater.userData.glow = glow;
    const streakMat = lavaMaterial(0.35);
    for (let i = 0; i < 5; i++) {
      const a = -0.8 + i * 0.4 + rnd() * 0.2, pts = [];
      for (let t = 0; t <= 1.0001; t += 0.1) { const r = 3.4 + t * 10.5, h = 12.6 - t * 10.4; pts.push([Math.sin(a + Math.sin(t * 6) * 0.05) * r, Math.cos(a) * r, h]); }
      const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [];
      pts.forEach(([x, z, h], j) => { const w = 0.35 + j * 0.03; pos.push(x - w * Math.cos(a), h + 0.05, z + w * Math.sin(a), x + w * Math.cos(a), h + 0.05, z - w * Math.sin(a)); uv.push(0, j / 10, 1, j / 10); if (j) { const k = j * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      crater.add(new THREE.Mesh(g, streakMat));
    }
  }
  // braziers at the cabinet corners
  const flames = [];
  {
    const stone = new THREE.MeshStandardMaterial({ color: 0x3a302a, roughness: 0.9, flatShading: true });
    const bowl = new THREE.MeshStandardMaterial({ color: 0x5a4030, metalness: 0.6, roughness: 0.4 });
    for (const [x, z] of [[-4.7, -7.4], [4.7, -7.4], [-4.9, 6.6], [4.9, 6.6]]) {
      const g = new THREE.Group(); g.position.set(x, -1.1, z); scene.add(g);
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.1, 6), stone); pil.position.y = 0.55; g.add(pil);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.25, 10), bowl); b.position.y = 1.2; g.add(b);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.75), new THREE.MeshBasicMaterial({ map: T.softDot(), color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      f.position.y = 1.55; g.add(f); flames.push(f);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(1.6, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: T.softDot(), color: 0xff6a20, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      pool.position.y = 0.02; g.add(pool);
    }
  }
  // the knights' tents and banners beside the cabinet
  const flags = [];
  {
    const [c, g] = canvas(256, 64);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e8dcc0' : '#a8261c'; g.fillRect(i * 32, 0, 32, 64); }
    const tentMat = new THREE.MeshStandardMaterial({ map: ctex(c), roughness: 0.85 });
    for (const [x, z, s] of [[6.3, 2.0, 1], [7.6, 4.3, 0.85], [-6.6, 3.2, 0.9]]) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(1.1 * s, 1.7 * s, 12), tentMat); t.position.set(x, -1.1 + 0.85 * s, z); t.rotation.y = rnd() * 3; scene.add(t);
    }
    const pole = new THREE.MeshStandardMaterial({ color: 0x6a5030, roughness: 0.7 });
    for (const [x, z, col] of [[5.7, -1.0, 0xb02a1e], [-5.8, -2.2, 0xd8a030], [5.9, 5.6, 0xd8a030]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 6), pole); p.position.set(x, 0.2, z); scene.add(p);
      const fg = new THREE.PlaneGeometry(0.9, 0.55, 8, 1); fg.translate(0.45, 0, 0);
      const f = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, side: THREE.DoubleSide }));
      f.position.set(x, 1.2, z); scene.add(f); flags.push(f);
    }
  }
  // drifting embers
  const embers = new Particles(scene, 260);
  let eTime = 0;
  return {
    update(dt, t) {
      lavaMat.uniforms.time.value = t;
      crater.children.forEach((m) => { if (m.material && m.material.uniforms) m.material.uniforms.time.value = t; });
      groundMat.emissiveIntensity = 0.65 + Math.sin(t * 0.9) * 0.2;
      crater.userData.glow.material.opacity = 0.45 + Math.sin(t * 2.3) * 0.12 + (this.erupt || 0) * 0.6;
      this.erupt = Math.max(0, (this.erupt || 0) - dt * 0.6);
      flames.forEach((f, i) => { const s = 0.9 + Math.sin(t * 11 + i) * 0.08 + Math.sin(t * 17.3 + i * 2) * 0.06; f.scale.set(s, s * (1 + Math.sin(t * 7 + i) * 0.1), 1); f.lookAt(world.camera ? world.camera.position : new THREE.Vector3(0, 5, 10)); });
      flags.forEach((f, i) => { const p = f.geometry.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setZ(k, Math.sin(x * 6 - t * 4 - i) * 0.06 * x); } p.needsUpdate = true; });
      eTime += dt;
      while (eTime > 0.05) {
        eTime -= 0.05;
        const r = rnd() < 0.5 ? riverL : riverR, [x, z] = r[Math.floor(rnd() * r.length)];
        embers.emit(new THREE.Vector3(x, -1.0, z), rnd() < 0.5 ? 0xff7a20 : 0xffc060, 1, 0.25, 2.2, 0.08, 1.2, -0.12);
        if (rnd() < 0.3 + (this.erupt || 0)) embers.emit(new THREE.Vector3(8, 11.6, -40), 0xff8a30, 2, 1.2, 2.5, 0.35, 1.8, 0.5);
      }
      embers.update(dt);
    },
    eruption() { this.erupt = 1; for (let i = 0; i < 40; i++) embers.emit(new THREE.Vector3(8, 11.6, -40), 0xffa040, 1, 2.5, 3, 0.5, 2.2, 0.6); },
  };
}

// ---------------------------------------------------------------- toys and inserts on the table
const ICONS = {
  flame(g) { g.fillStyle = '#ffb030'; g.beginPath(); g.moveTo(64, 22); g.bezierCurveTo(96, 54, 92, 80, 82, 94); g.bezierCurveTo(74, 104, 54, 104, 46, 94); g.bezierCurveTo(36, 80, 40, 60, 54, 46); g.bezierCurveTo(54, 62, 60, 66, 64, 66); g.bezierCurveTo(60, 50, 60, 38, 64, 22); g.fill(); g.fillStyle = '#fff1a0'; g.beginPath(); g.ellipse(64, 86, 10, 14, 0, 0, Math.PI * 2); g.fill(); },
  shield(g) { g.fillStyle = '#d8dde4'; g.beginPath(); g.moveTo(36, 30); g.lineTo(92, 30); g.lineTo(90, 66); g.quadraticCurveTo(84, 92, 64, 104); g.quadraticCurveTo(44, 92, 38, 66); g.closePath(); g.fill(); g.fillStyle = '#b02a1e'; g.fillRect(58, 36, 12, 60); g.fillRect(42, 56, 44, 12); },
  egg(g) { g.fillStyle = '#c8e08a'; g.beginPath(); g.ellipse(64, 68, 24, 34, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#5a7a28'; for (const [x, y, r] of [[56, 56, 5], [72, 72, 6], [60, 86, 4], [74, 50, 3]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); } },
  wall(g) { g.fillStyle = '#a89078'; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.fillRect(30 + c * 24 + (r % 2) * 12 - 6, 32 + r * 18, 22, 15); },
  mountain(g) { g.fillStyle = '#8a7060'; g.beginPath(); g.moveTo(22, 98); g.lineTo(58, 34); g.lineTo(80, 70); g.lineTo(90, 56); g.lineTo(108, 98); g.fill(); g.fillStyle = '#ffe8c0'; g.beginPath(); g.moveTo(58, 34); g.lineTo(68, 52); g.lineTo(48, 52); g.fill(); },
  lava(g) { g.fillStyle = '#ff6a1a'; g.beginPath(); g.moveTo(64, 24); g.bezierCurveTo(84, 54, 92, 70, 88, 84); g.bezierCurveTo(84, 100, 44, 100, 40, 84); g.bezierCurveTo(36, 70, 44, 54, 64, 24); g.fill(); g.fillStyle = '#ffe080'; g.beginPath(); g.arc(56, 78, 8, 0, Math.PI * 2); g.fill(); },
};

function iconTex(icon) {
  const [c, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 10, 64, 64, 62); gr.addColorStop(0, '#5a1a10'); gr.addColorStop(1, '#1c0806');
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#e0a040'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 57, 0, Math.PI * 2); g.stroke();
  (ICONS[icon] || ICONS.flame)(g);
  return ctex(c);
}
function labelTex(text) {
  const [c, g] = canvas(128, 80);
  g.fillStyle = '#1a0806'; g.strokeStyle = '#e0a040'; g.lineWidth = 5;
  g.beginPath(); g.roundRect ? g.roundRect(4, 4, 120, 72, 14) : g.rect(4, 4, 120, 72); g.fill(); g.stroke();
  g.fillStyle = '#ffcf6a'; g.font = 'bold 44px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 64, 43);
  return ctex(c);
}

export class ShowcaseTable {
  constructor(world, h) {
    this.w = world; this.h = h;
    const { V, S } = h;
    this.t = 0; this.fire = 0;
    const rock = new THREE.MeshStandardMaterial({ color: 0x3b2c25, roughness: 0.92, flatShading: true });
    // ---- the painted volcano comes alive: glowing crater, embers and smoke, eruptions on locks
    this.crater = [155, 112];
    this.vGlow = h.glowAt(155, 112, 120, 0xff6a20, 6);
    this.vGlow2 = h.glowAt(150, 190, 150, 0xff3a10, 4);
    // ---- the painted dragon: glowing eyes, fire breath from its mouth
    this.eyeAt = [536, 172]; this.mouthAt = [512, 204];
    this.eyeGlow = h.glowAt(536, 172, 30, 0xffd040, 8);
    // ---- the lair gate: stone arch with an iron portcullis that rises when the gate opens
    {
      const g = L.castleGate, cx = (g.a[0] + g.b[0]) / 2, gy = g.a[1], w = g.b[0] - g.a[0];
      const stone = new THREE.MeshStandardMaterial({ color: 0x5a4a40, roughness: 0.85, flatShading: true });
      const iron = new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.8, roughness: 0.45 });
      for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(9 * S, 46 * S, 10 * S), stone); p.position.copy(V(cx + sx * (w / 2 + 5), gy, 23)); world.add(p); }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry((w + 22) * S, 9 * S, 12 * S), stone); lintel.position.copy(V(cx, gy, 50)); world.add(lintel);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(5 * S, 0), new THREE.MeshBasicMaterial({ color: 0xff5a20, toneMapped: false })); gem.position.copy(V(cx, gy + 6, 50)); world.add(gem); this.gateGem = gem;
      const bars = new THREE.Group();
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.4 * S, 40 * S, 2.4 * S), iron); b.position.set(((i - 2) * w / 5) * S, 20 * S, 0); bars.add(b); }
      for (const hh of [10, 26]) { const r = new THREE.Mesh(new THREE.BoxGeometry(w * S, 2.4 * S, 2.4 * S), iron); r.position.set(0, hh * S, 0); bars.add(r); }
      bars.position.copy(V(cx, gy, 0)); world.add(bars); this.portcullis = bars; this.gateUp = 0;
    }
    // ---- the knights' camp: tents and banners on the camp mound
    {
      const [c, g] = canvas(256, 64);
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e8dcc0' : '#2a4aa8'; g.fillRect(i * 32, 0, 32, 64); }
      const tm = new THREE.MeshStandardMaterial({ map: ctex(c), roughness: 0.8 });
      for (const [x, y, r, hh] of [[598, 742, 24, 44], [632, 806, 20, 38]]) { const t = new THREE.Mesh(new THREE.ConeGeometry(r * S, hh * S, 10), tm); t.position.copy(V(x, y, hh / 2)); world.add(t); }
      const pole = new THREE.MeshStandardMaterial({ color: 0x6a5030 });
      this.flags = [];
      for (const [x, y, col] of [[566, 812, 0xb02a1e], [640, 700, 0xd8a030]]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(1.2 * S, 1.5 * S, 70 * S, 6), pole); p.position.copy(V(x, y, 35)); world.add(p);
        const fg = new THREE.PlaneGeometry(26 * S, 16 * S, 6, 1); fg.translate(13 * S, 0, 0);
        const f = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide })); f.position.copy(V(x, y, 62)); world.add(f); this.flags.push(f);
      }
    }
    // ---- forge chimney with sparks
    {
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(9 * S, 12 * S, 52 * S, 8), rock); ch.position.copy(V(234, 692, 26)); world.add(ch);
      this.forgeGlow = h.glowAt(234, 692, 60, 0xff7a20, 54);
    }
    // ---- upper deck: stone rim with a glowing top edge around the bumper glade
    {
      const rimTop = new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, opacity: 0.85, toneMapped: false });
      const seg = (a, b) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const m = new THREE.Mesh(new THREE.BoxGeometry(len * S, 16 * S, 7 * S), rock); m.position.copy(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 8)); m.rotation.y = -ang; world.add(m);
        const top = new THREE.Mesh(new THREE.BoxGeometry(len * S, 1.5 * S, 3 * S), rimTop); top.position.copy(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 16.5)); top.rotation.y = -ang; world.add(top);
      };
      const lines = [[[288, 178], [290, 300], [272, 326]], [[290, 174], [330, 112], [430, 110], [482, 152]], [[482, 152], [470, 326], [480, 326]]];
      for (const ln of lines) for (let i = 0; i < ln.length - 1; i++) seg(ln[i], ln[i + 1]);
      this.rimTop = rimTop;
    }
    // ---- insert lights
    // bonus multiplier ladder below the flippers
    this.ladder = [];
    for (let n = 2; n <= 10; n++) {
      const x = 220 + (n - 2) * 40, y = 1300;
      const mat = new THREE.MeshBasicMaterial({ map: labelTex(n + 'X'), transparent: true, depthWrite: false, toneMapped: false });
      const m = new THREE.Mesh(h.flat(38, 25), mat); m.position.copy(V(x, y, 0.5)); m.renderOrder = 3; world.add(m);
      this.ladder.push({ n, mat, glow: h.glowAt(x, y, 54, 0xffa040) });
    }
    // neon edges along slings, inlane guides and the drain funnel
    {
      const lo = L.SLING_L && L.SLING_R ? { L: L.SLING_L, R: L.SLING_R } : null;
      const polys = [];
      if (lo) polys.push(lo.L, lo.R);
      const guideish = L.walls.map((w) => w.points).filter((pts) => pts.length >= 2 && pts.some(([, y]) => y > 1000) && pts.every(([, y]) => y > 860));
      polys.push(...guideish);
      this.neonMat = new THREE.MeshBasicMaterial({ map: T.softDot(), color: 0xff5a14, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      this.slingNeon = [];
      for (const pts of polys) for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const isSling = pts === L.SLING_L || pts === L.SLING_R;
        const mat = isSling ? this.neonMat.clone() : this.neonMat;
        const m = new THREE.Mesh(h.flat(len + 10, 16), mat); m.position.copy(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1.2)); m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); m.renderOrder = 3; world.add(m);
        if (isSling) this.slingNeon.push({ mat, side: pts === L.SLING_L ? 'L' : 'R', kick: 0 });
      }
    }
    // mission inserts on an arc below the lava lake
    this.missionInserts = [];
    if (L.MISSIONS) {
      const P = L.pool, n = L.MISSIONS.length;
      L.MISSIONS.forEach((m, i) => {
        const a = (40 + (i * 100) / (n - 1)) * Math.PI / 180;
        const x = P.x + Math.cos(Math.PI - a) * P.rx * 1.12, y = P.y + Math.sin(a) * P.ry * 1.12;
        const mat = new THREE.MeshBasicMaterial({ map: iconTex(m.icon), transparent: true, depthWrite: false, toneMapped: false });
        const mesh = new THREE.Mesh(h.flat(40, 40), mat); mesh.position.copy(V(x, y, 0.6)); mesh.renderOrder = 3; world.add(mesh);
        this.missionInserts.push({ id: m.id, mat, glow: h.glowAt(x, y, 64, 0xffa040), x, y });
      });
    }
    this.flash = 0;
  }

  fx(type, data = {}) {
    const W = this.w, V = this.h.V;
    switch (type) {
      case 'sling': for (const s of this.slingNeon) if (s.side === data.side) s.kick = 1; break;
      case 'lightshow': this.flash = 1; break;
      case 'flame': case 'missionFinale': this.erupt(type === 'missionFinale' ? 2 : 1); if (type === 'missionFinale') { this.fire = 3; W.env?.eruption(); } break;
      case 'streak': if (data.on) this.fire = 2.5; break;
      case 'gateOpen': this.eyes = data.open ? 1 : 0; break;
      case 'missionStart': case 'missionDone': { const mi = this.missionInserts[data.i]; if (mi) W.particles.emit(V(mi.x, mi.y, 12), type === 'missionDone' ? 0x9fff8a : 0xffb347, 30, 1.4, 0.8, 0.08); break; }
      case 'mineHit': W.particles.emit(V(234, 664, 50), 0xffa040, 18, 0.9, 0.9, 0.05, 1.6, 0.4); break;
    }
  }

  erupt(k) { this.vErupt = k; const V = this.h.V; this.w.particles.emit(V(this.crater[0], this.crater[1], 30), 0xff7a20, 40 * k, 1.8, 1.1, 0.1, 2.2, 0.8); }

  update(dt, game) {
    this.t += dt; const t = this.t, V = this.h.V, W = this.w;
    // volcano crater: breathing glow, embers and smoke, eruptions
    this.vErupt = Math.max(0, (this.vErupt || 0) - dt * 0.8);
    this.vGlow.material.opacity = 0.32 + Math.sin(t * 1.7) * 0.08 + this.vErupt * 0.45;
    this.vGlow2.material.opacity = 0.12 + Math.sin(t * 1.1) * 0.04 + this.vErupt * 0.25;
    const [cxv, cyv] = this.crater;
    if (rnd() < dt * (2.5 + this.vErupt * 25)) W.particles.emit(V(cxv + (rnd() - 0.5) * 16, cyv + (rnd() - 0.5) * 10, 20), rnd() < 0.7 ? 0xff8a30 : 0xffd070, 1, 0.45, 1.3, 0.06, 1.5, 0.15);
    if (rnd() < dt * 1.2) W.particles.emit(V(cxv, cyv - 6, 30), 0x5a3020, 1, 0.15, 2.4, 0.3, 1.0, -0.05); // dim smoke puff
    // the painted dragon: eyes glow brighter in multiball / when the gate is open, fire breath on big moments
    const castle = game && game.castleMode, mb = game && game.multiball;
    this.eyes = castle || mb || (game && game.gateOpen) ? 1 : Math.max(0, (this.eyes || 0) - dt * 0.5);
    this.eyeGlow.material.opacity = 0.25 + this.eyes * 0.5 + Math.sin(t * 3) * 0.05;
    if (castle && rnd() < dt * 0.8) this.fire = Math.max(this.fire, 0.8);
    if (this.fire > 0) {
      this.fire -= dt;
      const [mx, my] = this.mouthAt;
      for (let i = 0; i < 3; i++) {
        W.particles.emit(V(mx, my, 30), rnd() < 0.5 ? 0xff6a10 : 0xffd060, 1, 0.25, 0.7, 0.13, 0.2, 0);
        const k = (W.particles.i - 1 + W.particles.n) % W.particles.n; // the breath goes down-left, toward the gate
        W.particles.vel[k * 3] += -1.4; W.particles.vel[k * 3 + 1] += -0.2; W.particles.vel[k * 3 + 2] += 1.6;
      }
    }
    // lair gate: the portcullis rises while the gate is open
    const up = game && game.gateOpen ? 1 : 0;
    this.gateUp += (up - this.gateUp) * Math.min(1, dt * 3);
    this.portcullis.position.y = this.h.V(0, 0, this.gateUp * 38).y;
    this.gateGem.rotation.y += dt * 1.5; this.gateGem.material.color.setHex(up ? 0xffd040 : 0xff5a20);
    // camp flags
    for (const [i, f] of this.flags.entries()) { const p = f.geometry.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setZ(k, Math.sin(x * 400 - t * 5 - i) * 0.03 * x * 40); } p.needsUpdate = true; }
    // forge
    this.forgeGlow.material.opacity = 0.25 + Math.sin(t * 6) * 0.05 + Math.sin(t * 13) * 0.04;
    if (rnd() < dt * 3) W.particles.emit(V(234, 692, 54), 0xffa040, 1, 0.3, 1.2, 0.04, 1.6, 0.2);
    // upper deck rim pulse
    this.rimTop.opacity = 0.6 + Math.sin(t * 2.2) * 0.2;
    // neon edges
    this.flash = Math.max(0, this.flash - dt * 1.5);
    this.neonMat.opacity = 0.42 + Math.sin(t * 2.6) * 0.1 + this.flash * 0.4;
    for (const s of this.slingNeon) { s.kick = Math.max(0, s.kick - dt * 5); s.mat.opacity = this.neonMat.opacity + s.kick * 0.8; s.mat.color.setHex(s.kick > 0.05 ? 0xffd080 : 0xff5a14); }
    // bonus ladder: lit up to the current multiplier, the next one blinks
    const bx = game ? game.bonusX : 1;
    for (const l of this.ladder) {
      const on = l.n <= bx, next = l.n === bx + 1;
      const lv = on ? 1 : next ? (Math.sin(t * 5) > 0 ? 0.75 : 0.3) : 0.28;
      l.mat.color.setScalar(Math.min(1, lv + this.flash * 0.5));
      l.glow.material.opacity = on ? 0.45 + this.flash * 0.3 : next ? lv * 0.25 : 0;
    }
    // mission inserts: done = lit, running = fast blink, next to start = slow blink, others dim
    if (this.missionInserts.length && game) {
      const done = game.missionsDone || [], cur = game.mission && game.mission.id;
      const next = (L.MISSIONS || []).find((m) => !done.includes(m.id));
      for (const mi of this.missionInserts) {
        const lv = done.includes(mi.id) ? 1 : mi.id === cur ? (Math.sin(t * 14) > 0 ? 1 : 0.35) : next && mi.id === next.id ? (Math.sin(t * 4) > 0 ? 0.8 : 0.4) : 0.3;
        mi.mat.color.setScalar(Math.min(1, lv + this.flash * 0.4));
        mi.glow.material.opacity = (lv > 0.5 ? lv * 0.45 : 0) + this.flash * 0.2;
      }
    }
  }
}
