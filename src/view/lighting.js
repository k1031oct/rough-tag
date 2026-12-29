// 光：太陽と影、空と地面からの照り返し（環境の映り込み）、足元の丸い影。
import * as THREE from 'three';
import { blobTexture } from './textures.js';

// 映り込みの元になる小さな世界：空、明るい地平、地面の照り返し、大きな窓のような光。1度だけ描いてぼかす
function bakeSky(gl) {
  const world = new THREE.Scene();
  const ball = new THREE.SphereGeometry(100, 32, 24);
  const tones = [[-1, '#b3937a'], [-0.12, '#e6d0b6'], [0.02, '#fff8ee'], [0.35, '#cfe6fb'], [1, '#86b9ee']].map(([y, c]) => [y, new THREE.Color(c)]);
  const paint = [];
  const c = new THREE.Color();
  for (let i = 0; i < ball.attributes.position.count; i++) {
    const y = ball.attributes.position.getY(i) / 100;
    const k = Math.max(1, tones.findIndex(([at]) => y <= at));
    const [[y0, a], [y1, b]] = [tones[k - 1], tones[k]];
    c.lerpColors(a, b, Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
    paint.push(c.r, c.g, c.b);
  }
  ball.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  world.add(new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // 目や鼻のつやに映る光。左上に暖かい大きな面、右奥に青い面
  for (const [color, power, w, h, at] of [['#fff1d8', 9, 62, 46, [-52, 54, 40]], ['#b8d4ff', 3.4, 40, 70, [70, 26, -40]], ['#ffffff', 2.2, 90, 14, [10, 30, 84]]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    world.add(m);
  }
  const baker = new THREE.PMREMGenerator(gl);
  const { texture } = baker.fromScene(world, 0.03);
  baker.dispose();
  world.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return texture;
}

const BLOBS = 12;

export function createLighting(gl, scene, b) {
  const sky = bakeSky(gl);
  // 映り込みが空と地面の明かりを受け持つ。低い画質では使わず、代わりに ambient を強くする
  const ambient = new THREE.HemisphereLight('#dcecff', '#d8a474', 0.4);
  const sun = new THREE.DirectionalLight('#fff0d8', 3.2);
  const back = new THREE.DirectionalLight('#a9c8ff', 1.3);
  back.position.set(500, 300, -600);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 1;
  sun.shadow.bias = -0.0004;
  scene.add(ambient, sun, sun.target, back);

  // 足元の影：くっきりした太陽の影とは別に、地面との間にたまる暗がり。影を切った画質でも残る
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), BLOBS);
  blobs.frustumCulled = false;
  blobs.count = 0;
  scene.add(blobs);
  const spot = new THREE.Matrix4();

  let level = 0;
  let gloom = 0;
  function mix() {
    const rich = level < 2;
    scene.environment = rich ? sky : null;
    scene.environmentIntensity = 0.72 - gloom * 0.42;
    ambient.intensity = (rich ? 0.35 : 1.9) * (1 - gloom * 0.45);
    sun.intensity = 3.2 - gloom * 0.9;
    back.intensity = 1.3 + gloom * 2.4;
  }
  // 影を落とす範囲。狭いほど細かくきれいになるので、メニューでは映っている所だけにする
  let aim = '';
  function focus(x, z, half) {
    const key = `${x}/${z}/${half}`;
    if (key === aim) return;
    aim = key;
    sun.target.position.set(x, 0, z);
    sun.position.set(x - 330, 760, z + 230);
    const [w, h] = half ? [half, half] : [560, 420];
    Object.assign(sun.shadow.camera, { left: -w, right: w, top: h, bottom: -h, near: 200, far: 1500 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.radius = half ? 6 : 3; // 影の縁のぼけ幅（影の画素の数）
  }
  mix();
  return {
    back,
    blobs,
    focus,
    field: () => focus(b.x + b.w / 2, b.y + b.h / 2, 0),
    setLevel(next) {
      level = next;
      sun.castShadow = level < 2;
      const size = level ? 1024 : 2048;
      if (sun.shadow.mapSize.x !== size) {
        sun.shadow.mapSize.set(size, size);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      mix();
    },
    setGloom(k) { gloom = k; mix(); },
    // cast: [x, 足元の面の高さ, z, 体の高さ] の並び。高く浮くほど、広く薄くなる代わりに小さくする
    ground(list) {
      blobs.count = Math.min(BLOBS, list.length);
      for (let i = 0; i < blobs.count; i++) {
        const [x, floor, z, up] = list[i];
        const s = 62 / (1 + Math.max(0, up) * 0.03);
        spot.makeScale(s, 1, s * 0.92).setPosition(x, floor + 0.7, z);
        blobs.setMatrixAt(i, spot);
      }
      blobs.instanceMatrix.needsUpdate = true;
    },
  };
}
