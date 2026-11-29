// 4-Sekunden-3D-Splash: Ledereinband mit Goldprägung, rotierender Goldrahmen, Goldstaub, Lichtschweif.
import * as THREE from '../vendor/three.module.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { texture, drawFrame, canvas } from './art.js';

function coverTex() {
  const c = canvas(1024, 1400); const x = c.getContext('2d');
  x.fillStyle = x.createPattern(texture('leatherNv', 512, 512, 'splash'), 'repeat'); x.fillRect(0, 0, 1024, 1400);
  drawFrame(x, 1024, 1400, 'deco', 'gold');
  const g = x.createLinearGradient(300, 400, 724, 900); ['#fff2b8', '#d9a93a', '#7a5410', '#f7d777', '#9c6d1c'].forEach((cc, i) => g.addColorStop(i / 4, cc));
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(0,0,0,.6)'; x.font = '700 330px "Cinzel Decorative", "Cinzel", serif'; x.fillText('MB', 518, 616);
  x.fillStyle = g; x.fillText('MB', 512, 610);
  x.font = '400 120px "Great Vibes", cursive'; x.fillText('You', 512, 840);
  x.strokeStyle = g; x.lineWidth = 3; x.beginPath(); x.moveTo(300, 960); x.lineTo(724, 960); x.stroke();
  x.font = '400 46px "Cinzel", serif'; x.fillText('DEINE GESCHICHTE', 512, 1030);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function pagesTex(vertical) {
  const c = canvas(64, 512); const x = c.getContext('2d'); x.fillStyle = '#efe6d2'; x.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(120,95,60,${0.08 + Math.random() * 0.12})`; x.fillRect(i, 0, 1, 512); }
  const t = new THREE.CanvasTexture(c); if (vertical) t.rotation = Math.PI / 2; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function runSplash(container, onDone) {
  let done = false; let raf; let renderer = null, pm = null;
  const finish = () => { if (done) return; done = true; try { cancelAnimationFrame(raf); renderer && renderer.dispose(); pm && pm.dispose(); } catch (e) {} container.remove(); onDone && onDone(); };
  setTimeout(finish, 5200); // Notfall-Timer: App startet immer, auch wenn WebGL hängt
  try { build(); } catch (e) { console.error('Splash', e); finish(); }
  function build() {
  const W = container.clientWidth || innerWidth, H = container.clientHeight || innerHeight;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); renderer.setSize(W, H);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#05070d');
  try { pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; } catch (e) { console.warn('PMREM', e); scene.add(new THREE.HemisphereLight('#fff3d6', '#202840', 1.2)); }
  const cam = new THREE.PerspectiveCamera(W > H ? 38 : 50, W / H, 0.1, 100); cam.position.set(0, 0.2, 9);

  // Hintergrund: Samt-Textur auf großer Ebene
  const bgT = new THREE.CanvasTexture(texture('silkN', 512, 512, 'bg')); bgT.colorSpace = THREE.SRGBColorSpace;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: bgT, roughness: 0.9, metalness: 0.1 })); bg.position.z = -6; scene.add(bg);

  // Buch
  const leather = new THREE.CanvasTexture(texture('leatherNv', 512, 512, 'spine')); leather.colorSpace = THREE.SRGBColorSpace;
  const coverMat = new THREE.MeshStandardMaterial({ map: coverTex(), roughness: 0.55, metalness: 0.25 });
  const leatherMat = new THREE.MeshStandardMaterial({ map: leather, roughness: 0.6, metalness: 0.15 });
  const pageMat = new THREE.MeshStandardMaterial({ map: pagesTex(false), roughness: 0.95 });
  const book = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.55, 0.55), [pageMat, leatherMat, pageMat, pageMat, coverMat, leatherMat]);
  const bookG = new THREE.Group(); bookG.add(book); scene.add(bookG);

  // Goldrahmen (abgerundetes Quadrat aus Rohr)
  const gold = new THREE.MeshStandardMaterial({ color: '#e2b552', metalness: 1, roughness: 0.22 });
  const shape = new THREE.Shape(); const s = 2.75, r = 0.5; shape.moveTo(-s + r, -s); shape.lineTo(s - r, -s); shape.quadraticCurveTo(s, -s, s, -s + r); shape.lineTo(s, s - r); shape.quadraticCurveTo(s, s, s - r, s); shape.lineTo(-s + r, s); shape.quadraticCurveTo(-s, s, -s, s - r); shape.lineTo(-s, -s + r); shape.quadraticCurveTo(-s, -s, -s + r, -s);
  const pts = shape.getSpacedPoints(160).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const frame = new THREE.Group();
  frame.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 400, 0.07, 16, true), gold));
  const inner = new THREE.Mesh(new THREE.TubeGeometry(curve, 400, 0.025, 8, true), gold); inner.scale.setScalar(0.92); frame.add(inner);
  for (let i = 0; i < 4; i++) { const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), gold); const a = Math.PI / 4 + i * Math.PI / 2; gem.position.set(Math.cos(a) * s * 1.24, Math.sin(a) * s * 1.24, 0); frame.add(gem); }
  frame.position.z = -1.2; scene.add(frame); const fScale = Math.min(1, (W / H) * 1.25 + 0.15);

  // Goldstaub
  const N = 900; const geo = new THREE.BufferGeometry(); const pos = new Float32Array(N * 3); const vel = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, rr = 0.2 + Math.random() * 0.6; pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 1] = Math.sin(a) * rr; pos[i * 3 + 2] = (Math.random() - 0.5) * 0.5; const sp = 1.5 + Math.random() * 3.5; vel[i * 3] = Math.cos(a) * sp; vel[i * 3 + 1] = Math.sin(a) * sp; vel[i * 3 + 2] = (Math.random() - 0.3) * 2; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dot = canvas(64, 64); const dx = dot.getContext('2d'); const dg = dx.createRadialGradient(32, 32, 0, 32, 32, 32); dg.addColorStop(0, 'rgba(255,240,190,1)'); dg.addColorStop(0.3, 'rgba(255,200,90,.6)'); dg.addColorStop(1, 'rgba(255,180,60,0)'); dx.fillStyle = dg; dx.fillRect(0, 0, 64, 64);
  const pMat = new THREE.PointsMaterial({ size: 0.16, color: '#ffd27a', map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const dust = new THREE.Points(geo, pMat); scene.add(dust);

  // Licht
  scene.add(new THREE.AmbientLight('#8090b0', 0.35));
  const key = new THREE.SpotLight('#fff1d0', 120, 30, 0.5, 0.6); key.position.set(4, 5, 7); scene.add(key);
  const sweep = new THREE.PointLight('#ffd98a', 0, 10); scene.add(sweep);
  const rim = new THREE.DirectionalLight('#7aa0ff', 1.2); rim.position.set(-5, 2, -3); scene.add(rim);

  const overlay = document.getElementById('splashTitle');
  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const easeIO = (t) => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const t0 = performance.now(); let last = t0;
  function loop(now) { if (done) return; try { tick(now); } catch (e) { console.error('Splash-Frame', e); finish(); } }
  function tick(now) {
    const t = (now - t0) / 1000; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const a = easeIO(t / 1.6);
    bookG.position.set(0, 0.25, -14 + 14 * a); bookG.rotation.set(0.25 * (1 - a) - 0.08, -2.8 * (1 - a) - 0.32 + Math.sin(t * 0.9) * 0.06, 0.15 * (1 - a));
    const f = ease((t - 0.7) / 1.4); frame.scale.setScalar((0.2 + f * 0.95) * fScale); frame.rotation.z = (1 - f) * Math.PI * 1.5 + t * 0.05; frame.rotation.x = Math.sin(t) * 0.08; frame.visible = t > 0.65;
    if (t > 1.2) { pMat.opacity = Math.min(1, (t - 1.2) * 3) * Math.max(0, 1 - (t - 2.8) / 1.0); const p = geo.attributes.position.array; for (let i = 0; i < N * 3; i++) { p[i] += vel[i] * dt * 0.6; vel[i] *= 0.985; } geo.attributes.position.needsUpdate = true; }
    const sw = (t - 1.6) / 1.4; sweep.intensity = sw > 0 && sw < 1 ? Math.sin(sw * Math.PI) * 25 : 0; sweep.position.set(-3 + sw * 6, 2 - sw * 3, 2.2);
    cam.position.z = 9 - ease(t / 4) * 1.2; cam.lookAt(0, 0.1, 0);
    if (overlay) { const o = ease((t - 2.2) / 0.9); overlay.style.opacity = o; overlay.style.letterSpacing = (0.6 - o * 0.4) + 'em'; }
    container.style.opacity = t > 3.6 ? Math.max(0, 1 - (t - 3.6) / 0.4) : 1;
    renderer.render(scene, cam);
    if (t < 4.0) raf = requestAnimationFrame(loop); else finish();
  }
  raf = requestAnimationFrame(loop);
  }
}
