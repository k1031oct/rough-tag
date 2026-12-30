// プレイヤーを追う三人称カメラと、ホーム画面用の固定カメラ。
// 追うのは位置だけ。向きは移動では変わらず、プレイヤーが回したとき（turn）だけ変わる。
// 向きは角度 yaw で持つ。前方は、ロジックの平面で (cos yaw, sin yaw)。上下は、ふだんの見下ろしからのずれ pitch で持つ（正の値で上）。
import * as THREE from 'three';

const FOV = 54;
const BACK = 262; // プレイヤーからの距離
const HEIGHT = 122;
const AHEAD = 92; // 注視点をプレイヤーの前方へずらす量
const BODY = { w: 112, h: 122, mid: 49 }; // 窓に収める広さと、その真ん中の高さ（耳や帽子の先まで入る）
const RIGHT = { x: 0.46, y: 0, w: 0.54, h: 1 }; // 窓の指定がないとき
const MARGIN = 62; // 柵の外へ出てよい距離
const PIVOT = 45; // 上下に見回すときの中心の高さ（キャラの胸のあたり）
const TILT = { up: 0.55, down: 0.75 }; // ふだんの角度から、上と下へ見回せる範囲（ラジアン）
const STEEP = 1.2; // 見下ろす角度の上限。真下を越えて、向きがひっくり返らないようにする
const LOW = 16; // カメラは、キャラの足元からこの高さより下げない（地面にもぐらない）

export function createCamera(bounds) {
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 6, 5200);
  const at = { x: 0, z: 0, h: 0 }; // h: 追っている相手の足元の高さ
  let yaw = 0;
  let pitch = 0;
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

  // 場外の相手を追うときは、先の方を見て、場内の奥まで映す
  function follow(me, dt) {
    const ahead = me.role === 'out' ? AHEAD * 1.7 : AHEAD;
    lens(FOV);
    const k = snap ? 1 : 1 - Math.exp(-12 * dt);
    at.x += (me.x - at.x) * k;
    at.z += (me.y - at.z) * k;
    at.h += ((me.z ?? 0) * 0.7 - at.h) * (snap ? 1 : 1 - Math.exp(-5 * dt)); // 高さはゆっくり追い、跳ぶたびに画面が揺れないようにする
    const [fx, fz] = [Math.cos(yaw), Math.sin(yaw)];
    back += (room(-fx, -fz) - back) * (snap ? 1 : 1 - Math.exp(-6 * dt));
    snap = false;
    const near = BACK - back; // 詰めたぶん高くして、足元と前方を見せる
    const high = HEIGHT + near * 0.34;
    const base = Math.atan2(high - (38 - near * 0.12), back + ahead); // ふだんの見下ろす角度
    const down = Math.min(STEEP, base - pitch);
    // キャラを中心に、カメラの位置も同じ角度だけ回す。見上げるときは下がり、見下ろすときは上がるので、キャラは画面から外れない
    const over = Math.atan2(high - PIVOT, back) + down - base; // キャラの胸から見た、カメラの高さの角度
    const reach = Math.min(Math.hypot(high - PIVOT, back), back / Math.cos(over)); // 壁際で詰めた距離より、後ろへは出ない
    const behind = reach * Math.cos(over);
    const y = Math.max(LOW, PIVOT + reach * Math.sin(over)) + at.h;
    const [x, z] = [at.x - fx * behind, at.z - fz * behind];
    camera.position.set(x, y, z);
    camera.lookAt(x + fx * Math.cos(down), y - Math.sin(down), z + fz * Math.cos(down));
    camera.updateMatrixWorld();
  }

  // 次のコマで、me の背後から target を見る位置へ置き直す
  function reset(me, target) {
    yaw = Math.atan2(target.y - me.y, target.x - me.x);
    pitch = 0;
    snap = true;
  }

  // メニュー：低い位置から、(x, z) のキャラの全身を窓いっぱいに収める
  // box: 画面の中の窓 { x, y, w, h }（0〜1） / lift: 台の高さ。返すのは、キャラが画面の外に出きる位置（x からのずれ）
  function home(x, z, box = RIGHT, lift = 0) {
    const fov = 27;
    lens(fov);
    const tall = Math.max(BODY.h / box.h, BODY.w / (box.w * camera.aspect));
    const distance = tall / (2 * Math.tan((fov * Math.PI) / 360));
    const cx = x - tall * camera.aspect * (box.x + box.w / 2 - 0.5);
    const cy = lift + BODY.mid + tall * (box.y + box.h / 2 - 0.5);
    camera.position.set(cx, cy + distance * 0.13, z + distance);
    camera.lookAt(cx, cy, z);
    camera.updateMatrixWorld();
    const half = (tall * camera.aspect) / 2 + BODY.w / 2;
    return { left: cx - half - x, right: cx + half - x };
  }
  // タイトル画面：全員を画面の右寄りに収め、ゆっくり左右へ流れながら奥行きを見せる
  // push: 寄る強さ 0〜1 / shake: 揺れ 0〜1 / drift: 流れる位置 -1〜1
  function title(x, z, { push = 0, shake = 0, drift = 0 } = {}) {
    const fov = 30;
    lens(fov);
    const narrow = Math.min(1, Math.max(0, 1.7 - camera.aspect) / 0.3); // 横が狭いほど導線の幅が目立つ
    const tall = Math.max(176, (334 + narrow * 62) / camera.aspect); // 全員が入るまで引く
    const distance = (tall / (2 * Math.tan((fov * Math.PI) / 360))) * (1 - push * 0.1);
    const right = 0.18 + narrow * 0.03;
    const cx = x - tall * camera.aspect * right * (1 - push * 0.1) - push * 2;
    const jolt = shake * shake * 5;
    camera.position.set(cx + drift * 20 + Math.sin(shake * 40) * jolt, 80 - push * 16 + Math.cos(shake * 33) * jolt, z + distance);
    camera.lookAt(cx, 64 - push * 3, z);
    camera.rotateZ(push * -0.045);
    camera.updateMatrixWorld();
    return distance;
  }
  // side: 右を向く角度 / up: 上を向く角度。上下は範囲の端で止まる（余分にためないので、戻す操作はすぐ効く）
  function turn(side, up = 0) {
    yaw += side;
    pitch = Math.min(TILT.up, Math.max(-TILT.down, pitch + up));
  }
  return { camera, resize, follow, title, turn, reset, home, heading: () => yaw };
}
