import * as THREE from '../vendor/1-three.module.js';

// Minimal GLB reader for one static mesh set (positions, normals, indices).
// Keeping it here avoids shipping a full glTF loader for a single model.
async function readGLB(url){
  const res = await fetch(url);
  if (!res.ok) throw new Error('model ' + res.status);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb');
  let off = 12, json = null, bin = null;
  while (off + 8 <= buf.byteLength){
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    const start = off + 8;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, start, len)));
    else if (type === 0x004e4942) bin = new Uint8Array(buf, start, len);
    off = start + len + ((4 - (len % 4)) % 4);
  }
  return { json, bin, dv };
}

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function accessor(glb, index){
  const a = glb.json.accessors[index];
  const bv = glb.json.bufferViews[a.bufferView];
  const Type = COMP[a.componentType];
  const n = SIZE[a.type];
  const stride = bv.byteStride || Type.BYTES_PER_ELEMENT * n;
  const base = glb.bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Float32Array(a.count * n);
  const scale = a.normalized ? (a.componentType === 5123 ? 1 / 65535 : a.componentType === 5121 ? 1 / 255 : 1) : 1;
  for (let i = 0; i < a.count; i++){
    const at = base + i * stride;
    for (let c = 0; c < n; c++){
      out[i * n + c] = new Type(glb.bin.buffer, at + c * Type.BYTES_PER_ELEMENT, 1)[0] * scale;
    }
  }
  return { array: out, size: n, count: a.count };
}

function buildModel(glb){
  const root = new THREE.Group();
  const nodes = glb.json.nodes || [];
  const meshes = glb.json.meshes || [];
  const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:0.8, metalness:0});
  // crisp waistband: the shorts are painted in the shader from world height, so
  // the boundary does not follow the triangle edges
  material.onBeforeCompile = sh => {
    sh.vertexShader = 'varying float vWY;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vWY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'varying float vWY;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n  float shortsM = smoothstep(0.708, 0.716, vWY) * (1.0 - smoothstep(1.026, 1.034, vWY));\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.102, 0.106, 0.114), shortsM);');
  };
  const made = [];

  function addNode(i, parent){
    const n = nodes[i];
    const o = new THREE.Object3D();
    if (n.matrix) o.applyMatrix4(new THREE.Matrix4().fromArray(n.matrix));
    else {
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
    }
    parent.add(o);
    if (n.mesh !== undefined){
      meshes[n.mesh].primitives.forEach(p => {
        if (p.attributes.POSITION === undefined) return;
        const pos = accessor(glb, p.attributes.POSITION);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos.array, 3));
        if (p.attributes.NORMAL !== undefined){
          const nrm = accessor(glb, p.attributes.NORMAL);
          g.setAttribute('normal', new THREE.BufferAttribute(nrm.array, 3));
        }
        if (p.indices !== undefined){
          const idx = accessor(glb, p.indices);
          let max = 0;
          for (let i = 0; i < idx.array.length; i++) if (idx.array[i] > max) max = idx.array[i];
          const typed = max < 65536 ? new Uint16Array(idx.array) : new Uint32Array(idx.array);
          g.setIndex(new THREE.BufferAttribute(typed, 1));
        }
        if (p.attributes.NORMAL === undefined) g.computeVertexNormals();
        const m = new THREE.Mesh(g, material);
        m.frustumCulled = false;
        o.add(m);
        made.push(m);
      });
    }
    (n.children || []).forEach(c => addNode(c, o));
  }

  const scene = glb.json.scenes[glb.json.scene || 0];
  (scene.nodes || []).forEach(i => addNode(i, root));
  return { root, meshes: made, material };
}

const canvas = document.getElementById('mx3d');
const MODEL = 'assets/models/1-body.glb';

function init(canvas){

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 1.0, 3.55);
  camera.lookAt(0, 0.92, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x14161a, 0.95));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.2, 3.4, 2.8); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe6ff, 0.65); fill.position.set(-2.8, 1.4, 1.6); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.6); rim.position.set(-1.2, 2.0, -3.4); scene.add(rim);

  const SKIN = new THREE.Color(0xDFDFE4);
  const SHORTS = new THREE.Color(0x1A1B1D);
  const HEAD = new THREE.Color(0xE6E6EC);
  const RED = new THREE.Color(0xE8491D);

  const figure = new THREE.Group();
  scene.add(figure);

  const records = [];
  let ready = false;

  function regionOf(x, y, z){          // x,z in units of body height, y = fraction of height from the feet
    const ax = Math.abs(x);
    if (y > 0.845) return 7;                            // head
    if (ax > 0.128 && y > 0.34 && y < 0.79) return 4;   // arms (they hang beside the hips)
    if (y < 0.40) return 5;                             // legs
    if (y < 0.58) return 6;                             // shorts
    if (y > 0.735 && ax > 0.05) return 3;               // shoulders
    if (z < -0.004) return 2;                           // back
    return 1;                                           // chest
  }
  const baseOf = g => (g === 7 ? HEAD : SKIN);   // shorts are painted in the shader

  readGLB(MODEL).then(glb => {
    const { root, meshes } = buildModel(glb);

    // model is authored at true scale (1.743 m) and headless after the neck cut
    const k = 1.78 / 1.743;
    root.scale.setScalar(k);
    root.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(root);
    root.position.y -= b2.min.y;
    root.position.x -= (b2.min.x + b2.max.x) / 2;
    root.position.z -= (b2.min.z + b2.max.z) / 2;
    root.updateMatrixWorld(true);

    const v = new THREE.Vector3();
    const HEAD_CUT = 1.465;   // metres; above this is the modelled head, which we replace
    meshes.forEach(m => {
      const p = m.geometry.attributes.position;
      m.updateMatrixWorld(true);
      const wy = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++){
        v.fromBufferAttribute(p, i); m.localToWorld(v); wy[i] = v.y;
      }
      const src = m.geometry.index ? m.geometry.index.array : null;
      const tri = src ? src.length / 3 : p.count / 3;
      const keep = [];
      for (let t = 0; t < tri; t++){
        const a = src ? src[t*3] : t*3, b = src ? src[t*3+1] : t*3+1, c = src ? src[t*3+2] : t*3+2;
        if (wy[a] < HEAD_CUT && wy[b] < HEAD_CUT && wy[c] < HEAD_CUT) keep.push(a, b, c);
      }
      m.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
    });

    meshes.forEach(m => {
      const pos = m.geometry.attributes.position;
      const n = pos.count;
      const groups = new Uint8Array(n);
      const colors = new Float32Array(n * 3);
      for (let i = 0; i < n; i++){
        v.fromBufferAttribute(pos, i);
        m.localToWorld(v);
        const g = regionOf(v.x / 1.78, v.y / 1.78, v.z / 1.78);
        groups[i] = g;
        const c = baseOf(g);
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
      m.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      records.push({ mesh:m, groups, colors, n });
    });

    const headMat = new THREE.MeshStandardMaterial({color:0xE2E2E7, roughness:0.85, metalness:0});
    const head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.099, 36, 28), headMat);
    skull.scale.set(0.95, 1.16, 1.0);
    skull.position.y = 1.628;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.09, 0.20, 28), headMat);
    neck.position.y = 1.492;
    head.add(skull, neck);
    figure.add(head);

    figure.add(root);
    ready = true;
    paint(-1);
    renderer.render(scene, camera);
  }).catch(() => { /* leave the stage empty rather than break the page */ });

  function paint(sel){
    if (!ready) return;
    for (const rec of records){
      const { groups, colors, n } = rec;
      for (let i = 0; i < n; i++){
        const hit = sel > 0 && groups[i] === sel;
        const c = hit ? RED : baseOf(groups[i]);
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
      rec.mesh.geometry.attributes.color.needsUpdate = true;
    }
  }

  let sel = -1;
  const GROUP = {chest:1, back:2, shoulders:3, arms:4, legs:5};
  const groupOf = el => GROUP[el.dataset.muscle] || 0;
  const buttons = Array.from(document.querySelectorAll('[data-muscle]'));
  function select(group){
    sel = (sel === group) ? -1 : group;
    paint(sel);
    buttons.forEach(b => {
      const on = groupOf(b) === sel;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  buttons.forEach(b => b.addEventListener('click', () => select(groupOf(b))));

  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  let dragged = false, downX = 0, downY = 0;

  function hitTest(ev){
    if (!ready) return;
    const r = canvas.getBoundingClientRect();
    ptr.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    ptr.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(records.map(o => o.mesh), false)[0];
    if (!hit) return;
    const rec = records.find(o => o.mesh === hit.object);
    if (!rec) return;
    const g = rec.groups[hit.face.a];
    if (g >= 1 && g <= 5) select(g);
  }

  let rotY = 0, rotX = 0, velY = 0.0022, dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener('pointerdown', e => {
    dragging = true; dragged = false; downX = e.clientX; downY = e.clientY;
    lastX = e.clientX; lastY = e.clientY;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 6) dragged = true;
    rotY += dx * 0.012; velY = dx * 0.0016;
    rotX = Math.max(-0.45, Math.min(0.45, rotX + dy * 0.005));
  });
  canvas.addEventListener('pointerup', e => {
    dragging = false;
    if (!dragged) hitTest(e);
  });
  canvas.addEventListener('pointercancel', () => { dragging = false; });

  function resize(){
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, r.width), hh = Math.max(1, r.height);
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function loop(){
    if (!dragging){
      rotY += velY;
      velY += (0.0022 - velY) * 0.02;
    }
    figure.rotation.y = rotY;
    figure.rotation.x = rotX;
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  if (reduce) renderer.render(scene, camera);
  else requestAnimationFrame(loop);
  window.addEventListener('resize', resize);
}

if (canvas) init(canvas);
