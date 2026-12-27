// プレイヤーの背後から追う三人称カメラと、タイトル画面用の固定カメラ。
// 向きは角度 yaw で持つ。前方は、ロジックの平面で (cos yaw, sin yaw)。
import * as THREE from 'three';
import { angleDiff } from '../logic/geometry.js';

const FOV = 54;
const BACK = 262; // プレイヤーからの距離
const HEIGHT = 122;
const AHEAD = 92; // 注視点をプレイヤーの前方へずらす量
const TURN = 2; // 横へ動くときに回り込む速さ（毎秒ラジアン）
const MARGIN = 62; // 柵の外へ出てよい距離

export function createCamera(bounds) {
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 6, 5200);
  const at = { x: 0, z: 0 };
  let yaw = 0;
  let back = BACK;
  let snap = true;

  function lens(fov) {
    if (camera.fov === fov) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  function resize(aspect) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  // 柵の外へ出すぎないよう、壁際では距離を詰める
  function room(dx, dz) {
    let t = 1;
    const limit = (p, d, lo, hi) => {
      if (d > 0) t = Math.min(t, (hi + MARGIN - p) / d);
      if (d < 0) t = Math.min(t, (lo - MARGIN - p) / d);
    };
    limit(at.x, dx * BACK, bounds.x, bounds.x + bounds.w);
    limit(at.z, dz * BACK, bounds.y, bounds.y + bounds.h);
    return Math.max(0.3, t) * BACK;
  }

  // steer: プレイヤーが自分で動いているか
  function follow(me, steer, dt) {
    lens(FOV);
    const k = snap ? 1 : 1 - Math.exp(-12 * dt);
    at.x += (me.x - at.x) * k;
    at.z += (me.y - at.z) * k;
    // 横へ動くと背後へ回り込む。手前（カメラ側）へ走るときは回らず、追ってくる鬼を見ながら逃げられる
    if (steer) yaw += Math.sin(angleDiff(Math.atan2(me.face.y, me.face.x), yaw)) * TURN * dt;
    const [fx, fz] = [Math.cos(yaw), Math.sin(yaw)];
    back += (room(-fx, -fz) - back) * (snap ? 1 : 1 - Math.exp(-6 * dt));
    snap = false;
    const near = BACK - back; // 詰めたぶん高くして、足元と前方を見せる
    camera.position.set(at.x - fx * back, HEIGHT + near * 0.34, at.z - fz * back);
    camera.lookAt(at.x + fx * AHEAD, 42 - near * 0.12, at.z + fz * AHEAD);
    camera.updateMatrixWorld();
  }

  // 次のコマで、me の背後から target を見る位置へ置き直す
  function reset(me, target) {
    yaw = Math.atan2(target.y - me.y, target.x - me.x);
    snap = true;
  }

  // タイトル画面：幅 width の顔ぶれ (x, z) を、画面の高さ level（-1〜1）の位置に大きく映す
  function showcase(x, z, width, level) {
    lens(17);
    const half = Math.tan((17 * Math.PI) / 360);
    const distance = Math.max(width / (2 * half * camera.aspect), 420);
    const pitch = 0.3;
    const y = 30 - level * half * distance * Math.cos(pitch);
    const lz = z + level * half * distance * Math.sin(pitch);
    camera.position.set(x, y + Math.sin(pitch) * distance, lz + Math.cos(pitch) * distance);
    camera.lookAt(x, y, lz);
    camera.updateMatrixWorld();
  }
  return { camera, resize, follow, reset, showcase, heading: () => yaw };
}
