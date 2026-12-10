import Phaser from 'phaser';
import { drawHiker, HIKERS } from '../art/hiker';
import { drawItemIcon } from '../art/icons';
import { PAL } from '../art/palette';
import { sound } from '../audio/sound';
import { FUJI } from '../game/fuji';
import { CONSUMABLES, ITEMS, packCapacity, packWeight, SHOP_ORDER, type ItemId } from '../game/items';
import { persist, save } from '../game/save';
import { blockLabel, rollWeather, type DayWeather } from '../game/weather';
import { button, card, meter, text } from '../ui/widgets';

const VIEW_W = 1280;

/** Pick a hiker, shop, check the pack and the forecast, then start the climb. */
export class BaseCampScene extends Phaser.Scene {
  private ui?: Phaser.GameObjects.Container;
  private weather!: DayWeather;

  constructor() {
    super('BaseCamp');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PAL.bg);
    sound.quiet();
    // One forecast per day: it stays the same until a climb uses it.
    this.weather = (this.registry.get('weather') as DayWeather | undefined) ?? rollWeather();
    this.registry.set('weather', this.weather);
    this.input.keyboard!.on('keydown-ENTER', () => this.startClimb());
    this.render();
  }

  private startClimb(): void {
    this.scene.start('Climb', { weather: this.weather });
  }

  private buy(id: ItemId): void {
    const item = ITEMS[id];
    if (save.coins < item.price) return;
    save.coins -= item.price;
    if (item.kind === 'gear') save.gear.push(id);
    else save.pack[id] = (save.pack[id] ?? 0) + 1;
    persist();
    sound.sfx('coin');
    this.render();
  }

  private render(): void {
    this.ui?.destroy();
    const ui = this.add.container();
    this.ui = ui;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      ui.add(o);
      return o;
    };

    add(text(this, 40, 30, 'Why Hike?', 26, PAL.deep, '600'));
    add(text(this, 40, 66, `Base camp · ${FUJI.name}, ${FUJI.route} 5th Station, ${FUJI.startM.toLocaleString('en-US')} m`, 15, PAL.muted));
    add(text(this, VIEW_W - 40, 34, `${save.coins} coins`, 18, PAL.deep, '600').setOrigin(1, 0));

    this.renderHikers(add);
    this.renderShop(add);
    this.renderPack(add);

    const summited = save.summits.includes(FUJI.name);
    add(
      text(
        this,
        40,
        640,
        summited
          ? 'You have summited Mount Fuji. Kilimanjaro is next (not built yet).'
          : 'Summit Mount Fuji to unlock Kilimanjaro, then Mont Blanc, the Matterhorn, Aconcagua, Denali, K2 and Everest.',
        13,
        PAL.muted,
      ),
    );
    add(text(this, VIEW_W - 40, 60, 'M turns sound on or off', 12, PAL.muted).setOrigin(1, 0));
    add(button(this, 860, 628, 380, 48, 'Start the climb  (Enter)', () => this.startClimb(), { primary: true }));
  }

  private renderHikers(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const x = 40;
    add(text(this, x, 110, 'Hiker', 17, PAL.deep, '600'));
    HIKERS.forEach((h, i) => {
      const y = 140 + i * 112;
      const selected = save.hiker === i;
      add(card(this, x, y, 320, 100, selected));
      const g = add(this.add.graphics());
      drawHiker(g, h, { phase: 0, move: 0, airborne: false, vy: 0 });
      g.setPosition(x + 44, y + 86).setScale(h.scale);
      add(text(this, x + 90, y + 26, h.name, 16, PAL.deep, '600'));
      add(text(this, x + 90, y + 52, h.perk, 13, PAL.muted));
      if (!selected) {
        const zone = add(this.add.zone(x, y, 320, 100).setOrigin(0).setInteractive({ cursor: 'pointer' }));
        zone.on('pointerup', () => {
          save.hiker = i;
          persist();
          this.render();
        });
      }
    });
  }

  private renderShop(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const x = 380;
    add(text(this, x, 110, 'Shop', 17, PAL.deep, '600'));
    add(card(this, x, 140, 460, 436));
    SHOP_ORDER.forEach((id, i) => {
      const item = ITEMS[id];
      const y = 154 + i * 52;
      drawItemIcon(add(this.add.graphics()), id, x + 16, y + 6);
      add(text(this, x + 60, y + 4, item.name, 15, PAL.deep, '600'));
      add(text(this, x + 60, y + 24, item.desc, 12, PAL.muted));
      add(text(this, x + 330, y + 12, `${item.price}`, 15, PAL.deep, '600').setOrigin(1, 0));
      const owned = item.kind === 'gear' && save.gear.includes(id);
      if (owned) add(text(this, x + 400, y + 12, 'Owned', 13, PAL.muted).setOrigin(0.5, 0));
      else add(button(this, x + 346, y + 6, 96, 32, 'Buy', () => this.buy(id), { enabled: save.coins >= item.price }));
    });
  }

  private renderPack(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const x = 860;
    const trait = HIKERS[save.hiker].trait;
    add(text(this, x, 110, 'Your pack', 17, PAL.deep, '600'));
    add(card(this, x, 140, 380, 250));

    const lines = CONSUMABLES.filter((id) => (save.pack[id] ?? 0) > 0).map((id) => `${ITEMS[id].name} × ${save.pack[id]}`);
    const gear = save.gear.map((id) => ITEMS[id].name);
    add(text(this, x + 20, 156, lines.length ? lines.join('\n') : 'Nothing to eat or drink yet.', 14, PAL.deep).setLineSpacing(6));
    add(text(this, x + 20, 290, gear.length ? `Wearing: ${gear.join(', ')}` : 'No extra gear.', 13, PAL.muted));

    const kg = packWeight(save.pack, save.gear);
    const cap = packCapacity(trait);
    const g = add(this.add.graphics());
    meter(g, x + 20, 328, 340, 10, kg / cap, kg > cap * 0.7 ? PAL.deep : PAL.steel);
    add(text(this, x + 20, 346, `${kg.toFixed(1)} of ${cap.toFixed(1)} kg${kg > cap * 0.7 ? ' · heavy: you will move slower' : ''}`, 13, PAL.muted));

    // Forecast: chance of rain per 2-hour block. It is right most of the time, not always.
    add(text(this, x, 410, 'Forecast for today', 17, PAL.deep, '600'));
    add(card(this, x, 440, 380, 160));
    const fg = add(this.add.graphics());
    this.weather.forecast.forEach((p, i) => {
      const bx = x + 20 + i * 39;
      fg.fillStyle(PAL.sky, 0.25);
      fg.fillRoundedRect(bx, 462, 30, 80, 6);
      fg.fillStyle(PAL.steel, 1);
      fg.fillRoundedRect(bx, 462 + 80 * (1 - p / 100), 30, Math.max(6, (80 * p) / 100), 6);
      add(text(this, bx + 15, 548, blockLabel(i).slice(0, 2), 11, PAL.muted).setOrigin(0.5, 0));
    });
    add(text(this, x + 20, 572, 'Bars show the chance of rain from 06:00 to 24:00.', 12, PAL.muted));
  }
}
