# Blackridge

A single-player browser game about running a private military company in fictional Vardania, March 2005. This first playable build covers infantry skirmishes and small engagements.

## First deployment

Open **Review contract** on Operation Dustfall. Choose a field leader, route, initial doctrine and reserves. Deploy both founders for a two-on-two skirmish. You can buy equipment and sign more operators before deploying.

- Gold marks your company. Red marks the patrol. The camera can see everyone, while soldiers need line of sight to engage.
- Secure a junction by controlling zone A alone for 12 continuous seconds or neutralizing the patrol. The patrol can also capture the zone. On depot defense, keep the patrol from capturing it for one minute.
- Change doctrine, commit reserves or call for withdrawal over the radio. The field leader's skill and stress influence the delay. You cannot move individual soldiers.
- Use the playback controls or Space to pause. Scroll or pinch to zoom, drag to pan, or select a name in the field team to follow that operator. Resolve finishes the same simulation immediately.
- View the report to settle the contract. Survivors keep their equipment and develop the skill selected in Training. Injuries require days off. Deaths are permanent.
- Each deployment or rest advances the calendar and charges the company for payroll and active training. Check available recruits every four days. Earn 120 reputation points to reach five stars. Operations can continue indefinitely after that.

The campaign and last 30 reports are stored in this browser's local storage. A battle checkpoint stores the original team, scenario, seed, elapsed ticks and orders. Replay uses those inputs with the current simulation code. Future changes to the simulation can change old replays. Moving between a hosted preview and a downloaded copy starts a separate save. Browser storage for local files varies.

## Run from source

Use Node.js 22.12+ or 24 and npm. The working build was tested on Node.js 24.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm test` | Exercise combat, replay, progression, injuries, purchases and large encounters |
| `npm run balance` | Run 224 seeded battles for a balance comparison |
| `npm run build` | Type-check and compile the web app into dist |
| `npm run preview` | Serve the latest build locally |
| `npm run standalone` | Build and inline all assets into dist/Blackridge.html |

## Implementation

- `src/model.ts` defines weapons, operator attributes, contracts and the seeded random generator.
- `src/campaign.ts` owns personnel, transactions, date advancement and contract settlement.
- `src/arena.ts` defines static cover geometry, segment intersection and visibility graph navigation.
- `src/sim.ts` advances combat at 40 fixed steps per second. The renderer is optional. Projectile motion includes vertical drop, swept collisions, simplified wooden cover penetration, hit regions, torso armor and near-miss stress.
- `src/view.tsx` draws the angled battlefield and animated units on Canvas. The 100 by 70 meter playing field uses flat ground and elevated obstacles. Some vegetation at the edges is decorative. Markers and soldiers are enlarged for legibility.
- `src/main.tsx`, `src/ui.tsx` and `src/live.tsx` provide the React interface, saves, playback and radio commands.

This prototype supports up to 12 company operators and 14 opponents, three map layouts, two objective types, four weapon options and body armor. Combat values are game approximations. There are no vehicles, faction politics, destructible buildings, elaborate medical simulation or cloud saves. The 16 generated portraits are reused across later recruitment classes.

The company crest and canvas figures are original artwork for the game. Generated art assets are under `public/art`. Third-party font, icon and runtime notices are provided in `public/notices.txt` and included in the standalone build.
