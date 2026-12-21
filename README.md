# Why Hike?

**Scrolling your phone in bed keeps your brain busy. Why Hike? is a game made to do the opposite.**
You guide a round, furry hiker up eight of the world's famous mountains on their real routes and
at their real heights. Nothing can make you fail. After 15 minutes the screen dims and the music
slows, and then it hands you a simple "think of a lantern, a cup of tea, a fern" exercise
(cognitive shuffling) to carry into sleep.

**▶ Play it now: https://chaolin99.github.io/why-hike-game/**

Works on a computer with a keyboard, and on phones and tablets by touch. On a phone, hold it sideways.

![Base camp: choose a hiker, shop, check the forecast, pick a mountain](docs/img/base-camp.png)

## How it plays

1. **Base camp.** Pick one of four hikers, each with a strength and a weakness. Buy food, water and gear with your coins. Check the day's forecast, then choose a mountain.
2. **The climb.** Walk and jump up the trail. Hunger, thirst, stamina, warmth and the thin air at altitude slowly wear on you; rain soaks you and nights are cold. When your hiker needs something, one line appears at the bottom, such as "Thirsty · E · drink": click or tap it to do it. Open the bag to see all five meters and how you feel. Small, peaceful encounters happen on the way: a view, wildlife, another hiker.
3. **Huts and camps.** Walk inside a hut: buy supplies at the counter, rest at the table, or sleep the night in the bunks for 5 coins. When you sit down anywhere, a slow breathing guide appears above your hiker: breathe in for 4 seconds, out for 6.
4. **The summit.** Reach the flag and the climb is done: collect your coins and visit the real mountain's own page. Turn back whenever you like: walk down to the last hut you passed and keep what you earned. Nothing can make you fail: tired or hurt only slows you down.

![Snow on the Southeast Ridge of Mount Everest, with the one need line at the bottom left](docs/img/everest-climb.png)

## Made for bedtime

- **A gentle voice.** Messages suggest rather than warn. Tired or hurt only slows your hiker down.
- **It winds down by itself.** Over 15 minutes of play the screen slowly dims and the music slows and softens. Then the game says goodnight: **Goodnight** fades everything to a dark "Sleep well." screen, or **A few more minutes** asks again 5 minutes later.
- **Something gentle to think about.** The goodnight screen shows simple things to picture, one every 8 seconds ("a lantern", "a cup of tea", "a fern"), then asks you to close your eyes and keep going on your own. This is cognitive shuffling, which quiets the busy thoughts that keep people awake. Each night in a hut or tent shows one such thing too.
- **Nothing to keep track of.** Nothing is saved on your device: every visit starts fresh with 150 coins.

## The mountains

Each one unlocks when you summit the one before it.

| # | Mountain | Country | Route | Summit |
|---|---|---|---|---|
| 1 | Mount Fuji | Japan | Yoshida Trail | 3,776 m |
| 2 | Kilimanjaro | Tanzania | Machame Route | 5,895 m |
| 3 | Mont Blanc | France / Italy | Goûter Route | 4,806 m |
| 4 | Matterhorn | Switzerland / Italy | Hörnli Ridge | 4,478 m |
| 5 | Aconcagua | Argentina | Normal Route | 6,961 m |
| 6 | Denali | USA | West Buttress | 6,190 m |
| 7 | K2 | Pakistan / China | Abruzzi Spur | 8,611 m |
| 8 | Mount Everest | Nepal / China | Southeast Ridge | 8,849 m |

The huts, camps and landmarks along each route are the real ones, and each mountain's landscape looks like its own country: larch forests on Fuji, giant groundsels on Kilimanjaro, glaciers and seracs in the Himalaya.

## Controls

**Phone or tablet**

![The climb on a phone held sideways](docs/img/phone-climb.png)

- Hold a finger left or right of your hiker to walk that way.
- Tap **Jump**, hold **Sprint**.
- When your hiker needs something, one line appears at the bottom: tap it to eat, drink, use first aid, take medicine, put on the jacket or sit down.
- **Bag** shows how you feel, everything you carry and the gear you bought; the down jacket goes on and off there too.
- **Bag**, **Sit**, **Jacket** and **Pause** are buttons at the top right.
- Tap the sign over a hut or tent to go in.

**Keyboard**

| Key | Action |
|---|---|
| A / D or ← / → | Walk |
| W or ↑ | Jump |
| Shift (hold) | Sprint |
| R | Sit down or get up |
| Q / E | Eat / drink |
| F / G | First aid / altitude medicine |
| L | Down jacket on or off |
| S | Enter a hut or tent (inside: shop at the counter, sleep in the bunks; R rests at the table) |
| B | Bag: how you feel, everything you carry and your gear |
| 1 / 2 / 3 | Answer an encounter |
| M | Sound on or off |
| Esc | Pause, or turn back |

The key list shows for the first moments of a climb; the pause menu always has it.

## Run it yourself

Needs Node.js (CI uses version 24).

```sh
npm install
npm run dev        # http://localhost:5173
npm run check      # types, unit tests, dead code, duplication
npm run test:e2e   # Playwright: smoke test, every mountain's screens, touch and phone play, a bot that climbs everything
npm run build      # static site in dist/
```

Built with [Phaser 3](https://phaser.io), TypeScript and Vite. The full rules and numbers are in [docs/GDD.md](docs/GDD.md).
