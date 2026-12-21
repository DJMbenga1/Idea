# Blackridge

A single-player browser game about running a private military company in fictional Vardania, March 2005. In v0.6.7 you can inspect which bones and organs a round reached and see how a damaged wall carried the weight of a gap. Loose pieces can collide and knock debris from earlier falls back into motion.

## Physical reality in 0.6.7

### Read an internal path

In **Playground**, use the starting four-on-four teams on **Karsk Valley**, seed **42828**. Choose **Resolve → Inspector → Shots**, select Karim Nasser and open **shot #12**. At **01:00.15**, the round reaches Anja Petric’s chest. The path crosses left rib 7, the left lung and left rib 9. The table includes the soft tissue between them.

- **Show anatomy** displays the pose at impact. The ring marks the first contact. Gold highlights contacted bones and coral highlights contacted organs. The side view zooms in on the first region touched. Turn the overlay off to see both exterior views.
- Read the colored strip from left to right. Segment widths represent distances. The last column shows the fraction of launch energy absorbed by each layer. A dark tail means energy ran out inside the region. If energy remains at the boundary, the simulation reports it there and ends the shot.
- Compare **Belov Mill**, seed **42822**, Petric’s **shot #3**. Costa’s plate stops the round. There is a blunt impact and no internal track.

### Follow a collapse

Use **Playground** with the starting four-on-four teams and **Adaptive squad**. Start the battle and pause. Choose **Next collapse** from the playback menu to go to the next falling wall section or roof strip. Each stop selects the soldier whose shot started the failure.

| Map and seed | Stop | What to check |
| --- | --- | --- |
| Karsk Valley · 42830 | First, 01:31.20 | Novak’s shot #46 breaks section 3 of the north wall. Choose **Watch fall** for two seconds at half speed. |
| Karsk Valley · 42830 | Second, 01:31.35 | Section 4 loses support and buckles before the roof falls. |
| Karsk Valley · 42830 | Third, 01:31.57 | The roof strip above section 3 falls, followed by the strip above section 4. Compare **+0.4 s** and **+1.6 s** to see the fragments collide and settle. |
| Belov Mill · 42819 | Third, 00:25.25 | Section 3 retains 40% of its capacity and fails under a 41% load. **Source shot** takes you to Novak’s shot #14. |

The gold bars show the extra load on each section. The teal bars show remaining capacity. The chart captures the instant before a support failure or just after a direct break or roof drop. **Collisions** counts impulses between fragments involving this fall so far. A collision between two piles appears in both reviews.

The dashed gold outline marks the original footprint. The counts and height refer to the selected section. **Start** restores the instant it gave way. **Shots → Collapses** lists failures observed so far. **Latest** returns to the furthest observed step. A shot can precede a support failure by several steps, so the original shot diagram can still show a standing wall.

### Inspect a building breach

1. In **Playground**, choose **Karsk Valley** with seed **42830** and the starting four-on-four teams. Start the battle, press **Resolve** and open **Inspector → Shots → Breaches**.
2. Choose **Novak #46** at **01:31.20**. The roof has lifted to expose the ground floor. Teal outlines mark standing sections. The dashed gold rectangle marks a two-meter gap in the north wall.
3. Switch between **Before** and **After**. The third section from the west had 20% integrity left. The strike brought it down. The diagram changes while the map stays at the end of the step.
4. Read **Resistance**. The damaged section still offered 59% of the resistance of intact material. The round arrived with 95% of its launch energy. The outer plaster took 45% and the timber took the remaining 50%. The inner plaster was never reached. The shot stopped 108.2 cm along the oblique path into the wall. The gold bar shows how far it got. Choose **Watch collapse** to follow the falling section.
5. Choose **Show full flight** to follow the round. Select **Inspect #** to reopen a contact. **Latest** restores access to later events after a rewind.

**Next breach** finds the next opening caused directly by a shot. Crates, stone barricades, mill walls and house walls all appear in the same list.

### Follow a magazine

Use **Karsk Valley** with the starting teams. Pause the battle and choose **Next malfunction** or **Next reload** from the next-event menu. The first two examples share a seed, so you can see two simultaneous stoppages. Use the second seed to follow a dud and an early reload.

| Seed | Time | Event | What to check |
| --- | --- | --- | --- |
| 42836 | 00:11.47 | Petric · Feed jam | G04-A round 1 is blocked. **Follow clearance** ends at 00:15.00 with the same round in the chamber. |
| 42836 | 00:12.07 | Cole · Feed jam | G03-A round 9 is blocked while Petric is still clearing her weapon. |
| 42834 | 01:06.55 | Cole · Misfire | G03-A round 28 is discarded. Clearing the stoppage chambers round 29. |
| 42834 | 01:08.70 | Voss · Empty reload | Voss drops G01-A, inserts G01-B and chambers its first round. |
| 42834 | 01:16.37 | Cole · Early reload | Choose **Follow reload**. At 01:19.02 G03-B holds 45 rounds. G03-A is stowed with eight and round 37 is still in the chamber. |
| 42834 | 01:22.40 | Cole · Shot #36 | Choose **Next shot** after the reload. The shot uses G03-A round 37 with G03-B inserted. Round 28 was a dud. |

Magazine IDs keep their original team, roster position and letter. **G03-A** is Gold 03’s first magazine. The number on a cartridge is its original feed order. Each soldier starts with five magazines’ worth of ammunition. The first cartridge comes out of the first magazine during setup. The roster shows rounds in the weapon, including the chamber or blocked feed, followed by spare rounds. After an early reload the weapon can hold a full magazine plus one chambered round.

Select a stage in **Weapon history** to inspect removal, insertion or completion. A soldier cannot fire during a reload or stoppage. First aid, a stun or panic can pause an action. Following it advances the whole battle, so overlapping events may appear in the **Both teams** menu. A soldier who falls or a battle that ends can leave a reload unfinished.

Choose a shot in **Weapon history** to see its flight. The flight log records the source cartridge, inserted magazine, load, heat and recoil immediately before firing. **Weapon at launch** pauses the battle at the end of the firing step. It identifies the shot just fired and shows the chamber after the weapon cycled.

### Trace a shot

Open **Playground → Start battle → Inspector → Shots**. Choose **Next shot** from the menu beside Next decision, then press the button. **Track to end** follows an airborne round until it stops, leaves the map or the battle ends. You can also **Resolve** the battle, select a soldier and choose a round. Campaign reports offer the same controls under **Replay**.

- **Map shot** pauses at the last observed step of the round’s flight and frames the whole recorded path. The white crosshair marks the target point at launch. The gold line follows the round. The numbered markers match the flight log.
- **Drag the slider** or select a log entry to move the cursor on both the map and the height profile. Read the elapsed milliseconds, distance traveled and energy remaining. Only the cursor moves. Soldiers, cover and equipment stay at the paused battle time. The cursor interpolates between recorded positions and applies each energy loss at contact.
- **Launch** and **End** jump to the corresponding battle steps. With the map closed, selecting a log entry also jumps to its battle step. **Latest** returns to the furthest step you’ve watched, restoring access to later shots.

### Inspect an impact

Select a soldier in **Inspector → Shots**. **Hits received** lists rounds that have reached that soldier so far, including armor stops. Choose an entry to pause and select the shooter and round. Scroll to **At impact** to see the soldier’s pose and armor when the round arrived. Select the name next to the timestamp to return to that soldier.

- **Along flight** looks in the round’s direction on its final approach. **Side view** shows the round entering from the left. The ring marks first contact. With **Show anatomy** off, gold highlights the region struck and teal marks plate coverage. The images use the same collision volumes as the simulation and omit equipment that does not stop rounds.
- The plate diagram shows the percentage remaining in each zone immediately after the strike. Read both plates from the wearer’s left to right. **Plate integrity** in the equipment panel shows both plates at the current battle time. **Front minimum** and **Back minimum** report their weakest zones.
- When a plate and body share a timestamp, open **Map shot** and select the numbered contacts separately. The slider alone shows the energy after all contacts at that time.

Use the starting Belov Mill teams with **Resolve** to check these examples.

| Seed | Inspect | Hits received | What to look for |
| --- | --- | --- | --- |
| 42822 | Rafael Costa | Petric #3 at 00:15.55 | After penetrating a crate, the round reaches the front plate with 60% energy. The lower center zone stops it and retains 54% integrity. |
| 42831 | Marek Voss | Nasser #3 at 00:27.67 | The lower right zone breaks. At 57.0 ms, contact 1 leaves 1% of launch energy. Contact 2 stops the round in the chest. |

### Follow a round through Belov Mill

Use the starting four-on-four teams at **Belov Mill**, seed **42822**, with both teams on Adaptive squad. Start the battle and pause.

- Choose **Next breach**. At **00:22.67**, Costa’s fifth shot breaks a 1.75 m section of mill wall. The round passes through brick, infill and brick with 21% of its launch energy left.
- Choose **Next breach** again. At **00:28.47**, Voss’s eighth shot shatters a crate and continues with 28% energy. Use **Track to end** to see where the round stops. Select **Inspect #2 · Crate** to examine the second crate. It retains 73% integrity.
- Choose **Show full flight** and select each numbered contact to compare the two strikes.

For a first-aid example, set both teams to **Pairs only** with seed **42837**. Incoming fire interrupts Cole while treating Voss at **00:56.92**. Cole returns and stabilizes Voss at **01:05.95**.

The profile plots height above the map datum against distance traveled. Its vertical scale changes per shot. A miss reports the horizontal offset from the intended target’s centerline, the round’s height over local ground and any movement by the target since launch. The log records the shooter’s stance, balance, fatigue, aim offset and residual recoil at launch. Each impact gives the speed on arrival. A plate and the body behind it can share a timestamp. Select a contact in the flight log with the map open to inspect the energy left after that layer.

### What determines the outcome

- **Flight and cover.** Each round leaves the animated barrel with its own velocity. Gravity changes its pitch and drag reduces its speed. Each step checks the swept segment for the first intersection, then spends any remaining time after a penetration or reflection. The solver measures the thickness of each layer along the shot line. A glancing hit on a crate can clip a plank without reaching the packing. Tree trunks have bark, mill walls have brick and infill, and houses have plaster over timber. The solver evaluates the full path once at entry, even across a step boundary. A strike within 16 cm of a previous chip on the same section can reduce entry resistance by up to 22%, fading with distance in three dimensions. Deeper layers still have their usual section resistance. When a layer stops the round, the inspector estimates the distance reached from the fraction of its resistance overcome. A layer that leaves less than 10% of launch energy absorbs the remainder. Wear lowers resistance and reduces the range of angles that can produce a deflection. Incidence is measured from the surface normal, so 0° is square on and 90° is grazing. Shallow strikes can reflect off stone and masonry. A sight line that crosses the top of low cover is blocked in both directions.
- **Destructible cover.** A crate breaks as a single unit. Stone barricades, mill walls and the four walls of each house have independent sections about two meters wide. On the first hit the house switches to a cutaway view. The room between opposing walls costs no material energy. A strike weakens its section according to the energy deposited there. Intact sections form one continuous collision volume. When a section fails, the entire height of that section falls. The surviving ends keep their original elevation and damage. Later rounds in the same step can cross the gap. Soldiers reconsider lost shelter and navigation updates at the end of the step. Crate and low barricade rubble is decorative.
- **Loss of support.** A continuous header distributes the extra weight above a gap across surviving sections of that wall. The distribution depends on wall geometry, roof span and the stiffness left in each section. Overloaded sections can buckle after a delay. Loss of roof weight can cancel a pending failure. A house roof spans the north and south walls in strips. Each strip releases once, 15 steps after the first end support falls.
- **Falling debris.** Fragments tumble under gravity, meet standing cover, bounce and settle. Contacts exchange momentum according to mass and relative speed. Friction damps sliding and changes spin. Pieces may settle on a pile, then move again if struck or if their support moves. A fragment can strike a moving body, disrupting aim and balance and interrupting first aid. Each falling section can stagger a given soldier once. These impacts do not count as gunshot wounds. Settled debris on the ground reduces the desired walking speed by 28% while crossing it.
- **Timing and near misses.** Within each 25 ms step, the earliest contact takes effect first. A round can break a barricade or weaken a plate before a later round reaches it. Exact ties follow launch order. A close pass triggers stress once per soldier per round, when the round passes the soldier with a clear line between them. Cover can shield the soldier. Height above the soldier’s stance counts toward clearance.
- **Body and vest.** The skull and jaw turn with the head independently of the torso. Tapered capsules follow the neck and limbs. Ellipsoids model the chest, abdomen, pelvis, shoulders, elbows, knees, hands and feet. The impact views use the collision shapes saved when the round arrived. A gold bracket in **Side view** shows how far the simulation traced the shot. Overlapping volumes on the same limb count once. A path shorter than 4.5 cm that misses the modeled bones and organs is a graze. Shorter grazes cause less trauma and bleeding. In Belov Mill seed 42822, compare Nasser’s shot #8 against Hayes’s upper arm with Costa’s shot #6. The first region touched counts, including an arm in front of a vest. Front and back plates follow the chest separately, leaving the sides and lower abdomen exposed.
- **Internal contacts.** The collision model includes a skull around the brain, a jaw, spine, sternum, twelve pairs of ribs, shoulder girdle, pelvis, limb bones and joints. The heart, paired lungs, liver, stomach, spleen and paired kidneys follow the torso. After armor, the simulation measures how much energy each layer takes along the ray. Overlapping shapes count once. The energy absorbed by contacted bones and organs contributes to trauma. The amount absorbed inside each organ also affects bleeding. The wound record names the organs reached.
- **Plate damage.** Each plate begins a battle with nine intact zones. The angle of the incoming round changes the effective thickness, with a cap at grazing angles. Resistance depends on the struck zone’s integrity. A stop can cause blunt trauma. A penetration breaks the zone and passes residual energy to the body. Zones sharing an edge absorb some damage. A broken zone offers no further resistance. The opposite plate takes no damage.
- **Handling and ammunition.** Recoil carries into the next shot and settles over time. Posture, injuries and balance affect control. A swap takes the fullest spare, keeps a partial magazine separate and drops an empty one. Reloading moves the support hand and its collision volume with the action timer. Nearby teammates with the same weapon can pass a whole magazine. Heat, fatigue and fieldcraft affect the chance of a malfunction. A misfire discards a dud. A feed jam takes longer to clear and retains the round.
- **Movement.** Acceleration limits starting, turning and stopping. Abrupt changes, impacts and firing disturb balance. The weapon, magazines, ammunition, dressing and vest contribute to carried weight. Distance, climbing, stance and changes of speed affect fatigue. Rest restores balance and reduces fatigue.

### Model limits

The dimensions, material strengths, injury effects and movement values are gameplay approximations. The body uses simplified shapes, groups small bones and omits many organs. A round stops in the first connected body region even if some energy remains at its boundary. Downed soldiers are excluded from further hits. Poses update once per step and figures are enlarged for readability.

Each house has one room. The structural solver distributes added weight along individual walls. It omits bending between walls and treats roof strips independently. Roof geometry is hidden in the cutaway and does not intercept bullets. Fragments use round shapes for mutual contact and center paths against terrain, cover and soldiers. Earlier walkthroughs and benchmarks below describe their original builds.

## Changes of command in 0.5.2

Select a **Deputy** in campaign deployment or for either Adaptive squad in the playground. **Automatic** is the default. In the playground, the appointment stays with the roster entry when another soldier becomes leader. Promoting the deputy clears the appointment.

- **Succession.** A ready deputy takes priority and needs 40% less time to reorganize. This is a game setting. The first order can take longer if the soldier is shaken or recovering from an impact. Downed soldiers and reserves cannot take command. The automatic choice favors ready candidates, then ranks leadership plus experience minus pressure. Roster order settles ties. When everyone is shaken or recovering, the highest scorer takes over and must recover before issuing orders.
- **Next command** follows the selected team through a succession even if the selected soldier falls. It opens **Team** on the successor and stops again at the first order and each teammate’s first clear instruction from that leader. The observer panel separates receipt from acknowledgment. It tracks the soldiers in the field at succession. Expand **Why** for the original scores and select a timestamp to rewind. In **Results**, select a change of command to review the latest recorded milestone for that handover.
- **Next rally** follows the selected soldier giving or receiving local guidance. A scattered soldier can keep pace with a calm veteran taking initiative within nine meters. Trust, experience and distance affect whom they follow. They need time to react and a clear view. Losing contact or coming under enough pressure to be pinned can interrupt guidance. Each soldier keeps their own objective, orders and contacts.

### Historical replays for v0.5.2

Use Belov Mill with the starting four-on-four teams, Adaptive squad and Reports + cover. Set **Gold deputy** to **Evan Hayes**.

1. With seed **42822**, select **Next command**. Voss falls at **00:43.55**. Hayes issues his first order at **00:45.65**. Cole understands an order at **00:49.42**. Compare with Automatic below. A quicker handover can still leave a soldier waiting longer.
2. With seed **42826**, set **Noah Cole** to **Veteran** and keep Hayes as deputy. Start the match and select **Anja Petric**. Choose **Next rally**. At **00:35.62**, she starts keeping pace with Cole while Hayes reorganizes. Review both sides in the formation log.

## The functioning squad in v0.5.2

Open **Playground** and choose **Reset setup** to restore the four-on-four match at Belov Mill, seed **42822**. Resetting replaces saved playground settings. Leave both teams on **Adaptive squad**, **Automatic** deputy and **Reports + cover**.

1. Start the battle, pause and open **Team**. Select **Next formation** in the menu beside Next decision. Voss starts in a wedge and calls for a column at **00:03.02** as the route narrows. Choose Hayes to see the delay before his formation changes. Use **Perception** to see his current path.
2. Choose **Evan Hayes** and **Next repeat**. At **00:12.92**, he mishears the call and requests clarification. Select Voss and use **Next repeat** to see him repeat it at **00:13.60**. Return to Hayes and step to the next repeat at **00:14.72**. He understands the instruction and picks a clear stop 2.3 m from his assignment. The game displays time rounded down to hundredths.
3. Expand **Formation log** for the last 16 updates, including command changes and casualty reports. Select a timestamp to rewind. A leader sees confirmations for the current order as they arrive. Select a reply to review its arrival. A confirmation means the listener understood the order. The soldier can still stop for cover or first aid.
4. At **00:43.55**, Hayes takes command. Cole loses direction at **00:43.75** and receives his new leader’s instruction at **00:48.47**.
5. For a comparison, set either team to **Pairs only**. Partners still exchange contact reports, request support, cover short moves and help observed casualties, subject to radio settings. This mode uses the earlier succession rules and disables squad orders and distress calls.

### What changed in 0.5.1

- **Clarification.** With Reports + cover, a soldier can acknowledge an instruction or ask for a repeat. Each leg of the conversation takes time. A repeat uses the original position even if the leader has moved. New instructions take priority when received. A late reply cannot confirm a newer order. A visual signal has no radio reply.
- **Spacing.** Soldiers leave more room during an advance, with tighter spacing in a column. They can relax that spacing to get through a doorway. For an obstructed stop, a soldier checks nearby positions up to 4.8 m away for a clear approach, separation from nearby teammates and progress toward the objective. While moving toward an alternative, Perception connects the hollow gold assignment marker to the solid teal destination.

### How coordination works

- **Formation.** The leader uses terrain, recent personal contacts (including received reports), incoming fire and doctrine. Open approaches favor a wedge. A threat in open ground widens the line. Obstacles tighten the group into columns. Spacing is a target. Soldiers skip blocked or backward waypoints and keep their own objective, treatment, cover and supported moves. Hold prevents a formation advance.
- **Communication.** Distance, stress and readiness affect delivery. Strain and low trust make a misunderstood call more likely. Reports only and Radio silence limit formation changes to nearby visual signals. Contact reports still require independent visual confirmation before firing. Team counts contact and cover exchanges separately from formation updates. History records changes and casualty notifications.
- **Leadership.** Leadership, experience, stress and panic affect succession. A successor needs time to reorganize. Witnesses, soldiers who hear a casualty report and those who lose contact can fall out of formation at different times. Veterans who remain calm can keep moving, offer support sooner and help nearby soldiers regain cohesion.
- **Trust and care.** Expand **Squad** in Team for each teammate’s trust score from the selected soldier’s perspective. Completed and missed exchanges affect trust for this battle. Nearby support, trust, stress and clear directions influence cohesion and the priority of advancing. A witness can report a casualty unless the radio is silent. A nearby helper can act on that report for ten seconds, subject to danger, route, dressing and single-helper checks.

## Historical pairs replays for v0.4.4

Use the default scenario with **Pairs only** on both sides and both radios on **Reports + cover**. Keep both sides in Pairs only after resetting for these examples.

1. Start the battle, press **Resolve** and open **Results**. Select **Petric covered Voss · 3.3 m** under Gold. The game replays the exchange at half speed, then pauses.
2. At **00:09.35**, Voss asks Petric for cover. Expand **Why Petric?** in **Team**. Hayes is his assigned partner, but he is moving. Petric reported the same area and has already stopped. Her score of 7.4 beats Cole’s 5.4 and Hayes’s 5.2.
3. Petric agrees at **00:09.80**. Voss starts moving at **00:10.60** and reaches his stop at **00:11.92**. The gold diamond marks the planned stop. The solid line traces actual movement. The meter shows how much of the move Petric could watch. The clock rounds down from 25 ms simulation steps.
4. Select **See return offer**. At **00:12.90**, Voss offers to cover Petric. He loses sight before she can move. Use **Watch** to follow his withdrawal. To see Voss cover first aid later, choose **Voss guarded Petric · First aid** in Results.
5. To follow the exchange live, pause near the start with **Marek Voss** selected. In the menu beside **Next decision**, choose **Next request** and press the button. Continue with **Next bound** and **Next handoff**. A bound is a short move supported by a teammate.
6. Try **Karsk Valley** with seed **42837** and the same teams. In Red’s results, Nasser offers cover back to Costa at **00:33.67**. Costa moves toward shelter until incoming fire interrupts the move. He travels 4.7 m, including 4.6 m with Nasser watching.
7. For an interrupted treatment, restore defaults and set seed **42836**. Inspect Karim Nasser’s history. Incoming fire interrupts care for Pavel Novak at **00:33.20**. Nasser returns and stabilizes Novak at **00:45.07**.
8. Change Gold’s radio to **Reports only**, then **Radio silence**. Compare the two team summaries. Changing one setting can change the entire fight.

## Inspector controls

- **Inspector** opens on the Gold leader. Pick a soldier from the name menu, use the arrows or select a miniature on the overview. Use **Soldier** for a close-up and **Map** to zoom back out. **Roster** shows the field log, capture progress and both teams.
- **Intent** explains what the soldier is doing, which observations matter and what can interrupt their plan. Expand a priority for its actual score contributions. Priority is a relative game score. Confidence affects willingness to advance. Treat both values as game scores.
- **Perception** filters unseen opponents out of the map and shows allies, the route, a reference vision arc and the soldier’s own numbered contacts. Solid coral rings mark visible opponents. Dashed amber areas mark estimates that grow less precise over time. The teal sector approximates sight against a stationary standing figure. Movement, posture, terrain, muzzle flashes and recognition time change actual detection. Battle audio and allies remain available to the spectator. Select **All units** to compare against the whole scene.
- **Contacts** lists range, bearing, source and certainty. Sounds and delayed radio reports can cue a search but cannot authorize a shot. Open a contact for its threat score and up to ten replayable observations. The map shows the latest five estimates, or three on narrow screens. The colored lines connect each time label to the estimate made then. The circles show uncertainty. **Closed tracks** keeps the last ten closures and their reasons. Contact numbers are personal to each soldier. A casualty’s last observations are frozen. Violet circles mark older areas worth rechecking once nearby tracks have faded.
- **Team** shows the last 80 calls for the selected soldier, grouping requests with their responses. Expand **Squad** to inspect roles, current activity and the selected soldier’s history with each teammate. Filter reports, requests or offers and choose an entry. The transcript is a spectator view of dispatch, receipt, outcome and any reply. Each soldier acts on information available to them at that step. A rewind to before delivery opens the sender’s view. On the map, purple connects participants, gold traces movement and the red arrow points toward the transmitted estimate. **Watch** plays a short clip from dispatch at half speed. **Map call** jumps to the last recorded part of that exchange.
- **Analysis** keeps up to ten responses per soldier. An attempt ends at the first shot, a switch, a lost sighting, incapacitation or the end of battle. Times reflect the main delay on each 25 ms simulation step, with recognition shown separately when a sighting took several scans. Cover comparisons show up to three distinct routes from the last evaluation. Selecting a route pauses the battle and marks it in gold. The best route can still lose to another action.
- **History** records the last 180 changes and samples confidence and stress every quarter-second while active. Select a chart point or a timestamp to pause there. Use the arrow keys and Enter to review the chart from the keyboard. The menu beside **Next decision** can also stop at a sighting, report, shot, cover choice, peek, judgment, wound or aid attempt. A report includes a sound or a radio observation. **Next radio** finds a transmission or receipt, **Next request** finds a request sent or received, **Next support** finds an offer and **Next bound** finds a move accepted by this soldier. **Next assist** finds an acknowledged guard during a reload or treatment. **Next handoff** finds a return offer sent by this soldier. Skipping stops when the soldier goes down or the battle ends, except that Next command follows the team. **Latest** returns to the furthest step watched. Rewinding recreates the simulation from the seed and inputs.
- After the match, open a soldier in **Results** to revisit recent decisions at the corresponding step. Battle log replays still begin three seconds before an event at half speed.

## What changed in 0.4.4

- **Partners and roles.** Select a name in the playground to pair two soldiers or leave someone unpaired. By default, adjacent roster entries form pairs. Changing a pair reconnects the former partners when possible. Roles are preferences. Movers tend to ask for cover, guards offer it more often and either may change jobs. Existing setups default to Flexible. The campaign uses the same decisions and default pairing.
- **Choosing a teammate.** Recent reports, distance, observed activity, assigned role and past responses affect the choice. A recent missed exchange encourages trying someone else for a few seconds. Only messages received by the soldier affect that history. These memories last one battle. The inspector preserves candidate scores from dispatch.
- **Independent assessment.** A request includes a location estimate. If free, a soldier can briefly search the sector. They require their own visual confirmation to provide cover. Nearby danger, poor firing clearance, injuries, a reload or a higher priority task can prevent agreement. When requests arrive together, first aid takes priority over a reload, followed by movement. Two soldiers asking each other to move use preferred roles, then call timing and roster order to break a tie.
- **Moving together.** A soldier advancing under cover compares up to five short routes. The choice accounts for obstacles, other known threats, the guard’s firing lane, fatigue and temperament. Incoming fire can leave a short-lived memory of an exposed direction. A soldier who reaches the stop can settle, signal readiness and offer cover back when able to shoot. A guard can hold a sector briefly through a lost sighting. Firing still requires a confirmed target.
- **Reading the outcome.** Team combines the request, response, acknowledgment, changes of sight, recall and completion. Coverage measures distance for moves and time for first aid and reloads. It counts steps when the guard still has the agreed target in sight, is stationary and has no recorded interruption such as a blocked lane, jam, reload or suppression. This is an observer measure. It does not guarantee that a shot was fired or that the move was safe. A mover may keep going until a withdrawal reaches them.
- **Results** prioritizes a move with the greatest distance under observation, then shows a first-aid or reload exchange and a return offer when available. Replays reconstruct the calls at the selected time, including delays.

## What changed in 0.4.3

- **Reports + cover** is the default for both sides and the campaign. **Reports only** disables cover offers. **Radio silence** disables team contact reports and offers. Soldiers can still see and hear the battle, notice casualties and act on their doctrine. The playground saves these settings separately for each team.
- A stationary shooter can offer a short window of covering fire to one nearby teammate. The recipient checks their own contact, proximity, injury, fatigue, stress, orders and weapon state. The offer can influence a choice to advance or seek cover. A soldier may decline, change course or lose support. Neither a call nor a reply authorizes firing without visual confirmation.
- Contact reports can establish an estimate, improve it or be set aside when the listener has stronger evidence. Soldiers hold back repeated calls about the same area. Transmission and response delays depend on distance, stress and readiness. Offers can be withdrawn and replies can arrive after the original situation changes.
- Soldiers leave space near corners and doorways. A blocked soldier can wait, choose a nearby stop or recalculate their own route around a teammate. Persistent firing obstructions encourage a wider sidestep or a different focus.
- **Results** shows each team’s call counts and replays its longest covered move, with a contact report as the fallback. Response analysis also handles a sighting and incapacitation occurring on the same simulation step.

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

The battlefield shows **v0.6.7 · WebGL 3D** or **v0.6.7 · Software 3D**. Both render the same textured figures. Software rendering works without WebGL 2 and uses simpler lighting. The standalone HTML embeds all textures.

- Individual perception combines attention, repeated glimpses, sounds, radio reports and visual confirmation. Soldiers weigh injuries, fatigue, equipment, personality, experience, cover and supporting fire. They check firing lanes for teammates, can change position and may reload during a lull.
- A hit can interrupt a burst, break a grip, buckle a leg or knock the wind out of someone wearing armor. Pain, stress and accumulated wounds affect how people move, recover and handle a weapon. Wounds can bleed faster during movement.
- Each soldier starts with one dressing. When the danger subsides, soldiers may tend to themselves or move to a nearby casualty. Threats can interrupt treatment. Completing it stops current bleeding and consumes the dressing. Incapacitated soldiers remain out of action. Serious untreated injuries can add a day of campaign recovery. Helping a teammate contributes to the helper's rating.
- In the playground, click a name to inspect equipment. Drag or use the arrow keys to turn the model. Use the magnifier to see the upper body. After a match, individual reports show injury sites, treatment and replays.

## Battlefield playground

Select **Playground** in the command sidebar or open `#playground`. The initial scenario is a four-on-four capture match at Belov Mill, seed 42822. The playground saves its settings separately and never settles a campaign contract.

1. Choose one of four maps and an objective. Use **Edit cover** to place up to 16 crates and barricades on the map. Tap a marked object to remove it. Switching terrain removes the extra cover.
2. Set each team to 1–12 operators. Choose training, approach, doctrine and radio settings for each side. The first operator leads. Select a name to change identity, individual training, temperament, partner, role or command. The shield toggles a vest. If both teams use Hold, they may spend the whole match out of sight.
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

The campaign and last 30 reports are stored in this browser's local storage. A battle checkpoint stores the original team, scenario, seed, elapsed ticks and orders. New campaign checkpoints and reports also store the physics version. Unversioned campaign records use v0.6.5 rules and display **Legacy physics**. Versioned v0.6.6 records retain their original impact and collapse rules. Records from builds before v0.6.5 can still play out differently. New battles use v0.6.7. Completed campaign results stay on file. Moving between a hosted preview and a downloaded copy starts a separate save. Browser storage for local files varies.

## Run from source

Use Node.js 22.12+ or 24 and npm. The working build was tested on Node.js 24.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm test` | Exercise perception, decisions, replay, rendering, campaign progress, field care and large encounters |
| `npm run physics` | Audit cartridge identities, flights, cover damage, breaches, close passes, impact views and armor across 24 seeded matches |
| `npm run command` | Compare first handovers using Automatic and the second soldier as deputy |
| `npm run formations` | Measure spacing and recovery from unclear directions in 16 repeatable matches |
| `npm run study` | Compare 24 repeatable four-on-four playground battles across the four maps |
| `npm run balance` | Run 224 seeded battles for a balance comparison |
| `npm run build` | Type-check and compile the web app into dist |
| `npm run preview` | Serve the latest build locally |
| `npm run standalone` | Build and inline all assets into dist/Blackridge.html |

## Simulation checks

### Shot accounting in v0.6.7

`npm run physics` cycles through all four maps with seeds 42817–42840. The audit checks that every issued magazine ends up in a weapon, in a pouch or discarded empty. Every cartridge that left a magazine must be accounted for exactly once as fired, discarded as a dud, chambered or blocked in a feed. The audit verifies flight times, distance, energy, struck body regions and plate zones. It checks that layer thicknesses add up to the full material path and energy losses add up to the total recorded for the contact. It matches every opening to a shot and checks the history and remaining solid sections of damaged cover. Internal tracks must have continuous layers and account for all energy after armor. Each wall snapshot must distribute the full amount of unsupported weight.

| Outcome across 24 matches | v0.6.0 | v0.6.1 | v0.6.2 | v0.6.3 | v0.6.4 | v0.6.5 | v0.6.6 | v0.6.7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Left the map | 1,107 | 1,171 | 1,156 | 1,147 | 1,150 | 1,204 | 1,222 | 1,075 |
| Stopped on terrain, cover or armor | 678 | 769 | 760 | 718 | 717 | 715 | 705 | 669 |
| Reached a body region | 192 | 208 | 207 | 192 | 193 | 193 | 180 | 179 |
| Airborne when the battle ended | 3 | 6 | 6 | 2 | 1 | 0 | 1 | 4 |
| **Total rounds** | **1,980** | **2,154** | **2,129** | **2,059** | **2,061** | **2,112** | **2,108** | **1,927** |

The 24 matches in v0.6.7 started with 960 magazines. Soldiers began ten reloads and fired three retained rounds. Eleven misfires and fourteen feed jams produced no projectiles. The audit recorded 440 hits on destructible cover, including 21 at previous chips. There were 153 penetrations, 28 deflections and 1,997 close passes. Of 180 soldier impacts, one stopped at armor. The remaining hits included six grazes, 68 paths contacting bone and 31 reaching an organ. A single path can appear in both contact counts.

Shots broke 24 stone sections, ten mill sections, one house section and 27 crates. Two more wall sections failed after losing support, and one roof strip fell. These failures released 241 fragments. All 14 falls involved collisions between pieces. No debris struck soldiers in this sample. Separate tests cover debris strikes, delayed chain reactions, relief of an overloaded section and replay after a collapse.

### Leadership changes in v0.5.2

In the 16 starting setups below, eight matches had a leadership change. The `scripts/command.ts` comparison names the second roster entry on each team and verifies that the first fall of a leader is the same in both runs. It measures the time from that fall to the successor’s first order. Both versions of all eight handovers reached an order.

| Measure | Automatic | Second soldier named |
| --- | ---: | ---: |
| Mean wait across the eight handovers | 3.80 s | 3.53 s |
| Seed 42822 | 3.25 s | 2.10 s |
| Seed 42827 | 2.85 s | 1.90 s |

The named soldier was ready in only those two matches. The other six handovers had identical timings. Later events can diverge and are excluded from the comparison.

### Squad coordination

The same 16 four-on-four setups ran on both versions with the v0.5.1 `scripts/formations.ts` script. Seeds 42822–42837 cycle through Belov Mill, Karsk Valley, Lesna Depot and Drava Pass. Changes in movement alter the encounters and the length of each match.

| Measure | v0.5.0 | v0.5.1 |
| --- | ---: | ---: |
| Misunderstandings followed by a clear direction | 65 of 88 | 78 of 83 |
| Mean wait for those clear directions | 3.08 s | 1.74 s |
| Approach samples following a formation waypoint | 3,112 of 4,630 | 3,057 of 4,313 |
| Approach samples within 1.5 m of a teammate | 32 of 4,630 | 4 of 4,313 |

The wait starts at the latest misunderstanding and includes recovery through routine orders. Consecutive misunderstandings count separately. The approach sample checks each moving soldier every quarter second while advancing at least 10 m from their goal. It excludes active targets, recent incoming fire, supported moves, treatment and cover moves. These figures describe this set of matches.

### Partner coordination

The same 24 four-on-four starting setups ran in both releases, cycling through four maps with seeds 42817–42840. Each release had 192 soldiers. To reproduce the comparison, run the v0.4.4 study script against each version. For v0.4.3 the script reconstructs the guard’s availability from the state at the end of each step.

| Measure | v0.4.3 | v0.4.4 |
| --- | ---: | ---: |
| Movement offers delivered | 486 / 500 | 501 / 512 |
| Accepted moves | 85 | 122 |
| Moves of at least 1 m after accepting | 45 | 80 |
| Moves with at least 1 m under observation | 30 | 42 |
| Total movement after accepting | 152.3 m | 268.7 m |
| Distance while guard had eyes on target | 95.6 m | 143.3 m |
| Active time within 0.7 m of a teammate | 0.00% | 0.00% |
| Active time within 1.4 m of a teammate | 2.58% | 2.63% |
| Active time holding fire for a teammate | 0.97% | 0.57% |
| Quick reversals per active soldier-minute | 2.14 | 2.44 |
| Median time to first focus | 6.55 s | 6.55 s |
| Soldiers who fired | 180 | 180 |
| Median time from first focus to first shot among shooters | 2.50 s | 2.89 s |
| Mean shots per soldier | 11.89 | 11.86 |
| Mean time seeking or using cover per soldier | 13.72 s | 12.86 s |
| Mean battle length | 61.98 s | 61.33 s |
| Reached time limit | 0 | 0 |

The v0.4.4 sample included 645 requests and 211 agreements across all tasks. Soldiers briefly searched 108 times before responding and agreed after 21 of those searches. There were 25 acknowledgments for first aid and three for reloads. Of 16 return offers, three led to another move. Agreement, acceptance, travel and arrival are distinct. The guard may lose the target before the response arrives.

The total distance with a guard watching increased by about 50%. Its share of accepted travel fell from roughly 63% to 53%. Soldiers also reversed plans more often and took longer to fire their first shot. These measurements leave room to improve follow-through when sight is interrupted.

Spacing and firing holds count each active soldier on each step. A quick reversal means returning to a previous plan within fewer than 32 steps (0.8 seconds). That measure counts active time with a ranked plan, ignoring target numbers and involuntary responses. First-shot timing includes intervening changes of target.

All 224 campaign checks finished before the limit. Difficulty still needs tuning. The eight-person team using Advance won all 32 runs in its scenario. These samples describe play in selected setups. The timing and cooperation models are gameplay approximations.

## Implementation

- `src/model.ts` defines weapons, operator attributes, contracts and the seeded random generator.
- `src/campaign.ts` owns personnel, transactions, date advancement and contract settlement.
- `src/arena.ts` defines cover, house footprints and walls, the mill interior, height on Drava Pass, line of sight and navigation.
- `src/sim.ts` advances the battle at 40 fixed steps per second. `src/tactics.ts` handles suppression, stance and reactions to incoming fire. `src/posture.ts` checks peeks and firing clearance.
- `src/command.ts` selects successors and records handovers. `src/handover.tsx` displays the observer timeline.
- `src/squad.ts` handles veteran guidance, delayed formation orders, acknowledgments, cohesion, initiative and casualty reports. `src/formation.ts` checks assigned stops and nearby alternatives.
- `src/team.ts` manages radio messages, requests, replies, handoffs and withdrawals. `src/cooperation.ts` evaluates partners, short routes and the memory of exposed ground. `src/spacing.ts` checks teammate clearance. `src/radio.tsx` displays the exchange timeline and replay controls.
- `src/perception.ts` maintains personal observations, delayed messages, sensory limits and contact priorities. `src/evidence.ts` combines reports, records historical estimates and models hearing loss after loud shots. `src/judgment.ts` evaluates actions and records changes of intent.
- `src/memory.ts` maintains anonymous areas and estimates movement. `src/cover.ts` compares nearby routes. `src/psychology.ts` handles response timing and judgment errors.
- `src/inspector.tsx` displays decisions and history. `src/observations.tsx` shows comparisons and evidence. `src/review.ts` detects the selected replay event. `src/analysis.tsx` displays timing, cover comparisons and judgment replays. `src/field.ts` renders the perception layer. `src/scenario.ts` converts playground settings into repeatable matches.
- `src/feed.ts` tracks individual magazines, chambered cartridges, jam clearance and reloads. `src/weaponReview.tsx` displays the feed diagram and event history.
- `src/handling.ts` manages recoil, heat, load and stoppages. `src/motion.ts` applies acceleration, weight and exertion.
- `src/material.ts` computes layer thickness, resistance and energy loss. `src/ballistics.ts` resolves surface intersections and records contact data for `src/shots.tsx`.
- `src/destruction.ts` tracks damage by section and splits breached walls into surviving pieces. `src/coverImpact.tsx` shows the structure before and after a contact.
- `src/collapse.ts` schedules support failures. `src/structure.ts` distributes loads and `src/debris.ts` resolves fragment contacts. `src/collapseReview.tsx` shows the cause, elapsed time, debris counts and strikes.
- `src/body.ts` shares an articulated pose between collision volumes and animated models. `src/anatomy.ts` builds internal volumes and traces their energy losses. `src/physics.ts` handles gravity, penetration, ricochet, damage to cover, injuries and bleeding. `src/care.ts` manages treatment decisions, interruptions and stabilization.
- `src/figures.ts` and `src/tailoring.ts` use instanced Three.js meshes with an orthographic camera. `src/inspection.tsx` uses the same animated figures for the soldier editor. `src/view.tsx` composites it over painted Canvas terrain and adds shadows, tracers and impact effects. `src/useFigures.ts` switches to the CPU renderer in `src/software.ts` if WebGL 2 is unavailable or the context is lost. `src/sound.ts` synthesizes wind, shots and impacts with Web Audio.
- `src/playground.tsx`, `src/main.tsx`, `src/ui.tsx` and `src/live.tsx` provide the React interface, saves, playback and radio commands.

## Scope

Campaign contracts use the three original maps and two objectives, with up to 12 company operators and 14 opponents. Belov Mill and elimination are playground options. The mill has open doorways. Soldiers can enter houses after a wall section falls. Crates, low barricades and mill walls can also break. Vegetation at the edges is decorative. Figures are enlarged for readability. The 16 roster identities use four shared facial textures with variation in skin tone, equipment and camouflage. Injury, ballistics and behavior are game approximations.

Generated artwork is under `public/art`. Third-party font, icon and runtime notices are in `public/notices.txt` and included in the standalone build.
