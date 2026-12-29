// ステージ選択の見取り図。ロジックのステージ定義から、そのまま上から見た図を描く。
const BASE = { schoolyard: '#e2bd80', park: '#9ccf74', gym: '#ddae6c' };
const ZONE = { bush: '#4f9d48', curtain: '#c4352f', puddle: '#6fc3ec', pond: '#3f9fce', sandbox: '#f7e2a6', wax: '#d8f1fa', mat: '#6aa3e0', spring: '#ef5b50' };
const BLOCK = {
  shed: '#d9584a', kiosk: '#ef5b50', hedge: '#3d8a3c', tree: '#2f7a38', climbtree: '#69c05a', gym: '#f3b53a', chute: '#ff9a4d', podium: '#f4f6fa', ramp: '#c98a5a',
  spinner: '#c08bff', tires: '#4f9be6', flowers: '#ff7f98', fountain: '#eef6fb', bridge: '#c5794a', bench: '#a8643c', stage: '#a5663a', seat: '#5f86b8',
  panel: '#4b5872', vault: '#fff3d6', lockers: '#5f86b8', cart: '#ff8a3c', divider: '#38b28a',
};

export function drawStageMap(c, stage, w, h) {
  const b = stage.bounds;
  c.save();
  c.scale(w / b.w, h / b.h);
  c.translate(-b.x, -b.y);
  c.fillStyle = BASE[stage.id];
  c.fillRect(b.x, b.y, b.w, b.h);
  const shape = (o, color) => {
    c.fillStyle = color;
    c.beginPath();
    if (o.rx) c.ellipse(o.x, o.y, o.rx, o.ry, 0, 0, 6.3);
    else if (o.round || o.kind === 'climbtree' || o.kind === 'tree') c.ellipse(o.x + o.w / 2, o.y + o.h / 2, o.w * 0.62, o.h * 0.62, 0, 0, 6.3);
    else c.roundRect(o.x, o.y, o.w, o.h, 7);
    c.fill();
  };
  for (const z of stage.zones) if (z.kind !== 'canopy' && !z.look) shape(z, ZONE[z.kind]);
  for (const o of stage.obstacles) shape({ ...o, x: o.x + 5, y: o.y + 7 }, 'rgba(43,34,51,0.28)');
  for (const o of stage.obstacles) {
    shape(o, BLOCK[o.kind] ?? '#6d7f9c');
    if (o.jet) shape({ x: o.x + o.w / 2, y: o.y + o.h / 2, rx: o.w * 0.4, ry: o.h * 0.4 }, '#5fc0ee');
    if (o.climb && o.kind === 'climbtree') shape({ x: o.x + o.w / 2, y: o.y + o.h / 2, rx: 11, ry: 11 }, '#ffd04a');
  }
  for (const z of stage.zones) if (z.look) shape(z, ZONE[z.look]);
  c.restore();
}
