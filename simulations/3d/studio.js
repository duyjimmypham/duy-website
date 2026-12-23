// The homepage methane's photo studio, for any object: softbox light, glazed ceramic, steel, brass and a soft contact shadow.
import * as THREE from '../../molecule/vendor/three.module.min.js';
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const toward = (from, to, dt, rate = 6) => still || Math.abs(to - from) < 1e-3 ? to : lerp(from, to, 1 - Math.exp(-dt * rate));

const phys = o => new THREE.MeshPhysicalMaterial(o);
export const glaze = (color, o) => phys({ color, roughness: .42, clearcoat: .7, clearcoatRoughness: .16, ...o });
export const steel = (o) => phys({ color: '#c9ccce', metalness: 1, roughness: .24, ...o });
export function put(parent, geometry, material, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); if (o.rot) m.rotation.set(...o.rot);
  m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false; if (o.cast === false) m.userData.ghost = true; parent.add(m); return m;
}
export const ball = r => new THREE.SphereGeometry(r, 48, 32);
export function rod(parent, a, b, r, material) {
  const d = b.clone().sub(a), m = put(parent, new THREE.CylinderGeometry(r, r, d.length(), 24), material);
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m;
}

export function studio(canvas, { d = 12, az = .5, el = .35, y = 1.5, x = 0, z = 0, spin, aspect = 1.4, tilt = [.06, 1.35], floor = 7, env = 1.1, sun = 1, view, sharp = .1, from = [-5, 11, 7], draw, before }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, .1, 90);
  const room = new THREE.Scene(); room.background = new THREE.Color(0x999b96);
  for (const [at, size, color, power] of [[[-3.5, 5, 4], [5, 6], 0xfff6e9, 4.2], [[4, 3, -2], [2, 5], 0xebf3ff, 5], [[0, 6, -1], [4, 3], 0xffffff, 2.2], [[-1, 1, -5], [3, 4], 0x202323, 1]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); room.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(room, .02, .1, 50).texture; scene.environmentIntensity = env; pm.dispose();
  const key = new THREE.DirectionalLight(0xfff3e4, sun); key.position.set(...from); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = .03; key.shadow.bias = -.0004; key.shadow.intensity = .7;
  Object.assign(key.shadow.camera, { left: -floor, right: floor, top: floor, bottom: -floor, near: 1, far: 34 }); scene.add(key, key.target);

  // Contact shadow, as on the homepage: look up from under the table, keep what is near it, blur twice.
  const N = 512, rt = new THREE.WebGLRenderTarget(N, N), rt2 = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false }), under = new THREE.OrthographicCamera(-floor, floor, floor, -floor, .001, 8);
  under.position.y = -.002; under.up.set(0, 0, 1); under.lookAt(0, 1, 0);
  const near = new THREE.ShaderMaterial({ uniforms: { base: { value: 0 } }, vertexShader: 'varying float h; void main(){ vec4 w = vec4(position, 1.);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nw = modelMatrix * w; h = w.y; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying float h; uniform float base; void main(){ gl_FragColor = vec4(0., 0., 0., exp(-max(h - base, 0.) * .55)); }', side: THREE.DoubleSide });
  const blur = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 c; void main(){ c = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; uniform vec2 dir; varying vec2 c; void main(){ vec4 s = vec4(0.); float w = 0.; for (int i = -14; i <= 14; i++) { float k = exp(-float(i * i) / 80.); s += texture2D(map, c + dir * float(i)) * k; w += k; } gl_FragColor = s / w; }', depthTest: false, depthWrite: false });
  const quad = new THREE.Scene(); quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur));
  const table = new THREE.Group(), contact = new THREE.Mesh(new THREE.PlaneGeometry(floor * 2, floor * 2), new THREE.MeshBasicMaterial({ map: rt.texture, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .5 })); contact.rotation.x = Math.PI / 2;
  const cast = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: sharp, color: '#20261f', depthWrite: false })); cast.rotation.x = -Math.PI / 2; cast.position.y = -.004; cast.receiveShadow = true; table.add(cast, contact); contact.renderOrder = cast.renderOrder = -5; scene.add(table);
  function ground() {
    const hid = []; table.visible = false; scene.traverse(o => { if (o.userData.ghost && o.visible) { hid.push(o); o.visible = false; } });
    scene.overrideMaterial = near; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, under); scene.overrideMaterial = null; hid.forEach(o => { o.visible = true; });
    for (const [r, first] of [[1.5, 1], [.8, 0]]) for (const [to, from, a, b] of [[rt2, rt, r / N, 0], [rt, rt2, 0, r / N]]) { blur.uniforms.map.value = from.texture; blur.uniforms.dir.value.set(a, b); renderer.setRenderTarget(to); renderer.render(quad, under); }
    renderer.setRenderTarget(null); table.visible = true;
  }
  const setFloor = y => { table.position.y = y; under.position.y = y - .002; near.uniforms.base.value = y; };
  const goal = { az, el, d, y, x, z, aspect }, cam = { ...goal }, api = { scene, camera, renderer, goal, cam, key, setFloor, wake: () => wake() };
  let raf = 0, last = 0, seen = false, again = 0;
  function frame(now) {
    raf = 0; const dt = Math.min(.05, (now - last) / 1000); last = now; let moving = draw(dt, now) === true;
    for (const k in cam) { const v = toward(cam[k], goal[k], dt, 5); if (Math.abs(v - cam[k]) > 1e-4) moving = true; cam[k] = v; }
    const D = cam.d * Math.max(1, cam.aspect / camera.aspect); camera.position.set(cam.x + D * Math.sin(cam.az) * Math.cos(cam.el), cam.y + D * Math.sin(cam.el), cam.z + D * Math.cos(cam.az) * Math.cos(cam.el)); camera.lookAt(cam.x, cam.y, cam.z); view && view(api, canvas.clientWidth, canvas.clientHeight); camera.updateMatrixWorld();
    ground(); before && before(api); renderer.render(scene, camera);
    if (moving) again = 2; if (seen && !document.hidden && again-- > 0) raf = requestAnimationFrame(frame);
  }
  const wake = () => { again = 2; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new ResizeObserver(() => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); api.resized && api.resized(w, h); wake(); }).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }).observe(canvas); document.addEventListener('visibilitychange', wake);
  canvas.style.touchAction = 'pan-y';
  return api;
}
