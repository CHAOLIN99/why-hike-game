# Why Hike? — Game Design Doc (living draft)

_Title: Why Hike? · Last updated: 2026-12-14_
_Status legend: ✅ locked · 🟡 proposed (open to discussion) · ❓ open question_

## 1. Pitch
A 2D side-scrolling survival platformer. You guide a shaggy, big-footed hiker up the world's most famous mountains on multi-day expeditions, managing hunger, thirst, stamina, body temperature, illness and weather. Reaching the summit (or retreating safely) earns **Hiking Coins** to spend on gear, food and supplies for the next, harder peak.

## 2. Locked decisions ✅
| Area | Decision |
|---|---|
| Platform / tech | Web: **Phaser 3 + TypeScript + Vite** (can be wrapped for mobile later) |
| View | **2D side-scroller**: the hiker moves left→right up a sloped mountain profile |
| Run structure | **Multi-day expedition**: camps, day/night cycle, acclimatization |
| Art | **Flat and minimal** (style of the owner's GitHub tide chart): soft translucent layered shapes, small system-font text, slow gentle motion. Palette **Sage forest**: #EBEBD8 · #9BA685 · #637545 · #455230. **Hikers** are chubby, round, fluffy ape-like Bigfoot characters (the owner's references gave the style only): a big round body with a belly pushed forward, a big round head and thick limbs, in a coat of soft round tufts; a hunch, with short legs and arms that hang to the knees; a small ear, a brow and a heart-shaped pale face with a muzzle; big bare feet, each in one of four fur colours the owner chose, the only colours outside the Sage palette: #F47321 · #FFEEB3 · #B4D7CD · #8EA8C3. Small text uses #56663B, a step darker than #637545, so it keeps 4.5:1 contrast; on the trail, text that needs it sits on a pale card for the same reason. Style only: no copied shapes, characters or titles from other works |
| Controls | **Direct control**: walk, jump, scramble |
| Fail state | **None.** The game is for winding down before sleep: hurt, tired or sick slows you, but health never runs out (floor 10), and nothing is lost |
| Hiker | **One hiker, chosen from 4 characters**, each with a perk |
| Tone | **Calm and real**: real mountains and real needs (food, water, warmth), told in a gentle voice; messages suggest rather than warn, and a stop's arrival message shows once a climb, not again on the way down |
| Inventory | **Opening the bag (B) stops time on the trail**; Q/E/F/G are quick keys |
| Gear | **Permanent**: no durability; coins go to upgrades and consumables |
| Mountains | **Real route, camp names and heights, compressed** for fun platforming |

---

## 3. Controls ✅ (as built)
| Action | Key | Notes |
|---|---|---|
| Walk | A / D or ← / → | Slower uphill, when tired, hurt, heavy-packed, on wet ground or in the dark |
| Jump | W, ↑ or Space | Costs 8 stamina; shorter when tired or heavy-packed |
| Sprint | Shift (hold) | Burns stamina fast |
| Rest | R (press to sit, again to stand; A/D/W also stand up) | The hiker sits with the pack set aside; stamina recovers 14/s and health 4 per game hour if not starving or parched (a hut rest heals far more). A breathing guide floats above the seated hiker: a circle that grows for 4 s ("breathe in") and shrinks for 6 s ("breathe out"), 6 breaths a minute, the slow pace shown to calm the heart. It runs on real seconds, not game time (`src/game/breath.ts`) |
| Bag | B (or the Bag button on a touch screen) | Opens how you feel (the five meters and every condition) and everything you carry, each item with its own button (Eat, Drink, Use, Take), and, beside them, a **Gear** column listing every piece of gear bought at base camp (it works by itself), with **Put on / Take off** for the down jacket; out on the trail time stops while it is open. B or Esc closes it |
| Eat | Q | Uses the food that best fits your hunger (rice ball or energy bar). An item that would change nothing stays in the bag ("You are not thirsty right now."): no drinking at full water, no first aid when unhurt, no medicine without altitude sickness |
| Drink | E | Uses the drink that best fits your thirst (water or sports drink) |
| First aid | F | Uses a first-aid kit |
| Altitude medicine | G | Eases altitude sickness by 0.4 for a while (§6) |
| Down jacket | L | Puts the down jacket on or takes it off (if you own one) |
| Enter hut | S at a station hut door | Inside: walk the room; S at the counter (shop) or the bunks (stay the night), R at the table (rest 30 min) |
| Answer an encounter | 1 / 2 / 3 | Picks that choice (or click or tap it) |
| Pause / turn back | Esc or Tab | Pauses the game and lists worn gear (food and water are in the bag). **Turn back** sends you walking down to the nearest hut or camp below, or the trailhead; the climb ends when you get there. **Exit to title** leaves the climb for the title screen without reloading the page; the climb is not counted. Base camp has a **Title** button (Esc) too |

**Touch screens ✅:** hold a finger left or right of the hiker to walk that way (a held mouse button does the same). Buttons at the bottom right: Bag, Sit, Jacket, Pause, Sprint (hold) and Jump. Tap the need line to do what it says (§5), and the "Tap here · Enter the hut" prompt to go in. Base camp has a sound button. Every other screen is already buttons. Labels drop their keyboard letters on a touch screen.

**Phones ✅:** held upright, the page asks you to turn the phone sideways. Sideways, the game widens to the screen's shape (never narrower than 16:9) so there are no bars at the sides: the climb shows more trail and its thumb buttons keep to the right edge, and menus stay centred. A climb keeps its width until it ends; menus refit when the screen changes shape. Tapping Start on the title goes full screen where the browser allows it (not iPhone Safari). On a phone the climb's controls grow to at least 44 points: Bag, Sit, Jacket and Pause move to the top right, Sprint and Jump get taller, and the need line, messages, route, clock and altitude are drawn large (the summit-height line is left out). The bag shows one part at a time in large words, picked with tabs at its top: **Food & water** (each with its button), **How you feel** (the five meters and conditions) and **Gear** (with Put on / Take off for the down jacket). Messages drop keyboard letters like "(E)" on a touch screen. A finger on a button presses it; it does not also walk the hiker.

**Movement feel:** grounded and weighty, not floaty. The trail never needs a jump: rises are smooth hills, 3–4× wider than tall, that you walk up. Steep ground slows you (65% speed at a 0.5 slope) and costs stamina. Falls over 150 px hurt; boots halve it.

## 4. Time & pacing 🟡
- **1 in-game hour = 40 real seconds.** A 12-hour climbing day lasts about 8 minutes.
- **Hiking pace:** walk 85 px/s, sprint 135 px/s, slower uphill: an unhurried pace, with the game clock slowed to match. The Fuji ascent takes about 7 in-game hours (real: 5–7 h). Without eating, it costs about 70 food and 110 water, so plan on a meal or two and 2 L of water. At the summit you eat and drink what you saved for the top: food and water refill, so the way down starts full.
- **Day:** 06:00–18:00. **Night:** 18:00–06:00. Climbing at night needs a headlamp, is darker and colder, and makes falls more likely.
- **Camping** skips to morning in a short sequence (cook → sleep → wake-up report).
- **Wind-down ✅:** a session is meant to end before sleep, not stretch on. A real-time clock runs while you are on the trail, across climbs (`src/game/winddown.ts`). Over **15 minutes** the screen dims (a deep-green layer over the trail, alpha 0.3 × k², so hardly at first and most near the end; menus stay clear) and the music slows from 8 s to 12 s chords and grows 40% softer. At 15 minutes a card says goodnight: **Goodnight** fades the screen and sound out over 4 s to a dark "Sleep well." screen (the page around the game goes dark too) that asks for nothing but a cognitive shuffle (`src/game/shuffle.ts`): 12 simple, calm things to picture ("a lantern", "a cup of tea", "a fern"), in a random order, each fading in and out over 8 s, then "Close your eyes and keep picturing small, simple things." Picturing a slow string of unrelated things quiets the thinking that keeps people awake; **A few more minutes** asks again 5 minutes later. A tap or key wakes the game back to the title. The run is not paid out: it is bedtime, and coins last only until the page closes anyway.
- **Climb length:** the tutorial takes 1 day (about 6 min). Mid-tier peaks take 2–3 days (12–20 min). Everest takes about 5 days, with rotations between camps.

## 5. Survival stats ✅ (as built)
**No meters on the trail ✅:** the climb shows only the route, clock and altitude. When something needs care, one quiet line appears at the bottom left, the worst need first (`src/game/needs.ts`): Hurt (health below 30), Cold (warmth below 25), Headache or Altitude sick, Thirsty or Hungry (below 30), Too warm (over 85 in the jacket), Tired (stamina below 15, not sitting). It says what helps ("Thirsty · E · drink", or "tap to drink" on a touch screen) and clicking or tapping it does it; when nothing carried helps it gives advice instead ("huts and camps have water"). The keyboard keys show for the first 9 s of a climb, then fade; the pause menu lists them. The five meters and all conditions are in the bag (B).

All stats run from 0 to 100. **Health never runs out**: it stops at 10 (`HEALTH_FLOOR`), so there is no collapse or rescue. Low health only slows you.

| Stat | Base drain / in-game hr (walking) | Below 30 | At 0 |
|---|---|---|---|
| Hunger | −5 (×2 sprinting, ×0.7 resting), plus −0.025 per metre climbed | Max stamina 85 | Health −10/hr |
| Thirst | −8 (same effort multipliers), plus −0.035 per metre climbed; all ×1.2 in strong sun, ×1.3 above 3,000 m | Stamina regen ×0.6 | Health −15/hr |
| Stamina | spent by actions, regenerates when resting or walking slowly | Shorter jumps | Can't jump or sprint; you drop off walls |
| Health | only from damage, illness, or hunger/thirst at 0 | Limping (−20% speed) | Never reached: health stops at 10 |

**Body temperature** (warmth, 0–100) is the fifth meter, comfortable from 35 to 65 (two ticks mark the band in the bag). It drifts toward a target set by the conditions, most of the way in half a game hour:
- **Target:** 60 on a mild day trail, −0.6 per 100 m above 2,000 m (felt altitude, so bottled oxygen helps), −15 at night (18:30–05:00), −15 wet, −15 in wind, −10 in falling snow, +15 in hot sun (+25 for Moss, §13). Climbing +10, sprinting +15, standing or sitting −5. The **down jacket** (L) adds 35. The warm hiker holds 10 more, except in hot sun. In a hut or tent it is 50.
- **Cold side:** below 25 the hiker **shivers** (−10% speed, stamina recovery ×0.7); below 10 **hypothermia** costs 10 health per hour. Climbing on the summit ridge of an 8,000 m peak at night needs the jacket: without it the target is about 15, standing still about 0.
- **Hot side:** above 85 the hiker **overheats** and water drains ×2: the down jacket on a sunny trail does it within the hour.
- Being **wet** still also chills a non-warm hiker (−4 health/h, §8).

## 6. Illness & conditions ✅ (as built)
Conditions are status effects, not extra bars. Each one has a cause, a symptom you can feel in play, and a cure.

| Condition | Cause | Effect | Cure |
|---|---|---|---|
| Blisters ✅ | More than 6 game hours on foot in a day without the better boots | −10% speed | A first-aid kit (F), or a night at a hut or camp; better boots prevent them |
| Sprained ankle ✅ | A landing that costs 8 or more health (about a 217 px drop without boots) | −30% speed, no sprinting | A first-aid kit (F): it holds a bandage. Sleep alone does not fix it |
| Stomach bug ✅ | Filling bottles at a stream (§10) without a water filter: a 1-in-2 chance | Food and water drain ×2 | A first-aid kit (it has medicine); the water filter prevents it |
| Hypothermia ✅ | Warmth below 10 (§5) | −10 health/h; shivering below 25 slows you 10% | Warm up: hut, tent, the down jacket, keep moving |
| Frostbite ✅ | Hypothermia (warmth below 10) | Maximum health −10 per game hour of it (−5 in the better boots), down to 40, for the rest of the climb | Prevention only: the down jacket, shelter, keep moving |
| Altitude sickness (AMS) | Climbing above about 3,000 m too fast | Headache vignette, stamina regen −50% | Rest, acclimatize, go down; altitude medicine (G) eases it |
| HAPE / HACE (severe) ✅ | Altitude sickness 0.9 or more at 5,000 m or higher | A further −15 health per game hour on top of the sickness drain | Go down at once (below 5,000 m, or below your ceiling so it fades); bottled oxygen above 7,000 m. **Altitude medicine** (G, 50 coins, 0.05 kg; dexamethasone) eases the sickness by 0.4 at once but does not raise the ceiling, so high up it builds back within the hour: it buys time to get down, as it does on real mountains |

## 7. Altitude & acclimatization ✅ (as built)
- **Ceiling:** the altitude the body is used to. It starts at 3,000 m, except on Himalayan peaks reached by a long trek: K2 starts used to 5,600 m (a week up the Baltoro Glacier and a night at base camp), Everest to 5,964 m (ten days up the Khumbu valley and a night at base camp).
- **Bottled oxygen** (the oxygen system, worn from 7,000 m up): the air feels 1,500 m lower, so altitude sickness builds as if you were that much lower.
- **Death zone:** above 8,000 m the body cannot acclimatize, so sleeping never raises the ceiling past 8,000 m. Every step above it builds altitude sickness.
- **Altitude sickness (0–1)** builds while above the ceiling, by 0.6 × (metres above ÷ 1,000) per game hour, and fades by 0.5 per game hour below it.
  - From 0.3, **Headache**: stamina recovers up to 50% slower, walking up to 30% slower.
  - From 0.7, **Altitude sick**: also costs up to 12 health per game hour.
  - On Fuji a fast climber gets a mild headache near the top; rushing high on bigger peaks gets dangerous.
- **Sleeping** is how you adapt: the ceiling rises to 600 m above where you slept, or 800 m if you climbed at least 300 m higher that day ("climb high, sleep low"). Sickness eases by 0.7 after sleeping at or below the ceiling, by 0.3 up to 500 m above it (guides advise sleeping no more than about 500 m higher per night above 3,000 m), and gets 0.2 worse higher than that.

## 8. Weather ✅ (as built)
Weather changes what hiking costs. Multipliers are relative to clear weather and stack:

| Condition | When | Food | Water | Stamina spent (climb, sprint) | Stamina recovered |
|---|---|---|---|---|---|
| Hot sun | Clear, 10:00–15:00 | ×1 | ×1.4 | ×1.25 | ×0.85 |
| Rain | By forecast block | ×1.15 | ×0.85 | ×1.15 | ×0.85 |
| Snow | Rain or storm above the snow line | ×1.15 | ×0.85 | ×1.15 | ×0.85 |
| Wind | Wind or storm block | ×1.1 | ×1 | ×1.2 | ×1 |
| Cold | Night (18:30–05:00) or above 3,300 m | ×1.3 (warm hiker ×1.1) | ×1 | ×1.1 | ×1 |

**Skies:** each 2-hour block is sun, rain, wind, fog or storm (wind with rain). Rain grows likelier through the day and lingers; a quarter of wet blocks are storms; a dry block is windy 15% and foggy 10% of the time. Where you stand decides what that means: above the **snow line** (the mountain's snow height, or 5,000 m where the route has none) rain falls as **snow**, and fog or a storm becomes a **whiteout**.

| Weather | Speed | Body |
|---|---|---|
| Wind (headwind) | ×0.85 | Wind chill: warmth −15 (§5) |
| Snow | ×0.85 (breaking trail) | Soaks you like rain without a jacket; warmth −10 |
| Fog | ×0.9 (picking out the trail) | — |
| Whiteout | ×0.6 | As snow and wind |

Fog washes the screen pale; a whiteout nearly blanks it, but you still see your hiker. Snow falls as flakes, wind blows streaks across the screen. Bracing against wind is not needed: the wind here slows and chills, it does not knock you down.

On top of that: rain without a jacket soaks you (stamina recovery ×0.5, chill −4 health/h); above 3,000 m water drains ×1.3; rain makes the trail slippery without boots; night slows you without a headlamp. The clock names the weather; the bag lists every condition.

**Forecast:** at base camp, a chance of rain (snow up high) for each 2-hour block from 06:00 to 24:00, with "wind", "fog" or "storm" written above the blocks where they are expected. Each is right about 75% of the time. The two agree: "storm" only shows over a block with a high chance of rain, and wind over a rainy block reads as "storm".

## 9. Mountain structure 🟡
- Each mountain is a **handcrafted side-scrolling level** split into **segments** between named camps, based on the real route. For example, Kilimanjaro on the Machame route: Machame Gate → Machame Camp → Shira → Barranco → Barafu → Uhuru Peak.
- Each mountain's real elevation and camp heights are shown on an altitude HUD. The level itself is compressed so it plays well.
- **Trail life:** other hikers walk the trail, about 70% going up and 30% coming down, at their own pace; at a Fuji station hut they go in one door and out the other (half pass straight through, half stay inside a while), and they often stop to sit at an Alpine refuge or a camp. Passing hikers greet you (on Fuji: "Konnichiwa!", and "Ganbatte!" from those coming down). Trees grow below the treeline (2,500 m on Fuji) and shrink towards it; low shrubs reach 2,750 m. Small flocks of birds cross the sky in daylight, below 3,200 m and not in rain.
- **Fuji station huts** (6th–9th): long huts built across the trail and dug into the slope, a row of windows, stones on the roof, a curtained door at each end and a bench. The hut blocks the trail: you stop at its near door and press S to go in, and leaving puts you out of the far door, so you carry on the way you were going (coming down from the summit, the 9th Station's upper door is the end of the climb). Inside is a tall room you walk through with A/D or the arrow keys (or a finger held left or right): a counter with the keeper and shelves of goods, a table with chairs, and bunks, with a door at each end (an alpine refuge has one door and an end wall). No game time passes in the room, but you warm up (or cool off) towards comfortable, most of the way in 10 s. S (or tapping the prompt) uses the place you stand at: the doors, the counter and the bunks, so S is the key that sleeps; R is the key that sits, at the table's near chair (S there does nothing, and R elsewhere in the room does nothing); Esc leaves by the nearer door. At the table: **rest** (30 min: dries you, refills stamina, +20 health if not starving or parched, resting-rate food and water drain; the same rest in a tent at a camp); at the counter, **buy supplies at hut prices**, which rise with altitude: price × (1 + (hut m − 2,305) / 650), about 1.1× at the 6th Station and 3× at the 9th. In the bunks, **stay the night** (any time after arriving, except 05:00–06:00; 30 coins at the trailhead, rising evenly to 45 at the summit: about 31 at Fuji's 6th Station and 43 at the 9th): dinner (+50 food and water), sleep until 06:00 (food and water drain at 40% of the walking rate), breakfast (+30), +30 health if fed, full stamina, dry clothes, and acclimatization (§7). Turning in before 18:00 costs no more food and water than a night from 18:00: the hut or crew covers lunch and tea too. Stages end mid-morning, so without this you would wait for hours at every hut or camp, using up water and, high up, getting altitude sick while you wait. The climb then continues as Day 2, with its own weather. The toilet fee is not built.
- **Each night gives one thing to picture**, "Picture a pine cone…", fading in and out under the clock: the same cognitive shuffle as the goodnight screen, a different thing each night.
- **Resting and sleeping play out.** The hiker sits on a chair at the table (or at the tent) and the half hour passes on the clock in about 5 s. **Stop resting** (or S, R or Esc) gets up early and keeps that share of the rest: after 15 min, half the drying, stamina refill and healing, and 15 min of food and water. The rest can't be chosen again until this one ends, so rests can't be stacked. A night shows the hiker asleep on a bunk for about 6 s while a clock runs to 06:00, then morning; a night can't be cut short.
- **Camps** are checkpoints and save points. At camp you sleep, cook, melt snow, sort your pack and read the forecast.
- **Random each run:** the weather, events, where water appears, and other hikers. The terrain itself stays the same every run.
- **Summit and descent ✅ (built):** reaching the top does not end the climb, because many real accidents happen on the way down. You walk back (A) to the **highest hut or camp** on the route, where real summit days end: Fuji's 9th Station, Barafu Camp, the Goûter hut, the Hörnli hut, Berlín, high camp, Camp 4 on K2's Shoulder, the South Col. Everything still counts on the way down: food, water, cold, weather, altitude sickness until you are below your ceiling. Once past the summit there is no "turn back" in the pause menu; the only way is down. The summit counts for unlocking the next mountain as soon as you stand on it, but its coin bonus waits for the safe return (§12). The summit photo album is not built.

## 10. Events ✅ (as built)
Short pop-up encounters on the trail that pause the climb until you choose (`src/game/events.ts`). About one every 3,000 px, placed at random for each climb but never within 900 px of a hut, camp or landmark (so the shortcut never skips one) or near the summit. They come in a shuffled order with no repeats until all seven have come up. Time spent stopped (helping a hiker, a view, watching wildlife) still uses food and water, at the resting rate. None is a danger: they are small moments on the trail, and the last choice always just walks on.

| Event | Choices |
|---|---|
| A hiker coming down trades | Your smallest snack for 1 L of water · No thanks |
| An injured hiker | Patch them up: a first-aid kit and 1 hour, +60 coins · Promise to send help from the next hut |
| The cloud parts on a view of the valley | Stop and take it in: 15 min, stamina +25 · Keep walking |
| A shortcut scramble | Skip 400 px of trail: stamina −30 · Stay on the trail |
| A dropped energy bar | Pick it up · Leave it |
| Wildlife, the real animal of each mountain: large-billed crow (Fuji), white-necked raven (Kilimanjaro), alpine chough (Mont Blanc, Matterhorn), Andean fox (Aconcagua), raven (Denali), yellow-billed chough (K2, Everest) | Sit still and watch it: 10 min, stamina +15 · Walk on quietly |
| A stream (only if you carry bottles, and only where streams really cross the trail: Kilimanjaro below 4,000 m, since Karanga is the last water point; Mont Blanc below 3,200 m; Aconcagua below 4,400 m. Fuji, the Matterhorn, Denali, K2 and Everest are dry or frozen) | Fill your bottles back up: untreated, a 1-in-2 chance of a stomach bug; through the water filter, safe · Walk on |

## 11. Inventory & weight 🟡
- Backpacks have a **weight capacity** ✅: day pack 8 kg (everyone starts with one) · **trekking pack** 15 kg (70 coins, weighs 1.5 kg) · **expedition pack** 25 kg (160 coins, 2.5 kg; you trade in the trekking pack for it, so the shop shows one backpack row: the next one you do not have). The warm hiker carries 20% more in any of them.
- **A full pack takes nothing more** ✅: the base-camp and hut shops show "Pack full" for anything that would go over capacity (a bigger backpack always fits, since it makes its own room), and on the trail there is no room for a traded litre or a dropped energy bar.
- **Load above 70%** ✅: you walk at 85% and jump 10% weaker.
- **Worn gear** (boots, layers, gloves, crampons) goes in equipment slots and counts toward weight.
- **Hotbar ✅:** 4 quick-use slots: Q food, E drink, F first aid, G altitude medicine.
- Food is light vs heavy (energy bar 0.1 kg/+10 hunger vs canned stew 0.5 kg/+35 hunger and warmth). Water is heavy (1 L = 1 kg), so filters and stoves pay off.

**The real mountain ✅:** after a summit, the result screen links to the real mountain's official page, in the country's own language where the page has one: Fuji, the Ministry of the Environment's Fuji-Hakone-Izu National Park (Japanese); Kilimanjaro, TANAPA (English, the only language its site offers); Mont Blanc, the FFCAM's Goûter hut on the normal route (French); the Matterhorn, Zermatt (German); Aconcagua, Mendoza's Parque Provincial Aconcagua (Spanish); Denali, the US National Park Service; K2, Central Karakoram National Park; Everest, Sagarmatha National Park's Nepali site. The link opens in a new tab only when tapped; the game itself still makes no network calls.

## 12. Economy 🟡
**Every visit starts fresh:** 150 coins, a rice ball and 1 L of water, no gear, Fuji. Nothing is stored on the player's device, so coins, gear and unlocked peaks last only until the page is closed or reloaded.

**Coins per climb:**
```
coins = base × share_climbed                  (Fuji base 120; share = metres climbed / route height)
      + summit bonus 80 (if summited and back down at the highest hut or camp)
      + safe return 30 × share_climbed
      + health × 0.3 × share_climbed
```
- **Unlocks:** reaching the summit of a mountain unlocks the next one. Some mountains need specific gear: crampons & ice axe from Mont Blanc on, and an oxygen system for Everest. Base camp will not start a climb without it.
- **Gear tiers:** basic → good → pro (lighter and stronger). Upgrades are permanent.

## 13. Hikers (original characters) ✅ (as built)
Every hiker has a perk and a drawback, shown on their base-camp card.

| Hiker | Archetype | Perk | Drawback |
|---|---|---|---|
| Boulder (orange fur #F47321, tallest) | Big, sturdy one | Wet clothes do not chill them; out of the sun they run 10 warmer; cold burns less food; carries 9.6 kg instead of 8 | Walks at 93%, jumps 10% weaker |
| Zippy (pale yellow fur #FFEEB3) | Hyper sprinter | Walks at 115%; sprinting costs 40% less stamina | Gets hungry 20% faster |
| Moss (sea-green fur #B4D7CD, smallest) | Calm, efficient | Food and water last 20% longer | Weaker in the heat: strong sun warms them by 25 instead of 15, so they overheat sooner |
| Patch (slate-blue fur #8EA8C3) | The "medic" | First aid heals 50% more | 10 less stamina at most (90, or 75 when hungry) |

Every hiker can climb every mountain; the perks and drawbacks only change your strategy.

## 14. Mountain ladder & MVP shop
**Mountains (world-famous peaks, real routes and heights):** 1. Mount Fuji 3,776 m (Yoshida Trail, tutorial) · 2. Kilimanjaro 5,895 m (Machame) · 3. Mont Blanc 4,806 m (Goûter) · 4. Matterhorn 4,478 m (Hörnli Ridge) · 5. Aconcagua 6,961 m (Normal Route) · 6. Denali 6,190 m (West Buttress) · 7. K2 8,611 m (Abruzzi Spur) · 8. Mount Everest 8,849 m (Southeast Ridge). Each has its own recognizable silhouette in the background.

**Kilimanjaro ✅ (built):** Machame Route, Machame Gate (1,640 m) → Uhuru Peak (5,895 m). Crew camps at Machame (2,835 m), Shira (3,850 m), Barranco (3,960 m), Karanga (3,995 m) and Barafu (4,673 m); landmarks at Lava Tower (4,630 m) and Stella Point (5,756 m). Opens after summiting Fuji. At a camp (S at your tent): rest in the tent, or sleep until 06:00 for free with crew dinner and breakfast. There is no shop, but the crew fetches and treats water at every camp (on every mountain with crew camps): **Fill your bottles** refills your 1 L water bottles back to the number you brought from base camp. Carry the rest. Rainforest to 2,800 m, heath to 4,000 m, then bare rock. Hikers greet with "Jambo!" and "Pole pole!" (slowly, slowly). Coins: 300 × share climbed, +200 at Uhuru Peak.
- Checked by `e2e/playthrough.spec.ts`: the standard itinerary (a night at each camp, via Lava Tower, refilling bottles) reaches Uhuru Peak on day 6 at full health. Without the camp refills, even a full pack ran out of water on day 3. Rushing to the top without sleeping brings a headache from 3,763 m and sickness from 3,915 m, and by about 4,670 m health is down to its floor.

**Mont Blanc ✅ (built):** Goûter Route, Nid d'Aigle (2,372 m, the tram's top stop) → summit (4,806 m). Huts at Tête Rousse (3,167 m) and Goûter (3,835 m), with the usual hut shop and nights at hut prices; landmarks at the Grand Couloir (3,300 m), Dôme du Goûter (4,304 m) and the Vallot shelter (4,362 m, unstaffed, so you cannot stay). Snow and glacier cover the trail above 3,800 m. Opens after summiting Kilimanjaro and needs **crampons & ice axe** (150 coins, 1.4 kg): base camp will not start the climb without them. Low shrubs to 2,600 m, no trees. Hikers greet with "Bonjour !" and, coming down, "Bon courage !". Coins: 250 × share climbed, +180 at the summit.
- Playtested by simulation (steady climbing, eating and drinking when low): rushing up in one day brings a headache from about 3,450 m and sickness from 3,820 m, reaching the top at about 45 health. One night at Tête Rousse still turns sick on the summit ridge (from about 4,380 m). A night at Tête Rousse and then one at the Goûter hut reaches the summit without a headache.

**Matterhorn ✅ (built):** Hörnli Ridge, Schwarzsee (2,583 m, top of the cable car) → Swiss summit (4,478 m). The Hörnli hut (3,260 m) at the foot of the ridge has the usual hut shop and nights at hut prices. Higher up you pass the Solvay shelter (4,003 m), an emergency refuge on a ledge where you cannot stay. The shortest climb yet, but the steepest: the ridge from the hut to the Solvay shelter climbs 743 m in 3,000 px. Snow above 4,200 m. Opens after summiting Mont Blanc and needs crampons & ice axe. Low shrubs to 2,700 m, no trees. Hikers greet with "Grüezi!" and "Hoi!"; those coming down say "Bergheil!". Coins: 300 × share climbed, +250 at the summit.
- Checked by simulation and `e2e/playthrough.spec.ts`: one night at the Hörnli hut gives a mild headache just at the summit (0.32), and the top is reached at full health. Rushing up in one day brings a headache from about 3,650 m and sickness from 4,010 m, reaching the top at about 89 health.

**Aconcagua ✅ (built):** Normal Route, Horcones trailhead (2,950 m) → summit (6,961 m), the highest point outside Asia. Crew camps at Confluencia (3,368 m), Plaza de Mulas base camp (4,370 m), Plaza Canadá (4,910 m), Nido de Cóndores (5,570 m) and Berlín (5,940 m), each with a tent, free nights and bottle refills (the crew melts or treats water). No huts and no shop. Not technical, but long and very high. Snow above about 5,800 m. Opens after summiting the Matterhorn and needs crampons & ice axe. A dry Andean valley: no trees, low shrubs to 3,500 m. Hikers greet with "¡Hola!" and "¡Buen día!"; those coming down say "¡Vamos!" and "¡Suerte!". Coins: 400 × share climbed, +300 at the summit.
- Heights: Plaza de Mulas, Nido de Cóndores, Berlín and the summit follow Wikipedia. Horcones (9,678 ft, an outfitter's trailhead figure), Confluencia (Mountain Project) and Plaza Canadá (4,910 m, a climber's GPS; Wikipedia gives 5,050 m) use cited figures; sources differ by up to about 150 m. The Independencia refuge is left out because no height for it could be confirmed.
- Checked by simulation and `e2e/playthrough.spec.ts`: a night at every camp never sleeps more than 500 m above what the body is used to, and reaches the summit at full health with at most a slight headache (0.18). Rushing up without sleeping brings a headache from about 3,440 m and sickness from 3,840 m, and health at its floor by about 6,910 m, just short of the top. The real dangers of Aconcagua, cold and the "viento blanco" wind, are the body temperature and wind of §5 and §8.

**Denali ✅ (built):** West Buttress, Kahiltna base camp (7,200 ft, 2,200 m, where the glacier planes land) → summit (6,190 m). Camps at 7,800 ft (Camp 1, 2,377 m), 11,000 ft (3,353 m), 14,200 ft (4,328 m) and high camp at 17,200 ft (5,242 m), with free nights and bottle refills (snow melted at camp). Denali Pass (18,200 ft, 5,547 m) is a landmark. Snow and glacier the whole way, nothing grows. Opens after summiting Aconcagua and needs crampons & ice axe. Hikers greet in English ("Climb on!"; coming down, "Climb safe!"). Coins: 400 × share climbed, +300 at the summit.
- Heights: the NPS gives base camp at 7,200 ft and high camp and Denali Pass at 17,200 and 18,200 ft. The 7,800, 11,000 and 14,200 ft camps follow guide (AAI) and NOVA route descriptions.
- Checked by simulation and `e2e/playthrough.spec.ts`: a night at each camp reaches the summit on day 5 at full health, never above 0.2 altitude sickness. Rushing up in one day brings a headache from about 3,470 m and sickness from 4,020 m, reaching the top at about 35 health. Denali's real killers, extreme cold and storms, are the body temperature and weather of §5 and §8.

**K2 ✅ (built):** Abruzzi Spur, base camp on the Godwin-Austen Glacier (5,000 m) → summit (8,611 m). Crew camps at advanced base camp (5,400 m, the foot of the spur), Camp 1 (6,050 m), Camp 2 (6,700 m), Camp 3 (7,400 m) and Camp 4 on the Shoulder (7,950 m). Landmarks: House's Chimney (about 6,600 m) and the Bottleneck (8,200 m). Snow and ice all the way. Opens after summiting Denali and needs crampons & ice axe. You start acclimatized to 5,600 m after the trek in. High-altitude porters greet with "Salaam!"; coming down, "Shabash!" (Urdu for "well done!"). Coins: 600 × share climbed, +500 at the summit.
- Heights: base camp, Camp 1, Camp 2 and the Bottleneck agree across expedition sources. Camp 3 and Camp 4 move each year with the snow: sources give 7,200–7,400 m and 7,600–7,950 m (a GPS survey put the start of the Shoulder at 7,747 m). The game uses the higher, more often cited figures.
- Checked by simulation and `e2e/playthrough.spec.ts`: a night at each camp reaches the summit on day 6 at full health, with a headache only near the top (the death zone, §7). Rushing up from base camp in one day brings a headache from about 6,080 m and sickness from 6,560 m, reaching the top at about 22 health. Supplemental oxygen comes with Everest.

**Mount Everest ✅ (built):** Southeast Ridge, Everest Base Camp (5,364 m) → summit (8,849 m), the top of the world. Crew camps at Camp 1 (5,943 m, above the Khumbu Icefall), Camp 2 (6,400 m, in the Western Cwm), Camp 3 (7,163 m, on the Lhotse Face) and Camp 4 on the South Col (7,906 m). The South Summit (8,749 m) is a landmark. Snow and ice all the way. Opens after summiting K2 and needs crampons & ice axe and the **oxygen system** (400 coins, 3 kg; §7). You start acclimatized to 5,964 m after the trek in. Sherpas greet with "Namaste!" and "Tashi delek!"; coming down, "Bistarai!" (Nepali for "slowly!"). Coins: 800 × share climbed, +800 at the summit.
- Heights: base camp, Camp 3 and the South Col agree across sources. Camps 1 and 2 follow Alan Arnette's Southeast Ridge list (19,500 ft / 5,943 m and 21,000 ft / 6,400 m); other sources give up to 6,065 m and 6,550 m, as camps move with the season.
- Checked by simulation and `e2e/playthrough.spec.ts`: with oxygen and a night at each camp, the summit comes on day 5 with no altitude sickness. Without oxygen (not allowed in the game), the same plan would turn sick at 8,820 m. Rushing up from base camp with oxygen reaches the top at about 79 health.

**MVP shop (Phase 1):** energy bar · rice ball · 1 L water bottle · rain jacket · better boots · first-aid kit · altitude medicine (50 coins, 0.05 kg) · headlamp · water filter (45 coins, 0.3 kg, gear: stream water is safe) · down jacket (90 coins, 0.8 kg, gear, worn with L) · trekking pack and expedition pack (§11) · crampons & ice axe (gear, needed from Mont Blanc on) · oxygen system (gear, needed for Everest). The base-camp shop has two tabs, **Food & aid** and **Gear**: each item is a tile with its icon, name and a Buy button with the price. What an item does shows on one line when you point at or tap it. Gear you own leaves the shop, and gear the chosen mountain needs has a dark border.

**Item icons:** each shop item has a small flat icon drawn in code in the palette (rice ball with nori, wrapped bar, water bottle, can, first-aid box, a blister pack of pills, jacket, boot, a backpack (taller for the expedition pack), headlamp, filter pouch, puffy down jacket, ice axe over crampon spikes, oxygen bottle with hose and mask), shown in the base-camp shop and hut shops.

**Sound:** all generated in code with Web Audio (no audio files, nothing to license).
- Music: calm ambient pads moving slowly through Dmaj9 → Bm7 → Gmaj7 → Asus (8 s each, slowing to 12 s and softening as the session winds down, §4), with one or two soft pentatonic bells per chord and a light reverb.
- Ambience: wind that rises with altitude and gusts; rain while it rains; birdsong in daylight below 3,200 m.
- Effects: footsteps, sitting down, eating, drinking, first aid, hut doors, buying, button clicks and the summit.
- M toggles all sound for the visit. Audio starts on the first key press or click (a browser rule).

**Landscapes:** each route is drawn with its own nature, in the same flat palette. Backdrop, forest, plants above the treeline, bare ground, and what stands on the snow:
- Fuji: forested foothills; Japanese larch, then wind-bent dwarf larch; volcanic scoria.
- Kilimanjaro: savanna plains with acacias far below; rainforest, then giant groundsels and lobelias; alpine-desert scree.
- Mont Blanc: the granite Aiguilles; spruce, alpine meadow; scree and crevassed glacier.
- Matterhorn: Valais peaks; Arolla pine, alpine meadow; scree.
- Aconcagua: striped, flat-topped Andean ridges; tussock grass; scree and penitentes.
- Denali: the Alaska Range's snow domes; crevasses the whole way.
- K2: Karakoram spires; glacier rubble and ice pinnacles.
- Everest: long ice walls like Nuptse's; moraine and the Icefall's seracs.

**Choosing a mountain:** base camp shows one mountain at a time: its silhouette, height, country, route and whether you have summited it. ‹ and › (or the ← and → keys) move through the eight peaks in climbing order, and a row of dots shows where you are and which peaks you have summited. An unlocked mountain you move to becomes your next climb; each later peak unlocks when the one before it is summited, and a locked one says which summit opens it. Each mountain's level data (route profile, huts or camps, treeline, greetings, coins) lives in `src/game/mountains.ts`.

## 15. Title shortlist
**Why Hike?** (chosen 2026-12-09; repo `why-hike`)

## 16. Open questions ❓
1. Exact coin amounts and shop prices (to tune after the vertical slice)
2. Hiker names
3. Sound and music direction

## 17. Phases
- **Phase 0, decisions** ✅
- **Phase 1:** flat-style test ✅ → Mount Fuji vertical slice ✅ (built 2026-12-09)
  - Acceptance criteria and their receipts:
    - Base camp: pick 1 of 4 hikers, buy from an 8-item shop, see pack weight and a 9-block rain forecast → Playwright screenshot `1-base-camp.png`
    - Climb the Yoshida Trail 2,305 → 3,776 m past the 6th–9th Stations; food, water, stamina and health drain and can be restored with items 1–4 → `tests/body.test.ts`, smoke test asserts altitude, thirst and clock move
    - Rain soaks you without a jacket; night darkens the screen and slows you without a headlamp → checked by hand in the browser
    - Summit and turn-back paths pay per §12 → `tests/rules.test.ts` (there is no rescue: health stops at 10)
    - Nothing is stored: every visit starts fresh with 150 coins and the Fuji starter pack → smoke test reads the in-memory state
  - Not in the slice: descent, body temperature, illness, altitude sickness, events, other peaks.
- **Phase 2, systems ✅:** body temp, illness, altitude, all weather, camps and multi-day climbs, events, the descent
- **Phase 3, content:** Kilimanjaro → Everest, full shop, gear tiers, balancing the economy
- **Phase 4, polish:** animation, sound, title screen ✅, touch controls ✅ and a mobile wrapper
