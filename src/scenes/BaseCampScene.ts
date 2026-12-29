import Phaser from 'phaser';
import { drawHiker, HIKERS, makeHiker, STANDING } from '../art/hiker';
import { itemIcon } from '../art/icons';
import { paint } from '../art/paint';
import { mix, PAL } from '../art/palette';
import { sound, toggleSound } from '../audio/sound';
import { isUnlocked, missingGear, mountain, MOUNTAINS, type MountainId } from '../game/mountains';
import { drawPeak, PEAKS } from '../art/peaks';
import { makeSky } from '../art/scenery';
import { carried, fits, ITEMS, packCapacity, packWeight, shopItems, wear, wornGear, type ItemId } from '../game/items';
import { save } from '../game/save';
import { blockLabel, rollWeather, type DayWeather } from '../game/weather';
import { button, card, centre, coins, keyHint, meter, metres, realMountain, text, title, VIEW_W } from '../ui/widgets';

type Add = <T extends Phaser.GameObjects.GameObject>(o: T) => T;

/** Pick a hiker, shop, check the pack and the forecast, then start the climb. */
export class BaseCampScene extends Phaser.Scene {
  private ui?: Phaser.GameObjects.Container;
  private weather!: DayWeather;
  /** The mountain shown in the picker: it may be one still locked. */
  private viewing!: MountainId;
  private shopTab: 'supplies' | 'gear' = 'supplies';

  constructor() {
    super('BaseCamp');
  }

  create(): void {
    centre(this);
    this.cameras.main.setBackgroundColor(PAL.bg);
    makeSky(this);
    sound.quiet();
    // One forecast per day: it stays the same until a climb uses it.
    this.weather = (this.registry.get('weather') as DayWeather | undefined) ?? rollWeather();
    this.registry.set('weather', this.weather);
    this.viewing = save.mountain;
    this.input.keyboard!.on('keydown-ENTER', () => this.startClimb());
    this.input.keyboard!.on('keydown-ESC', () => this.scene.start('Title'));
    this.input.keyboard!.on('keydown-LEFT', () => this.browse(-1));
    this.input.keyboard!.on('keydown-RIGHT', () => this.browse(1));
    this.input.keyboard!.on('keydown-M', () => this.render()); // keep the Sound button's label true
    this.render();
  }

  private startClimb(): void {
    if (this.viewing !== save.mountain || missingGear(mountain(save.mountain), save.gear).length) return;
    this.scene.start('Climb', { weather: this.weather, mountainId: save.mountain });
  }

  private buy(id: ItemId): void {
    const item = ITEMS[id];
    if (save.coins < item.price || !fits(save.pack, save.gear, HIKERS[save.hiker].trait, id)) return;
    save.coins -= item.price;
    if (item.kind === 'gear') save.gear = wear(save.gear, id);
    else save.pack[id] = (save.pack[id] ?? 0) + 1;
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

    add(title(this, 40, 28, 'Why Hike?', 28));
    const m = mountain(save.mountain);
    add(text(this, 40, 66, `Base camp · ${m.name}, ${m.startName}, ${metres(m.startM)}`, 15, PAL.muted));
    add(text(this, VIEW_W - 40, 34, coins(save.coins), 18, PAL.deep, '600').setOrigin(1, 0));

    this.renderHikers(add);
    this.renderShop(add);
    this.renderPack(add);

    this.renderPeaks(add);
    add(button(this, VIEW_W - 350, 62, 150, 28, `Title${keyHint(' (Esc)')}`, () => this.scene.start('Title')));
    add(button(this, VIEW_W - 190, 62, 150, 28, `Sound ${save.muted ? 'off' : 'on'}${keyHint(' (M)')}`, () => {
      toggleSound();
      this.render();
    }));
    const missing = missingGear(m, save.gear).map((id) => ITEMS[id].name.toLowerCase());
    const locked = this.viewing !== save.mountain;
    const label = locked ? 'Locked' : missing.length ? `You need ${missing.join(', ')}` : `Start the climb${keyHint('  (Enter)')}`;
    add(button(this, 860, 628, 380, 48, label, () => this.startClimb(), { primary: true, enabled: !locked && !missing.length }));
  }

  /** One mountain at a time, in climbing order: browse with the arrows; an open one becomes the next climb. */
  private renderPeaks(add: Add): void {
    const i = MOUNTAINS.findIndex((m) => m.id === this.viewing);
    const m = MOUNTAINS[i];
    const p = PEAKS[m.peak];
    const open = isUnlocked(m, save.summits);
    const x = 40;
    const y = 604;
    add(card(this, x, y, 780, 72));
    add(button(this, x + 12, y + 18, 40, 36, '‹', () => this.browse(-1), { enabled: i > 0 }));
    add(button(this, x + 728, y + 18, 40, 36, '›', () => this.browse(1), { enabled: i < MOUNTAINS.length - 1 }));
    add(drawPeak(this, p, 36).setScrollFactor(1).setPosition(x + 140, y + 60).setAlpha(open ? 1 : 0.5));
    add(title(this, x + 190, y + 12, m.name, 19).setAlpha(open ? 1 : 0.55));
    add(text(this, x + 190, y + 40, `${metres(m.summitM)} · ${p.country} · ${m.route}`, 13, PAL.muted));
    const status = !open ? `Locked: summit ${mountain(m.unlockAfter!).name} first` : save.summits.includes(m.name) ? 'Summited' : 'Not yet summited';
    add(text(this, x + 712, y + 14, status, 13, open ? PAL.deep : PAL.muted, '600').setOrigin(1, 0));
    add(realMountain(this, m, x, y + 78, 300, 32));
    add(text(this, x + 316, y + 86, m.link.label, 13, PAL.muted));
    // Where this mountain sits in the climb order: filled dots are summits, the ringed one is shown.
    const g = add(this.add.graphics());
    MOUNTAINS.forEach((o, k) => {
      const dx = x + 712 - (MOUNTAINS.length - 1 - k) * 16;
      g.fillStyle(save.summits.includes(o.name) ? PAL.green : PAL.card, 1).fillCircle(dx, y + 50, 4);
      g.lineStyle(k === i ? 2 : 1, k === i ? PAL.deep : PAL.stone, 1).strokeCircle(dx, y + 50, k === i ? 6 : 4);
    });
  }

  private browse(step: number): void {
    const next = MOUNTAINS[MOUNTAINS.findIndex((m) => m.id === this.viewing) + step];
    if (!next) return;
    this.viewing = next.id;
    if (isUnlocked(next, save.summits)) save.mountain = next.id;
    this.render();
  }

  private renderHikers(add: Add): void {
    const x = 40;
    add(title(this, x, 110, 'Hiker', 19));
    HIKERS.forEach((h, i) => {
      const y = 140 + i * 112;
      const selected = save.hiker === i;
      add(card(this, x, y, 320, 100, selected));
      const g = add(makeHiker(this));
      drawHiker(g, h, STANDING);
      g.setPosition(x + 44, y + 86).setScale(h.scale);
      add(text(this, x + 90, y + 20, h.name, 16, PAL.deep, '600'));
      add(text(this, x + 90, y + 46, `+ ${h.perk}`, 13, PAL.muted));
      add(text(this, x + 90, y + 66, `− ${h.drawback}`, 13, PAL.muted));
      if (!selected) {
        const zone = add(this.add.zone(x, y, 320, 100).setOrigin(0).setInteractive({ cursor: 'pointer' }));
        zone.on('pointerup', () => {
          save.hiker = i;
          this.render();
        });
      }
    });
  }

  private renderShop(add: Add): void {
    const x = 380;
    add(title(this, x, 110, 'Shop', 19));
    add(card(this, x, 140, 460, 455));
    const gearTab = this.shopTab === 'gear';
    for (const [i, tab, label] of [[0, 'supplies', 'Food & aid'], [1, 'gear', 'Gear']] as const) {
      add(button(this, x + 20 + i * 215, 154, 205, 32, label, () => { this.shopTab = tab; this.render(); }, { primary: tab === this.shopTab }));
    }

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
      add(itemIcon(this, id, tx + 47, ty + 5).setScale(1.12));
      add(text(this, tx + 65, ty + 46, item.name, 13, PAL.deep, '600').setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(118));
      const room = fits(save.pack, save.gear, HIKERS[save.hiker].trait, id);
      add(button(this, tx + 15, ty + 84, 100, 28, room ? `Buy · ${item.price}` : 'Pack full', () => this.buy(id), { enabled: room && save.coins >= item.price }));
    });
  }

  private renderPack(add: Add): void {
    const x = 860;
    const trait = HIKERS[save.hiker].trait;
    add(title(this, x, 110, 'Your pack', 19));
    add(card(this, x, 140, 380, 250));

    const lines = carried(save.pack).map((id) => `${ITEMS[id].name} × ${save.pack[id]}`);
    // Two columns, so every kind of food, drink and medicine fits above the gear line.
    add(text(this, x + 20, 156, lines.length ? lines.slice(0, 3).join('\n') : 'Nothing to eat or drink yet.', 14, PAL.deep).setLineSpacing(6));
    add(text(this, x + 190, 156, lines.slice(3).join('\n'), 14, PAL.deep).setLineSpacing(6));
    add(text(this, x + 20, 280, wornGear(save.gear), 13, PAL.muted).setWordWrapWidth(340));

    const kg = packWeight(save.pack, save.gear);
    const cap = packCapacity(trait, save.gear);
    add(meter(this, x + 20, 328, 340, 10, kg / cap, kg > cap * 0.7 ? PAL.rust : PAL.leaf));
    add(text(this, x + 20, 346, `${kg.toFixed(1)} of ${cap.toFixed(1)} kg${kg > cap * 0.7 ? ' · heavy: you will move slower' : ''}`, 13, PAL.muted));

    // Forecast: chance of rain per 2-hour block, and wind, fog or storms. Right most of the time, not always.
    add(title(this, x, 410, 'Forecast for today', 19));
    add(card(this, x, 440, 380, 160));
    add(paint(this, { x: 0, y: 0, w: 360, h: 84 }, (b) => {
      this.weather.forecast.forEach((p, i) => {
        const bx = 2 + i * 39;
        b.fillStyle(PAL.sky, 0.5).fillRoundedRect(bx, 2, 30, 80, 6);
        const h = Math.max(6, (80 * p) / 100);
        b.fillStyle(mix(PAL.navy, PAL.ice, 0.35), 1).fillRoundedRect(bx, 82 - h, 30, h, Math.min(6, h / 2));
        b.lineStyle(1, PAL.navy, 0.6).strokeRoundedRect(bx, 2, 30, 80, 6);
      });
    }).setPosition(x + 18, 460));
    this.weather.forecast.forEach((_, i) => {
      const bx = x + 20 + i * 39;
      add(text(this, bx + 15, 548, blockLabel(i).slice(0, 2), 11, PAL.muted).setOrigin(0.5, 0));
      const look = this.weather.outlook[i];
      if (look !== 'sun') add(text(this, bx + 15, 447, look, 10, PAL.deep, '600').setOrigin(0.5, 0));
    });
    add(text(this, x + 20, 572, 'Chance of rain (snow up high), 06:00 to 24:00.', 12, PAL.muted));
  }
}
