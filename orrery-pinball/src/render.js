// Three.js view of the table. Reads game state, never changes it.
class View {
  constructor(el, game) {
    this.g = game; this.reduce = false; this.quality = Math.min(window.devicePixelRatio || 1, 2);
    const r = this.r = new THREE.WebGLRenderer({ canvas: el, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setClearColor(0x04161a);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(34, 1, 100, 6000); this.t = 0; this.shake = 0; this.dark = 0; this.fr = [];
    this.v = new THREE.Vector3(); this.c = new THREE.Color(); this.c2 = new THREE.Color(); this.m = new THREE.Matrix4(); this.o = new THREE.Object3D(); this.lampV = LAMPS.map(() => 0); this.flash = LAMPS.map(() => 0);
    this.env(); this.materials(); this.build(); this.lights(); this.capture();
  }
  tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); return t; }
  env() {
    const s = new THREE.Scene(), box = (x, y, z, w, h, d, c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.MeshBasicMaterial({ color: 0x0e2c33, side: THREE.BackSide })));
    box(-9, 24, -26, 22, 1, 6, 0xfff0d8, 9); box(-30, 14, 6, 1, 12, 30, 0xffc27a, 4.5); box(30, 14, 2, 1, 14, 30, 0x9fe6ff, 3); box(0, 9, 36, 34, 5, 1, 0xffe3b8, 1.8); box(0, 7, -38, 38, 4, 1, 0xff7a4a, 2.2); box(0, -20, 0, 60, 1, 60, 0x0a3038, 1);
    const p = new THREE.PMREMGenerator(this.r); this.envMap = p.fromScene(s, .02).texture; this.scene.environment = this.envMap; p.dispose();
  }
  materials() {
    const S = o => new THREE.MeshStandardMaterial(o), wood = this.tex(paintWood()); wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    this.M = {
      brass: S({ color: 0xd8a24a, metalness: 1, roughness: .24 }), dark: S({ color: 0x7c5626, metalness: 1, roughness: .42 }), steel: S({ color: 0xe8eef0, metalness: 1, roughness: .16 }),
      enamel: S({ color: 0x0f4a54, metalness: .1, roughness: .28 }), ivory: S({ color: 0xf6ead0, roughness: .36 }), red: S({ color: 0xe23a20, roughness: .45 }), rubber: S({ color: 0xf3e2bf, roughness: .75 }),
      wood: S({ map: wood, roughness: .42, metalness: .05 }), black: S({ color: 0x03090b, roughness: .9 }),
      glass: S({ color: 0xffffff, vertexColors: true, transparent: true, opacity: .62, roughness: .08, metalness: .2, emissive: 0x141a50, side: THREE.DoubleSide, depthWrite: false }),
      plastic: S({ color: 0xe23a20, transparent: true, opacity: .82, roughness: .15, emissive: 0x5a0d02, side: THREE.DoubleSide }),
    };
  }
  // Static geometry is collected per material and merged, so the whole table costs only a few draw calls.
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo; this.o.position.set(x, y, z); this.o.rotation.set(rx, ry, rz); this.o.scale.set(1, 1, 1); this.o.updateMatrix(); g.applyMatrix4(this.o.matrix); (this.bucket[mat] ||= []).push(g);
  }
  flush() {
    for (const k in this.bucket) {
      const L = this.bucket[k], n = L.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
      for (const [a, z] of [['position', 3], ['normal', 3], ['uv', 2]]) { const arr = new Float32Array(n * z); let o = 0; for (const g of L) { if (g.attributes[a]) arr.set(g.attributes[a].array, o); o += g.attributes.position.count * z; } out.setAttribute(a, new THREE.BufferAttribute(arr, z)); }
      const m = new THREE.Mesh(out, this.M[k]); m.castShadow = k !== 'glass'; m.receiveShadow = true; if (k === 'glass') m.renderOrder = 3; this.scene.add(m);
    }
    this.bucket = {};
  }
  X(x) { return x - 306; } Z(y) { return y - 580; }
  bar(mat, a, b, w, h, y) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); this.add(mat, new THREE.BoxGeometry(L + w * .6, h, w), this.X((a[0] + b[0]) / 2), y + h / 2, this.Z((a[1] + b[1]) / 2), 0, -Math.atan2(dy, dx), 0); }
  tube(mat, pts, r, seg = 80) { this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 7)); }
  plate(mat, pts, y, h, bevel = 1.5) {
    const s = new THREE.Shape(); pts.forEach(([x, z], i) => s[i ? 'lineTo' : 'moveTo'](this.X(x), -this.Z(z)));
    this.add(mat, new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }), 0, y, 0, -Math.PI / 2);
  }
  gear(R, n, h, hole) {
    const s = new THREE.Shape(); for (let i = 0; i < n; i++) for (const [d, r] of [[0, R - 5], [.25, R - 5], [.35, R], [.65, R], [.75, R - 5]]) { const a = (i + d) / n * Math.PI * 2; s[i || d ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const p = new THREE.Path(); p.absarc(0, 0, hole, 0, Math.PI * 2); s.holes.push(p); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .6, bevelThickness: .6, bevelSegments: 1, curveSegments: 24 });
  }
  mesh(geo, mat, x, y, z, parent = this.scene) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
  glow(size, color, op = 1, map = this.glowTex) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op })); s.scale.set(size, size, 1); this.scene.add(s); return s; }

  build() {
    this.bucket = {}; const T = this.g.T, X = this.X, Z = this.Z, M = this.M; this.glowTex = this.tex(paintGlow());
    // playfield
    const pf = this.pf = new THREE.Mesh(new THREE.PlaneGeometry(612, 1160), new THREE.MeshStandardMaterial({ map: this.tex(paintPlayfield2()), roughness: .2, metalness: .12, envMapIntensity: .3 })); pf.rotation.x = -Math.PI / 2; pf.receiveShadow = true; this.scene.add(pf);
    // walls
    const H = { outer: [6, 24, 'enamel'], island: [4, 20, 'enamel'], lane: [4, 18, 'enamel'], guide: [4, 17, 'enamel'], gate: [1.6, 5, 'steel'], flap: [2.2, 3, 'steel'] };
    for (const w of T.walls) { const [t, h, m] = H[w.kind]; for (let i = 0; i < w.pts.length - 1; i++) { const a = w.pts[i], b = w.pts[i + 1], up = w.kind === 'gate' || w.kind === 'flap' ? 20 : 0; this.bar(m, a, b, t, h, up); if (!up) this.bar('brass', a, b, t + 1.6, 3.4, h); } }
    for (const p of T.posts) { this.add('rubber', new THREE.CylinderGeometry(p.r + 1, p.r + 1, 15, 14), X(p.x), 8, Z(p.y)); this.add('brass', new THREE.CylinderGeometry(p.r * .55, p.r * .75, 26, 12), X(p.x), 13, Z(p.y)); this.add('brass', new THREE.SphereGeometry(p.r * .7, 10, 8), X(p.x), 27, Z(p.y)); }
    this.add('red', new THREE.CylinderGeometry(9, 9, 18, 20), X(280), 9, Z(1080)); this.add('brass', new THREE.CylinderGeometry(5, 7, 24, 16), X(280), 12, Z(1080));
    // cabinet: walnut rails, arch corners, apron
    for (const [x, w] of [[-11, 26], [615, 30]]) { this.add('wood', new THREE.BoxGeometry(w, 60, 1230), X(x), 6, 0); this.add('brass', new THREE.BoxGeometry(4, 3, 1230), X(x < 0 ? 0 : 602), 37, 0); this.add('brass', new THREE.BoxGeometry(3, 3, 1230), X(x < 0 ? -23 : 629), 37, 0); }
    this.add('wood', new THREE.BoxGeometry(656, 60, 26), X(303), 6, Z(-8)); this.add('brass', new THREE.BoxGeometry(620, 3, 4), X(303), 37, Z(4)); this.add('wood', new THREE.BoxGeometry(656, 60, 30), X(303), 6, Z(1178)); this.add('brass', new THREE.BoxGeometry(620, 3, 4), X(303), 37, Z(1162));
    const arcPts = (a0, a1) => Array.from({ length: 17 }, (_, i) => { const a = (a0 + (a1 - a0) * i / 16) * Math.PI / 180; return [306 + 290 * Math.cos(a), 306 + 290 * Math.sin(a)]; });
    this.plate('enamel', [[2, 306], ...arcPts(180, 270), [306, 6], [2, 6]], 20, 6); this.plate('enamel', [[600, 306], [600, 6], [306, 6], ...arcPts(270, 360)], 20, 6);
    this.plate('enamel', [[2, 975], [18, 975], [198, 1156], [2, 1156]], 20, 6); this.plate('enamel', [[600, 1120], [548, 1120], [548, 975], [540, 975], [362, 1156], [600, 1156]], 20, 6);
    const lab = (t, x, y, w, h, rot, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: this.tex(paintPlate(t, 512, 512 * h / w | 0, s)), roughness: .3, metalness: .2 })); m.position.set(X(x), 30, Z(y)); m.rotation.set(-Math.PI / 2, 0, rot); m.receiveShadow = true; this.scene.add(m); };
    lab('Orrery', 78, 1118, 126, 42, 0, 104); lab('MMXXVI', 476, 1130, 100, 30, 0, 84);
    // slingshots
    for (const tri of T.slings) { const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, inn = tri.map(([x, y]) => [cx + (x - cx) * .72, cy + (y - cy) * .8]); this.plate('plastic', inn, 21, 3, 1); this.plate('dark', inn, 1, 18, 0); for (let i = 0; i < 3; i++) { this.bar('rubber', tri[i], tri[(i + 1) % 3], 5, 6, 9); } for (const [x, y] of tri) { this.add('brass', new THREE.CylinderGeometry(4.5, 5.5, 26, 14), X(x), 13, Z(y)); this.add('brass', new THREE.SphereGeometry(4.6, 12, 8), X(x), 27, Z(y)); } }
    // standups
    for (const s of T.stand) this.bar('red', [s.ax, s.ay], [s.bx, s.by], 5, 20, 2);
    // ramps: glass trough, then a two-rail brass wireform
    for (const r of T.ramps) {
      const P = r.path, side = [[], [], [], []], N = 90, cut = P.len * .4, trough = { p: [], c: [] };
      let prev = null;
      for (let i = 0; i <= N; i++) {
        const s = P.len * i / N, a = { ...P.at(s) }, b = { ...P.at(Math.min(P.len, s + 2)) }, c = { ...P.at(Math.max(0, s - 2)) }, dx = b.x - c.x, dy = b.y - c.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        const at = (o, h) => new THREE.Vector3(X(a.x + nx * o), a.z + h, Z(a.y + ny * o)); const w = s < cut ? 22 - 9 * Math.max(0, s / cut - .55) : 9;
        if (s <= cut) { side[0].push(at(-w, 20)); side[1].push(at(w, 20)); const row = [at(-w, 20), at(-w, 1), at(w, 1), at(w, 20)]; if (prev) for (let k = 0; k < 3; k++) for (const v of [prev[k], row[k], row[k + 1], prev[k], row[k + 1], prev[k + 1]]) { trough.p.push(v.x, v.y, v.z); const e = i / 38, q = i % 6 === 0 ? [1, .62, .2] : [.05 + .42 * e, .32 - .2 * e, .75 - .1 * e]; trough.c.push(...q); } prev = row; }
        if (s >= cut - P.len / N) { side[2].push(at(-9, 6)); side[3].push(at(9, 6)); if (i % 6 === 0 && a.z > 14) { this.tube('dark', [at(-9, 6), at(0, -2), at(9, 6)], 1.1, 8); } }
      }
      const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(trough.p, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(trough.c, 3)); tg.computeVertexNormals(); const tm = new THREE.Mesh(tg, M.glass); tm.receiveShadow = true; tm.castShadow = true; tm.renderOrder = 3; this.scene.add(tm);
      this.tube('brass', side[0], 2.2, 40); this.tube('brass', side[1], 2.2, 40); this.tube('steel', side[2], 2, 110); this.tube('steel', side[3], 2, 110);
      for (const s of [.62, .78, .9]) { const a = P.at(P.len * s); this.add('dark', new THREE.CylinderGeometry(1.8, 2.2, a.z, 8), X(a.x < 280 ? 22 : 538), a.z / 2, Z(a.y)); }
    }
    // observatory: hood, telescope
    this.plate('dark', [[516, 588], [544, 560], [544, 642], [516, 632]], 22, 4, 1); this.add('black', new THREE.CylinderGeometry(17, 17, .6, 28), X(526), .5, Z(664)); this.add('brass', new THREE.TorusGeometry(18, 1.6, 8, 32), X(526), 1.5, Z(664), Math.PI / 2);
    this.scope = new THREE.Group(); this.scope.position.set(X(566), 92, Z(612)); this.scene.add(this.scope);
    const cyl = (a, b, l, m, y) => this.mesh(new THREE.CylinderGeometry(a, b, l, 22), M[m], 0, y, 0, this.scope); cyl(7, 7, 34, 'enamel', 0); cyl(9.5, 7, 24, 'brass', 26); cyl(10.5, 10.5, 4, 'steel', 38); cyl(5, 5, 14, 'brass', -22); cyl(7.6, 7.6, 3, 'brass', 8); cyl(7.6, 7.6, 3, 'brass', -12);
    
    this.toys();
    // plunger
    this.plunger = new THREE.Group(); this.scene.add(this.plunger); this.mesh(new THREE.CylinderGeometry(9, 9, 6, 20), M.red, 0, 0, 0, this.plunger).rotation.x = Math.PI / 2; this.mesh(new THREE.CylinderGeometry(3, 3, 50, 12), M.steel, 0, 0, 26, this.plunger).rotation.x = Math.PI / 2; this.plunger.position.set(X(570), 13, Z(1099));
    // orrery
    const O = CFG.orrery, ox = X(O.x), oz = Z(O.y); this.gears = [this.mesh(this.gear(62, 36, 1.4, 30), M.brass, ox, .8, oz), this.mesh(this.gear(47, 24, 1.6, 26), M.dark, ox, 2.6, oz)]; for (const g of this.gears) g.rotation.x = -Math.PI / 2;
    this.sunMat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, f: { value: 0 } }, vertexShader: 'varying vec3 p,n,v;void main(){p=position/27.;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}',
      fragmentShader: 'uniform float t,f;varying vec3 p,n,v;float h(vec3 a){return fract(sin(dot(a,vec3(12.99,78.23,37.72)))*43758.5);}float N(vec3 x){vec3 i=floor(x),w=fract(x);w=w*w*(3.-2.*w);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),w.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),w.x),w.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),w.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),w.x),w.y),w.z);}void main(){vec3 q=p*3.5+t*.12;float a=N(q+N(q*2.+t*.2)*2.),b=N(p*11.-t*.3);float e=pow(1.-max(dot(n,v),0.),2.);vec3 c=mix(vec3(1.,.2,.02),vec3(1.,.74,.2),smoothstep(.2,.75,a*.75+b*.3));c=mix(c,vec3(1.,.96,.7),smoothstep(.72,.95,a*.7+b*.4));gl_FragColor=vec4(c*(1.15+f)+vec3(1.,.4,.1)*e*1.8,1.);}' }); this.sun = this.mesh(new THREE.SphereGeometry(O.sunR, 32, 24), this.sunMat, ox, 27, oz); this.sun.castShadow = false;
    this.add('brass', new THREE.CylinderGeometry(24, 30, 8, 32), ox, 4, oz); this.add('brass', new THREE.CylinderGeometry(4, 5, 14, 16), ox, 58, oz); this.add('brass', new THREE.SphereGeometry(5, 14, 10), ox, 66, oz);
    this.sunGlow = this.glow(190, 0xffb050, .75); this.sunGlow.position.set(ox, 44, oz);
    this.planets = ['earth', 'mars', 'saturn'].map((k, i) => {
      const grp = new THREE.Group(); this.scene.add(grp); const mat = new THREE.MeshStandardMaterial({ map: this.tex(planetTexture(k)), roughness: .42, emissive: 0xffffff, emissiveIntensity: 0 }); mat.emissiveMap = mat.map;
      const s = this.mesh(new THREE.SphereGeometry(O.planetR, 28, 20), mat, 0, 18, 0, grp); s.rotation.z = .35;
      if (k === 'saturn') { const rg = this.mesh(new THREE.RingGeometry(20, 27, 48), new THREE.MeshStandardMaterial({ color: 0xe9cf95, side: THREE.DoubleSide, metalness: .6, roughness: .35 }), 0, 19, 0, grp); rg.rotation.set(-1.25, .22, 0); }
      this.mesh(new THREE.CylinderGeometry(1.6, 1.6, 24, 8), M.brass, 0, 44, 0, grp); const arm = this.mesh(new THREE.BoxGeometry(O.orbitR, 3, 5), M.brass, 0, 0, 0); return { grp, s, mat, arm, f: 0 };
    });
    this.rings = [[112, 1.32, .22], [104, 1.4, -.3]].map(([r, a, b]) => { const m = this.mesh(new THREE.TorusGeometry(r, 1.3, 8, 90), M.brass, ox, 44, oz); m.rotation.set(a, b, 0); m.scale.set(1, 1, 1); return m; });
    this.moon = this.mesh(new THREE.SphereGeometry(27, 32, 24), new THREE.MeshStandardMaterial({ map: this.tex(planetTexture('moon')), roughness: .8, color: 0xffffff }), 0, 0, 0); this.moonP = 0;
    this.corona = this.glow(330, 0xffffff, 0, this.tex(paintCorona()));
    // moving parts
    this.flips = this.g.world.flippers.map(f => {
      const F = CFG.flipper, grp = new THREE.Group(), shape = k => { const s = new THREE.Shape(), a = Math.acos((F.r0 - F.r1) / F.len), r0 = F.r0 - k, r1 = F.r1 - k; s.absarc(0, 0, r0, a, Math.PI * 2 - a, false); s.absarc(F.len, 0, r1, -a, a, false); s.closePath(); return s; };
      const ex = (k, h, m, y) => { const q = this.mesh(new THREE.ExtrudeGeometry(shape(k), { depth: h, bevelEnabled: true, bevelSize: .8, bevelThickness: .8, bevelSegments: 2, curveSegments: 18 }), m, 0, y, 0, grp); q.rotation.x = -Math.PI / 2; };
      ex(1, 13, M.red, 4); ex(3.6, 19, M.ivory, 3); this.mesh(new THREE.CylinderGeometry(6, 6, 5, 20), M.brass, 0, 24, 0, grp); grp.position.set(X(f.x), 0, Z(f.y)); this.scene.add(grp); return grp;
    });
    this.luna = T.luna.map(s => { const m = this.mesh(new THREE.BoxGeometry(6, 26, 26), M.ivory, X(38), 13, Z((s.ay + s.by) / 2)); this.mesh(new THREE.BoxGeometry(6.6, 3, 26.5), M.red, 0, 12, 0, m); return m; });
    this.spin = this.mesh(new THREE.BoxGeometry(44, 24, 1.6), M.brass, X(518), 25, Z(430)); this.mesh(new THREE.BoxGeometry(34, 14, 2.4), M.red, 0, 0, 0, this.spin); this.tube('steel', [new THREE.Vector3(X(490), 25, Z(430)), new THREE.Vector3(X(546), 25, Z(430))], 1.2, 2);
    // lamps
    const nC = LAMPS.length, up = -Math.PI / 2, inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; this.scene.add(m); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); return m; };
    const sh = new THREE.Shape(); [[0, 20], [12, -2], [5.5, -2], [5.5, -18], [-5.5, -18], [-5.5, -2], [-12, -2]].forEach(([x, y], i) => sh[i ? 'lineTo' : 'moveTo'](x, y));
    this.lc = inst(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ toneMapped: false }), nC); this.la = inst(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ toneMapped: false }), nC);
    this.lg = inst(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), nC); this.lg.renderOrder = 2;
    LAMPS.forEach((l, i) => { const o = this.o; o.position.set(X(l.x), .7, Z(l.y)); o.rotation.set(up, 0, -(l.rot || 0)); const s = l.arrow ? 1 : l.r; const put = (m, k, y) => { o.position.y = y; o.scale.set(k, k, k || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }; put(this.lc, l.arrow ? 0 : s, .7); put(this.la, l.arrow ? 1 : 0, .7); put(this.lg, l.arrow ? 95 : l.r * 6.5, 3); });
    this.lampC = LAMPS.map(l => new THREE.Color(l.c));
    LAMPS.filter(l => !l.arrow).forEach(l => this.add('brass', new THREE.TorusGeometry(l.r + 1.6, 1.5, 6, 28), X(l.x), 1, Z(l.y), Math.PI / 2));
    this.beads();
    // balls and their trails
    this.ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .05, envMapIntensity: 1.35 }); this.balls = this.g.pool.map(() => { const m = this.mesh(new THREE.SphereGeometry(13, 32, 24), this.ballMat, 0, -50, 0); m.receiveShadow = false; return m; }); this.halo = this.g.pool.map(() => { const s = this.glow(62, 0xcfe9ff, .5); s.renderOrder = 6; return s; });
    const n = CFG.fx.trail * 4; this.trail = inst(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), n); this.trail.renderOrder = 4; this.hist = this.g.pool.map(() => ({ i: 0, n: 0, p: new Float32Array(CFG.fx.trail * 3), t: 0 }));
    // particles
    const N = this.pN = CFG.fx.particles; this.pp = new Float32Array(N * 3); this.pv = new Float32Array(N * 3); this.pc = new Float32Array(N * 3); this.pb = new Float32Array(N * 3); this.pl = new Float32Array(N); this.pi = 0;
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(this.pc, 3)); this.pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 15, map: this.glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.pts.frustumCulled = false; this.pts.renderOrder = 5; this.scene.add(this.pts);
    this.flush();
  }
  toys() {
    const X = this.X, Z = this.Z, M = this.M, S = o => new THREE.MeshStandardMaterial(o); Object.assign(M, { stone: S({ color: 0x8a6a58, roughness: .8 }), roof: S({ color: 0xb5371f, roughness: .5, metalness: .1 }), roof2: S({ color: 0x1d6f7c, roughness: .35, metalness: .5 }), window: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .85, .28) }), tube: S({ color: 0xaef4ff, transparent: true, opacity: .2, roughness: .03, metalness: .2, depthWrite: false, emissive: 0x0e4a60 }) });
    // turning dial
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(119, 80), S({ map: this.tex(paintDial()), roughness: .24, metalness: .25, envMapIntensity: .5 })); this.disc.rotation.x = -Math.PI / 2; this.disc.position.set(X(280), .45, Z(715)); this.disc.receiveShadow = true; this.scene.add(this.disc); this.add('brass', new THREE.TorusGeometry(120.5, 2, 8, 90), X(280), .8, Z(715), Math.PI / 2);
    this.wellG = this.glow(210, 0x7fd0ff, 0); this.wellG.position.set(X(280), 6, Z(715)); this.vortex = this.mesh(new THREE.TorusGeometry(40, 1.4, 6, 60, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, 1.9, 2.6), transparent: true, opacity: 0, depthWrite: false }), X(280), 10, Z(715)); this.vortex.rotation.x = Math.PI / 2; this.vortex.castShadow = this.vortex.receiveShadow = false;
    // little town behind the arch
    const house = (x, y, w, h, roof, kind) => { this.add('stone', new THREE.BoxGeometry(w, h, w), X(x), 26 + h / 2, Z(y)); if (kind) { this.add(roof, new THREE.SphereGeometry(w * .56, 16, 10, 0, 7, 0, 1.6), X(x), 26 + h, Z(y)); this.add('brass', new THREE.ConeGeometry(1.4, 16, 6), X(x), 26 + h + w * .56 + 6, Z(y)); } else this.add(roof, new THREE.ConeGeometry(w * .82, w * 1.35, 4), X(x), 26 + h + w * .67, Z(y), 0, Math.PI / 4); this.add('brass', new THREE.BoxGeometry(w + 3, 2.4, w + 3), X(x), 26 + h, Z(y)); for (let q = 12; q < h - 6; q += 13) for (const o of w > 20 ? [-.26, .26] : [0]) this.add('window', new THREE.BoxGeometry(w * .2, 7, 1), X(x + o * w), 26 + q, Z(y + w / 2 + .3)); };
    for (const m of [0, 1]) { const f = m ? x => 604 - x : x => x; house(f(20), 26, 26, 74, 'roof', 0); house(f(46), 20, 20, 104, 'roof2', 1); house(f(70), 26, 24, 52, 'roof', 0); house(f(22), 60, 22, 42, 'roof2', 1); house(f(92), 18, 17, 72, 'roof', 0); house(f(114), 16, 20, 40, 'roof2', 1); house(f(20), 92, 20, 26, 'roof', 0); }
    // observatory over the shooter lane
    this.add('stone', new THREE.CylinderGeometry(31, 35, 26, 32), X(570), 50, Z(612)); this.add('brass', new THREE.CylinderGeometry(34, 34, 4, 32), X(570), 64, Z(612)); this.add('brass', new THREE.CylinderGeometry(36, 36, 3, 32), X(570), 37, Z(612)); for (let i = 0; i < 9; i++) { const a = i * .5 - .5; this.add('window', new THREE.BoxGeometry(6, 11, 2), X(570) + 33 * Math.cos(a), 50, Z(612) + 33 * Math.sin(a), 0, Math.PI / 2 - a); }
    this.dome = new THREE.Group(); this.dome.position.set(X(570), 65, Z(612)); this.scene.add(this.dome); const dm = this.mesh(new THREE.SphereGeometry(31, 32, 16, 2.05, 5.4, 0, 1.57), new THREE.MeshStandardMaterial({ color: 0x1f8290, metalness: .75, roughness: .25, side: THREE.DoubleSide }), 0, 0, 0, this.dome); for (const a of [.2, 1.0]) { const rib = this.mesh(new THREE.TorusGeometry(31.5, 1.3, 6, 24, 1.57), M.brass, 0, 0, 0, this.dome); rib.rotation.y = a + .95; } this.mesh(new THREE.SphereGeometry(4, 12, 8), M.brass, 0, 32, 0, this.dome);
    // wormhole: mouth, glass tube with brass collars
    this.hole = this.mesh(new THREE.CircleGeometry(20, 32), new THREE.MeshBasicMaterial({ color: 0x000000 }), X(37), 1.6, Z(672)); this.hole.rotation.x = -Math.PI / 2; this.holeG = this.glow(120, 0xb07bff, 0); this.holeG.position.set(X(44), 14, Z(672));
    const P = this.g.T.worm.path, pts = []; for (let i = 6; i <= 60; i++) { const a = P.at(P.len * i / 60); pts.push(new THREE.Vector3(X(a.x), a.z + 13, Z(a.y))); } const cv = new THREE.CatmullRomCurve3(pts), tm = new THREE.Mesh(new THREE.TubeGeometry(cv, 120, 16, 14), M.tube); tm.renderOrder = 4; this.scene.add(tm);
    for (let i = 0; i <= 11; i++) { const p = cv.getPointAt(i / 11), d = cv.getTangentAt(i / 11), rg = new THREE.TorusGeometry(16.5, 1.5, 6, 24), m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d, new THREE.Vector3(0, 1, 0)); rg.applyMatrix4(m); this.add('brass', rg, p.x, p.y, p.z); }
    // illuminated backglass
    const bg = this.back = new THREE.Group(); bg.position.set(X(303), 30, Z(-14)); bg.rotation.x = -.42; this.scene.add(bg); this.bgMat = new THREE.MeshBasicMaterial({ map: this.tex(paintBackglass()) }); const pl = new THREE.Mesh(new THREE.PlaneGeometry(656, 560), this.bgMat); pl.position.y = 280; bg.add(pl);
    for (const x of [-332, 332]) this.mesh(new THREE.BoxGeometry(12, 570, 18), M.wood, x, 280, 4, bg); for (const x of [-325, 325]) this.mesh(new THREE.BoxGeometry(3, 570, 4), M.brass, x, 280, 13, bg); this.mesh(new THREE.BoxGeometry(656, 6, 12), M.brass, 0, 4, 6, bg);
    this.bgMoon = this.mesh(new THREE.CircleGeometry(66, 48), new THREE.MeshBasicMaterial({ map: this.tex(planetTexture('moon')) }), 240, 420, 3, bg); this.bgMoon.castShadow = false; this.bgCor = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshBasicMaterial({ map: this.tex(paintCorona()), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); this.bgCor.position.set(0, 224, 2); bg.add(this.bgCor);
  }
  beads() { // small bulbs: ramp edges, arch, orrery and dial rings
    const B = this.bead = [], put = (x, y, z, k, i, c) => B.push({ x, y, z, k, i, c: new THREE.Color(c), v: 0 });
    this.g.T.ramps.forEach((r, j) => { const P = r.path; for (let i = 0; i < 13; i++) { const s = P.len * (.02 + i * .029), a = { ...P.at(s) }, b = { ...P.at(s + 3) }, L = Math.hypot(b.x - a.x, b.y - a.y) || 1; for (const o of [-23, 23]) put(a.x - (b.y - a.y) / L * o * (i > 9 ? .75 : 1), a.y + (b.x - a.x) / L * o * (i > 9 ? .75 : 1), a.z + 25, 'ramp' + j, i, 0x59c8ff); } });
    for (let i = 0; i < 20; i++) { const a = Math.PI + (i + .5) * Math.PI / 20; put(306 + 280 * Math.cos(a), 306 + 280 * Math.sin(a), 31, 'arch', i, 0xffb45a); } for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; put(280 + 116 * Math.cos(a), 330 + 116 * Math.sin(a), 2, 'orr', i, 0xffa040); } for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12 + .13; put(280 + 125 * Math.cos(a), 715 + 125 * Math.sin(a), 2, 'dial', i, 0x9f8bff); }
    for (const m of [0, 1]) for (let i = 0; i < 5; i++) put(m ? 536 : 26, 770 + i * 44, 12, 'gi', i, 0xff8a50); for (const m of [0, 1]) for (let i = 0; i < 4; i++) put(m ? 560 - 118 - i * 12 : 118 + i * 12, 846 + i * 20, 27, 'gi', i, 0xffd9a0);
    const mk = (g, m) => { const q = new THREE.InstancedMesh(g, m, B.length); q.frustumCulled = false; q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(B.length * 3), 3); this.scene.add(q); return q; }; this.bm = mk(new THREE.SphereGeometry(3, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false })); this.bg2 = mk(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.bg2.renderOrder = 4;
    B.forEach((b, i) => { const o = this.o; o.position.set(this.X(b.x), b.y === undefined ? 0 : b.z, this.Z(b.y)); o.rotation.set(-Math.PI / 2, 0, 0); o.scale.setScalar(1); o.updateMatrix(); this.bm.setMatrixAt(i, o.matrix); o.position.y += 1; o.scale.setScalar(b.k === 'gi' ? 90 : b.k === 'arch' ? 60 : 38); o.updateMatrix(); this.bg2.setMatrixAt(i, o.matrix); });
  }
  syncBeads(dt, L) {
    const g = this.g, t = this.t, d = this.dark, hot = g.multi || g.wiz, off = g.tilted ? 0 : 1, k = 1 - Math.exp(-dt * 22), chase = (i, n, sp) => { const p = ((i / n - t * sp) % 1 + 1) % 1; return p > .72 ? (p - .72) / .28 : 0; };
    this.bead.forEach((b, i) => { let v; if (b.k[0] === 'r') { const lit = L[b.k.endsWith('0') ? 'a_rampL' : 'a_rampR'] || 0; v = .16 + chase(b.i, 13, lit > .3 ? 1.5 : .45) * (lit > .3 ? 1.1 : .55); } else if (b.k === 'arch') v = .4 + chase(b.i, 20, hot ? 1 : .2) * .8; else if (b.k === 'orr') v = .22 + chase(b.i * 3 % 24, 24, hot ? 1.6 : .35) * .9 + (this.sunF || 0) * .6; else if (b.k === 'dial') v = .12 + (g.well ? .7 * (.5 + .5 * Math.sin(t * 9 - b.i * .8)) : chase(b.i, 24, .1 + Math.abs(g.disc.w) * .12) * .7); else v = .62 + .1 * Math.sin(t * 1.7 + i); v *= off; b.v += (v - b.v) * k; this.c.copy(b.c); if (d > .01) this.c.lerp(EMBER, d * (b.k[0] === 'r' ? .2 : .85)); const e = b.v; this.bm.setColorAt(i, this.c2.copy(this.c).multiplyScalar(.12 + e * 1.5)); this.bg2.setColorAt(i, this.c2.copy(this.c).multiplyScalar(e * (b.k === 'gi' ? .2 : .5))); });
    this.bm.instanceColor.needsUpdate = this.bg2.instanceColor.needsUpdate = true;
    const inWell = g.balls.some(b => b.well > 0), w = g.well ? .5 + .25 * Math.sin(t * 6) : inWell ? 1.2 : 0; this.wellG.material.opacity += (w * off - this.wellG.material.opacity) * k; this.vortex.material.opacity = this.wellG.material.opacity * .9; this.vortex.rotation.z = t * (inWell ? 14 : 4); const vs = inWell ? .5 + .4 * Math.sin(t * 12) : 1.1 + .25 * Math.sin(t * 3); this.vortex.scale.set(vs, vs, 1);
    const open = g.lunaT > 0 && g.luna.every(Boolean); this.holeG.material.opacity += ((open ? .85 + .15 * Math.sin(t * 14) : 0) - this.holeG.material.opacity) * k; this.hole.visible = open;
    const p = this.moonP; this.bgMoon.position.set((1 - p) * 232, 224 - (1 - p) * 34 + Math.sin(p * 3.14) * 26, 3); this.bgMoon.material.color.setScalar(1 - .97 * d); this.bgMoon.scale.setScalar(.45 + .57 * p); this.bgCor.material.opacity = d * .9; const lum = (.95 - .35 * d) * (off ? 1 : .2) * (1 + (this.shake || 0) * .03); this.bgMat.color.setRGB(lum, lum * (1 - .45 * d), lum * (1 - .5 * d));
  }
  lights() {
    const k = this.key = new THREE.DirectionalLight(0xffe4bd, 2.5); k.position.set(-330, 900, -330); k.castShadow = true; const s = k.shadow; s.mapSize.set(1024, 2048); Object.assign(s.camera, { left: -420, right: 420, top: 720, bottom: -720, near: 200, far: 1900 }); s.bias = -.0006; s.normalBias = 1.6; s.radius = 3; this.scene.add(k);
    this.fill = new THREE.HemisphereLight(0xbfeef2, 0x16343a, .75); this.scene.add(this.fill);
    this.sunL = new THREE.PointLight(0xffa040, 9000, 420, 1.35); this.sunL.position.set(this.X(280), 75, this.Z(330)); this.scene.add(this.sunL);
    this.hitL = new THREE.PointLight(0xffffff, 0, 260, 1.4); this.scene.add(this.hitL);
  }
  capture() { // one real reflection of the finished table for the steel balls
    const rt = new THREE.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(5, 3000, rt); cc.position.set(this.X(280), 60, this.Z(720)); this.scene.add(cc);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 16), new THREE.MeshBasicMaterial({ color: 0x6d9aa2, side: THREE.BackSide })), lamp = new THREE.Mesh(new THREE.BoxGeometry(700, 10, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 14.5, 12.5) })), lamp2 = lamp.clone(); lamp.position.set(-200, 900, -300); lamp2.position.set(300, 700, 700); this.scene.add(dome, lamp, lamp2);
    this.sync(0); cc.update(this.r, this.scene); this.scene.remove(dome, lamp, lamp2, cc); const p = new THREE.PMREMGenerator(this.r); this.ballMat.envMap = p.fromCubemap(rt.texture).texture; p.dispose(); rt.dispose();
  }
  bloomSize() {
    const q = this.quality, W = this.w * q | 0, H = this.h * q | 0, half = THREE.HalfFloatType, rt = (w, h, s) => new THREE.WebGLRenderTarget(w, h, { type: half, samples: s, depthBuffer: s > 0 }); for (const k of ['rt', 'b1', 'b2']) this[k]?.dispose(); this.rt = rt(W, H, 4); this.b1 = rt(W >> 2, H >> 2, 0); this.b2 = rt(W >> 2, H >> 2, 0);
    if (!this.fs) {
      const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', mat = (f, un, tm = false) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u;' + f, uniforms: un, depthTest: false, depthWrite: false, toneMapped: tm });
      this.mBlur = mat('uniform sampler2D m;uniform vec2 d;uniform float k;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-5;i<=5;i++){float g=exp(-float(i*i)/11.);vec3 c=texture2D(m,u+d*float(i)).rgb;c=min(c,vec3(6.));if(k>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(k,k+.9,l);}s+=c*g;w+=g;}gl_FragColor=vec4(s/w,1.);}', { m: { value: null }, d: { value: new THREE.Vector2() }, k: { value: 0 } });
      this.mOut = mat('uniform sampler2D m,b;uniform float v,s;void main(){vec3 c=texture2D(m,u).rgb+texture2D(b,u).rgb*s;vec2 q=u-.5;c*=1.-v*dot(q,q);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', { m: { value: null }, b: { value: null }, v: { value: .75 }, s: { value: .5 } }, true);
      this.fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mBlur); this.fs.frustumCulled = false; this.fsS = new THREE.Scene(); this.fsS.add(this.fs); this.fsC = new THREE.Camera();
    }
  }
  draw() {
    const r = this.r; if (this.plain || !this.rt) { r.setRenderTarget(null); r.render(this.scene, this.cam); return; }
    const pass = (m, to) => { this.fs.material = m; r.setRenderTarget(to); r.render(this.fsS, this.fsC); }, B = this.mBlur.uniforms; r.setRenderTarget(this.rt); r.render(this.scene, this.cam);
    const x = 1.6 / this.b1.width, y = 1.6 / this.b1.height; r.shadowMap.enabled && 0; B.k.value = 1.0; B.m.value = this.rt.texture; B.d.value.set(x, 0); pass(this.mBlur, this.b1); B.k.value = 0; B.m.value = this.b1.texture; B.d.value.set(0, y); pass(this.mBlur, this.b2); B.m.value = this.b2.texture; B.d.value.set(x * 2, 0); pass(this.mBlur, this.b1); B.m.value = this.b1.texture; B.d.value.set(0, y * 2); pass(this.mBlur, this.b2);
    const O = this.mOut.uniforms; O.m.value = this.rt.texture; O.b.value = this.b2.texture; pass(this.mOut, null);
  }
  resize(w, h, top, bottom) {
    this.w = w; this.h = h; this.r.setPixelRatio(this.quality); this.r.setSize(w, h, false); const c = this.cam; c.aspect = w / h; c.clearViewOffset(); c.updateProjectionMatrix();
    const dir = new THREE.Vector3(), pts = [[-24, 0, 38], [636, 0, 38], [-24, 1188, 38], [636, 1188, 38], [-24, -20, 38], [636, -20, 38]].map(([x, y, z]) => new THREE.Vector3(this.X(x), z, this.Z(y)));
    const box = d => { c.position.copy(dir).multiplyScalar(d); c.lookAt(0, 0, 0); c.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { this.v.copy(p).project(c); x0 = Math.min(x0, this.v.x); x1 = Math.max(x1, this.v.x); y0 = Math.min(y0, this.v.y); y1 = Math.max(y1, this.v.y); } return [(x1 - x0) / 2 * w, (y1 - y0) / 2 * h, (y1 + y0) / 2]; };
    // tilt for depth, but never let the table outgrow the free height; it is anchored to the bottom and the backglass fills the top
    const H = h - top - bottom; let hi; for (let pitch = .6; pitch > .1; pitch -= .02) { dir.set(0, Math.cos(pitch), Math.sin(pitch)); let lo = 900; hi = 5800; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, q = box(m); if (q[0] > w * 1.06) lo = m; else hi = m; } if (box(hi)[1] > H * .8 || pitch < .14) break; }
    if (box(hi)[1] > H) { let lo = hi; hi = 5800; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (box(m)[1] > H) lo = m; else hi = m; } }
    const b = box(hi), midPx = h / 2 - b[2] * h / 2, want = h - bottom - b[1] / 2; c.setViewOffset(w, h, 0, midPx - want, w, h); this.bloomSize(); this.camP = c.position.clone();
  }
  project(x, y, z = 20) { this.v.set(this.X(x), z, this.Z(y)).project(this.cam); return [(this.v.x + 1) / 2 * this.w, (1 - this.v.y) / 2 * this.h]; }
  burst(x, y, n, color, v = 170, z = 22) {
    if (this.reduce) n = n / 3 | 0; this.c.set(color); for (let i = 0; i < n; i++) { const k = this.pi = (this.pi + 1) % this.pN, a = Math.random() * 6.28, s = v * (.3 + Math.random()), j = k * 3; this.pp[j] = this.X(x); this.pp[j + 1] = z; this.pp[j + 2] = this.Z(y); this.pv[j] = Math.cos(a) * s; this.pv[j + 1] = 40 + Math.random() * v; this.pv[j + 2] = Math.sin(a) * s; this.pb[j] = this.c.r; this.pb[j + 1] = this.c.g; this.pb[j + 2] = this.c.b; this.pl[k] = 1; }
  }
  light(x, y, c, i = 26000) { this.hitL.position.set(this.X(x), 40, this.Z(y)); this.hitL.color.set(c); this.hitI = i; }
  kick(a) { this.shake = Math.min(9, this.shake + a * CFG.fx.shake * (this.reduce ? 0 : 1)); }
  lampFlash(re, v = 1) { LAMPS.forEach((l, i) => { if (re.test(l.id)) this.flash[i] = v; }); }
  lampState() {
    const g = this.g, t = this.t, bl = (hz = 2.2, p = 0) => Math.sin((t * hz + p) * 6.283) > 0 ? 1 : .1, slow = .55 + .45 * Math.sin(t * 5), L = {};
    if (g.state === 'MENU' || g.state === 'GAME_OVER') { LAMPS.forEach((l, i) => { L[l.id] = .15 + .85 * Math.max(0, Math.sin(t * 2.4 - Math.hypot(l.x - 280, l.y - 715) * .011)) ** 3; }); return L; }
    MISSIONS.forEach((m, i) => { L['p' + i] = g.done.includes(i) ? 1 : g.mission?.i === i ? bl(4) : g.sel === i && g.done.length < 5 ? slow : .06; });
    L.core = g.wiz ? bl(5) : g.done.length === 5 ? bl(2) : 0; g.luna.forEach((v, i) => L['luna' + i] = v ? 1 : g.eclipseReady ? 0 : .12 + .2 * slow);
    for (let i = 0; i < 3; i++) { const need = g.phaseNeed, k = need === 2 ? [0, 2].indexOf(i) : i; L['moon' + i] = k < 0 ? 0 : g.eclipseReady || g.multi ? bl(3, i * .3) : g.phase > k ? 1 : .08; }
    g.lanes.forEach((v, i) => L['lane' + i] = g.skill && g.skill.lane === i ? bl(5) : v ? 1 : .07); for (let n = 2; n <= 5; n++) L['x' + n] = g.mult >= n ? 1 : .05;
    L.kick = g.kick ? 1 : .05; L.save = g.save > 0 ? (g.save < 4 ? bl(4) : 1) : g.saveArmed ? slow : 0; const scoop = !g.mission && !g.multi && !g.wiz && (g.missionOn || g.done.length === 5); L.obs = scoop ? 1 : 0; L.a_scoop = scoop ? slow : .05;
    L.st0 = g.stand[0] ? 1 : .1; L.st1 = g.stand[1] ? 1 : .1; const m = g.mission?.id;
    for (const s of SHOTS) { let v = .12; if (g.multi) v = g.multi.super ? (s === 'sun' ? bl(6) : 0) : g.multi.lit[s] ? bl(4) : .04; else if (g.wiz) v = g.wiz.lit[s] ? bl(3.5) : .04; else if (m === 'mercury' && s.startsWith('orbit') || m === 'venus' && s.startsWith('ramp') || m === 'saturn' && s === 'orbitR' || m === 'jupiter' && s === 'sun') v = bl(3); else if (g.eclipseReady && s === 'sun') v = bl(4); else if (g.comboT > 0 && s !== 'sun') v = slow; L['a_' + s] = v; }
    if (g.wiz) L.a_scoop = g.wiz.lit.scoop ? bl(3.5) : .04; if (m === 'mars') for (let i = 0; i < 4; i++) if (!g.luna[i]) L['luna' + i] = bl(3, i * .15); if (g.tilted) for (const k in L) L[k] = 0; return L;
  }
  sync(dt) {
    const g = this.g, T = g.T, O = CFG.orrery, X = this.X, Z = this.Z, t = this.t += dt, ox = X(O.x), oz = Z(O.y), ease = k => 1 - Math.exp(-dt * k);
    this.dark += ((g.multi ? 1 : 0) - this.dark) * ease(2.2); const d = this.dark, tilt = g.tilted ? .25 : 1;
    this.key.intensity = (2.5 - 2.05 * d) * tilt; this.key.color.setRGB(1, .87 - .55 * d, .68 - .45 * d); this.fill.intensity = (.75 - .3 * d) * tilt; this.fill.color.setRGB(.55 + .4 * d, .85 - .68 * d, .9 - .72 * d); this.pf.material.envMapIntensity = (.3 - .2 * d) * tilt; this.r.toneMappingExposure = 1.12 + .1 * d; this.ballMat.envMapIntensity = 1.4 + .7 * d;
    this.sunL.intensity = (2000 + 250 * Math.sin(t * 3)) * (1 - d * .35) * tilt; this.sunL.color.setRGB(1, .55 - .4 * d, .2 - .14 * d);
    // orrery
    this.gears[0].rotation.z = g.angle * .6; this.gears[1].rotation.z = -g.angle * 1.4; this.sunMat.uniforms.t.value = t; this.sunMat.uniforms.f.value = this.sunF || 0; this.rings[0].rotation.z = t * .1; this.rings[1].rotation.z = -t * .14;
    this.planets.forEach((p, i) => { const q = T.planets[i], x = X(q.x), z = Z(q.y); p.grp.position.set(x, 0, z); p.s.rotation.y = t * .9; p.f = Math.max(0, p.f - dt * 4); p.mat.emissiveIntensity = p.f * 1.3; const s = 1 + p.f * .13; p.s.scale.set(s, s, s); p.arm.position.set((x + ox) / 2, 55, (z + oz) / 2); p.arm.rotation.y = -Math.atan2(z - oz, x - ox); });
    this.sunF = Math.max(0, (this.sunF || 0) - dt * 3); const ss = 1 + this.sunF * .1; this.sun.scale.set(ss, ss, ss); this.sunGlow.scale.setScalar(190 + this.sunF * 90 + 8 * Math.sin(t * 2.3)); this.sunGlow.material.opacity = (.2 + this.sunF * .35) * (1 - d) * tilt;
    // the moon really travels towards the sun
    const goal = g.multi || g.eclipseReady ? 1 : g.phase / g.phaseNeed * .82; this.moonP += (goal - this.moonP) * ease(1.6); const p = this.moonP, D = this.toCam ||= new THREE.Vector3(), h = 95; D.set(0, 1, .3); if (this.camP) D.copy(this.camP).sub(this.sun.position); D.normalize(); const cx = ox + D.x * h, cy = 27 + D.y * h, cz = oz + D.z * h; this.moon.position.set(cx + (1 - p) * 176, cy + (1 - p) * 10, cz - Math.sin((1 - p) * 1.57) * 118); this.moon.rotation.y = t * .1;
    this.moon.material.color.setScalar(1 - .97 * Math.max(d, 0)); this.moon.scale.setScalar(1.02 + .06 * d - .25 * (1 - p)); this.corona.position.set(ox + D.x * 60, 27 + D.y * 60, oz + D.z * 60); this.corona.material.opacity = d * (.42 + .08 * Math.sin(t * 7)) * tilt; this.corona.material.rotation = t * .05; this.corona.scale.setScalar(330 + 16 * Math.sin(t * 2.1));
    // mechanisms
    this.flips.forEach((f, i) => { const q = g.world.flippers[i]; f.rotation.y = q.side === 'L' ? -q.angle : Math.PI + q.angle; }); this.spin.rotation.x = g.spinner.a + 1.05; this.luna.forEach((m, i) => { m.position.y += ((g.luna[i] ? -13.6 : 13) - m.position.y) * ease(18); });
    this.scope.rotation.set(-.75 + .08 * Math.sin(t * .4), 0, .5 + .3 * Math.sin(t * .35)); this.dome.rotation.y = .55 * Math.sin(t * .35); this.disc.rotation.z = -g.disc.a; this.plunger.position.z = Z(1099) + g.charge * 22;
    // balls
    const o = this.o, n = CFG.fx.trail; g.pool.forEach((b, i) => {
      const m = this.balls[i], on = g.balls.includes(b), H = this.hist[i], hl = this.halo[i]; m.visible = on; hl.visible = on && b.held <= 0; hl.position.set(X(b.x), 6 + b.z, Z(b.y)); if (on) { const sink = b.held > 0 ? -16 : 0; m.position.set(X(b.x), 13 + b.z + sink, Z(b.y)); } else H.n = 0;
      if (on && dt) { const j = H.i = (H.i + 1) % n; H.p[j * 3] = X(b.x); H.p[j * 3 + 1] = 11 + b.z; H.p[j * 3 + 2] = Z(b.y); H.n = Math.min(n, H.n + 1); }
      const sp = on && !b.held ? Math.min(1, Math.max(0, b.speed - 500) / 1300) : 0;
      for (let k = 0; k < n; k++) { const id = i * n + k, age = (H.i - k + n) % n, a = age < H.n ? (1 - age / n) * sp : 0; o.position.set(H.p[k * 3], H.p[k * 3 + 1], H.p[k * 3 + 2]); o.rotation.set(-Math.PI / 2, 0, 0); o.scale.setScalar(a > 0 ? 30 * (1 - age / n * .6) : .001); o.updateMatrix(); this.trail.setMatrixAt(id, o.matrix); this.c.setRGB(1, .8 - .4 * d, .5 - .2 * d).multiplyScalar(a * .5); this.trail.setColorAt(id, this.c); }
    }); this.trail.instanceMatrix.needsUpdate = this.trail.instanceColor.needsUpdate = true;
    // lamps
    const L = this.lampState(); LAMPS.forEach((l, i) => { this.flash[i] = Math.max(0, this.flash[i] - dt * 2.4); const f = this.flash[i], goal = Math.max(L[l.id] || 0, f > 0 ? (Math.sin(f * 40) > 0 ? f : 0) : 0); const v = this.lampV[i] += (goal - this.lampV[i]) * ease(26); this.c.copy(this.lampC[i]).multiplyScalar(.07 + v * .93); this.lc.setColorAt(i, this.c); this.la.setColorAt(i, this.c); this.c.copy(this.lampC[i]).multiplyScalar(v * v * (.42 + .3 * d)); this.lg.setColorAt(i, this.c); }); this.lc.instanceColor.needsUpdate = this.la.instanceColor.needsUpdate = this.lg.instanceColor.needsUpdate = true;
    this.syncBeads(dt, L);
    // particles
    for (let k = 0; k < this.pN; k++) { const j = k * 3; if (this.pl[k] <= 0) { this.pp[j + 1] = -999; continue; } this.pl[k] -= dt * 1.7; this.pv[j + 1] -= 420 * dt; for (let a = 0; a < 3; a++) { this.pp[j + a] += this.pv[j + a] * dt; this.pc[j + a] = this.pb[j + a] * Math.max(0, this.pl[k]); } if (this.pp[j + 1] < 2) { this.pp[j + 1] = 2; this.pv[j + 1] *= -.4; } } this.pts.geometry.attributes.position.needsUpdate = this.pts.geometry.attributes.color.needsUpdate = true;
    this.hitI = (this.hitI || 0) * Math.exp(-dt * 9); this.hitL.intensity = this.hitI;
    if (this.camP) { this.shake *= Math.exp(-dt * 9); const s = this.shake; this.cam.position.set(this.camP.x + Math.sin(t * 71) * s, this.camP.y, this.camP.z + Math.cos(t * 83) * s); }
  }
  render(dt) {
    this.sync(dt); this.draw();
    if (dt > 0) { this.fr.push(dt); if (this.fr.length >= 90) { const a = this.fr.sort((x, y) => x - y)[45]; this.fr.length = 0; if (this.capped) return; if (this.was && a > this.was.a * .92) { this.quality = this.was.q; this.capped = true; this.r.setPixelRatio(this.quality); this.r.setSize(this.w, this.h, false); this.bloomSize(); return; } // no gain: the device itself caps the rate (low power mode)
      if (a > 1 / 50 && this.quality > 1) { this.was = { a, q: this.was?.q || this.quality }; this.quality = Math.max(1, this.quality - .35); this.r.setPixelRatio(this.quality); this.r.setSize(this.w, this.h, false); this.bloomSize(); } else if (a > 1 / 45 && !this.plain) { if (this.key.castShadow) this.key.castShadow = false; else this.plain = true; } } }
  }
}
const EMBER = new THREE.Color(0xff3a1c);
