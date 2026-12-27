// 視界コーンの3D表示：地面の扇形、眼鏡から地面へ落ちる薄い光、縁の線。
import * as THREE from 'three';
import { viewOutline } from './cone.js';
import { glow } from './materials.js';

const MAX = 160; // 外周の点の上限
const CALM = { fill: '#ffe95a', edge: '#a87400' };
const HOT = { fill: '#ff4a36', edge: '#c01a10' };

function dynamicMesh(material, vertices) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

export function createCone(eyeHeight) {
  const group = new THREE.Group();
  const flat = (opacity) => Object.assign(glow('#fff', opacity), { side: THREE.DoubleSide, toneMapped: false });
  const ground = dynamicMesh(flat(0.42), MAX * 3);
  const beam = dynamicMesh(flat(0.1), MAX * 3);
  const edge = dynamicMesh(flat(0.9), MAX * 6);
  ground.renderOrder = 1;
  edge.renderOrder = 2;
  beam.renderOrder = 5;
  group.add(ground, edge, beam);

  return {
    group,
    update(world) {
      const h = world.referee;
      const pts = viewOutline(world).slice(0, MAX - 1);
      const look = h.markedId ? HOT : CALM;
      ground.material.color.set(look.fill);
      beam.material.color.set(look.fill);
      edge.material.color.set(look.edge);
      fan(ground, pts, h.x, 0.5, h.y, 0.5);
      fan(beam, pts, h.x + Math.cos(h.view) * 14, eyeHeight, h.y + Math.sin(h.view) * 14, 0.8);
      ribbon(edge, [{ x: h.x, y: h.y }, ...pts, { x: h.x, y: h.y }], 1.5, 0.9);
    },
  };
}

function fan(mesh, pts, x, y, z, floor) {
  const a = mesh.geometry.attributes.position;
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    a.setXYZ(n++, x, y, z);
    a.setXYZ(n++, pts[i - 1].x, floor, pts[i - 1].y);
    a.setXYZ(n++, pts[i].x, floor, pts[i].y);
  }
  a.needsUpdate = true;
  mesh.geometry.setDrawRange(0, n);
}

function ribbon(mesh, pts, half, y) {
  const a = mesh.geometry.attributes.position;
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1];
    const q = pts[i];
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    if (l < 0.01) continue;
    const nx = (-(q.y - p.y) / l) * half;
    const ny = ((q.x - p.x) / l) * half;
    for (const [v, s] of [[p, 1], [p, -1], [q, 1], [q, 1], [p, -1], [q, -1]]) a.setXYZ(n++, v.x + nx * s, y, v.y + ny * s);
  }
  a.needsUpdate = true;
  mesh.geometry.setDrawRange(0, n);
}
