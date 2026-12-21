# Blackridge

A single-player browser game about running a private military company in fictional Vardania, March 2005. Version 0.3 expands the soldier simulation, wound reactions, field care and 3D models.

## See the soldiers in v0.3.1

Open the standalone HTML in a browser, choose **Playground** and press **Start battle**. The camera opens on the leader and pulls back to the map. Press **Soldier** or select any deployed name for a sustained close-up. **Map** restores the full view. To inspect gear before battle, select a name in the playground and use the magnifier.

The top right of the battlefield shows **v0.3.1 · WebGL 3D** or **v0.3.1 · Software 3D**. Both render the same textured models. Software rendering works without WebGL 2 and uses simpler lighting. All textures are embedded in the standalone file.

## Try the combat changes

Open the playground, reset the setup, enter **42824** as the seed and start the Belov Mill match. Choose Director, or follow Anja Petric on Gold. Open Evan Hayes in Results and replay the entry where Petric stabilizes him. Set the speed to 0.25× to study the animations. This sequence comes from the simulation. Altering the team, terrain or rules can change the result.

- Soldiers turn toward nearby gunfire, remember a rough location and need visual contact to shoot. They check the height and direction of their shot for teammates and can step aside when blocked.
- A hit can interrupt a burst, break a grip, buckle a leg or knock the wind out of someone wearing armor. Pain, stress and accumulated wounds affect how people move, recover and handle a weapon. Wounds can bleed faster during movement.
- Each soldier starts with one dressing. When the danger subsides, soldiers may tend to themselves or move to a nearby casualty. Threats can interrupt treatment. Completing it stops current bleeding and consumes the dressing. Incapacitated soldiers remain out of action. Serious untreated injuries can add a day of campaign recovery. Helping a teammate contributes to the helper's rating.
- In the playground, click a name to inspect equipment. Drag or use the arrow keys to turn the model. Use the magnifier to see the upper body. After a match, individual reports show injury sites, treatment and replays.

## Battlefield playground

Select **Playground** in the command sidebar or open `#playground`. The initial scenario is a four-on-four capture match at Belov Mill, seed 42817. The playground saves its settings separately and never settles a campaign contract.

1. Choose one of four maps and an objective. Use **Edit cover** to place up to 16 crates and barricades on the map. Tap a marked object to remove it. Switching terrain removes the extra cover.
2. Set each team to 1–12 operators. Choose training, approach and doctrine for each side. The first operator leads. Select a name to change identity, individual training, temperament or command. The shield toggles a vest. If both teams use Hold, they may spend the whole match out of sight.
3. Start the simulation. The playground is spectator-only. Enable **Director** to track the action or select a figure or name from either team. The ring marks the last position known to the selected soldier. Reset the camera for an overview. The speaker enables stereo sound. The droplet toggles graphic blood and limb loss, on by default. It has no effect on the simulation.
4. In **Results**, select a log entry for a half-speed replay starting up to three seconds earlier. Use **Rematch** to reproduce the original fight, **New seed** to vary it, or **Edit setup** to test a change.

## First deployment

Open **Review contract** on Operation Dustfall. Choose a field leader, route, initial doctrine and reserves. Deploy both founders for a two-on-two skirmish. You can buy equipment and sign more operators before deploying.

- Gold marks your company. Red marks the patrol. The camera can see everyone, while soldiers need line of sight to engage.
- Secure a junction by controlling zone A alone for 12 continuous seconds or neutralizing the patrol. The patrol can also capture the zone. On depot defense, keep the patrol from capturing it for one minute.
- Change doctrine, commit reserves or call for withdrawal over the radio. The field leader's skill and stress influence the delay. You cannot move individual soldiers.
- Use the playback controls or Space to pause. Scroll or pinch to zoom, drag to pan, or select a name in the field team to follow that operator. Resolve finishes the same simulation immediately.
- View the report to settle the contract. Survivors keep their equipment and develop the skill selected in Training. Most injuries require days off. Surviving a limb loss leads to medical retirement. Deaths are permanent.
- Each deployment or rest advances the calendar and charges the company for payroll and active training. Check available recruits every four days. Earn 120 reputation points to reach five stars. Operations can continue indefinitely after that.

The campaign and last 30 reports are stored in this browser's local storage. A battle checkpoint stores the original team, scenario, seed, elapsed ticks and orders. Replay uses those inputs with the current simulation code. Checkpoints and replays from v0.1 and v0.2 can play out differently under v0.3. Completed campaign results stay on file. Moving between a hosted preview and a downloaded copy starts a separate save. Browser storage for local files varies.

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
- `src/arena.ts` defines cover, the mill interior, height on Drava Pass, line of sight and navigation.
- `src/sim.ts` advances the battle at 40 fixed steps per second. `src/tactics.ts` handles individual sight and memory, delayed communication, cover, suppression, stance changes and movement decisions.
- `src/body.ts` shares an articulated pose between collision volumes and animated models. `src/physics.ts` handles gravity, penetration, ricochet, damage to cover, injuries and bleeding. `src/care.ts` manages treatment decisions, interruptions and stabilization.
- `src/figures.ts` and `src/tailoring.ts` use instanced Three.js meshes with an orthographic camera. `src/inspection.tsx` uses the same animated figures for the soldier editor. `src/view.tsx` composites it over painted Canvas terrain and adds shadows, tracers and impact effects. `src/useFigures.ts` switches to the CPU renderer in `src/software.ts` if WebGL 2 is unavailable or the context is lost. `src/sound.ts` synthesizes wind, shots and impacts with Web Audio.
- `src/playground.tsx`, `src/main.tsx`, `src/ui.tsx` and `src/live.tsx` provide the React interface, saves, playback and radio commands.

## Scope

Campaign contracts use the three original maps and two objectives, with up to 12 company operators and 14 opponents. Belov Mill and elimination are playground options. The mill has a playable interior. Other buildings are solid. Crates and low stone barricades can break. Vegetation at the edges is decorative. Figures are enlarged for readability. The 16 roster identities use four shared facial textures with variation in skin tone, equipment and camouflage. Injury, ballistics and behavior are game approximations.

Generated artwork is under `public/art`. Third-party font, icon and runtime notices are in `public/notices.txt` and included in the standalone build.
