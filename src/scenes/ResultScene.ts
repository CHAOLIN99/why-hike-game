import Phaser from 'phaser';
import { PAL } from '../art/palette';
import { sound } from '../audio/sound';
import { mountain, type MountainId } from '../game/mountains';
import { ITEMS, type ItemId } from '../game/items';
import { payout, type RunResult } from '../game/run';
import { persist, save } from '../game/save';
import { button, card, centre, coins, keyHint, text } from '../ui/widgets';

/** Shows how the climb went, pays out coins once, and returns to base camp. */
export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(data: { result: RunResult; mountainId: MountainId }): void {
    centre(this);
    const r = data.result;
    const m = mountain(data.mountainId);
    const pay = payout(r, m);
    save.coins += pay.total;
    save.runs += 1;
    save.bestM[m.name] = Math.max(save.bestM[m.name] ?? 0, r.reachedM);
    if (r.summited && !save.summits.includes(m.name)) save.summits.push(m.name);
    persist();

    this.cameras.main.setBackgroundColor(PAL.bg);
    sound.quiet();
    const title = r.rescued ? (r.summited ? 'Summit, then a rescue' : 'Rescued') : r.summited ? 'Summit and safe return' : 'You turned back';
    text(this, 40, 30, 'Why Hike?', 26, PAL.deep, '600');
    text(this, 40, 66, `${m.name} · ${m.route}`, 15, PAL.muted);

    card(this, 340, 130, 600, 470);
    text(this, 380, 160, title, 24, PAL.deep, '600');
    const hours = Math.floor(r.hours);
    const mins = Math.round((r.hours - hours) * 60);
    text(this, 380, 200, `Highest point ${r.reachedM.toLocaleString('en-US')} m · ${hours} h ${mins} min on the mountain`, 14, PAL.muted);

    let y = 250;
    for (const [label, amount] of pay.lines) {
      text(this, 380, y, label, 15, PAL.deep);
      text(this, 900, y, `${amount > 0 ? '+' : ''}${amount}`, 15, PAL.deep, '600').setOrigin(1, 0);
      y += 30;
    }
    const g = this.add.graphics();
    g.lineStyle(1, PAL.sky, 1);
    g.lineBetween(380, y + 4, 900, y + 4);
    text(this, 380, y + 16, 'Coins earned', 16, PAL.deep, '600');
    text(this, 900, y + 16, `${pay.total}`, 16, PAL.deep, '600').setOrigin(1, 0);

    const lost = (Object.entries(r.lost) as [ItemId, number][]).map(([id, n]) => `${ITEMS[id].name} × ${n}`);
    if (lost.length) text(this, 380, y + 56, `Lost in the rescue: ${lost.join(', ')}`, 13, PAL.muted);
    text(this, 380, 520, `You now have ${coins(save.coins)}.`, 14, PAL.muted);

    button(this, 380, 544, 240, 40, `Back to base camp${keyHint('  (Enter)')}`, () => this.scene.start('BaseCamp'), { primary: true });
    this.input.keyboard!.once('keydown-ENTER', () => this.scene.start('BaseCamp'));
  }
}
