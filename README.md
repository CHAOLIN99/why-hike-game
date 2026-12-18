# Why Hike?

A 2D survival hiking game in your browser. Guide a stick-figure hiker up eight of the world's famous mountains, on their real routes and at their real heights. No meters crowd the screen: one quiet line asks for care when your hiker needs it. Keep them fed, watered, warm and breathing, earn coins, and buy better gear for the next, harder peak.

**▶ Play it now: https://chaolin99.github.io/why-hike-game/**

Works on a computer with a keyboard, and on phones and tablets by touch. On a phone, hold it sideways.

![Base camp: choose a hiker, shop, check the forecast, pick a mountain](docs/img/base-camp.png)

## How it plays

1. **Base camp.** Pick one of four hikers, each with a strength and a weakness. Buy food, water and gear with your coins. Check the day's forecast, then choose a mountain.
2. **The climb.** Walk and jump up the trail. Hunger, thirst, stamina, warmth and the thin air at altitude all wear you down. Rain soaks you, nights are cold and storms roll in. Rest in huts and camps on the way, sleep the night, and deal with what the trail throws at you.
3. **The summit, and back down.** Reach the top, then get down to the highest hut or camp for your coins. Turn back whenever you like: walk down to the last hut you passed and keep what you earned. Nothing can make you fail: tired or hurt only slows you down.

![Snow on the Southeast Ridge of Mount Everest](docs/img/everest-climb.png)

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
- **Bag** shows how you feel and everything you carry.
- **Sit**, **Jacket** and **Pause** are buttons on screen.
- Tap the sign over a hut or tent to go in.

**Keyboard**

| Key | Action |
|---|---|
| A / D | Walk |
| W | Jump |
| Shift (hold) | Sprint |
| R | Sit down or get up |
| Q / E | Eat / drink |
| F / G | First aid / altitude medicine |
| L | Down jacket on or off |
| S | Enter a hut or tent |
| M | Sound on or off |
| Esc | Pause, or turn back |

Nothing is stored on your device: every visit starts fresh with 150 coins.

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
