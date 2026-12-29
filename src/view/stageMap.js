// ステージ選択の見取り図。本番の景色を上から撮った写真（renderer.js の stageShot）に、流れと風の向きを描き足す。
// 写真ができるまでの間は、ロジックのステージ定義から描いた略図を出す。
const BASE = { schoolyard: '#e2bd80', park: '#9ccf74', gym: '#ddae6c', rooftop: '#b9c3c4', pool: '#efe3cc' };
const ZONE = { bush: '#4f9d48', curtain: '#c4352f', puddle: '#6fc3ec', pond: '#3f9fce', sandbox: '#f7e2a6', wax: '#d8f1fa', mat: '#6aa3e0', spring: '#ef5b50', stream: '#4fb4e2', gust: '#dcebf0', sheets: '#ffffff', towels: '#ff9db0' };
const BLOCK = {
  shed: '#d9584a', kiosk: '#ef5b50', hedge: '#3d8a3c', tree: '#2f7a38', climbtree: '#69c05a', gym: '#f3b53a', chute: '#ff9a4d', podium: '#f4f6fa', ramp: '#c98a5a',
  spinner: '#c08bff', tires: '#4f9be6', flowers: '#ff7f98', fountain: '#eef6fb', bridge: '#c5794a', bench: '#a8643c', stage: '#a5663a', seat: '#5f86b8',
  panel: '#4b5872', vault: '#fff3d6', lockers: '#5f86b8', cart: '#ff8a3c', divider: '#38b28a',
  stairhouse: '#e8dcc4', tank: '#8fc4de', deck: '#c98a5a', solar: '#2f4f8f', vent: '#8a97a8', aircon: '#eef2f5', pipe: '#7a8aa5',
  float: '#ffd04a', tower: '#f3b53a', guard: '#ef5b50', shower: '#5fa8b8', cabin: '#d9584a', boards: '#ff8a3c',
};

export const MAP = { w: 760, h: 370 }; // 図の画素数
// 図に写す範囲。まわりの柵まで入れ、奥の背の高い物が切れないよう北側を広めにとる
export const mapFrame = (b) => {
  const w = b.w + 36;
  const h = (w * MAP.h) / MAP.w;
  return { x: b.x - 18, y: b.y + b.h + 5 - h, w, h };
};
const onto = (c, stage, w, h) => {
  const f = mapFrame(stage.bounds);
  c.scale(w / f.w, h / f.h);
  c.translate(-f.x, -f.y);
};

function arrow(c, z, k) {
  const [fx, fy] = [z.flow.x, z.flow.y];
  const [x, y] = [z.x + z.w * (fx ? k : 0.5), z.y + z.h * (fy ? k : 0.5)];
  c.beginPath();
  c.moveTo(x + fx * 16, y + fy * 16);
  c.lineTo(x - fx * 10 - fy * 14, y - fy * 10 - fx * 14);
  c.lineTo(x - fx * 10 + fy * 14, y - fy * 10 + fx * 14);
  c.closePath();
  c.fill();
}

export function drawStageMap(c, stage, w, h) {
  const b = stage.bounds;
  c.save();
  onto(c, stage, w, h);
  c.fillStyle = BASE[stage.id];
  c.fillRect(b.x - 50, b.y - 50, b.w + 100, b.h + 100);
  const shape = (o, color) => {
    c.fillStyle = color;
    c.beginPath();
    if (o.rx) c.ellipse(o.x, o.y, o.rx, o.ry, 0, 0, 6.3);
    else if (o.round || o.kind === 'climbtree' || o.kind === 'tree') c.ellipse(o.x + o.w / 2, o.y + o.h / 2, o.w * 0.62, o.h * 0.62, 0, 0, 6.3);
    else c.roundRect(o.x, o.y, o.w, o.h, 7);
    c.fill();
  };
  for (const z of stage.zones) if (z.kind !== 'canopy' && !z.look) shape(z, ZONE[z.kind]);
  c.fillStyle = 'rgba(43,34,51,0.42)'; // 流れと風の向きの矢印
  for (const z of stage.zones) if (z.flow) for (const k of [0.25, 0.5, 0.75]) arrow(c, z, k);
  for (const o of stage.obstacles) shape({ ...o, x: o.x + 5, y: o.y + 7 }, 'rgba(43,34,51,0.28)');
  for (const o of stage.obstacles) {
    shape(o, BLOCK[o.kind] ?? '#6d7f9c');
    if (o.jet) shape({ x: o.x + o.w / 2, y: o.y + o.h / 2, rx: o.w * 0.4, ry: o.h * 0.4 }, '#5fc0ee');
    if (o.climb && o.kind === 'climbtree') shape({ x: o.x + o.w / 2, y: o.y + o.h / 2, rx: 11, ry: 11 }, '#ffd04a');
  }
  for (const z of stage.zones) if (z.look) shape(z, ZONE[z.look]);
  c.restore();
}

// 矢印を置く位置（通り道の長さに対する割合）。浮き島などに重なる所は避ける
export const flowMarks = (stage, z) => (z.kind === 'gust' ? [0.2, 0.5, 0.8] : [0.16, 0.34, 0.66, 0.84]).filter((k) => {
  const [x, y] = [z.x + z.w * (z.flow.x ? k : 0.5), z.y + z.h * (z.flow.y ? k : 0.5)];
  return stage.obstacles.every((o) => x + 15 < o.x || x - 15 > o.x + o.w || y + 15 < o.y || y - 15 > o.y + o.h);
});

// 撮った写真を貼り、写真では読み取りにくい、流れと風の向きを矢印で示す
export function drawStagePhoto(c, stage, photo, w, h) {
  c.drawImage(photo, 0, 0, w, h);
  c.save();
  onto(c, stage, w, h);
  c.fillStyle = 'rgba(92,190,240,0.34)'; // 突風の通り道は床と見分けがつかないので、帯で示す
  for (const z of stage.zones) if (z.kind === 'gust') { c.beginPath(); c.roundRect(z.x, z.y, z.w, z.h, 10); c.fill(); }
  c.lineJoin = 'round';
  c.lineWidth = 7;
  c.strokeStyle = 'rgba(24,52,84,0.75)';
  c.fillStyle = '#ffffff';
  for (const z of stage.zones) if (z.flow) for (const k of flowMarks(stage, z)) { arrow(c, z, k); c.stroke(); c.fill(); }
  c.restore();
}
