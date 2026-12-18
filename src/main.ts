import * as Phaser from 'phaser';
import { playAcrossWindows } from './net/localWindows';
import { SelectScene } from './scenes/SelectScene';
import { FightScene, VIEW_H, VIEW_W } from './scenes/FightScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // Rendered at double size, with the camera zoomed to match, so it stays crisp when scaled up.
  width: VIEW_W * 2,
  height: VIEW_H * 2,
  backgroundColor: '#8fd0ee',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  audio: { noAudio: true }, // Sounds are made in src/audio, without Phaser.
  scene: [SelectScene, FightScene],
});

// Handy for poking at state from the browser console.
if (import.meta.env.DEV) {
  Object.assign(window, { game });
  const params = new URLSearchParams(location.search);
  if (params.has('net'))
    game.events.once('ready', () =>
      playAcrossWindows(params, (online) => {
        game.scene.stop('select');
        game.scene.start('fight', { online });
      }),
    );
}
