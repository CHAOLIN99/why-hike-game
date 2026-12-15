import Phaser from 'phaser';
import { drawHiker, HIKERS } from '../art/hiker';
import { drawItemIcon } from '../art/icons';
import { PAL } from '../art/palette';
import { sound, toggleSound } from '../audio/sound';
import { isUnlocked, missingGear, mountain, MOUNTAINS } from '../game/mountains';
import { PEAKS } from '../art/peaks';
import { CONSUMABLES, ITEMS, packCapacity, packWeight, shopItems, wear, type ItemId } from '../game/items';
import { persist, save } from '../game/save';
import { blockLabel, rollWeather, type DayWeather } from '../game/weather';
import { button, card, coins, meter, text } from '../ui/widgets';

const VIEW_W = 1280;

type Add = <T extends Phaser.GameObjects.GameObject>(o: T) => T;

/** Pick a hiker, shop, check the pack and the forecast, then start the climb. */
export class BaseCampScene extends Phaser.Scene {
  private ui?: Phaser.GameObjects.Container;
  private weather!: DayWeather;
  private shopTab: 'supplies' | 'gear' = 'supplies';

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
    if (missingGear(mountain(save.mountain), save.gear).length) return;
    this.scene.start('Climb', { weather: this.weather, mountainId: save.mountain });
  }

  private buy(id: ItemId): void {
    const item = ITEMS[id];
    if (save.coins < item.price) return;
    save.coins -= item.price;
    if (item.kind === 'gear') save.gear = wear(save.gear, id);
    else save.pack[id] = (save.pack[id] ?? 0) + 1;
    persist();
    sound.sfx('coin');
    this.render();
  }

  private render(): void {
    this.ui?.destroy();
    const ui = this.add.container();
    this.ui = ui;
    const add: Add = (o) => {
      ui.add(o);
      return o;
    };

    add(text(this, 40, 30, 'Why Hike?', 26, PAL.deep, '600'));
    const m = mountain(save.mountain);
    add(text(this, 40, 66, `Base camp · ${m.name}, ${m.startName}, ${m.startM.toLocaleString('en-US')} m`, 15, PAL.muted));
    add(text(this, VIEW_W - 40, 34, coins(save.coins), 18, PAL.deep, '600').setOrigin(1, 0));

    this.renderHikers(add);
    this.renderShop(add);
    this.renderPack(add);

    this.renderPeaks(add);
    add(button(this, VIEW_W - 190, 62, 150, 28, 'Sound on / off (M)', toggleSound));
    const missing = missingGear(m, save.gear).map((id) => ITEMS[id].name.toLowerCase());
    const label = missing.length ? `You need ${missing.join(', ')}` : 'Start the climb  (Enter)';
    add(button(this, 860, 628, 380, 48, label, () => this.startClimb(), { primary: true, enabled: !missing.length }));
  }

  /** The famous peaks in climbing order: pick a built, unlocked one to climb next. */
  private renderPeaks(add: Add): void {
    PEAKS.forEach((p, i) => {
      const x = 40 + i * 98;
      const y = 600;
      const m = MOUNTAINS.find((mt) => mt.peak === i);
      const open = !!m && isUnlocked(m, save.summits);
      const selected = !!m && save.mountain === m.id;
      const status = !m ? 'Later' : !open ? 'Locked' : save.summits.includes(m.name) ? 'Summited' : selected ? 'Climbing' : 'Open';
      add(card(this, x, y, 92, 64, selected)).setAlpha(m ? 1 : 0.55);
      add(text(this, x + 46, y + 12, p.name.replace('Mount ', ''), 13, PAL.deep, '600').setOrigin(0.5, 0).setAlpha(m ? 1 : 0.55));
      add(text(this, x + 46, y + 30, `${p.summitM.toLocaleString('en-US')} m`, 11, PAL.muted).setOrigin(0.5, 0));
      add(text(this, x + 46, y + 45, status, 11, selected ? PAL.deep : PAL.muted, selected ? '600' : '400').setOrigin(0.5, 0));
      if (m && open && !selected) {
        add(this.add.zone(x, y, 92, 64).setOrigin(0).setInteractive({ cursor: 'pointer' })).on('pointerup', () => {
          save.mountain = m.id;
          persist();
          this.render();
        });
      }
    });
  }

  private renderHikers(add: Add): void {
    const x = 40;
    add(text(this, x, 110, 'Hiker', 17, PAL.deep, '600'));
    HIKERS.forEach((h, i) => {
      const y = 140 + i * 112;
      const selected = save.hiker === i;
      add(card(this, x, y, 320, 100, selected));
      const g = add(this.add.graphics());
      drawHiker(g, h, { phase: 0, move: 0, airborne: false, vy: 0 });
      g.setPosition(x + 44, y + 86).setScale(h.scale);
      add(text(this, x + 90, y + 20, h.name, 16, PAL.deep, '600'));
      add(text(this, x + 90, y + 46, `+ ${h.perk}`, 13, PAL.muted));
      add(text(this, x + 90, y + 66, `− ${h.drawback}`, 13, PAL.muted));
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

  private renderShop(add: Add): void {
    const x = 380;
    add(text(this, x, 110, 'Shop', 17, PAL.deep, '600'));
    add(card(this, x, 140, 460, 455));
    const gearTab = this.shopTab === 'gear';
    const tab = (i: number, label: string, gear: boolean) =>
      add(button(this, x + 20 + i * 215, 154, 205, 32, label, () => { this.shopTab = gear ? 'gear' : 'supplies'; this.render(); }, { primary: gear === gearTab }));
    tab(0, 'Food & aid', false);
    tab(1, 'Gear', true);

    const needed = missingGear(mountain(save.mountain), save.gear);
    const items = shopItems(save.gear).filter((id) => (ITEMS[id].kind === 'gear') === gearTab);
    const hint = 'Point at or tap an item to see what it does.';
    const detail = add(text(this, x + 230, 580, items.length ? hint : 'You have all the gear.', 13, PAL.muted).setOrigin(0.5));
    items.forEach((id, i) => {
      const item = ITEMS[id];
      const tx = x + 20 + (i % 3) * 145;
      const ty = 196 + Math.floor(i / 3) * 124;
      add(card(this, tx, ty, 130, 116, needed.includes(id)));
      const show = () => detail.setText(`${item.name}: ${item.desc}${needed.includes(id) ? ` · needed for ${mountain(save.mountain).name}` : ''}`);
      add(this.add.zone(tx, ty, 130, 116).setOrigin(0).setInteractive()).on('pointerover', show).on('pointerup', show);
      drawItemIcon(add(this.add.graphics()).setPosition(tx + 49, ty + 6), id, 0, 0);
      add(text(this, tx + 65, ty + 46, item.name, 13, PAL.deep, '600').setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(118));
      add(button(this, tx + 15, ty + 84, 100, 28, `Buy · ${item.price}`, () => this.buy(id), { enabled: save.coins >= item.price }));
    });
  }

  private renderPack(add: Add): void {
    const x = 860;
    const trait = HIKERS[save.hiker].trait;
    add(text(this, x, 110, 'Your pack', 17, PAL.deep, '600'));
    add(card(this, x, 140, 380, 250));

    const lines = CONSUMABLES.filter((id) => (save.pack[id] ?? 0) > 0).map((id) => `${ITEMS[id].name} × ${save.pack[id]}`);
    // Short names, wrapped: with every piece of gear the full names run off the screen.
    const gear = save.gear.map((id) => ITEMS[id].short);
    // Two columns, so every kind of food, drink and medicine fits above the gear line.
    add(text(this, x + 20, 156, lines.length ? lines.slice(0, 3).join('\n') : 'Nothing to eat or drink yet.', 14, PAL.deep).setLineSpacing(6));
    add(text(this, x + 190, 156, lines.slice(3).join('\n'), 14, PAL.deep).setLineSpacing(6));
    add(text(this, x + 20, 280, gear.length ? `Wearing: ${gear.join(', ')}` : 'No extra gear.', 13, PAL.muted).setWordWrapWidth(340));

    const kg = packWeight(save.pack, save.gear);
    const cap = packCapacity(trait, save.gear);
    const g = add(this.add.graphics());
    meter(g, x + 20, 328, 340, 10, kg / cap, kg > cap * 0.7 ? PAL.deep : PAL.steel);
    add(text(this, x + 20, 346, `${kg.toFixed(1)} of ${cap.toFixed(1)} kg${kg > cap * 0.7 ? ' · heavy: you will move slower' : ''}`, 13, PAL.muted));

    // Forecast: chance of rain per 2-hour block, and wind, fog or storms. Right most of the time, not always.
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
      const look = this.weather.outlook[i];
      if (look !== 'sun') add(text(this, bx + 15, 447, look, 10, PAL.deep, '600').setOrigin(0.5, 0));
    });
    add(text(this, x + 20, 572, 'Chance of rain (snow up high), 06:00 to 24:00.', 12, PAL.muted));
  }
}
