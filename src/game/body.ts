import type { Effect } from './items';

/** Hiker perks and drawbacks (see HIKERS in src/art/hiker.ts). */
export type Trait = 'warm' | 'fast' | 'efficient' | 'medic';

/** Stats run 0..100, except wet, which runs 0..1. */
export interface Body {
  health: number;
  hunger: number;
  thirst: number;
  stamina: number;
  wet: number;
  /** The altitude (m) the body is used to; above it, altitude sickness builds. */
  ceilingM: number;
  /** Altitude sickness, 0..1: a headache from 0.3, real sickness that costs health from 0.7. */
  ams: number;
  /** Body temperature, 0..100: comfortable from 35 to 65 (see WARM_BAND). */
  warmth: number;
  /** Game hours on foot since the last night's sleep: long days in plain boots raise blisters. */
  dayWalkH: number;
  blisters: boolean;
  sprain: boolean;
  /** Maximum health lost to frostbite, for the rest of the climb. */
  frostbite: number;
  /** From untreated stream water: food and water drain twice as fast. */
  stomachBug: boolean;
}

export type Activity = 'sleep' | 'rest' | 'stand' | 'walk' | 'climb' | 'sprint';

export interface Conditions {
  /** Real seconds elapsed. */
  dtSec: number;
  /** Metres of trail height gained this tick (0 when level or going down). */
  gainM: number;
  activity: Activity;
  rain: boolean;
  /** Snow falling: rain above the snow line. */
  snow: boolean;
  wind: boolean;
  jacket: boolean;
  /** Strong sun (late morning to mid afternoon, no rain). */
  hot: boolean;
  /** Night, or high on the mountain. */
  cold: boolean;
  /** Between dusk and dawn. */
  night: boolean;
  /** Wearing the warm layer (the down jacket). */
  layers: boolean;
  /** In a hut or tent, or in a sleeping bag: out of the cold. */
  sheltered: boolean;
  /** Wearing the better boots. */
  boots: boolean;
  altitudeM: number;
  trait: Trait;
}

/** One real second is 1.5 game minutes, so a game hour lasts 40 s (slowed with the walk, so a climb takes the same game hours). */
export const GAME_MIN_PER_SEC = 1.5;

/** `ceilingM`: what the body is used to at the start; most climbs start used to 3,000 m. */
export const freshBody = (ceilingM = 3000): Body => ({ health: 100, hunger: 100, thirst: 100, stamina: 100, wet: 0, ceilingM, ams: 0, warmth: 50, dayWalkH: 0, blisters: false, sprain: false, frostbite: 0, stomachBug: false });

/** Comfortable body temperature; below SHIVER the hiker shivers, below HYPOTHERMIA it costs health, above OVERHEAT water drains twice as fast. */
export const WARM_BAND = [35, 65] as const;
export const SHIVER = 25;
export const HYPOTHERMIA = 10;
export const OVERHEAT = 85;

/** Walking speed multiplier from cold: shivering hands and stiff legs. */
export const warmthSpeed = (warmth: number) => (warmth < SHIVER ? 0.9 : 1);

/** Body temperature in a hut or tent. */
const SHELTERED = 50;

/**
 * The body temperature the hiker drifts towards: a mild day on the trail is 60. Thin cold
 * air takes 0.6 per 100 m above 2,000 m, night 15, wet clothes 15, wind chill 15, falling
 * snow 10; strong sun adds 15 (25 for the efficient hiker, who is weaker in the heat).
 * Climbing warms you, standing about cools you. The down jacket adds 35, so on a sunny
 * trail in it you overheat; the warm hiker holds 10 more out of the sun. In a hut or tent
 * you are comfortable.
 */
export function warmthTarget(c: Pick<Conditions, 'activity' | 'hot' | 'night' | 'wind' | 'snow' | 'layers' | 'sheltered' | 'altitudeM' | 'trait'>, wet: number): number {
  if (c.sheltered) return SHELTERED;
  const effort = { sleep: 0, rest: -5, stand: -5, walk: 0, climb: 10, sprint: 15 }[c.activity];
  return 60 - Math.max(0, c.altitudeM - 2000) * 0.006 - (c.night ? 15 : 0) - (wet > 0.5 ? 15 : 0) - (c.wind ? 15 : 0) - (c.snow ? 10 : 0) + (c.hot ? (c.trait === 'efficient' ? 25 : 15) : 0) + effort + (c.layers ? 35 : 0) + (c.trait === 'warm' && !c.hot ? 10 : 0);
}

/**
 * Bottled oxygen, worn from 7,000 m up as on Everest, makes the air feel 1,500 m lower
 * to the body: altitude sickness builds as if you were that much lower.
 */
export function feltAltitude(altitudeM: number, oxygen: boolean): number {
  return oxygen && altitudeM > 7000 ? altitudeM - 1500 : altitudeM;
}

/** Above this, the death zone, the body cannot acclimatize however long it sleeps. */
const DEATH_ZONE_M = 8000;

export const HEADACHE = 0.3;
export const SICK = 0.7;
/** HAPE / HACE: fluid on the lungs or brain, the severe end of altitude sickness, from 5,000 m up. */
const SEVERE = 0.9;
export const severeAms = (ams: number, altitudeM: number) => ams >= SEVERE && altitudeM >= 5000;
/** After this many hours on foot in a day without the better boots, blisters. */
const BLISTER_H = 6;
/** Frostbite: maximum health lost per game hour of hypothermia (half in the better boots), and its worst. */
const FROSTBITE_PER_H = 10;
const FROSTBITE_MAX = 60;
/** A landing that costs this much health also sprains an ankle. */
const SPRAIN_DMG = 8;

/** Walking speed multiplier from altitude sickness (down to 70% at its worst). */
export const amsSpeed = (ams: number) => 1 - 0.3 * ams;

const clamp = (v: number, hi = 100) => Math.max(0, Math.min(hi, v));
/** The game is for winding down, not for failing: hurt, tired or sick slows you, but health never runs out. */
export const HEALTH_FLOOR = 10;
const hurt = (v: number, hi: number) => Math.max(HEALTH_FLOOR, clamp(v, hi));
const maxHealth = (b: Body) => 100 - b.frostbite;

/** Walking speed multiplier from sore feet: blisters 90%, a sprained ankle 70%. A sprain also stops sprinting. */
export const feetSpeed = (b: Body) => (b.blisters ? 0.9 : 1) * (b.sprain ? 0.7 : 1);

/** Landing after a drop of `dropPx` pixels: a hard one hurts and can sprain an ankle. */
export function land(b: Body, dropPx: number, boots: boolean): Body {
  const dmg = fallDamage(dropPx, boots);
  return { ...b, health: hurt(b.health - dmg, maxHealth(b)), sprain: b.sprain || dmg >= SPRAIN_DMG };
}

/** Recovery needs some food and water in you. */
const fedAndWatered = (hunger: number, thirst: number) => hunger > 20 && thirst > 20;

/** The medic is the least fit: 10 less stamina at most. */
function maxStamina(b: Body, trait: Trait): number {
  return (b.hunger < 30 ? 85 : 100) - (trait === 'medic' ? 10 : 0);
}

/** Walking speed multiplier by hiker: the fast one 115%, the big warm one 93%. */
export const traitSpeed = (trait: Trait) => (trait === 'fast' ? 1.15 : trait === 'warm' ? 0.93 : 1);
/** Jump strength multiplier by hiker: the big warm one jumps 10% weaker. */
export const traitJump = (trait: Trait) => (trait === 'warm' ? 0.9 : 1);

// Per real second.
const STAMINA_RATE: Record<Activity, number> = { sleep: 20, rest: 14, stand: 7, walk: 3, climb: -1.5, sprint: -14 };
// Per game hour.
const ROADSIDE_HEAL_PER_H = 4;
const HUNGER_PER_H = 5;
const THIRST_PER_H = 8;
// Climbing is what burns energy: a full Fuji ascent (1,471 m) costs about 37 food and 51 water on top of the time drain.
const HUNGER_PER_M = 0.025;
const THIRST_PER_M = 0.035;

/** How the weather changes what hiking costs, relative to clear weather. Effects stack. */
export interface WeatherEffect {
  hunger: number;
  thirst: number;
  /** Stamina spent climbing and sprinting. */
  spend: number;
  /** Stamina recovered walking, standing and resting. */
  recover: number;
}

export function weatherEffect(c: Pick<Conditions, 'hot' | 'rain' | 'snow' | 'wind' | 'cold' | 'trait'>): WeatherEffect {
  const e = { hunger: 1, thirst: 1, spend: 1, recover: 1 };
  if (c.hot) Object.assign(e, { thirst: e.thirst * 1.4, spend: e.spend * 1.25, recover: e.recover * 0.85 });
  // Rain or snow: the body burns more keeping warm, the air is cooler, the trail is slippery.
  if (c.rain || c.snow) Object.assign(e, { hunger: e.hunger * 1.15, thirst: e.thirst * 0.85, spend: e.spend * 1.15, recover: e.recover * 0.85 });
  // Wind: leaning into it is hard work.
  if (c.wind) Object.assign(e, { hunger: e.hunger * 1.1, spend: e.spend * 1.2 });
  // Cold: staying warm burns food; the warm hiker shrugs most of it off.
  if (c.cold) Object.assign(e, { hunger: e.hunger * (c.trait === 'warm' ? 1.1 : 1.3), spend: e.spend * 1.1 });
  return e;
}

export function tickBody(b: Body, c: Conditions): Body {
  const hours = (c.dtSec * GAME_MIN_PER_SEC) / 60;
  const effort = { sleep: 0.4, rest: 0.7, stand: 1, walk: 1, climb: 1, sprint: 2 }[c.activity];
  const thrift = (c.trait === 'efficient' ? 0.8 : 1) * (b.stomachBug ? 2 : 1);
  // The fast hiker burns through food 20% faster.
  const appetite = c.trait === 'fast' ? 1.2 : 1;
  const w = weatherEffect(c);
  const thirstMul = w.thirst * (c.altitudeM > 3000 ? 1.3 : 1) * (b.warmth > OVERHEAT ? 2 : 1);

  const hunger = clamp(b.hunger - (HUNGER_PER_H * effort * hours + HUNGER_PER_M * c.gainM) * thrift * appetite * w.hunger);
  const thirst = clamp(b.thirst - (THIRST_PER_H * effort * hours + THIRST_PER_M * c.gainM) * thrift * thirstMul);

  // Fully soaked after half a game hour of rain without a jacket; dries over an hour.
  const wet = (c.rain || c.snow) && !c.jacket ? clamp(b.wet + 2 * hours, 1) : clamp(b.wet - hours, 1);

  // Altitude sickness builds faster the further above the acclimatized ceiling, and fades below it.
  const over = c.altitudeM - b.ceilingM;
  const ams = clamp(over > 0 ? b.ams + (over / 1000) * 0.6 * hours : b.ams - 0.5 * hours, 1);

  // Body temperature follows the conditions, most of the way within half a game hour.
  const warmth = clamp(b.warmth + (warmthTarget(c, wet) - b.warmth) * Math.min(1, hours * 2));
  const onFoot = c.activity === 'walk' || c.activity === 'climb' || c.activity === 'sprint';
  const dayWalkH = b.dayWalkH + (onFoot ? hours : 0);
  const frostbite = warmth < HYPOTHERMIA ? Math.min(FROSTBITE_MAX, b.frostbite + FROSTBITE_PER_H * (c.boots ? 0.5 : 1) * hours) : b.frostbite;

  let rate = STAMINA_RATE[c.activity];
  if (c.trait === 'fast' && c.activity === 'sprint') rate *= 0.6;
  if (rate > 0) rate *= w.recover * (wet > 0.5 ? 0.5 : 1) * (thirst < 30 ? 0.6 : 1) * (1 - 0.5 * ams) * (warmth < SHIVER ? 0.7 : 1);
  else rate *= w.spend;
  const stamina = clamp(b.stamina + rate * c.dtSec, maxStamina({ ...b, hunger }, c.trait));

  let healthPerH = 0;
  if (hunger <= 0) healthPerH -= 10;
  if (thirst <= 0) healthPerH -= 15;
  if (wet > 0.5 && c.trait !== 'warm') healthPerH -= 4; // chilled
  if (ams > SICK) healthPerH -= (12 * (ams - SICK)) / (1 - SICK);
  if (severeAms(ams, c.altitudeM)) healthPerH -= 15;
  if (warmth < HYPOTHERMIA) healthPerH -= 10;
  // Sitting by the trail mostly catches your breath; real recovery happens in a hut (restInHut).
  if ((c.activity === 'rest' || c.activity === 'sleep') && fedAndWatered(hunger, thirst)) healthPerH += ROADSIDE_HEAL_PER_H;
  const health = hurt(b.health + healthPerH * hours, 100 - frostbite);

  return { ...b, health, hunger, thirst, stamina, wet, ams, warmth, dayWalkH, frostbite, blisters: b.blisters || (!c.boots && dayWalkH > BLISTER_H) };
}

/** Whether an item is worth using now: it gains 5 points somewhere (altitude sickness counts per cent) or cures something. Not drinking at full water. */
export function helps(b: Body, e: Effect, trait: Trait): boolean {
  const after = applyEffect(b, e, trait);
  const gain = (k: 'hunger' | 'thirst' | 'stamina' | 'health' | 'ams') => Math.abs(after[k] - b[k]) * (k === 'ams' ? 100 : 1);
  return (['hunger', 'thirst', 'stamina', 'health', 'ams'] as const).some((k) => gain(k) >= 5) || after.blisters !== b.blisters || after.sprain !== b.sprain || after.stomachBug !== b.stomachBug;
}

export function applyEffect(b: Body, e: Effect, trait: Trait): Body {
  const heal = (e.health ?? 0) * (trait === 'medic' ? 1.5 : 1);
  return {
    ...b,
    health: clamp(b.health + heal, maxHealth(b)),
    // A first-aid kit also tapes blisters, straps a sprained ankle and has medicine for a stomach bug.
    blisters: b.blisters && !e.health,
    sprain: b.sprain && !e.health,
    stomachBug: b.stomachBug && !e.health,
    hunger: clamp(b.hunger + (e.hunger ?? 0)),
    thirst: clamp(b.thirst + (e.thirst ?? 0)),
    stamina: clamp(b.stamina + (e.stamina ?? 0), maxStamina(b, trait)),
    ams: clamp(b.ams - (e.ams ?? 0), 1),
  };
}

/** Out of the weather, standing still. */
const INDOORS = { gainM: 0, rain: false, snow: false, wind: false, jacket: true, hot: false, cold: false, night: false, layers: false, sheltered: true, boots: false };

const restFor = (b: Body, minutes: number, trait: Trait, altitudeM: number): Body => tickBody(b, { ...INDOORS, dtSec: minutes / GAME_MIN_PER_SEC, activity: 'rest', altitudeM, trait });

/** Minutes a rest inside a mountain hut takes, and the health it gives on top of resting. */
export const HUT_REST_MIN = 30;
const HUT_HEAL = 20;

/** The summit: you eat and drink what you saved for the top, so the way down starts full. */
export const summitMeal = (b: Body): Body => ({ ...b, hunger: 100, thirst: 100 });

/**
 * No game time passes in a hut's room, so its warmth works on the real clock: you come
 * in from the cold and warm up over some seconds (or cool down, if overheated).
 */
export function warmIndoors(b: Body, sec: number): Body {
  return { ...b, warmth: b.warmth + (SHELTERED - b.warmth) * (1 - Math.exp(-sec * 0.3)) };
}

/**
 * Resting inside a hut: out of the weather, so wet clothes dry, stamina refills and
 * health recovers far more than by the trail, while food and water drain at the
 * resting rate for the time spent. A rest cut short after some minutes gives that
 * share of the drying, refill and healing, so stopping early is a fair trade.
 */
export function restInHut(b: Body, trait: Trait, altitudeM: number, minutes = HUT_REST_MIN): Body {
  const share = Math.min(minutes / HUT_REST_MIN, 1);
  const after = restFor(b, minutes, trait, altitudeM);
  const heal = fedAndWatered(after.hunger, after.thirst) ? HUT_HEAL * share : 0;
  const top = maxStamina(after, trait);
  return {
    ...after,
    wet: Math.min(after.wet, b.wet * (1 - share)),
    stamina: after.stamina + (top - after.stamina) * share,
    health: clamp(after.health + heal, maxHealth(after)),
  };
}

/** Time stopped on the trail (helping someone, taking in a view): food and water still drain, at the resting rate. */
export function stopFor(b: Body, minutes: number, trait: Trait, altitudeM: number): Body {
  const after = restFor(b, minutes, trait, altitudeM);
  return { ...b, hunger: after.hunger, thirst: after.thirst };
}

/** When a night's sleep ends. */
export const WAKE_HOUR = 6;
/** The next 06:00 after `minutes`. */
export const wakeAt = (minutes: number): number => (Math.floor((minutes - WAKE_HOUR * 60) / 1440) + 1) * 1440 + WAKE_HOUR * 60;
/** Dinner time: with meals, an earlier bedtime is fed and watered as if the night began here. */
const EVENING_HOUR = 18;
const NIGHT_HEAL = 30;
const DINNER = 50;
const BREAKFAST = 30;

/**
 * Sleeping at a hut or camp until 06:00. With meals there is dinner before the night and
 * breakfast after (a hut's, or the crew's at camp); sleep itself burns food and water at
 * 40% of the walking rate. You can turn in as soon as you arrive: with meals, the hut or
 * crew also covers lunch and tea, so an early night costs no more food and water than one
 * from 18:00. You wake rested and dry. Sleeping is also how the body adapts
 * to altitude: the ceiling rises to 600 m above where you slept, or 800 m if you climbed
 * 300 m higher earlier that day ("climb high, sleep low"). Altitude sickness eases a lot
 * after sleeping at or below the ceiling, a little up to 500 m above it, and gets worse
 * after sleeping higher than that. The ceiling never rises above the death zone (8,000 m).
 */
export function sleepAtStop(b: Body, c: { trait: Trait; sleepM: number; dayMaxM: number; minutes: number; meals: boolean }): { body: Body; minutes: number } {
  const day = Math.floor(c.minutes / 1440);
  const wake = wakeAt(c.minutes);
  const fed = c.meals ? { ...b, hunger: clamp(b.hunger + DINNER), thirst: clamp(b.thirst + DINNER) } : b;
  const bedtime = c.meals && c.minutes % 1440 >= WAKE_HOUR * 60 ? Math.max(c.minutes, day * 1440 + EVENING_HOUR * 60) : c.minutes;
  const night = tickBody(fed, {
    ...INDOORS,
    dtSec: (wake - bedtime) / GAME_MIN_PER_SEC,
    activity: 'sleep',
    cold: true,
    night: true,
    // The night's effect on altitude sickness is decided below, not accumulated hour by hour.
    altitudeM: Math.min(c.sleepM, b.ceilingM),
    trait: c.trait,
  });
  const hunger = clamp(night.hunger + (c.meals ? BREAKFAST : 0));
  const thirst = clamp(night.thirst + (c.meals ? BREAKFAST : 0));
  const climbedHigh = c.dayMaxM > c.sleepM + 300;
  const above = c.sleepM - b.ceilingM;
  // Guides advise sleeping no more than ~500 m higher per night above 3,000 m.
  const ams = above <= 0 ? Math.max(0, b.ams - 0.7) : above <= 500 ? Math.max(0, b.ams - 0.3) : clamp(b.ams + 0.2, 1);
  const body: Body = {
    ...night,
    hunger,
    thirst,
    wet: 0,
    // A night off your feet heals blisters; a sprain needs a first-aid kit.
    dayWalkH: 0,
    blisters: false,
    health: clamp(night.health + (fedAndWatered(hunger, thirst) ? NIGHT_HEAL : 0), maxHealth(night)),
    ceilingM: Math.max(b.ceilingM, Math.min(DEATH_ZONE_M, c.sleepM + (climbedHigh ? 800 : 600))),
    ams,
  };
  return { body: { ...body, stamina: maxStamina(body, c.trait) }, minutes: wake };
}

/** Health lost from a fall of `dropPx` pixels. Short hops are free. */
export function fallDamage(dropPx: number, boots: boolean): number {
  return dropPx <= 150 ? 0 : (dropPx - 150) * 0.12 * (boots ? 0.5 : 1);
}
