# Blackridge

A single-player browser game about running a private military company in fictional Vardania, March 2005. Version 0.4.2 lets you follow a clue from a teammate’s radio call to a confirmed sighting, then compare what two soldiers knew at the same moment.

## Try the inspector

Open **Playground** with the default four-on-four capture match at Belov Mill, seed **42817**. Use **Reset setup** if you want to replace a saved configuration with these defaults. Start the battle and pause before the first contact.

1. Select **Anja Petric** from the name menu. Choose **Perception**, then **Contacts**. Open the arrow beside **Next decision**, choose **sighting** and press **Next sighting**. The clock stops at **00:07.70**.
2. Open **#01** and select **Map evidence**. Hayes’s radio report arrived at **00:06.92**. Anja heard gunfire at **00:07.65** and saw the contact at **00:07.70**. Click any observation to revisit it. **Latest** takes you forward again.
3. At **00:07.70**, close the evidence map and use **Intent → Compare** to select **Marek Voss**. Petric sees two opponents and Voss sees three. Switch between their views and check their focus, intent and ammunition. Return to Petric and use **Next peek** to see her check over cover at **00:15.07**.
4. For a different experiment, change only the seed to **42823**, then resolve the match. Inspect **Rafael Costa** on Red. Fire interrupts treatment of Amina Traoré at **00:36.40**. He reaches her again and stabilizes her at **00:44.25**.

- **Inspector** opens on the Gold leader. Pick a soldier from the name menu, use the arrows or select a miniature on the overview. Use **Soldier** for a close-up and **Map** to zoom back out. **Roster** shows the field log, capture progress and both teams.
- **Intent** explains what the soldier is doing, which observations matter and what can interrupt their plan. Expand a priority for its actual score contributions. Priority is a relative game score. Confidence affects willingness to advance. Treat both values as game scores.
- **Perception** filters unseen opponents out of the map and shows allies, the route, a reference vision arc and the soldier’s own numbered contacts. Solid coral rings mark visible opponents. Dashed amber areas mark estimates that grow less precise over time. The teal sector approximates sight against a stationary standing figure. Movement, posture, terrain, muzzle flashes and recognition time change actual detection. Battle audio and allies remain available to the spectator. Select **All units** to compare against the whole scene.
- **Contacts** lists range, bearing, source and certainty. Sounds and delayed radio reports can cue a search but cannot authorize a shot. Open a contact for its threat score and up to ten replayable observations. The map shows the latest five estimates, or three on narrow screens. The colored lines connect each time label to the estimate made then. The circles show uncertainty. **Closed tracks** keeps the last ten closures and their reasons. Contact numbers are personal to each soldier. A casualty’s last observations are frozen. Violet circles mark older areas worth rechecking once nearby tracks have faded.
- **Analysis** keeps up to ten responses per soldier. An attempt ends at the first shot, a switch, a lost sighting, incapacitation or the end of battle. Times reflect the main delay on each 25 ms simulation step, with recognition shown separately when a sighting took several scans. Cover comparisons show up to three distinct routes from the last evaluation. Selecting a route pauses the battle and marks it in gold. The best route can still lose to another action.
- **History** records the last 180 changes and samples confidence and stress every quarter-second while active. Select a chart point or a timestamp to pause there. Use the arrow keys and Enter to review the chart from the keyboard. The menu beside **Next decision** can also stop at a sighting, report, shot, cover choice, peek, judgment, wound or aid attempt. A report includes a sound or a radio observation. Skipping stops when the soldier goes down or the battle ends. **Latest** returns to the furthest step watched. Rewinding recreates the simulation from the seed and inputs.
- After the match, open a soldier in **Results** to revisit recent decisions at the corresponding step. Battle log replays still begin three seconds before an event at half speed.

## What changed in 0.4.2

- Each soldier reconciles nearby radio and sound estimates using distance, age and precision. Sight can confirm an estimate. Two people seen together keep separate identities. Nearby noises can still be confused when several opponents are close. Older reports cannot immediately reopen an area that a soldier just cleared.
- Loud shots briefly mask quieter sounds. **Contacts** estimates how far away the soldier could hear standing footsteps in open terrain. Movement, stress, awareness and temperament affect that range.
- A soldier who witnesses a fall can end a search without learning the casualty’s condition. A soldier who lost sight earlier retains the last estimate. The archive records what each observer saw.
- Soldiers can rise briefly behind low cover to check remembered ground. They check weapon clearance before firing and allow a teammate time to cross before moving aside. A brief break in sight can preserve some aim when the soldier reacquires the same contact and is still aligned. **Analysis** shows clearance delays and any aim recovered.
- Soldiers give a new plan time to work and are less likely to reverse a recent change. Incoming fire, injury, low ammunition or a new focus can interrupt that commitment. Expand priorities in **Intent** for the actual contributions.

## What changed in 0.4.1

- A soldier can remember five approximate areas after losing sight of people. Old warnings decay, merge or clear with sustained observation. Each warning contains only an area and its history. Observed movement can inform a short estimate for up to 1.25 seconds. Unseen movement cannot update that estimate.
- Soldiers compare direct paths and short paths around a corner. They sample exposure along the path, consider likely movement and old sightings, avoid crowded stops and account for fragile cover. The exposure score weights the sampled views by certainty. The blocked count uses up to four perceived contacts. Neither measure guarantees safety.
- **Cautious** soldiers avoid exposed moves and spend longer checking evidence. **Protective** soldiers prefer nearby teammates and may go farther to help an observed casualty. **Watchful** soldiers have a wider field of view and more sensitive hearing. **Assertive** soldiers react more quickly and favor moving. **Methodical** soldiers hold memories longer and take more time to aim.
- In a close decision, a soldier can briefly underestimate risk, overvalue a warning or persist with an earlier plan. A new threat or urgent need can cut this short. The inspector calls this an error when the bias reverses the underlying ranking. The eventual outcome can still be favorable. A hesitation only counts if it actually occurs. Ducking voluntarily during a reload no longer registers as being pinned.
- The response model uses the 213 ms hardware-corrected mean from a simple visual button task in [Woods et al. (2015)](https://doi.org/10.3389/fnhum.2015.00131) as one reference point. Training, choice, pressure, hesitation and aiming delays are gameplay assumptions. The model has no combat timing validation.

## Soldiers and field care

The battlefield shows **v0.4.2 · WebGL 3D** or **v0.4.2 · Software 3D**. Both render the same textured figures. Software rendering works without WebGL 2 and uses simpler lighting. The standalone HTML embeds all textures.

- Individual perception combines attention, repeated glimpses, sounds, radio reports and visual confirmation. Soldiers weigh injuries, fatigue, equipment, personality, experience, cover and supporting fire. They check firing lanes for teammates, can change position and may reload during a lull.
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

The campaign and last 30 reports are stored in this browser's local storage. A battle checkpoint stores the original team, scenario, seed, elapsed ticks and orders. Replay uses those inputs with the current simulation code. Older checkpoints and replays can play out differently under v0.4.2. Completed campaign results stay on file. Moving between a hosted preview and a downloaded copy starts a separate save. Browser storage for local files varies.

## Run from source

Use Node.js 22.12+ or 24 and npm. The working build was tested on Node.js 24.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm test` | Exercise perception, decisions, replay, rendering, campaign progress, field care and large encounters |
| `npm run study` | Compare 24 repeatable four-on-four playground battles across the four maps |
| `npm run balance` | Run 224 seeded battles for a balance comparison |
| `npm run build` | Type-check and compile the web app into dist |
| `npm run preview` | Serve the latest build locally |
| `npm run standalone` | Build and inline all assets into dist/Blackridge.html |

## Simulation checks

The same 24 starting setups ran in both releases, cycling through the four maps with seeds 42817–42840 and 192 soldiers per release. To reproduce the comparison, run the v0.4.2 study script against both versions.

| Measure | v0.4.1 | v0.4.2 |
| --- | ---: | ---: |
| Quick plan reversals | 422 | 318 |
| Quick reversals per active soldier-minute | 3.23 | 2.18 |
| Median time to first focus | 6.55 s | 6.55 s |
| Soldiers who fired | 180 | 175 |
| Median time from first focus to first shot among shooters | 2.70 s | 2.50 s |
| Mean shots per soldier | 11.30 | 11.78 |
| Mean time seeking or using cover per soldier | 10.42 s | 13.43 s |
| Mean battle length | 48.48 s | 62.97 s |
| Reached time limit | 0 | 1 |

A quick reversal means picking a different plan and returning to the previous one in fewer than 32 simulation steps (0.8 seconds). The count ignores contact numbers and involuntary responses. Active time counts standing, crouching or prone soldiers with a ranked plan. Some reversals can be appropriate when circumstances change. First-shot timing starts at the first confirmed focus and includes any intervening loss of contact or change of target. Analysis measures individual responses separately.

All 224 separate campaign checks finished before the limit. Difficulty still needs tuning. The eight-person team using Advance won all 32 runs of its fixture. These samples describe play under specific setups and cannot establish realism.

## Implementation

- `src/model.ts` defines weapons, operator attributes, contracts and the seeded random generator.
- `src/campaign.ts` owns personnel, transactions, date advancement and contract settlement.
- `src/arena.ts` defines cover, the mill interior, height on Drava Pass, line of sight and navigation.
- `src/sim.ts` advances the battle at 40 fixed steps per second. `src/tactics.ts` handles suppression, stance and reactions to incoming fire. `src/posture.ts` checks peeks and firing clearance.
- `src/perception.ts` maintains personal observations, delayed messages, sensory limits and contact priorities. `src/evidence.ts` combines reports, records historical estimates and models hearing loss after loud shots. `src/judgment.ts` evaluates actions and records changes of intent.
- `src/memory.ts` maintains anonymous areas and estimates movement. `src/cover.ts` compares nearby routes. `src/psychology.ts` handles response timing and judgment errors.
- `src/inspector.tsx` displays decisions and history. `src/observations.tsx` shows comparisons and evidence. `src/review.ts` detects the selected replay event. `src/analysis.tsx` displays timing, cover comparisons and judgment replays. `src/field.ts` renders the perception layer. `src/scenario.ts` converts playground settings into repeatable matches.
- `src/body.ts` shares an articulated pose between collision volumes and animated models. `src/physics.ts` handles gravity, penetration, ricochet, damage to cover, injuries and bleeding. `src/care.ts` manages treatment decisions, interruptions and stabilization.
- `src/figures.ts` and `src/tailoring.ts` use instanced Three.js meshes with an orthographic camera. `src/inspection.tsx` uses the same animated figures for the soldier editor. `src/view.tsx` composites it over painted Canvas terrain and adds shadows, tracers and impact effects. `src/useFigures.ts` switches to the CPU renderer in `src/software.ts` if WebGL 2 is unavailable or the context is lost. `src/sound.ts` synthesizes wind, shots and impacts with Web Audio.
- `src/playground.tsx`, `src/main.tsx`, `src/ui.tsx` and `src/live.tsx` provide the React interface, saves, playback and radio commands.

## Scope

Campaign contracts use the three original maps and two objectives, with up to 12 company operators and 14 opponents. Belov Mill and elimination are playground options. The mill has a playable interior. Other buildings are solid. Crates and low stone barricades can break. Vegetation at the edges is decorative. Figures are enlarged for readability. The 16 roster identities use four shared facial textures with variation in skin tone, equipment and camouflage. Injury, ballistics and behavior are game approximations.

Generated artwork is under `public/art`. Third-party font, icon and runtime notices are in `public/notices.txt` and included in the standalone build.
