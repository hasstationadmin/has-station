/* HAS-Station briefing · cover scene
   A golden-hour LAX gate: a widebody parked nose-in, the passenger boarding bridge (PBB) drives out,
   docks to door L1 and retracts while a spotter watches the wheels. Around it: cargo loading,
   catering, fuelling, tug trains, service-road traffic, crew on foot, neighbouring gates,
   a taxiing jet and a departure on the far runway. 40 s loop, five camera shots. */
import * as THREE from './vendor/three/three.module.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const LOOP = 40;

function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 8; return t;
}
const std = (o) => new THREE.MeshStandardMaterial(o);
function shadowed(o, cast = true, recv = true) { o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; }
function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
function cyl(rt, rb, h, mat, seg = 16) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); }

/* ---------- shared materials ---------- */
const M = {};
function initMaterials() {
  M.paint = std({ color: 0xf3f5f8, roughness: .3, metalness: .12 });
  M.alu = std({ color: 0xb8c0ca, roughness: .32, metalness: .8 });
  M.steel = std({ color: 0x6b737e, roughness: .5, metalness: .6 });
  M.rubber = std({ color: 0x18191d, roughness: .92 });
  M.dark = std({ color: 0x0c1220, roughness: .25, metalness: .5 });
  M.gse = std({ color: 0xf2c014, roughness: .55, metalness: .15 });
  M.gseWhite = std({ color: 0xeef1f4, roughness: .5, metalness: .1 });
  M.navy = std({ color: 0x14295e, roughness: .4, metalness: .2 });
  M.orange = std({ color: 0xff6a14, roughness: .6, emissive: 0x3a1200 });
  M.vestO = std({ color: 0xff6a14, roughness: .7, emissive: 0x2a0d00 });
  M.vestY = std({ color: 0xd8f028, roughness: .7, emissive: 0x1d2400 });
  M.reflect = std({ color: 0xe8eef5, roughness: .2, metalness: .9, emissive: 0x30343a });
  M.pants = std({ color: 0x1f2735, roughness: .85 });
  M.skin = std({ color: 0xb98866, roughness: .7 });
  M.skin2 = std({ color: 0x7a5238, roughness: .7 });
  M.hatW = std({ color: 0xf5f5f2, roughness: .4 });
  M.glow = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  M.glowTex = canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
}
function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  s.scale.set(size, size, 1); return s;
}

/* ---------- sky ---------- */
const SUN = new THREE.Vector3(.62, .2, .76).normalize();
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sunDir: { value: SUN } },
    vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `uniform vec3 sunDir;varying vec3 vDir;
      void main(){vec3 d=normalize(vDir);float h=d.y;
        vec3 top=vec3(.09,.22,.55),mid=vec3(.42,.58,.85),hor=vec3(1.,.66,.40),gnd=vec3(.42,.36,.33);
        float s=max(0.,dot(d,sunDir));
        vec3 horz=mix(hor,vec3(.98,.80,.68),.5-.5*s);
        vec3 c=h>0.?mix(horz,mix(mid,top,smoothstep(.18,.7,h)),smoothstep(0.,.22,h)):mix(horz,gnd,smoothstep(0.,-.06,h));
        c+=vec3(1.,.62,.30)*pow(s,6.)*.55+vec3(1.,.85,.6)*pow(s,60.)*.8+vec3(1.,.95,.85)*pow(s,900.)*12.;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), mat); m.renderOrder = -10; m.frustumCulled = false; return m;
}
function cloudTex() {
  return canvasTex(512, 256, (g, w, h) => {
    for (let i = 0; i < 70; i++) {
      const x = w * (.1 + .8 * Math.random()), y = h * (.35 + .3 * Math.random()), r = 20 + Math.random() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,236,220,.18)'); gr.addColorStop(1, 'rgba(255,236,220,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * 1.8, r * .55, 0, 0, TAU); g.fill();
    }
  });
}

/* ---------- ground ---------- */
function concreteTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#9a9690'; g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 40; i++) { // stains
      const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 90, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(60,56,52,${.05 + Math.random() * .1})`); gr.addColorStop(1, 'rgba(60,56,52,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = 'rgba(50,48,46,.55)'; g.lineWidth = 3; // 4 slabs per tile
    for (let i = 0; i <= 4; i++) { const p = i * w / 4; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }, { repeat: [100, 100] });
}
function paintStrip(parent, a, b, w, mat, y = .025) {
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(L, w), mat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(dz, dx);
  m.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2); m.receiveShadow = true; parent.add(m); return m;
}
function paintCurve(parent, pts, w, mat, dash = 0) {
  const curve = new THREE.CatmullRomCurve3(pts), n = Math.ceil(curve.getLength() / 1.5), P = curve.getSpacedPoints(n);
  for (let i = 0; i < n; i++) { if (dash && Math.floor(i * 1.5 / dash) % 2) continue; paintStrip(parent, P[i], P[i + 1], w, mat); }
}
const V = (x, z) => new THREE.Vector3(x, 0, z);

/* ---------- people ---------- */
function makePerson({ vest = M.vestO, hat = M.hatW, skin = M.skin, wands = false } = {}) {
  const g = new THREE.Group();
  const limb = (r, l, mat) => { const p = new THREE.Group(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 8), mat); m.position.y = -l / 2 - r * .6; p.add(m); return p; };
  const legL = limb(.085, .72, M.pants), legR = limb(.085, .72, M.pants);
  legL.position.set(-.11, .95, 0); legR.position.set(.11, .95, 0);
  const torso = box(.44, .62, .27, vest, 0, 1.28, 0);
  const s1 = box(.45, .045, .28, M.reflect, 0, 1.16, 0), s2 = box(.45, .045, .28, M.reflect, 0, 1.34, 0);
  const armL = limb(.065, .5, vest), armR = limb(.065, .5, vest);
  armL.position.set(-.28, 1.55, 0); armR.position.set(.28, 1.55, 0);
  const head = new THREE.Group(); head.position.y = 1.7;
  const sk = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), skin); sk.position.y = .08; head.add(sk);
  const ht = new THREE.Mesh(new THREE.SphereGeometry(.135, 12, 8, 0, TAU, 0, Math.PI / 2), hat); ht.position.y = .13; head.add(ht);
  const brim = cyl(.17, .17, .015, hat, 14); brim.position.y = .13; head.add(brim);
  // ear defenders
  const ear = box(.3, .07, .07, M.dark, 0, .08, 0); head.add(ear);
  g.add(legL, legR, torso, s1, s2, armL, armR, head);
  if (wands) {
    for (const a of [armL, armR]) {
      const w = cyl(.025, .025, .42, M.glow(0xff7a1a), 8); w.position.y = -.82; a.add(w);
      const sp = glowSprite(0xff8a2a, .35); sp.position.y = -.82; a.add(sp);
    }
  }
  shadowed(g);
  const P = { g, legL, legR, armL, armR, head, torso };
  P.walk = (ph, amp = .55) => {
    legL.rotation.x = Math.sin(ph) * amp; legR.rotation.x = -Math.sin(ph) * amp;
    armL.rotation.x = -Math.sin(ph) * amp * .7; armR.rotation.x = Math.sin(ph) * amp * .7;
    g.children[2].position.y = 1.28 + Math.abs(Math.cos(ph)) * .03;
  };
  P.idle = () => { legL.rotation.x = legR.rotation.x = 0; };
  return P;
}

/* ---------- aircraft ---------- */
const LF = 73.9, R0 = 3.1, YC = 6.2, NOSE = 6.5, TAILS = 52; // Boeing 777-300ER proportions
function fuselageTex(accent) {
  // canvas x = u (around), y = (1 - s/LF) (along, nose at bottom)
  return canvasTex(1024, 4096, (g, W, H) => {
    const X = u => u * W, Y = s => (1 - s / LF) * H, mPerU = TAU * R0;
    g.fillStyle = '#f4f6f9'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#c9ced6'; g.fillRect(0, 0, X(.11), H); g.fillRect(X(.89), 0, X(.11), H); // belly
    g.fillStyle = '#16306e'; g.fillRect(X(.15), Y(62), X(.03), Y(5) - Y(62)); g.fillRect(X(.82), Y(62), X(.03), Y(5) - Y(62));
    g.fillStyle = accent; g.fillRect(X(.186), Y(60), X(.006), Y(7) - Y(60)); g.fillRect(X(.808), Y(60), X(.006), Y(7) - Y(60));
    const doors = [9.8, 21, 37.5, 52, 63.5];
    const rect = (u, s, wu, ws, col, line) => { g.fillStyle = col; g.fillRect(X(u - wu / 2), Y(s + ws / 2), X(wu), Y(s - ws / 2) - Y(s + ws / 2)); if (line) { g.strokeStyle = line; g.lineWidth = 2; g.strokeRect(X(u - wu / 2), Y(s + ws / 2), X(wu), Y(s - ws / 2) - Y(s + ws / 2)); } };
    for (const uw of [.2783, .7217]) {
      for (let s = 7.2; s < 66.5; s += .53) {
        if (doors.some(d => Math.abs(s - d) < 1.0)) continue;
        g.fillStyle = '#1a2233'; const wx = X(uw), wy = Y(s);
        g.beginPath(); g.roundRect(wx - X(.0105), wy - 6, X(.021), 12, 4); g.fill();
      }
      for (const d of doors) rect(uw + (uw < .5 ? -.038 : .038), d, .0975, 1.07, 'rgba(0,0,0,0)', '#9aa3b0');
    }
    // cockpit windows
    g.fillStyle = '#121a2a';
    for (const [u0, u1] of [[.375, .47], [.53, .625]]) { g.beginPath(); g.moveTo(X(u0), Y(3.0)); g.lineTo(X(u1), Y(3.0)); g.lineTo(X(u1 - .01), Y(4.1)); g.lineTo(X(u0 + .015), Y(4.1)); g.fill(); }
    g.fillStyle = '#dfe3e8'; g.fillRect(0, Y(1.6), W, Y(0) - Y(1.6)); // radome
    // open cargo doors (right side, lower lobe)
    rect(.13, 16.5, .088, 3.0, '#0b0e14'); rect(.13, 54, .088, 2.6, '#0b0e14');
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let s = 2; s < 70; s += 2.4) g.fillRect(0, Y(s), W, 2); // panel lines
    void mPerU;
  });
}
function finTex(accent) {
  return canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, w, 0); gr.addColorStop(0, '#0d1f52'); gr.addColorStop(1, '#1d3f9a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = accent; g.lineWidth = 34; g.beginPath(); g.moveTo(-40, h * .95); g.quadraticCurveTo(w * .45, h * .55, w * 1.1, h * .12); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 10; g.beginPath(); g.moveTo(-40, h * .82); g.quadraticCurveTo(w * .5, h * .45, w * 1.1, h * .02); g.stroke();
  });
}
function fanTex() {
  return canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#0a0c10'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2);
    for (let i = 0; i < 22; i++) { g.rotate(TAU / 22); g.fillStyle = '#3a4250'; g.beginPath(); g.moveTo(10, -3); g.quadraticCurveTo(70, -14, 124, -4); g.lineTo(124, 8); g.quadraticCurveTo(70, 4, 10, 5); g.fill(); }
    g.fillStyle = '#c9ced6'; g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fill();
  });
}
const AC = {};
function initAircraftParts() {
  const accent = '#18c2a4';
  // fuselage lathe
  const N = 128, pts = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N * LF; let r;
    if (s < NOSE) r = R0 * Math.pow(1 - Math.pow(1 - s / NOSE, 2.2), .5);
    else if (s < TAILS) r = R0;
    else r = lerp(R0, .38, Math.pow((s - TAILS) / (LF - TAILS), 1.3));
    pts.push(new THREE.Vector2(Math.max(r, .03), s));
  }
  const geo = new THREE.LatheGeometry(pts, 96); geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const s = pos.getZ(i); let dy = 0;
    if (s < NOSE) dy = -Math.pow(1 - s / NOSE, 2) * .75;
    if (s > TAILS) { const t = (s - TAILS) / (LF - TAILS); dy = Math.pow(t, 1.5) * 2.7; if (t > .55) pos.setX(i, pos.getX(i) * lerp(1, .38, (t - .55) / .45)); } // 777 blade tail cone
    pos.setY(i, pos.getY(i) + dy);
  }
  geo.computeVertexNormals();
  AC.fus = geo; AC.fusMat = std({ map: fuselageTex(accent), roughness: .28, metalness: .15, side: THREE.DoubleSide });
  // wing
  const wingShape = sgn => { const s = new THREE.Shape(); const p = [[0, 0], [27.4, 16.9], [30.0, 21.6], [29.4, 22.4], [10, 15.6], [0, 14.4]]; /* raked wingtip */ s.moveTo(p[0][0] * sgn, p[0][1]); for (const q of p.slice(1)) s.lineTo(q[0] * sgn, q[1]); return s; };
  const ext = { depth: .45, bevelEnabled: true, bevelThickness: .12, bevelSize: .12, bevelSegments: 2 };
  AC.wingR = new THREE.ExtrudeGeometry(wingShape(1), ext); AC.wingR.rotateX(Math.PI / 2);
  AC.wingL = new THREE.ExtrudeGeometry(wingShape(-1), ext); AC.wingL.rotateX(Math.PI / 2);
  const stab = sgn => { const s = new THREE.Shape(); const p = [[0, 0], [10.6, 7.6], [10.6, 9.5], [0, 7.2]]; s.moveTo(0, 0); for (const q of p.slice(1)) s.lineTo(q[0] * sgn, q[1]); return s; };
  AC.stabR = new THREE.ExtrudeGeometry(stab(1), { depth: .3, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 1 }); AC.stabR.rotateX(Math.PI / 2);
  AC.stabL = new THREE.ExtrudeGeometry(stab(-1), { depth: .3, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 1 }); AC.stabL.rotateX(Math.PI / 2);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(7.4, 9.8); fs.lineTo(10.2, 9.8); fs.lineTo(12.6, 0); fs.lineTo(0, 0);
  AC.fin = new THREE.ExtrudeGeometry(fs, { depth: .4, bevelEnabled: true, bevelThickness: .1, bevelSize: .1, bevelSegments: 1 }); AC.fin.rotateY(-Math.PI / 2);
  const ft = finTex(accent); ft.repeat.set(1 / 12.6, 1 / 9.8); AC.finMat = std({ map: ft, roughness: .35, metalness: .2 });
  // nacelle
  const np = []; for (let i = 0; i <= 24; i++) { const t = i / 24; np.push(new THREE.Vector2(t < .15 ? lerp(1.86, 2.02, Math.sin(t / .15 * Math.PI / 2)) : lerp(2.02, 1.2, Math.pow((t - .15) / .85, 1.7)), t * 7.3)); }
  AC.nac = new THREE.LatheGeometry(np, 40); AC.nac.rotateX(Math.PI / 2);
  AC.fanMat = new THREE.MeshStandardMaterial({ map: fanTex(), roughness: .5, metalness: .6 });
  AC.wheel = new THREE.CylinderGeometry(.62, .62, .45, 20); AC.wheel.rotateZ(Math.PI / 2);
}
function makeAircraft({ beacon = false, shadows = true } = {}) {
  const g = new THREE.Group(), parts = {};
  const fus = new THREE.Mesh(AC.fus, AC.fusMat); fus.position.y = YC; g.add(fus);
  const wr = new THREE.Mesh(AC.wingR, M.paint); wr.position.set(2.4, 4.1, 27); wr.rotation.z = .1; g.add(wr);
  const wl = new THREE.Mesh(AC.wingL, M.paint); wl.position.set(-2.4, 4.1, 27); wl.rotation.z = -.1; g.add(wl);
  const sr = new THREE.Mesh(AC.stabR, M.paint); sr.position.set(.5, 8.7, 63); sr.rotation.z = .12; g.add(sr);
  const sl = new THREE.Mesh(AC.stabL, M.paint); sl.position.set(-.5, 8.7, 63); sl.rotation.z = -.12; g.add(sl);
  const fin = new THREE.Mesh(AC.fin, AC.finMat); fin.position.set(.2, 8.8, 58.6); g.add(fin);
  parts.fans = [];
  for (const sx of [-1, 1]) {
    const x = sx * 9.7, z = 26.2, y = 2.85;
    const n = new THREE.Mesh(AC.nac, M.paint); n.position.set(x, y, z); g.add(n);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(1.72, 40), AC.fanMat); fan.position.set(x, y, z + .55); fan.rotation.y = Math.PI; g.add(fan); parts.fans.push(fan);
    const sp = new THREE.Mesh(new THREE.ConeGeometry(.42, .9, 20), M.gseWhite); sp.geometry.rotateX(-Math.PI / 2); sp.position.set(x, y, z + .2); g.add(sp);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(1.88, .12, 10, 48), M.alu); lip.position.set(x, y, z); g.add(lip);
    const ex = cyl(.75, .4, 1.4, M.steel, 20); ex.rotation.x = Math.PI / 2; ex.position.set(x, y, z + 7.9); g.add(ex);
    const py = box(.55, 1.0, 6.5, M.paint, x, 4.75, z + 3.8); g.add(py);
  }
  // gear
  const strut = (x, z, top, wheels) => {
    const st = cyl(.16, .16, top - .6, M.alu, 10); st.position.set(x, (top + .6) / 2, z); g.add(st);
    for (const [wx, wz] of wheels) { const w = new THREE.Mesh(AC.wheel, M.rubber); w.position.set(x + wx, .62, z + wz); g.add(w); }
  };
  strut(0, 5, 3.6, [[-.3, 0], [.3, 0]]);
  for (const sx of [-1, 1]) strut(sx * 5.5, 36.2, 4.2, [[-.38, -1.47], [.38, -1.47], [-.38, 0], [.38, 0], [-.38, 1.47], [.38, 1.47]]);
  // lights
  parts.beacons = [];
  if (beacon) for (const y of [YC + R0 + .05, YC - R0 - .05]) { const b = glowSprite(0xff2020, 2.2); b.position.set(0, y, 33); g.add(b); parts.beacons.push(b); }
  const navR = glowSprite(0x30ff60, 1.2); navR.position.set(32.3, 7.2, 49.3); g.add(navR);
  const navL = glowSprite(0xff2a2a, 1.2); navL.position.set(-32.3, 7.2, 49.3); g.add(navL);
  if (shadows) shadowed(g); else g.traverse(m => { if (m.isMesh) m.receiveShadow = true; });
  g.userData = parts; return g;
}

/* ---------- passenger boarding bridge ---------- */
function tunnelTex() {
  return canvasTex(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e9ecef'); gr.addColorStop(1, '#c7ccd2'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.08)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h);
    for (let i = 0; i < 6; i++) { // glazing
      const x = i * w / 6 + 10, ww = w / 6 - 20, gl = g.createLinearGradient(0, h * .28, 0, h * .62);
      gl.addColorStop(0, '#2b4466'); gl.addColorStop(.45, '#5c7ea6'); gl.addColorStop(1, '#16253a');
      g.fillStyle = gl; g.fillRect(x, h * .28, ww, h * .34);
      g.fillStyle = 'rgba(255,214,160,.35)'; g.fillRect(x + ww * .1, h * .52, ww * .8, h * .06);
    }
    g.fillStyle = '#8f969e'; g.fillRect(0, h * .9, w, h * .1);
  });
}
const BR = {};
function initBridgeParts() {
  const t = tunnelTex(); BR.tunnelMat = std({ map: t, roughness: .45, metalness: .35 });
  BR.cabMat = std({ map: t, roughness: .45, metalness: .35, color: 0xf2f4f7 });
  BR.bellows = std({ color: 0x202226, roughness: .95 });
  BR.amber = M.glow(0xffa020);
}
function makeBridge(px, pz, floorY) {
  const root = new THREE.Group(), R = {};
  // fixed link to terminal + rotunda
  root.add(box(3.0, 3.1, pz - 0.2, BR.tunnelMat, px, floorY + 1.55, pz / 2));
  const rot = cyl(2.3, 2.3, 3.5, M.gseWhite, 28); rot.position.set(px, floorY + 1.7, pz); root.add(rot);
  const rotTop = cyl(2.45, 2.45, .25, M.steel, 28); rotTop.position.set(px, floorY + 3.55, pz); root.add(rotTop);
  const col = cyl(.45, .55, floorY, M.steel, 12); col.position.set(px, floorY / 2, pz); root.add(col);
  const yaw = new THREE.Group(); yaw.position.set(px, floorY, pz); root.add(yaw);
  const pitch = new THREE.Group(); yaw.add(pitch);
  R.secs = [[3.2, 3.2], [3.0, 3.05], [2.8, 2.9]].map(([w, h]) => { const m = box(9, h, w, BR.tunnelMat); m.position.y = h / 2; pitch.add(m); return m; });
  // elevating column + wheel bogie (kept vertical, lives in yaw group)
  const colG = new THREE.Group(); yaw.add(colG);
  const legs = [-1, 1].map(s => { const l = box(.35, 1, .35, M.steel); l.position.z = s * 1.15; colG.add(l); return l; });
  const beam = box(.5, .5, 3.2, M.steel); colG.add(beam);
  const bogie = new THREE.Group(); colG.add(bogie);
  bogie.add(box(1.2, .45, 2.9, M.gse, 0, .95, 0));
  const wheels = [-1, 1].map(s => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, .5, 20), M.rubber); w.rotation.x = Math.PI / 2; w.position.set(0, .62, s * 1.05); bogie.add(w); return w; });
  // cab
  const cab = new THREE.Group(); root.add(cab);
  cab.add(box(3.4, 3.0, 3.9, BR.cabMat, 0, 1.5, 0));
  cab.add(box(3.5, .25, 4.0, M.steel, 0, 3.1, 0));
  const bel = box(1, 2.7, 3.2, BR.bellows, 1.7, 1.45, 0); cab.add(bel);
  const bm = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), BR.amber); bm.position.set(-.8, 3.35, 1.4); cab.add(bm);
  const bs = glowSprite(0xffa020, 2.4); bs.position.copy(bm.position); cab.add(bs);
  const cabLight = glowSprite(0xfff1d0, 1.4); cabLight.position.set(1.72, 2.9, 0); cab.add(cabLight);
  shadowed(root);
  Object.assign(R, { root, yaw, pitch, colG, legs, beam, bogie, wheels, cab, bel, beacon: [bm, bs], px, pz, floorY, roll: 0, last: null });
  R.set = (cx, cz, cy, cabYaw, canopy, moving, dt) => {
    const dx = cx - px, dz = cz - pz, L = Math.hypot(dx, dz), th = Math.atan2(dz, dx), dy = cy - floorY, Ls = Math.hypot(L, dy);
    yaw.rotation.y = -th; pitch.rotation.z = Math.atan2(dy, L);
    R.secs[0].position.x = 4.5; R.secs[2].position.x = Ls - 4.5; R.secs[1].position.x = Ls / 2;
    const cd = L - 6, top = cd / L * dy; // column under section C
    colG.position.set(cd, 0, 0);
    for (const l of legs) { l.scale.y = floorY + top - 1.2; l.position.y = (-floorY + 1.2 + top) / 2 - .0; l.position.y = -floorY + 1.2 + (floorY + top - 1.2) / 2; }
    beam.position.y = top - .25;
    bogie.position.y = -floorY;
    const wp = new THREE.Vector3(cd, 0, 0).applyEuler(yaw.rotation).add(yaw.position);
    if (R.last) { const mv = wp.clone().sub(R.last), d = mv.length(); if (d > 1e-4) { const steer = Math.atan2(-mv.z, mv.x) - yaw.rotation.y; bogie.rotation.y = steer + Math.PI / 2 * 0; R.roll += d / .62; } }
    R.last = wp; for (const w of wheels) w.rotation.y = R.roll;
    cab.position.set(cx, cy, cz); cab.rotation.y = cabYaw;
    bel.scale.x = .08 + canopy; bel.position.x = 1.7 + (.08 + canopy) / 2;
    const on = moving && (performance.now() % 700 < 350);
    bm.visible = bs.visible = moving ? on : false;
    R.wheelWorld = wp; R.L = L;
  };
  return R;
}

/* ---------- ground support equipment & vehicles ---------- */
const WG = new THREE.CylinderGeometry(.42, .42, .3, 14); WG.rotateZ(Math.PI / 2);
function wheelsFor(g, len, wid, r = .42) {
  const out = [];
  for (const x of [-wid / 2, wid / 2]) for (const z of [-len * .34, len * .34]) { const w = new THREE.Mesh(WG, M.rubber); w.scale.setScalar(r / .42); w.position.set(x, r, z); g.add(w); out.push(w); }
  return out;
}
function lightsFor(g, len, wid, h) {
  for (const x of [-wid * .32, wid * .32]) { const hl = glowSprite(0xfff4dc, .8); hl.position.set(x, h, len / 2 + .05); g.add(hl); const tl = glowSprite(0xff2a1a, .55); tl.position.set(x, h, -len / 2 - .05); g.add(tl); }
}
function makeTug() {
  const g = new THREE.Group();
  g.add(box(1.5, .9, 2.6, M.gse, 0, .85, 0)); g.add(box(1.4, .8, 1.1, M.dark, 0, 1.7, -.5));
  for (const x of [-.65, .65]) g.add(box(.06, 1.0, .06, M.steel, x, 1.85, .1));
  g.add(box(1.5, .06, 1.3, M.gse, 0, 2.35, -.4));
  const amb = glowSprite(0xffa020, 1.4); amb.position.set(0, 2.5, -.4); g.add(amb); g.userData.beacon = amb;
  g.userData.wheels = wheelsFor(g, 2.6, 1.5, .38); lightsFor(g, 2.6, 1.5, .9); return shadowed(g);
}
const cartColors = [0x2d4f8f, 0x3f6f6a, 0x6b7380, 0x2d4f8f];
function makeCart(i) {
  const g = new THREE.Group(), c = std({ color: cartColors[i % 4], roughness: .8 });
  g.add(box(1.5, .25, 2.6, M.steel, 0, .55, 0)); g.add(box(1.45, 1.25, 2.5, c, 0, 1.32, 0)); g.add(box(1.55, .08, 2.65, M.gseWhite, 0, 1.98, 0));
  g.add(box(.08, .08, .9, M.steel, 0, .5, 1.7));
  g.userData.wheels = wheelsFor(g, 2.6, 1.5, .3); return shadowed(g);
}
function makeVan(color = 0xf0f2f5) {
  const g = new THREE.Group(), c = std({ color, roughness: .4, metalness: .2 });
  g.add(box(2.0, 1.6, 5.2, c, 0, 1.25, 0)); g.add(box(1.95, .55, 1.3, M.dark, 0, 1.55, 2.05));
  g.add(box(2.02, .12, 5.0, std({ color: 0xff7a1a }), 0, .9, 0));
  const amb = glowSprite(0xffa020, 1.2); amb.position.set(0, 2.15, 1.5); g.add(amb); g.userData.beacon = amb;
  g.userData.wheels = wheelsFor(g, 5.2, 2.0, .38); lightsFor(g, 5.2, 2.0, .9); return shadowed(g);
}
function makeBus() {
  const g = new THREE.Group(), c = std({ color: 0xeef1f4, roughness: .4, metalness: .2 });
  g.add(box(2.6, 2.6, 11, c, 0, 1.75, 0)); g.add(box(2.62, .9, 10, M.dark, 0, 2.25, -.2)); g.add(box(2.64, .25, 11, M.navy, 0, .75, 0));
  g.userData.wheels = wheelsFor(g, 11, 2.6, .5); lightsFor(g, 11, 2.6, 1.0); return shadowed(g);
}
function makeKLoader() {
  const g = new THREE.Group(), R = {};
  g.add(box(9.2, .7, 3.6, M.gseWhite, 0, .75, 0)); wheelsFor(g, 7, 3.4, .45).forEach(w => { w.rotation.y = Math.PI / 2; });
  g.add(box(1.6, 1.4, 1.2, M.dark, -3.6, 1.8, -1.4));
  R.front = new THREE.Group(); g.add(R.front); R.front.position.set(-2.6, 0, 0);
  R.front.add(box(4.0, .3, 3.4, M.gse, 0, 0, 0));
  R.rear = new THREE.Group(); g.add(R.rear); R.rear.position.set(2.2, 1.25, 0); R.rear.add(box(4.4, .3, 3.4, M.gse, 0, 0, 0));
  R.scissor = [-1, 1].map(s => { const b = box(3.6, .14, .14, M.steel); b.position.z = s * 1.5; g.add(b); return b; });
  R.uld = new THREE.Group(); g.add(R.uld);
  const uldMat = std({ color: 0xa9b1bc, roughness: .35, metalness: .7 });
  R.uld.add(box(1.55, 1.6, 1.5, uldMat, 0, .8, 0));
  R.uld.add(box(1.56, .05, 1.51, M.dark, 0, .02, 0));
  R.g = shadowed(g); return R;
}
function makeBeltLoader() {
  const g = new THREE.Group(), R = {};
  g.add(box(2.0, .6, 7.2, M.gseWhite, 0, .7, 0)); wheelsFor(g, 6, 2, .4);
  g.add(box(.9, 1.0, 1.4, M.dark, .5, 1.4, 2.4));
  const ang = Math.atan2(2.75, 7.4);
  const belt = new THREE.Group(); belt.position.set(0, 2.05, 0); belt.rotation.x = ang; g.add(belt);
  R.beltTex = canvasTex(64, 512, (c, w, h) => { c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, w, h); c.fillStyle = '#34363b'; for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 6); }, { repeat: [1, 4] });
  belt.add(box(.95, .12, 7.9, std({ map: R.beltTex, roughness: .9 })));
  for (const x of [-.55, .55]) belt.add(box(.1, .3, 7.9, M.gse, x, .12, 0));
  R.bags = []; const bagCols = [0x1d2a44, 0x8a2b2b, 0x2f5f3d, 0x34343a, 0x6a4a2a, 0x1f4b7a];
  for (let i = 0; i < 7; i++) { const b = box(.5, .3, .7, std({ color: bagCols[i % 6], roughness: .7 })); belt.add(b); R.bags.push(b); }
  R.belt = belt; R.g = shadowed(g); return R;
}
function makeCatering() {
  const g = new THREE.Group(), R = {};
  g.add(box(2.4, 1.0, 8.5, M.gseWhite, 0, .9, 0)); wheelsFor(g, 7.5, 2.3, .48);
  g.add(box(2.4, 2.0, 1.9, M.gseWhite, 0, 2.2, 3.2)); g.add(box(2.42, .8, 1.0, M.dark, 0, 2.6, 4.0));
  R.box = new THREE.Group(); g.add(R.box);
  R.box.add(box(2.5, 2.6, 5.8, std({ color: 0xf6f7f9, roughness: .4 }), 0, 1.3, -1.2));
  R.box.add(box(2.52, .35, 5.8, M.navy, 0, .4, -1.2));
  R.box.add(box(2.6, .15, 1.4, M.gse, 0, .05, -4.6));
  R.sc = [-1, 1].map(s => { const b = box(.12, .12, 5.6, M.steel); b.position.set(s * 1.0, 0, -1.2); g.add(b); return b; });
  R.g = shadowed(g); return R;
}
function makeFuel() {
  const g = new THREE.Group();
  g.add(box(2.3, 1.0, 6.8, M.gseWhite, 0, .9, 0)); wheelsFor(g, 6, 2.3, .45);
  g.add(box(2.3, 1.8, 1.8, M.gseWhite, 0, 2.2, 2.4)); g.add(box(2.32, .7, .9, M.dark, 0, 2.6, 3.1));
  g.add(box(2.2, .2, 3.2, M.gse, 0, 3.1, -1.2)); g.add(box(.08, 1.0, 3.2, M.gse, 1.05, 3.6, -1.2));
  g.add(box(2.34, .3, 6.8, std({ color: 0xc2272d }), 0, 1.1, 0));
  return shadowed(g);
}
function makeCone() {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.ConeGeometry(.18, .7, 12), M.orange); c.position.y = .35; g.add(c);
  const b = cyl(.11, .13, .1, M.reflect, 12); b.position.y = .42; g.add(b);
  g.add(box(.4, .04, .4, M.orange, 0, .02, 0)); return shadowed(g);
}

/* ---------- terminal & surroundings ---------- */
function facadeTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9fb7cf'); gr.addColorStop(.5, '#5f7894'); gr.addColorStop(1, '#3d4f66'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8dde3'; for (let x = 0; x <= w; x += 64) g.fillRect(x - 3, 0, 6, h); for (let y = 0; y <= h; y += 128) g.fillRect(0, y - 4, w, 8);
  }, { repeat: [60, 1] });
}
function interiorTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = h * (.55 + Math.random() * .35), r = 20 + Math.random() * 50; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,214,170,.45)'); gr.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = 'rgba(255,230,190,.7)'; for (let y = 40; y < h; y += 128) g.fillRect(0, y, w, 5);
  }, { repeat: [60, 1] });
}
function skylineTex() {
  return canvasTex(4096, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,110,140,.55)'; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, h * .45 + Math.sin(x * .002) * 30 + Math.sin(x * .011) * 12); g.lineTo(w, h); g.fill();
    g.fillStyle = 'rgba(70,64,86,.75)';
    for (let x = 0; x < w; x += 6 + Math.random() * 30) { const bh = 10 + Math.random() * (Math.random() < .08 ? 110 : 40); g.fillRect(x, h - bh - 20, 6 + Math.random() * 22, bh + 20); }
    g.fillStyle = 'rgba(40,40,52,.9)'; // palms
    for (let x = 30; x < w; x += 40 + Math.random() * 90) {
      const ph = 70 + Math.random() * 50, bx = x + Math.random() * 10; g.fillRect(bx, h - ph, 2, ph);
      for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; g.beginPath(); g.moveTo(bx + 1, h - ph); g.quadraticCurveTo(bx + Math.cos(a) * 12, h - ph - 6 + Math.sin(a) * 4, bx + Math.cos(a) * 18, h - ph + 6 + Math.abs(Math.sin(a)) * 4); g.lineWidth = 2.5; g.strokeStyle = g.fillStyle; g.stroke(); }
    }
  }, { srgb: true });
}

/* ---------- main ---------- */
export function startApron(canvas, opts = {}) {
  const hud = opts.hud, lblSpot = opts.spotter, lblPbb = opts.pbb;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(1920, 1080, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvas.style.width = '100%'; canvas.style.height = '100%';

  initMaterials(); initAircraftParts(); initBridgeParts();
  const scene = new THREE.Scene();
  const sky = makeSky(); scene.add(sky);
  scene.fog = new THREE.Fog(0xe8c2a4, 260, 2600);
  // environment reflections from the sky
  const pm = new THREE.PMREMGenerator(renderer); const envScene = new THREE.Scene(); envScene.add(makeSky());
  scene.environment = pm.fromScene(envScene, .02).texture; scene.environmentIntensity = .75;

  const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x8a7460, .9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd2a0, 3.4);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 500 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
  sun.target.position.set(-5, 0, 35); sun.position.copy(sun.target.position).addScaledVector(SUN, 220);
  scene.add(sun, sun.target);

  // clouds
  const ct = cloudTex();
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: .9 }));
    const a = (-.4 + Math.random() * 1.6), r = 2200 + Math.random() * 600;
    s.position.set(Math.sin(a) * r, 180 + Math.random() * 380, Math.cos(a) * r); s.scale.set(900 + Math.random() * 900, 220 + Math.random() * 140, 1); scene.add(s);
  }
  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), std({ map: concreteTex(), roughness: .92, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 400); ground.receiveShadow = true; scene.add(ground);
  const asphalt = std({ color: 0x4a4b4e, roughness: .95 });
  const twy = new THREE.Mesh(new THREE.PlaneGeometry(3000, 46), asphalt); twy.rotation.x = -Math.PI / 2; twy.position.set(0, .01, 150); twy.receiveShadow = true; scene.add(twy);
  const grass = std({ color: 0x8c8a5a, roughness: 1 });
  const gr1 = new THREE.Mesh(new THREE.PlaneGeometry(3000, 300), grass); gr1.rotation.x = -Math.PI / 2; gr1.position.set(0, .012, 340); scene.add(gr1);
  const rwy = new THREE.Mesh(new THREE.PlaneGeometry(3400, 60), std({ color: 0x3c3d40, roughness: .95 })); rwy.rotation.x = -Math.PI / 2; rwy.position.set(0, .015, 520); scene.add(rwy);
  const gr2 = new THREE.Mesh(new THREE.PlaneGeometry(3000, 900), grass); gr2.rotation.x = -Math.PI / 2; gr2.position.set(0, .01, 1000); scene.add(gr2);
  // skyline ring
  const sk = new THREE.Mesh(new THREE.CylinderGeometry(2300, 2300, 260, 96, 1, true, -1.3, 2.6), new THREE.MeshBasicMaterial({ map: skylineTex(), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sk.position.y = 95; sk.rotation.y = Math.PI; scene.add(sk); // city & hills inland (east); ocean to the west

  // markings
  const yel = std({ color: 0xf0c020, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 });
  const wht = std({ color: 0xf2f2ee, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 });
  const red = std({ color: 0xc8282a, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 });
  const marks = new THREE.Group(); scene.add(marks);
  for (const gx of [-75, 0, 75]) {
    paintCurve(marks, [V(gx, 12), V(gx, 60), V(gx, 105), V(gx + 14, 128), V(gx + 40, 140)], .3, yel);
    paintStrip(marks, V(gx - 2.5, 19), V(gx + 2.5, 19), .45, yel);
    // equipment restraint area
    paintStrip(marks, V(gx - 35, 12), V(gx + 35, 12), .3, red); paintStrip(marks, V(gx - 35, 12), V(gx - 35, 92), .3, red); paintStrip(marks, V(gx + 35, 12), V(gx + 35, 92), .3, red);
    // PBB wheel box
    paintStrip(marks, V(gx - 18, 13), V(gx - 4, 28), .25, wht);
  }
  // LAX gates have no service road along the terminal face: no lane lines or crosswalk there
  for (let x = -1500; x < 1500; x += 60) paintStrip(marks, V(x, 520), V(x + 30, 520), .9, wht, .02);
  paintStrip(marks, V(-1500, 150), V(1500, 150), .3, yel);

  // terminal
  const term = new THREE.Group(); scene.add(term);
  // Tom Bradley International Terminal (west gates): ramp-level service base, outward-leaning glass gate lounges,
  // and the signature roof: a row of wave-like metal vaults, each arching across and lifting to a crest over the airside edge.
  const glass = std({ color: 0x9fb2c6, map: facadeTex(), roughness: .08, metalness: .85, emissive: 0xffc890, emissiveMap: interiorTex(), emissiveIntensity: .22 });
  const panel = std({ color: 0xc9ccd1, roughness: .55, metalness: .35 }), doorM = std({ color: 0x6c737d, roughness: .6, metalness: .4 });
  term.add(box(800, 20, 46, std({ color: 0xd9d4cc, roughness: .8 }), 0, 10, -24));           // concourse body
  term.add(box(800, 4.6, 1.2, panel, 0, 2.3, -.4));                                            // ramp (apron) level
  for (let x = -385; x < 400; x += 22) term.add(box(4.2, 3.4, .2, doorM, x, 1.7, .3));          // service roll-up doors
  term.add(box(800, .7, 1.8, panel, 0, 4.75, .1));                                             // departure-level slab edge
  const lean = new THREE.Group(); lean.position.set(0, 5.1, -.4); lean.rotation.x = .1; term.add(lean); // glazing leans out toward the apron
  lean.add(box(800, 11.5, .5, glass, 0, 5.75, 0));
  for (let x = -396; x <= 396; x += 9) lean.add(box(.35, 11.5, .7, M.steel, x, 5.75, .2));     // mullions
  lean.add(box(800, .3, .7, M.steel, 0, 5.2, .2));                                             // transom
  const roofM = std({ color: 0xeef0f2, roughness: .35, metalness: .45, side: THREE.DoubleSide });
  const undersideM = std({ color: 0xdfe3e8, roughness: .7, metalness: .1, side: THREE.BackSide });
  for (let x0 = -374; x0 <= 374; x0 += 44) {
    const g = new THREE.PlaneGeometry(44, 60, 36, 30); g.rotateX(-Math.PI / 2);
    const rp = g.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const u = rp.getX(i) / 22, v = (rp.getZ(i) + 30) / 60, arch = 1 - u * u;              // u across the vault, v landside -> airside
      rp.setY(i, 2.6 * arch + 3.0 * Math.pow(v, 2.2) - .4 * Math.pow(1 - v, 2));
      rp.setZ(i, -40 + v * (47 + 3.5 * arch));                                                  // overhang swells at each vault's centre
    }
    g.computeVertexNormals();
    const vault = new THREE.Mesh(g, roofM); vault.position.set(x0, 16.8, 0); term.add(vault);
    const under = new THREE.Mesh(g, undersideM); under.position.set(x0, 16.75, 0); term.add(under);
    // slender raking columns carry the overhang between the gates
    for (const dx of [-8, 8]) { const c = cyl(.28, .38, 13.6, M.steel, 8); c.position.set(x0 + dx, 11.2, 4.2); c.rotation.x = .2; term.add(c); }
  }
  const signT = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#10204a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '700 70px Inter,Segoe UI,sans-serif'; g.textBaseline = 'middle'; g.fillText('GATE 152', 22, h / 2); g.fillStyle = '#18c2a4'; g.fillRect(w - 60, 26, 24, 76); });
  term.add(box(8, 2, .2, std({ map: signT, roughness: .5, emissive: 0x223366, emissiveIntensity: .3 }), -6, 14.6, 1.9));
  shadowed(term, true, true);
  // LAX landmarks: Theme Building, control tower, the Pacific under the sunset
  const white = std({ color: 0xf4f3ef, roughness: .45, metalness: .1 });
  const theme = new THREE.Group(); theme.position.set(165, 0, 270); theme.scale.setScalar(1.25); scene.add(theme);
  for (const a of [0, Math.PI / 2]) {
    const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40 * 2 - 1; pts.push(new THREE.Vector3(u * 41, 41 * (1 - u * u), 0)); }
    const arch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 1.6, 10), white); arch.rotation.y = a + Math.PI / 4; theme.add(arch);
  }
  const saucer = cyl(19, 13, 5.5, white, 48); saucer.position.y = 21; theme.add(saucer);
  const sGl = cyl(18.6, 18.6, 1.6, std({ color: 0x223044, roughness: .1, metalness: .8 }), 48); sGl.position.y = 22.6; theme.add(sGl);
  const core = cyl(4, 5, 21, white, 24); core.position.y = 10.5; theme.add(core);
  shadowed(theme);
  const tower = new THREE.Group(); tower.position.set(95, 0, -120); scene.add(tower);
  const shaft = cyl(4.5, 7, 68, std({ color: 0xd8d6d0, roughness: .6 }), 24); shaft.position.y = 34; tower.add(shaft);
  const flare = cyl(13, 5, 9, std({ color: 0xe9e7e2, roughness: .5 }), 24); flare.position.y = 70; tower.add(flare);
  const tcab = cyl(10.5, 9, 6, std({ color: 0x1c2a3c, roughness: .08, metalness: .85 }), 24); tcab.position.y = 77.5; tower.add(tcab);
  const tcap = cyl(12, 11, 2.5, white, 24); tcap.position.y = 81.5; tower.add(tcap);
  const mast = cyl(.4, .4, 10, M.steel, 8); mast.position.y = 88; tower.add(mast);
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(12000, 5000), std({ color: 0x1d3550, roughness: .12, metalness: .9, fog: false }));
  ocean.rotation.x = -Math.PI / 2; ocean.position.set(0, .05, 3950); scene.add(ocean);
  // apron flood masts
  for (const [x, z] of [[-40, 96], [40, 96], [115, 96], [-115, 96]]) {
    const m = cyl(.35, .55, 32, M.steel, 10); m.position.set(x, 16, z); scene.add(m);
    const h = box(4.5, 1.6, 1, M.steel, x, 32, z); scene.add(h); shadowed(m); shadowed(h);
  }

  // aircraft
  const ac = makeAircraft(); ac.position.z = 14; scene.add(ac);
  // L1 door (moves) + dark opening
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(1.07, 1.9), new THREE.MeshBasicMaterial({ color: 0x0a0d14, polygonOffset: true, polygonOffsetFactor: -4 }));
  opening.rotation.y = -Math.PI / 2; opening.position.set(-3.105, 6.0, 23.8); scene.add(opening);
  const door = box(.07, 1.9, 1.07, M.paint, -3.14, 6.0, 23.8); scene.add(door); door.castShadow = true;
  const neighbours = [];
  for (const gx of [-75, 75]) {
    const n = makeAircraft({ shadows: false }); n.position.set(gx, 0, 14); scene.add(n); neighbours.push(n);
    const b = makeBridge(gx - 14, 9, 4.6); scene.add(b.root); b.set(gx - 5.35, 23.8, 5.05, 0, .45, false, 0);
    const t = makeTug(); t.position.set(gx + 1, 0, 9.5); scene.add(t);
    const bl = makeBeltLoader(); bl.g.position.set(gx + 6.1, 0, 68); bl.g.rotation.y = Math.PI / 2; scene.add(bl.g);
  }
  // main bridge
  const PB = makeBridge(-14, 9, 4.6); scene.add(PB.root);
  // GSE around main aircraft
  const push = new THREE.Group(); push.add(box(3.2, 1.2, 6.2, M.gseWhite, 0, .9, 0)); push.add(box(3.22, .3, 6.2, M.navy, 0, .5, 0)); push.add(box(1.6, 1.1, 1.4, M.dark, -.6, 2.0, -1.8)); wheelsFor(push, 6, 3.1, .6);
  push.position.set(0, 0, 11.3); scene.add(shadowed(push));
  const gpu = makeTug(); gpu.position.set(4.5, 0, 17); gpu.rotation.y = .4; scene.add(gpu);
  for (const [x, z] of [[-33.4, 63], [33.4, 63], [-9.7, 37.6], [9.7, 37.6], [0, 89.5], [-1.2, 18.6], [1.2, 18.6]]) { const c = makeCone(); c.position.set(x, 0, z); scene.add(c); }
  const KL = makeKLoader(); KL.g.position.set(7.7, 0, 30.5); scene.add(KL.g);
  const BL = makeBeltLoader(); BL.g.position.set(6.1, 0, 68); BL.g.rotation.y = Math.PI / 2; scene.add(BL.g);
  const CT = makeCatering(); CT.g.position.set(7.6, 0, 35); CT.g.rotation.y = Math.PI / 2; scene.add(CT.g);
  const FU = makeFuel(); FU.position.set(16.5, 0, 53); FU.rotation.y = .15; scene.add(FU);
  const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(16.2, 3.2, 52), new THREE.Vector3(15.5, 1.0, 52.5), new THREE.Vector3(14.5, .2, 53.5), new THREE.Vector3(13.8, .3, 55)]), 20, .09, 6), M.rubber); scene.add(hose);
  const parkedCarts = []; for (let i = 0; i < 3; i++) { const c = makeCart(i); c.position.set(13.5, 0, 64 + i * 3.2); c.rotation.y = 0; scene.add(c); parkedCarts.push(c); }
  // a ULD dolly line near the K-loader
  for (let i = 0; i < 3; i++) { const d = new THREE.Group(); d.add(box(1.9, .3, 1.9, M.steel, 0, .5, 0)); if (i) d.add(box(1.55, 1.6, 1.5, std({ color: 0xa9b1bc, metalness: .7, roughness: .35 }), 0, 1.45, 0)); wheelsFor(d, 1.6, 1.7, .22); d.position.set(15 + i * 2.3, 0, 30.5); scene.add(shadowed(d)); }

  // spotter
  const SP = makePerson({ vest: M.vestO, wands: true }); SP.g.position.set(-16.5, 0, 25.5); scene.add(SP.g);
  // crew walkers
  const walkers = [];
  const addWalker = (pts, speed, vest, skin, off = 0) => {
    const P = makePerson({ vest, skin }); scene.add(P.g);
    const curve = new THREE.CatmullRomCurve3(pts, true); walkers.push({ P, curve, len: curve.getLength(), speed, off }); return P;
  };
  addWalker([V(-46, 13), V(-27, 13.5), V(-26, 18), V(-45, 18)], 1.35, M.vestY, M.skin);
  addWalker([V(-45, 14.2), V(-26, 14.7), V(-25, 19), V(-44, 19.2)], 1.35, M.vestY, M.skin2, 2);
  addWalker([V(13, 34), V(13.2, 46), V(13, 58), V(13.6, 46)], 1.5, M.vestO, M.skin2);
  addWalker([V(-36, .6), V(-36, 11), V(-35, 11), V(-35, .6)], 1.2, M.vestY, M.skin);
  addWalker([V(-2.5, 15), V(2.5, 15), V(3, 20), V(-3, 20)], .9, M.vestO, M.skin, 1);
  addWalker([V(4, 74), V(-4, 74), V(-4, 84), V(4, 84)], 1.1, M.vestY, M.skin2);
  // bag handler at belt loader
  const BH = makePerson({ vest: M.vestY, skin: M.skin2 }); BH.g.position.set(12.4, 0, 68.4); BH.g.rotation.y = -Math.PI / 2; scene.add(BH.g);

  // tug train loop
  const trainCurve = new THREE.CatmullRomCurve3([V(-160, 98), V(8, 98), V(22, 90), V(25, 72), V(23, 56), V(30, 46), V(40, 56), V(39, 80), V(30, 94), V(8, 102), V(-160, 102), V(-175, 100)], true); // tail-side apron road, not along the terminal
  const trainLen = trainCurve.getLength();
  const train = [makeTug(), makeCart(0), makeCart(1), makeCart(2), makeCart(3)]; train.forEach(o => scene.add(o));
  const train2 = [makeTug(), makeCart(2), makeCart(1)]; train2.forEach(o => scene.add(o));
  // service road traffic
  const traffic = [];
  const mk = [() => makeVan(0xf0f2f5), () => makeVan(0xf2c014), makeBus, () => makeVan(0x2f4f8f), makeTug, () => makeVan(0xeeeeee)];
  // (no through-traffic lane at the terminal face at LAX)
  // taxiing + departing aircraft
  const taxi = makeAircraft({ beacon: true, shadows: false }); taxi.rotation.y = Math.PI / 2; scene.add(taxi);
  const dep = makeAircraft({ beacon: true, shadows: false }); scene.add(dep);

  // camera
  const camera = new THREE.PerspectiveCamera(38, 1920 / 1080, .3, 6000);
  camera.setViewOffset(1920, 1080, -260, 0, 1920, 1080); // keep the action right of the headline
  const shots = [
    { t: 0, d: 6, p0: [-40, 30, -10], p1: [-27, 21, -2], l0: [14, 9, 70], l1: [4, 7, 48], f: 44 },
    { t: 6, d: 6.5, p0: [-31, 1.7, 31.5], p1: [-30, 1.5, 29.5], l0: [-9, 4.6, 20], l1: [-6, 5.2, 24], f: 36 },
    { t: 12.5, d: 6.5, p0: [-4.6, 1.5, 13.2], p1: [-5.4, 1.35, 15.2], l0: [-5.6, 6.4, 23.8], l1: [-5.8, 6.2, 23.8], f: 40 },
    { t: 19, d: 9, p0: [34, 7, 20], p1: [38, 6, 60], l0: [4, 3, 32], l1: [5, 3, 58], f: 42 },
    { t: 28, d: 12, p0: [-38, 5, 50], p1: [-100, 58, 136], l0: [-9, 5, 22], l1: [0, 6, 42], f: 40 },
  ];
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  function camAt(t) {
    const s = shots.find(x => t >= x.t && t < x.t + x.d) || shots[0], k = ease(clamp((t - s.t) / s.d, 0, 1));
    camera.position.set(lerp(s.p0[0], s.p1[0], k), lerp(s.p0[1], s.p1[1], k), lerp(s.p0[2], s.p1[2], k));
    camera.position.x += Math.sin(t * 1.3) * .04; camera.position.y += Math.sin(t * 1.7 + 1) * .03;
    vA.set(lerp(s.l0[0], s.l1[0], k), lerp(s.l0[1], s.l1[1], k), lerp(s.l0[2], s.l1[2], k));
    camera.fov = s.f; camera.updateProjectionMatrix(); camera.lookAt(vA);
    return shots.indexOf(s);
  }

  // bridge choreography
  const PIV = [-14, 9];
  const polar = (cx, cz) => [Math.atan2(cz - PIV[1], cx - PIV[0]), Math.hypot(cx - PIV[0], cz - PIV[1])];
  const STOW = { th: 100 * Math.PI / 180, L: 11, y: 4.3, yaw: .45 };
  const PRE = (() => { const [th, L] = polar(-7.2, 23.8); return { th, L, y: 5.05, yaw: 0 }; })();
  const DOCK = (() => { const [th, L] = polar(-5.35, 23.8); return { th, L, y: 5.05, yaw: 0 }; })();
  const mix = (a, b, k) => ({ th: lerp(a.th, b.th, k), L: lerp(a.L, b.L, k), y: lerp(a.y, b.y, k), yaw: lerp(a.yaw, b.yaw, k) });
  function bridgeAt(t) {
    let p, canopy = 0, doorK = 0, moving = false, phase;
    if (t < 3) { p = STOW; phase = 'STOWED · AWAITING ARRIVAL'; }
    else if (t < 10) { p = mix(STOW, PRE, ease((t - 3) / 7)); moving = true; phase = 'DRIVING TO AIRCRAFT'; }
    else if (t < 13) { p = mix(PRE, DOCK, sstep(10, 13, t)); moving = true; phase = 'FINAL APPROACH · SLOW'; }
    else if (t < 14.5) { p = DOCK; canopy = .45 * sstep(13, 14.5, t); phase = 'CANOPY EXTEND · AUTO-LEVEL'; }
    else if (t < 15) { p = DOCK; canopy = .45; phase = 'DOCKED · CANOPY SET'; }
    else if (t < 26.5) { p = DOCK; canopy = .45; doorK = sstep(15, 17.5, t); phase = t < 17.5 ? 'DOOR OPENING' : 'DOCKED · BOARDING'; }
    else if (t < 28.5) { p = DOCK; canopy = .45; doorK = 1 - sstep(26.5, 28.5, t); phase = t < 28.2 ? 'DOOR CLOSING' : 'DOOR CLOSED'; }
    else if (t < 30) { p = DOCK; canopy = .45 * (1 - sstep(28.5, 30, t)); phase = 'CANOPY RETRACT'; }
    else if (t < 37) { p = mix(DOCK, STOW, ease((t - 30) / 7)); moving = true; phase = 'RETRACTING TO STOW'; }
    else { p = STOW; phase = 'STOWED · CLEAR TO PUSH'; }
    return { cx: PIV[0] + Math.cos(p.th) * p.L, cz: PIV[1] + Math.sin(p.th) * p.L, y: p.y, yaw: p.yaw, canopy, doorK, moving, phase };
  }

  function placeOnCurve(obj, curve, len, dist) {
    const u = ((dist / len) % 1 + 1) % 1, p = curve.getPointAt(u), tg = curve.getTangentAt(u);
    obj.position.set(p.x, 0, p.z); obj.rotation.y = Math.atan2(tg.x, tg.z);
  }
  const section = canvas.closest('.scene');
  const v3 = new THREE.Vector3();
  function label(el, pos, show) {
    if (!el) return;
    v3.copy(pos).project(camera);
    const vis = show && v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
    el.style.opacity = vis ? 1 : 0;
    if (vis) el.style.transform = `translate(${(v3.x + 1) / 2 * 1920}px,${(1 - v3.y) / 2 * 1080}px)`;
  }

  let t0 = null, last = 0, wasOn = false; const T_OFF = +(new URLSearchParams(location.search).get('apront') || 0);
  function frame(now) {
    requestAnimationFrame(frame);
    const on = section.classList.contains('active');
    if (!on) { wasOn = false; return; }
    if (!wasOn) { wasOn = true; t0 = now; last = now; }
    const T = (now - t0) / 1000 + T_OFF, t = T % LOOP, dt = Math.min(.05, (now - last) / 1000); last = now;
    const shot = camAt(t); sky.position.copy(camera.position);

    // bridge
    const B = bridgeAt(t); PB.set(B.cx, B.cz, B.y, B.yaw, B.canopy, B.moving, dt);
    // closed: flush over the opening; opening: swing out, then slide aft along the fuselage
    door.position.set(-3.14 - .32 * sstep(0, .35, B.doorK), 6.0, 23.8 + 1.2 * sstep(.35, 1, B.doorK)); opening.visible = B.doorK > .001;

    // spotter: watches the bogie while the bridge moves, wands raised
    const w = PB.wheelWorld; const dx = w.x - SP.g.position.x, dz = w.z - SP.g.position.z;
    SP.g.rotation.y = Math.atan2(dx, dz);
    const raise = B.moving ? 1 : 0; SP._r = lerp(SP._r || 0, raise, .08);
    SP.armR.rotation.x = -SP._r * 2.6 + Math.sin(T * 6) * .15 * SP._r; SP.armL.rotation.x = -SP._r * 1.2;
    SP.armL.rotation.z = SP._r * .25; SP.armR.rotation.z = -SP._r * .25;
    SP.head.rotation.x = -.15;

    // walkers
    for (const W of walkers) { const d = W.off + T * W.speed; placeOnCurve(W.P.g, W.curve, W.len, d); W.P.walk(d * 3.1); }
    BH.armL.rotation.x = BH.armR.rotation.x = -1.2 - Math.sin(T * 2.4) * .6; BH.torso.rotation.x = .2 + Math.sin(T * 2.4) * .15;

    // trains
    const runTrain = (arr, d0) => arr.forEach((o, i) => { placeOnCurve(o, trainCurve, trainLen, d0 - i * 3.4); if (o.userData.wheels) o.userData.wheels.forEach(w2 => w2.rotation.x = d0 * 2.2); });
    runTrain(train, T * 6.5); runTrain(train2, T * 6.5 + trainLen * .52);
    for (const tr of traffic) {
      tr.x += tr.v * dt * (tr.lane ? -1 : 1); if (tr.x > 300) tr.x = -300; if (tr.x < -300) tr.x = 300;
      tr.o.position.set(tr.x, 0, tr.lane ? 6.6 : 3.1); tr.o.rotation.y = tr.lane ? -Math.PI / 2 : Math.PI / 2;
      if (tr.o.userData.wheels) tr.o.userData.wheels.forEach(w2 => w2.rotation.x = tr.x * 2);
      if (tr.o.userData.beacon) tr.o.userData.beacon.visible = (now + tr.x * 50) % 800 < 400;
    }
    for (const o of [train[0], train2[0], gpu]) if (o.userData.beacon) o.userData.beacon.visible = now % 900 < 450;

    // K-loader cycle (9 s): ULD rolls on, rises, slides into hold
    const kc = (T % 9) / 9, lift = sstep(.15, .45, kc) * (1 - sstep(.8, .95, kc)), H = .95 + lift * 2.3;
    KL.front.position.y = H; KL.scissor.forEach(b => { b.position.set(-2.6, H / 2 + .4, b.position.z); b.rotation.z = Math.atan2(H - .6, 3.4) * .9; });
    const slide = sstep(.5, .72, kc);
    KL.uld.position.set(lerp(1.8, -2.6, sstep(.02, .14, kc)) - slide * 3.4, (kc < .14 ? 1.4 : H) + .15, 0);
    KL.uld.visible = kc < .74;
    // belt loader bags
    BL.beltTex.offset.y = -T * .9;
    BL.bags.forEach((b, i) => { const u = ((T * .28 + i / BL.bags.length) % 1); b.position.set(0, .22, lerp(3.8, -3.9, u)); b.visible = u < .97; });
    // catering lift
    const cl = sstep(1, 7, t) * (1 - sstep(31, 37, t)), ch = lerp(.6, 5.15, cl);
    CT.box.position.y = ch; CT.sc.forEach(b => { b.position.y = ch / 2 + .3; b.rotation.x = (1 - cl) * .02 + cl * .55; });
    // engines windmill
    for (const f of ac.userData.fans) f.rotation.z = T * .7;

    // taxiing jet on the parallel taxiway, departure on the far runway
    const tx = 420 - ((T * 9) % 840); taxi.position.set(tx, 0, 150); taxi.userData.beacons.forEach(b => b.visible = now % 1200 < 140);
    const dd = (T % 30) / 30, dx2 = lerp(-1100, 1300, dd), climb = Math.max(0, dx2 + 50);
    dep.rotation.set(Math.min(.16, climb * .0009), -Math.PI / 2, 0, 'YXZ');
    dep.position.set(dx2, climb * .16, 520); dep.userData.beacons.forEach(b => b.visible = now % 1100 < 140);

    label(lblSpot, v3.set(SP.g.position.x, 2.3, SP.g.position.z).clone(), shot === 1 || shot === 4 || shot === 0);
    label(lblPbb, PB.cab.position.clone().add(new THREE.Vector3(0, 3.8, 0)), shot !== 3);
    if (hud) {
      const s = hud.querySelectorAll('b');
      s[0].textContent = B.phase; s[1].textContent = PB.L.toFixed(1) + ' m'; s[2].textContent = (B.y).toFixed(2) + ' m';
      s[3].textContent = B.moving ? 'WATCHING WHEELS' : (B.doorK > 0 ? 'STANDING BY' : 'ALL CLEAR');
      hud.classList.toggle('mv', B.moving);
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  return true;
}
