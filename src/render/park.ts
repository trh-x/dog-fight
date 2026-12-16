import type * as Phaser from 'phaser';

const VIEW_W = 960;

/** The park every fight happens in. */
export function drawPark(g: Phaser.GameObjects.Graphics): void {
  g.fillGradientStyle(0x6fc3ea, 0x6fc3ea, 0xd8f1f7, 0xd8f1f7).fillRect(-20, -20, VIEW_W + 40, 380);
  g.fillStyle(0xfff3c4).fillCircle(760, 130, 36);
  g.fillStyle(0xffffff);
  for (const [x, y] of [[170, 140], [520, 110], [880, 175]])
    g.fillEllipse(x, y, 90, 26).fillEllipse(x - 18, y - 12, 44, 30).fillEllipse(x + 16, y - 15, 50, 36);
  g.fillStyle(0x9ccf8b).fillEllipse(220, 400, 700, 220).fillEllipse(760, 410, 760, 190);
  for (const [x, s] of [[90, 1], [330, 0.75], [640, 0.8], [870, 1.1]]) {
    g.fillStyle(0x7a5536).fillRect(x - 7 * s, 400 - 100 * s, 14 * s, 100 * s);
    g.fillStyle(0x4f9a50).fillCircle(x, 400 - 130 * s, 42 * s).fillCircle(x - 28 * s, 400 - 105 * s, 30 * s).fillCircle(x + 28 * s, 400 - 105 * s, 32 * s);
  }
  g.fillStyle(0xf4ead6);
  for (let x = -10; x < VIEW_W + 20; x += 34) g.fillRect(x, 352, 20, 62).fillTriangle(x, 352, x + 20, 352, x + 10, 340);
  g.fillStyle(0xe2d4b8).fillRect(-20, 368, VIEW_W + 40, 8).fillRect(-20, 396, VIEW_W + 40, 8);
  g.fillStyle(0x6db65a).fillRect(-20, 412, VIEW_W + 40, 160);
  g.fillStyle(0x5da54c).fillRect(-20, 470, VIEW_W + 40, 110);
  g.fillStyle(0x4b8c3e).fillRect(-20, 508, VIEW_W + 40, 60);
}
