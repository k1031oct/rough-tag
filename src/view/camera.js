// 斜め見下ろしのカメラ。横長の画面ではアリーナ全体を収め、ごくゆるくプレイヤーを追う。
// 縦長の画面では全体を収めるとキャラが小さすぎるため、寄せて追いかける。
import * as THREE from 'three';

const PITCH = (58 * Math.PI) / 180;
const MIN_ASPECT = 1.35; // これより縦長なら寄せる

export function createCamera(bounds) {
  const camera = new THREE.PerspectiveCamera(17, 16 / 9, 300, 6000);
  const center = { x: bounds.x + bounds.w / 2, z: bounds.y + bounds.h / 2 };
  const look = { x: 0, z: 0 }; // 中心からのずれ
  let distance = 1800;
  let baseZ = 0;
  let span = 1; // 画面に収めるアリーナの横幅の割合

  function place(x, z, pitch = PITCH) {
    camera.position.set(x, Math.sin(pitch) * distance, z + Math.cos(pitch) * distance);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
  }

  // 四隅（奥は柵、手前は足元）がちょうど収まる距離と前後位置を求める。hud は上部の表示が占める割合
  function fit(aspect, hud) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    span = Math.min(1, aspect / MIN_ASPECT);
    const halfW = (bounds.w / 2 + 10) * span;
    const top = 1 - hud * 2;
    const v = new THREE.Vector3();
    baseZ = 0;
    for (let i = 0; i < 40; i++) {
      place(center.x, center.z + baseZ);
      let mx = 0;
      let lo = 1e9;
      let hi = -1e9;
      for (const [z, y] of [[bounds.y - 6, 20], [bounds.y + bounds.h + 8, 0]]) {
        v.set(center.x + halfW, y, z).project(camera);
        mx = Math.max(mx, v.x);
        lo = Math.min(lo, v.y);
        hi = Math.max(hi, v.y);
      }
      const over = Math.max(mx / 0.95, (hi - lo) / (top + 0.98));
      distance *= 1 + (over - 1) * 0.6;
      baseZ -= ((hi + lo) / 2 - (top - 0.98) / 2) * distance * 0.25;
    }
    look.x = look.z = 0;
    place(center.x, center.z + baseZ);
  }

  function follow(target, dt) {
    const slack = (bounds.w / 2) * (1 - span);
    const gx = span < 1 ? Math.max(-slack, Math.min(slack, target.x - center.x)) : (target.x - center.x) * 0.02;
    const gz = (target.y - center.z) * 0.02;
    const k = Math.min(1, dt * 3);
    look.x += (gx - look.x) * k;
    look.z += (gz - look.z) * k;
    place(center.x + look.x, center.z + baseZ + look.z);
  }

  // タイトル画面：幅 width の顔ぶれ (x, z) を、画面の高さ level（-1〜1）の位置に大きく映す
  function showcase(x, z, width, level) {
    const keep = distance;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    distance = Math.max(width / (2 * half * camera.aspect), 420);
    const pitch = 0.5;
    place(x, z + (level * half * distance) / Math.sin(pitch), pitch);
    distance = keep;
  }
  return { camera, fit, follow, showcase };
}
