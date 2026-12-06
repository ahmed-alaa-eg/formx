import * as THREE from '../vendor/1-three.module.js';

const canvas = document.getElementById('mx3d');
if (canvas) init(canvas);

function init(canvas){
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 1.02, 4.35);
  camera.lookAt(0, 0.88, 0);

  // ---- lighting
  scene.add(new THREE.HemisphereLight(0xffffff, 0x14161a, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(2.2, 3.4, 2.6); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe6ff, 0.75); fill.position.set(-2.6, 1.6, 1.8); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xff5a35, 1.5); rim.position.set(-1.4, 2.0, -3.2); scene.add(rim);

  // ---- materials
  const RED = 0xE8491D;
  const mkBody = () => new THREE.MeshStandardMaterial({color:0xE6E6EA, roughness:0.62, metalness:0.18, flatShading:false});
  const mat = {body:mkBody(), chest:mkBody(), back:mkBody(), shoulders:mkBody(), arms:mkBody(), legs:mkBody()};
  const matDark = new THREE.MeshStandardMaterial({color:0x1b1d1a, roughness:0.85, metalness:0.05});

  const root = new THREE.Group(); scene.add(root);
  const figure = new THREE.Group(); root.add(figure);

  function add(geo, material, x, y, z, group){
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    if (group) m.userData.muscle = group;
    figure.add(m);
    return m;
  }
  const capsule = (r,l) => new THREE.CapsuleGeometry(r, l, 6, 16);

  // head + neck (faceless)
  add(new THREE.SphereGeometry(0.118, 28, 20), mat.body, 0, 1.63, 0);
  add(new THREE.CylinderGeometry(0.052, 0.062, 0.10, 16), mat.body, 0, 1.505, 0);

  // torso: smooth lathe profile (wide chest -> narrow waist -> hips), oval cross-section
  const prof = [
    [0.150, 1.44], [0.196, 1.38], [0.205, 1.30], [0.190, 1.22],
    [0.170, 1.13], [0.158, 1.05], [0.168, 0.98], [0.180, 0.93]
  ].map(([r,y]) => new THREE.Vector2(r, y));
  const torso = add(new THREE.LatheGeometry(prof, 40), mat.body, 0, 0, 0);
  torso.scale.set(1.0, 1.0, 0.68);

  // pecs: flattened, slightly tilted plates
  const pecGeo = new THREE.SphereGeometry(0.115, 28, 20);
  const pecL = add(pecGeo, mat.chest, -0.086, 1.318, 0.104, 'chest');
  pecL.scale.set(1.00, 0.66, 0.33); pecL.rotation.set(-0.16, 0.12, 0.07);
  const pecR = add(pecGeo, mat.chest, 0.086, 1.318, 0.104, 'chest');
  pecR.scale.set(1.00, 0.66, 0.33); pecR.rotation.set(-0.16, -0.12, -0.07);

  // abs: flat front plate
  const abs = add(new THREE.SphereGeometry(0.12, 24, 18), mat.body, 0, 1.145, 0.082);
  abs.scale.set(0.96, 1.22, 0.24);

  // lats / upper back (back)
  const latGeo = new THREE.SphereGeometry(0.13, 24, 16);
  const latL = add(latGeo, mat.back, -0.145, 1.28, -0.045, 'back'); latL.scale.set(0.80, 1.30, 0.62);
  const latR = add(latGeo, mat.back, 0.145, 1.28, -0.045, 'back'); latR.scale.set(0.80, 1.30, 0.62);
  const trap = add(new THREE.SphereGeometry(0.155, 24, 16), mat.back, 0, 1.445, -0.035, 'back');
  trap.scale.set(1.30, 0.46, 0.72);

  // delts
  const deltGeo = new THREE.SphereGeometry(0.088, 26, 18);
  const dl = add(deltGeo, mat.shoulders, -0.216, 1.400, 0.005, 'shoulders'); dl.scale.set(1.0, 0.92, 0.95);
  const dr = add(deltGeo, mat.shoulders, 0.216, 1.400, 0.005, 'shoulders'); dr.scale.set(1.0, 0.92, 0.95);

  // arms (upper + fore + hand)
  function arm(side){
    const s = side;
    const upper = add(capsule(0.052, 0.24), mat.arms, s*0.246, 1.182, 0.005, 'arms');
    upper.rotation.z = s * 0.10;
    const fore = add(capsule(0.045, 0.22), mat.arms, s*0.272, 0.915, 0.01, 'arms');
    fore.rotation.z = s * 0.06;
    add(new THREE.SphereGeometry(0.052, 16, 12), mat.arms, s*0.285, 0.785, 0.01, 'arms');
  }
  arm(-1); arm(1);

  // shorts
  add(new THREE.CylinderGeometry(0.175, 0.185, 0.26, 20, 1), matDark, 0, 0.86, 0);

  // legs
  function leg(side){
    const s = side;
    const thigh = add(capsule(0.085, 0.30), mat.legs, s*0.095, 0.60, 0, 'legs');
    const calf = add(capsule(0.066, 0.30), mat.legs, s*0.10, 0.25, 0.01, 'legs');
    calf.rotation.z = -s * 0.02;
    const foot = add(new THREE.BoxGeometry(0.105, 0.055, 0.235), matDark, s*0.10, 0.035, 0.045);
    foot.geometry.translate(0,0,0);
  }
  leg(-1); leg(1);

  figure.position.y = -0.04;

  // ---- highlight
  let active = null;
  const btnList = Array.from(document.querySelectorAll('.mbtn'));
  const label = document.querySelector('.muscle-label');
  function setActive(group){
    active = group;
    for (const k in mat){
      if (k === 'body') continue;
      const on = (k === group);
      mat[k].emissive.setHex(on ? RED : 0x000000);
      mat[k].emissiveIntensity = on ? 0.85 : 0;
      mat[k].color.setHex(on ? 0xffb59c : 0xE6E6EA);
    }
    btnList.forEach(b => b.setAttribute('aria-pressed', b.dataset.muscle === group ? 'true' : 'false'));
    if (label){
      const b = btnList.find(x => x.dataset.muscle === group);
      label.textContent = b ? (b.dataset.label || '') : (label.dataset.none || '');
    }
  }
  btnList.forEach(b => b.addEventListener('click', () => setActive(active === b.dataset.muscle ? null : b.dataset.muscle)));

  // ---- drag to rotate
  let dragging = false, lastX = 0, lastY = 0, vel = 0, rotX = 0, moved = 0;
  canvas.addEventListener('pointerdown', e => { dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    figure.rotation.y += dx * 0.011; vel = dx * 0.011;
    rotX = Math.max(-0.28, Math.min(0.34, rotX + dy * 0.004));
    figure.rotation.x = rotX;
  });
  canvas.addEventListener('pointerup', e => {
    dragging = false;
    if (moved < 6) pick(e);
  });
  canvas.addEventListener('pointercancel', () => { dragging = false; });

  // ---- click a body part
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(e){
    const r = canvas.getBoundingClientRect();
    ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(figure.children, false);
    if (hits.length){
      const g = hits[0].object.userData.muscle;
      setActive(g ? (active === g ? null : g) : null);
    }
  }

  // ---- resize
  function resize(){
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---- loop
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function tick(){
    if (!dragging){
      figure.rotation.y += vel;
      vel *= 0.94;
      if (!reduce && Math.abs(vel) < 0.0015) figure.rotation.y += 0.0032;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  tick();
}
