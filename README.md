# Drevnik '86

> **Desktop only.** Drevnik '86 is designed for a desktop or laptop computer with a keyboard and mouse. Use a browser window of 1280 × 720 or larger. Phones and tablets are unsupported.

A single-player browser game about running an independent private military company in a proxy war between the USA, the USSR and the Drevnik government. The campaign starts on 14 March 1986 with two founders and $8,000.

## Download Drevnik '86

| Platform | First launch |
| --- | --- |
| [Apple Silicon Mac](https://github.com/DJMbenga1/Idea/releases/latest/download/Drevnik86-Mac-Apple-Silicon.zip) | Unzip, then drag **Drevnik '86.app** to Applications and open it. |
| [Windows x64](https://github.com/DJMbenga1/Idea/releases/latest/download/Drevnik86-Windows-x64.zip) | Extract the whole ZIP. Keep the files together and run **Drevnik '86.exe**. |

Both apps include the game and work offline. They have no verified publisher signature or Apple notarization, so your system may warn on first launch. The [latest release](https://github.com/DJMbenga1/Idea/releases/latest) includes SHA-256 checksums.

Each successful desktop build on `main` refreshes both links. At launch, the app checks GitHub in the background and saves any newer game for the **next launch**. You can finish your current session normally. If the check fails, keep playing offline. To update the desktop runtime itself, replace the app or extracted folder with the latest download. Campaigns stay in your local app profile, separate from browser saves.

[Desktop build instructions](desktop/README.md)

## Main menu and saves

Select **New game**, enter a company name of up to 32 characters and choose **Start campaign**. The name appears on contracts, messages and personnel records. On the radio your call sign is **Kestrel**. At base, press **S** and choose **Rename company** to change the name without restarting. Older saves open as **Field Services Ltd**. Each save keeps its own company name.

Use the mouse or **↑ / ↓** and **Enter** on the title screen. **M** opens the searchable field manual. At base, press **D** for the command directory. You can still use each section’s shortcut directly.

- **Continue game** resumes the latest autosave. **Menu** returns to the title screen. **Esc** closes an open file or camera mode first.
- **Save game** or **Ctrl+S** (**⌘S** on Mac) updates one separate manual save, at base or on deployment. **Load game** restores that copy. Starting over and loading a save replace the autosave after confirmation.
- An operation resumes paused, with orders restored through the saved frame. Press **Space** to run. Camera position and unconfirmed briefing selections are temporary. Playground exercises and replays leave both saves alone.

Keep using the same app or browser profile. Browser saves belong to the site or local file, so moving or renaming a standalone HTML file may change which saves are available. The regular and Veteran editions each have their own autosave and manual save.

## Decide who governs Drevnik

Press **3** to compare clients. Paid contracts shift influence, and each win earns 8–24 reputation. Reach **rank 5 (120 reputation)** with **50% influence for one client** to unlock their final operation. Every district they hold takes one opponent out of that battle. Finish or drop any second day you owe first. Keep taking other work to change sides, or win the final operation to settle the war. Your ceasefire record stays in **Reports [9]** if you continue in free play.

| Client | Final operation | What you’re fighting for |
| --- | --- | --- |
| USA | Negative Space | Recover the film that can force a Soviet withdrawal. |
| Drevnik | Open Session | Get the minister to a vote on disarming both militias. |
| USSR | Iron Schedule | Escort the fuel that lets the Workers’ Front control the railway. |

Read field letters after deployments one and three. In **Personnel → Profile → Development**, promote a qualified veteran to Corporal and choose an elite specialty after six deployments. This gives up to one grade in both specialty skills and eight extra points per lesson taught. Quarters expand the roster from 6 to 10 to 12. At rank 3, install the **radio direction finder** at HQ and field two operators with radios. A local source or Shortwave watch then gives exact enemy starts. Choose a client’s gear on the Contracts board to see their four permanent unlocks and buy equipment.

[Campaign progression audit and balance notes](PROGRESSION.md)

## Combat v0.46.0 · Measured risk

**Risk means risk.** The risk printed on a contract now decides how dangerous its patrol is to your squad, as well as how many men it has.

| Risk | The patrol | Contracts that cost a soldier, v0.43.0 → v0.46.0 |
| --- | --- | --- |
| Low | Slow to aim, poor shots, no fragmentation grenades | 23% → 4% |
| Moderate | Better shots with the usual kit | 47% → 26% |
| High | The best shots, in numbers | 86% → 36% |

**Your soldiers are harder to kill.** A bullet or blast does a company soldier about a third less harm than the same hit does an enemy. Once down he bleeds at 40% of the usual rate, so there is time to reach him. One rifle hit now rarely takes off an arm or a leg. A teammate who shoots him on purpose is as deadly as ever.

**No hidden crowds.** A rival office that is far behind can add one rifle to a low-risk patrol. It used to add two, which doubled some of them.

The figures count anyone killed, crippled or captured, from two to four soldiers on Low risk, four or six on Moderate and six on High, with nobody giving orders. They come from 48 fights on Low risk, 34 on Moderate and 36 on High. Run `npm run risk -- 12 20 0.46.0 01` to repeat the first two and `npm run risk -- 40 20 0.46.0 2` for High, or put `0.43.0` in place of `0.46.0` for the earlier rules. Contracts already under way and old replays keep their own rules. Both Playground squads still fight on equal terms.

## Combat v0.45.0 · What a man knows

Soldiers on both sides used to share more than they should. An order changed every man on the same tick, a dead friend was known to be dead from across the field, and a patrol knew at once that you had finished a stage. From v0.45.0 a man acts on what he has seen, heard or been told, and in his own time.

**Orders and news.** Your order reaches the leader first and the others by voice or radio, usually within three seconds. A man finishes what he is doing before he acts on it, and nobody leaves a wall under fire because of a word. When the leader falls, the next man takes over once he knows it, or once no order has come for a while. A patrol hears about a finished stage late, and its reserve is sent for by a leader who knows he has lost somebody. A reported position is a fair bearing and a guess at the range.

**Falling back.** Nobody turns round on the same breath. Men in the open run at once. Two or three in cover keep the enemy's heads down for a few seconds and follow. A broken patrol goes from one piece of cover to the next. A withdrawal now gives survivors up to **twelve seconds**. When the leader calls to break contact, half the squad covers while the other half goes.

**After a fight.** Nobody can tell from a distance whether a man is dead. Somebody goes over and kneels beside him. The leader asks who is still there, the men answer, and the nearest free man goes to look for one who does not. A part-used magazine is changed for a full one when it has gone quiet, one man of a pair at a time. An enemy lying on the ground is worth a second look.

**Shooting.** Close in, a man fires longer bursts with hardly a pause. Far off he takes his time. He waits with the rifle on the spot where an enemy ducked, does not kneel out of sight of a man he is aiming at, and does not reach for smoke with one at twenty metres. A runner who meets somebody in front of him stops and shoots.

**Behind cover.** A wall that hides a kneeling man is not a reason to lie down. He stays low for a few seconds after the last shot, shows himself less often when each look finds nobody, and may go to the corner to see what is out there. He slows down before a corner that hides the next stretch, and looks round it if somebody could be there.

**The patrol.** Pickets and men on high ground stay on their posts until the patrol has met somebody. One or two hold the circle. A push arrives together, the arms of a pincer wait for each other, and a second wave sets out twenty to forty seconds after the first. Nobody waits more than a dozen seconds at the last cover before the circle. The men who stay behind on a **Flank** open fire, so the pair has something to go under.

**Quiet moments.** Men step off one after another. Each has his own way of looking about: ahead, along his sector, at a friend, and now and then behind him.

Nobody shoots straighter or sees farther than before. Run `npm run human` to count odd behaviour, and `npm run human -- 64 0.43.0` to compare. Signed orders, saved battles and replays keep the rules they were recorded with. Choose **Simulation → v0.43.0** for the previous ones.

## Combat v0.43.0 · Specialists

**Weapons.** Every class of soldier has three more weapons. They use the class’s own magazines. The American, Soviet and surplus dealers stock them, and Orna Supply sells two of the new grenades.

| Class | New weapons |
| --- | --- |
| Rifleman | Zastava M70, AMD-65, Valmet Rk 62 |
| Assault | FN FNC, XM177E2, L85A1 |
| Marksman | M1A Match, Type 57, Drava M85 |
| Gunner | RPKS, Zastava M72, Valmet M78 |

**Grenades.** Four new kinds join fragmentation and smoke. Soldiers on both sides choose between the ones they carry by range, cover and how near their teammates are.

| Grenade | Thrown | What it does |
| --- | --- | --- |
| Concussion | 7–22 m | A smaller blast without fragments. Opens doors and stuns. |
| Stun | 8–18 m | Blinds anyone who sees it for up to four seconds. |
| Incendiary | 10–24 m | Burns on the ground for about 14 seconds, or 6 in the rain. |
| Tear gas | 12–26 m | Drives men out of a 6 m circle for about 16 seconds and spoils their aim. |

**Enemy specialists.** After the opening day, patrols bring men with a calling as well as a weapon. A matching shortwave watch counts them for you.

| Calling | Where he starts and what he does |
| --- | --- |
| Sentry | Holds a forward post until he meets someone. |
| Scout | Light and quick. Goes round the side the patrol was reported on. |
| Raider | Comes in from the other flank with a stun grenade and keeps coming. |
| Grenadier | Carries a full pouch and throws early at anyone behind cover. |
| Sharpshooter | Watches from high or distant ground and moves after a few shots. |
| Heavy | Helmet, plates and a support gun. Slow. Never more than one in a patrol. |
| Veteran | An experienced leader who keeps the patrol together. |
| Conscript | Little training. Stays close to his friends and frightens easily. |

Each force sends its own mix. The Red Hand leans on raiders, Free Orna on scouts and the Home Guard on conscripts. Civil Guard grenadiers carry tear gas.

**Battle plans.** Patrols have four more ways to set themselves out: pairs posted well forward, lines one behind another, the high ground, and an attack in waves. Specialists work from the objective and from what they have seen. None of them is told where your squad is.

Try any weapon or an extra grenade in the Playground. Run `npm run patrols` to compare patrols with and without specialists. Signed orders, saved battles and replays from earlier versions keep their own patrols and rules. Choose **Simulation → v0.42.0** for the ones before.

## Campaign v0.15.0 · The annals

Every man at Orna now has a mind of his own, and what happens between them follows from it. Nobody writes the story in advance. Each evening the men look at one another, weigh what they feel, owe, know and believe, and do what they most want to do. What one man does becomes a reason for the next.

**Who he is.** Eighteen leanings, such as temper, spite, guile, tenderness and thirst, and ten beliefs, about orders, God, money, mercy and which side ought to win. Something once made him that way. He has a family at home, a fear, an odd habit, and sometimes a thing he does not talk about. Open **Personnel → Character → Mind** to read what can be known of him. Candidates have a Mind page too, so read it before you sign them.

**What he feels.** The same event lands differently on different men. One man robbed is furious, and another is only sad. Strong feelings last. They come back on anniversaries, or across a table from the man concerned, and they turn into something else with time. A few change him for good.

**What they do.** They argue and change each other's minds, sit up with whoever is in trouble, play cards on credit, lend money and ask for it back. They confide in each other, and sometimes talk. They steal, and accuse the wrong man. They fight, apologise and make peace between friends. They play tricks in long chains, hand out nicknames, and make songs, carvings and radios about what they have seen. Letters from home bring children, funerals and bills. The dead are buried by men who remember what was owed.

**The annals.** At base, press **A**. **Threads** picks out the longest stories. Select any event to see **What led to it** and **What came of it**. **Made here** lists every work and where it ended up. **Unsettled** shows open debts, grudges and thefts. You learn what the company knows. A thief stays unnamed until he is caught, seen or owns up.

**Your part.** Now and then something reaches the **Inbox**: a theft, a fight, a secret, the card school, a man who needs an advance. You can always leave it to them. Make a man pay for something he did not do and he will remember who made him.

**Why he thinks so.** In **Off duty [O]**, each pair now lists the reasons behind what one man thinks of the other. Select a reason to open the event.

Combat rules are unchanged. The yard reaches the field through trust, bonds, grudges, strain and morale, which already mattered there. The same campaign seed and the same decisions tell the same story. Older saves open as they are, and start their annals with the next evening.

## Combat v0.42.0 · Keeping low

**A steadier picture.** The map zoom and the cinema lens stop before a soldier outgrows the camera feed, so the picture keeps its coarse 1986 raster. Puddles, prints, rubble, names and other fine detail fade in with distance instead of switching on and off.

**Two floors, no guessing.** The floor switch has two settings, **Ground** and **2F**. It cuts every house at the same height, and no building opens or closes because someone walked past. Upper rooms stand on a visible ground-floor wall, and stairs look the same at every zoom. A small arrow marks a soldier on the other level.

**Crouching.** A man who has seen, heard or been shot at by somebody nearby bends low between running and lying flat. He crouches on the move, takes the last steps into cover low, and drops to a knee when he halts in the open. A crouched walk is a little quicker than before, at about three quarters of normal pace. Running to cover, breaking off and long advances are still done upright.

**Movement.** Steps lengthen with speed. A runner leans forward, kicks his heels up and carries the rifle across his chest. A crouched man walks bent over his knees with his head up.

**Falls.** Legs give way first. Backs bend, knees fold one way only, and a blast throws the whole body. A body rolls until it comes to rest instead of stopping after a second and a half, and nobody is left sitting upright without a wall behind him.

Saved battles and replays keep their own combat rules, and show the new camera, animation and falls. Choose **Simulation → v0.41.0** for the earlier habits.

## Combat v0.41.0 · Human instincts

**In the field.** From v0.41.0, both sides follow the same rules, and nobody gets to know more than he has seen, heard or been told.

**Instinct.** A live grenade gets a shout. Men who see it or hear the shout run a few steps, drop flat, or now and then freeze. Burning ground is left at once, and nobody walks back through it. A nearby blast makes everyone duck. The first round out of nowhere takes a moment to understand, longer for a recruit than for a veteran.

**Movement.** Under threat a man runs to cover with the rifle down. Retreating men turn and run. Going prone and getting up take time. A soldier who loses sight of an enemy stays behind his cover and watches the place before moving on. He does not return to the stop he just left, and he remembers which line he was shot at along. Before contact he looks longer before open ground, and squads close up before they go in.

**Shooting.** Riflemen put a few rounds where a man ducked and may shoot back toward fire they only heard. A close or vanishing enemy gets a hurried shot. A falling enemy is watched for a moment. The pistol comes out when the rifle is dry and the enemy is near. A grenade needs about a second of wind-up, goes to the last place the thrower saw his man, and scatters with range. Shots give a good direction and a poor distance. In the dark a shape has to be made out before it is an enemy.

**Nerves and wounds.** Being in a fight is frightening before anything hits. A man who breaks in the open usually runs. Someone who has broken twice and is alone may give up. Nobody bandages himself or a teammate in front of a visible rifle unless he is close to bleeding out. Serious wounds keep a man back. Some of the fallen call for help, and a man who has lost a leg can come round and crawl once the bleeding stops. The last man left chooses once: slip away, hide, or stand. When it has gone quiet, whoever is left gets up and finishes the job, hurt or not.

**The squad.** The first sighting is shouted with a rough direction, and heads turn that way. A guard can cover a lane he can see down without having an enemy in it, and the man he covers runs across. When a zone goes quiet but will not come under control, one man looks behind the walls while the others keep watch. The leader keeps to a call for about twelve seconds. A new order from you replaces the call at once. On **Break** the squad drops back a bound. On **Flank** up to two men go round while the others fire.

Run `npm run human` to count odd behaviour over a set of battles, and `npm run human -- 32 0.40.0` to compare with older rules. Saved battles and replays keep the rules they were recorded with. Choose **Simulation → v0.40.0** to watch the earlier habits.

## Combat v0.40.0 · Surveyed ground

**Bigger, different battlefields.** Every field is about a third larger, from 170 × 128 metres for a local patrol to 260 × 192 for a major operation. New work is fought on surveyed ground, drawn from the company seed: a road network, a river or canal with bridges and fords, rail lines, and ten or so named landmarks such as a dairy, a cemetery, a quarry or a timber yard. Each of the four districts has five kinds of site and each site has four grounds. Work goes to ground you have not fought over first, so repeats are rare. Second days, road clearances and counterattacks return to the same ground with its damage. Squads cross rivers at the bridges and fords. Anyone who ends up in the water wades slowly and has no cover.

**A patrol with a plan.** The briefing says how the patrol means to fight. It can screen every approach, lie in ambush, dig in around one of the stops or sweep along one flank. Against a defence it can mass for one push or split for a pincer. A patrol on a longer job that has lost half its people and is under pressure breaks off and leaves. The work goes on without it.

**Fairer clocks.** Deadlines now come from the walk and the work, so every window can be met at a normal pace. The patrol needs **20 seconds** alone to take a circle, and that count cannot start before the squad could have reached it. Contesting a circle pauses the work instead of wiping it out. When the last enemy is gone, the remaining work runs at double speed. Reserves arrive out of sight of the circle.

**Partial pay.** Finishing A pays 25% of the fee and B 50%, even if the rest fails. Each evacuation bus pays 30%. Withdrawing halves the payment. Partial pay is not a win and moves no influence, but losing after finishing half the job costs 2 reputation instead of 4. On a two-car interception, missing the first car costs 40% of the fee rather than the whole contract. If the envoy’s escort falls, one deputy takes over for 20% less pay. Rescues move their beacons every time, allow for the real distance, and no longer need a medic.

**No more dead ends.** A soldier who runs from a fire goes back to the job. Two squads waiting for each other are sent back to work, and then the patrol closes in. A long walk tires people but no longer wears them out before the fight. A lone operator without ammunition can still finish the work.

**A less predictable register.** After the first day, clients, enemies, jobs and names are drawn from the company seed, and all 13 kinds of job appear about equally often. Many jobs carry an optional **side goal** with its own pay, such as bringing everyone home or taking the patrol leader out. From day three some have a **twist**, such as a night move, flak vests or a double shift. Weather can turn during a fight, and Planning says when to expect it. Patrols are smaller on the hardest jobs and pay is better.

Saved battles and replays keep the rules they were recorded with. The original sites are still in **Playground → Site**. Choose **Simulation → v0.39.0** for the earlier fields and clocks.

## Combat v0.39.0 · Grenade blasts

**In the field.** Grenade blasts arrived in v0.39.0. Human-like battlefield habits from v0.38.0 stay in place. Soldiers on both sides throw a fragmentation grenade when the rifle is the wrong tool. A contact behind cover, a wall, or two or more visible enemies bunched within 5 m gets a grenade after the rifle has fired three shots. A pinned thrower or a rifle that cannot fire can throw sooner. The throw stays between 10 and 28 m, shorter if an arm is gone, and only when the friends the thrower knows about are clear of the burst and its scatter. A man who can still shoot a lone enemy in the open keeps the rifle. A soldier moving across open ground does not stop to throw. Smoke is still used to cross or break contact when a grenade is not the better throw.

**Blasts.** A fragmentation burst tears limbs from anyone close to the seat. The lost arms and legs fly, blood sprays, and a man at the seat can be killed outright. A lost leg drops him. Farther out the blast still wounds, burns and shocks as before. The same burst cracks or shatters crates and barricades, blows nearby doors open, breaches a house or mill wall that takes the full force, and can start a fire in wood. Smoke stays on the side of a wall where the cloud was laid. Cover and a prone stance still reduce the injury. Saved battles and replays keep the rules they were recorded with. Choose **Simulation → v0.38.0** to watch a fight where grenades still only wound and scorch.

## Combat v0.38.0 · Human-like battlefield

**In the field.** Human-like battlefield habits arrived in v0.38.0. Lasting wounds from v0.37.0 stay in place. Nearby soldiers hear shouts such as Contact, Reloading, Covering and Moving. A teammate’s shout turns the head toward the speaker. An enemy shout turns the head toward the listener’s own sound estimate. A covering soldier keeps the assigned lane even when the first cover call is numbered 0. Under fire a man takes a nearby adequate hole instead of always walking to the cheapest stop. A soldier leaving cover pies the corner before stepping out. A house door gets a pause, a look through the opening, and a short wait if a visible teammate has not stacked yet. After the door opens he clears the near corner of the room. Pair partners split watch and movement on contact, including after the squad leader falls. Dusk, night and smoke slow an uncertain identification. A strained soldier can take a brief false alarm with no enemy identity. A trusted radio report stays current a little longer. Firing peeks vary with fear, ammunition and the last near miss, and a frightened man may skip a glance. Silent squads can still shout Contact. Reloading and Covering are local shouts. On Silent or Reports a man can shout Covering and hold the lane without a radio call. On Silent or Pairs, a man starting a bound shouts Moving, and a heard Covering call makes that bound more acceptable. A tactical shout does not pull the eyes off a live contact. A fresh sighting still holds the eyes after the man drops out of view. Under Advance orders, if a visible enemy is already taking the objective, a man stops to shoot him instead of rushing past. On contact the squad leader picks Bound, Base of fire, Flank, Hold or Break from his own sighting. Hold and Advance orders still bind that choice, and a teammate acts on the intent only after the order arrives. A grenade group is counted from the thrower’s own visible contacts. A pinned soldier can throw if the friends he knows about are clear of the burst. After contact, an elimination search follows last-seen ground, a witnessed fall, and uncleared rooms or windows. A spent or frightened man stays down until a named teammate or the leader calls him forward. Each man owns a look sector that shrinks under stress, a buddy’s sector covers the neighbouring gap, and the look inside that sector is irregular. Karsk Valley seed **43112** shows **wait for fire** and **cover lost** on the current rules. Iron Gate’s south route still keeps Cole alive, and the current fight is secured.

Saved battles and replays keep the rules they were recorded with. Choose **Simulation → v0.37.0** to watch a fight with lasting wounds and the earlier battlefield habits.

## Campaign v0.11.12 · Fair circles

Circle objectives now follow one of three roles. Opening capture keeps the circle in the middle. Defence contracts keep every circle on ground the squad can hold, and the patrol still wins by taking a circle for 12 seconds. Assault contracts place the circles toward the patrol. The patrol has to defend those circles, and holding one no longer ends the mission. Signed routes and battles already in progress keep their original checkpoints and capture rules.

## Combat v0.37.0 · Lasting wounds

**In the field.** Lasting wounds arrived in v0.37.0. Manner in the field from v0.36.0 and wound control from v0.35.0 stay in place. A soldier does not always feel a wound at once: a graze can go unnoticed for a few seconds, and the pain and flinch wait with it, while a severe hit or a lost limb is felt almost immediately. Self-aid waits until the wound is felt. Nearby teammates can see bleeding, a limp or a guarded arm even before the wounded man notices, and they can treat a walking wounded man. A hit to the face or skull can damage one or both eyes. Lost sight on one side cuts that half of the field of view. Blindness shortens recognition to close range, slows movement, sharpens hearing and keeps the soldier near a teammate. A soldier who loses an arm can stay in the fight one-handed, with a slower reload, a shorter throw and no drag. A soldier who loses a leg falls, then crawls and fires prone once bleeding is controlled, and cannot climb stairs. Missing limbs stay visible on the figure, a lost leg no longer plants a boot while crawling, and a blinded soldier reaches a hand forward while moving. Inspector **Condition** shows whether a wound is still unfelt, and **Sight** records eye damage.

**Afterwards.** Partial eye damage stays on the soldier and returns on the next deployment, then eases a little each day at base unless the eye is blinded. Blindness or a lost limb ends field service. A healed severe leg or arm wound can leave a lasting limp or weak grip, which slows movement, reload and starting comfort. Personnel → **Medical**, Headquarters Sick bay and the inspector show those lasting limits.

Saved battles and replays keep the rules they were recorded with. Choose **Simulation → v0.36.0** to watch a fight where manner is in play, wounds are felt at once, and a lost limb always takes the soldier out of action.

## Combat v0.36.0 · Manner in the field

**In the field.** Manner arrived in v0.36.0. Wound control from v0.35.0 stays in place. A soldier’s stored manner now changes ordinary field choices when the fight is not an emergency. Courage and pride favour advancing. Carried strain favours cover and holds a man back from advancing. Warmth, fellowship and loyalty favour watching a busy teammate, covering an advance and closing up. A shared habit makes that watch a little more likely. Privacy and a reserved manner make watching and regrouping less likely. Curiosity, craft and plain speaking favour checking a contact. Steadfastness favours holding a position and raises the breaking point. Warmth, loyalty, fairness and a shared habit let a man reach a little farther to give aid. A reserved man, or one who holds privacy, keeps slightly more room when passing a teammate. A warm commander is more likely to call out to a shaken man. Strain lowers nerve, and a private man under strain holds a little less. Playground soldiers receive the same stable manner for these rules. Inspector **People** notes that this manner is in play. Saved battles keep the rules they were recorded with. Choose **Simulation → v0.35.0** to watch a fight where manner still only lengthens a watch and a look at uncertain ground.

## Combat v0.35.0 · Wound control

**In the field.** Wound control arrived in v0.35.0. Individual wound care and aftercare from v0.34.0 stay in place. A catastrophic limb bleed or amputation is no longer finished by a dressing alone. Anyone with a dressing can put on a pressure dressing, which slows the bleed. A medic with a trauma bag can apply a tourniquet and stop it. A tourniquet stays on through movement. A later hit to the same part can still reopen the wound. Inspector **Condition** shows whether a wound still needs a tourniquet.

**Afterwards.** A pressure dressing without a tourniquet takes extra days and costs more to treat. The injury chart records a field tourniquet, a pressure dressing, and a tourniquet left on too long. Personnel → **Medical** and Headquarters Sick bay show that care state.

Saved battles and replays keep the rules they were recorded with. Choose **Simulation → v0.34.0** to watch a fight where a dressing still stops a severe limb bleed.

## Combat v0.34.0 · Wound aftercare

**In the field.** Combat v0.34.0 introduced aftercare. Each wound keeps its own kind, bleeding and care state. A dressing treats one wound. A fracture can be dressed to stop bleeding, then still needs a medic with a trauma bag to splint it. Remaining open wounds keep bleeding until someone spends another dressing. A dressing can slip if the soldier keeps moving for a long stretch, and a later hit to the same part can reopen dressed wounds. Neglected severe wounds can start an infection that raises pain. A soldier who deploys while wounds are still recovering starts with less blood. Inspector **Condition** lists every wound with its kind and whether it still needs care. **Health** combines blood, pain, shock, open wounds and infection.

**Afterwards.** Settlement keeps every wound, including minor ones. Each wound heals on its own clock: a graze closes sooner than a fracture, burn or organ wound. Personnel → **Medical** shows Health, the current care for each wound and a lasting injury chart with the operation, field care, remaining need, the course of care and whether the wound later healed. Headquarters lists the same open and recovering wounds. A wound left open in the field, or dressed late, needs extra days, can infect, and costs more to treat. An unsplinted fracture also takes longer. Infection holds that wound until the ward or a referral treats it, and an untreated infection can worsen overnight. The field ward dresses remaining open wounds after the first night of care. The chart still records that those wounds reached the ward open. Training on light duty holds wound recovery. The infirmary shortens care for soldiers on leave. A later deployment can aggravate a wound that is still recovering and return the soldier to medical leave, and a hit to the same part can reopen it. Trieste referrals and rehabilitation shorten care on every wound and clear infection. Healed wounds stay on the chart.

Saved battles and replays keep the rules they were recorded with. Choose **Simulation → v0.33.0** to watch a fight where a dressing still finishes a fracture, or **v0.32.0** where one dressing still closes every wound.

## Combat v0.33.0 · Individual wound care

**In the field.** Each wound keeps its own kind, bleeding and care state. A dressing or splint treats one wound. Remaining open wounds keep bleeding until someone spends another dressing. A medic with a trauma bag can splint a fracture. Neglected severe wounds can start an infection that raises pain. Inspector **Condition** lists every wound with its kind and whether it still needs care. **Health** combines blood, pain, shock, open wounds and infection.

**Afterwards.** Settlement keeps every wound, including minor ones. Each wound heals on its own clock: a graze closes sooner than a fracture, burn or organ wound. Personnel → **Medical** shows Health, the current care for each wound and a lasting injury chart with the operation, field care, remaining need and whether the wound later healed. Headquarters lists the same open and recovering wounds. A wound left open in the field needs extra days, can infect, and costs more to treat. Infection holds that wound until the ward or a referral treats it. The field ward dresses remaining open wounds after the first night of care. The chart still records that those wounds reached the ward open. A later deployment can aggravate a wound that is still recovering and return the soldier to medical leave, and a hit to the same part can reopen it. Trieste referrals and rehabilitation shorten care on every wound and clear infection. Healed wounds stay on the chart.

Saved battles and replays keep the rules they were recorded with. Choose **Simulation → v0.32.0** to watch a fight where one dressing still closes every wound.

## Combat v0.32.0 · Personal identity

**Who they are.** Each operator now keeps a stable identity beside the four combat traits. Five manner facets — Warmth, Candor, Pride, Steadfastness and Curiosity — plus two held values and personal tastes. Open **Personnel → Profile → Personality** to read them. The same notes appear on the printed service record.

**Evenings and gossip.** Compatibility from shared values, shared tastes and clashing manners changes who sits together, who pulls up a third chair and who can join a clique. After supper a man notices the other person’s strongest manner and may pass that impression on. A reserved listener can refuse the story. Second-hand impressions travel into the next briefing. Shared tastes and values colour the supper talk. Held values also colour how a man takes a field story: Courage, Fairness and Loyalty each weigh the acts they care about.

**Manner can change.** Sitting with someone who shares a taste or a value can leave a man a little more open. A proud man who keeps meeting a disliked taste can grow more protective of his standing. Curiosity rises when he keeps asking after people. Each facet stays within twelve points of the manner he arrived with. Gold marks on **Personality** show that starting manner. **Relationships** records what he has noticed or heard about the other person.

**Lived memory and needs.** A shared table can leave a lasting memory: a taste they keep returning to, a taste that soured, a value they both hold, or a value that crossed. Those memories stay after gossip fades and slightly change who he wants to sit with next. **Relationships** lists what he kept. Held values and tastes also colour what he seeks when left alone, and which preoccupation takes hold when two needs are close. Fellowship and warmth pull him toward company. Privacy and quiet evenings pull him toward solitude. Craft, the workshop and target practice pull him toward mastery. Loyalty, courage and fellowship pull him toward purpose. After a fight, a man who holds Courage, Fairness, Loyalty or Craft writes a private judgment of what he saw. **Personality** states the values and which needs pull harder.

**Inner life and distress.** Each man also keeps a private manner: who he notices, how plainly he speaks, what he reaches for when the day is hard, and how he carries strain. Beside the tastes he already liked, he may keep quieter habits: fishing, birds, sketches, a harmonica, football, pipe smoke, river swimming, puzzles, boot care, woodsmoke, old newspapers and pocket knives. Those habits change what he seeks when left alone. A shared habit raises compatibility, can leave a lasting memory, and makes a shared meal count for a little more. After a hard fight his manner decides whether he wants company, quiet, the bench or a reason to keep going. Strain then changes who he will sit with: a private man pulls back, a warm man looks for someone. Company eases a warm man’s strain more than a private man’s. Quiet or the bench eases a man who carries the day that way. A warm man is also more likely to leave a small favour, and more likely to sit with someone who is worn down. **Personality** and **Outlook** say how he carries a hard day. At supper a man notices the manner furthest from the middle, so a reserved or humble man is as visible as a warm or proud one. A blunt companion can leave him a little plainer. A proud man takes a stolen seat harder. Fellowship, plain speaking and steadiness each judge a field act they care about. A hard fight can shift warmth or steadfastness by a point. Strain keeps quiet need rising, and a worn man can keep another up at night. A warm listener eases more strain; a curious listener eases less when the other man holds privacy.

**In the field.** New battles use v0.32.0. Warmth makes a willing soldier look a little farther for a busy teammate. Curiosity can add a short extra look at uncertain ground. Saved battles keep the rules they were recorded with. Older companies receive a stable identity on load without rewriting a mission already in progress.

## Combat v0.31.0 · Sidearms and grenades

**In the field.** New battles use v0.31.0. Soldiers can carry a service pistol, loaded pistol magazines, fragmentation grenades and smoke. Playground squads and opposing patrols are issued this kit. Company operators carry only what Stores issued. Buy pistols, magazines and grenades from the dealers, then issue them in the Armory. A pistol purchase also brings two loaded magazines.

A soldier draws the pistol when the rifle is empty, jammed, or reloading, and when a contact closes inside 8 m. He keeps changing the rifle magazine while the pistol is out, and he holsters the pistol once the rifle is ready and the contact is farther than 14 m. Smoke goes out when a soldier is pinned, withdrawing or advancing across open ground. A fragmentation grenade is thrown at a grouped or covered contact between 11 and 28 m, and only when teammates are clear of the burst.

**Explosions.** A grenade or a breach charge wounds and can kill anyone inside the blast. Cover and a prone stance reduce the injury. Wood and crates can catch fire. Rain shortens a fire. Standing in flame burns, and soldiers try to leave it. The blast raises stress and fear in men nearby. Later trauma, and the chance of PTSD after repeated exposure, includes blast and burn injuries. Smoke cuts how far a soldier can see through the cloud. Saved battles and replays keep the rules they were recorded with.

## Combat v0.30.0 · Speaking up

**In the field.** If a soldier sights down his rifle at a teammate, someone close to either man can call him by name. The speaker has to see both men, be within ten metres of the shooter and spare a moment from the fight. A rescue debt, a promise, a close friendship or a shared table can give him a reason to speak. The gunman weighs his own trust in that voice against his anger and the pressure around him. The briefing names friends on the starting detail who could speak up. The shooter gets one warning. Open **J → Field** to see who spoke up and whether the gun came down.

**After a shot.** Press **2 → Inbox** and open **Deliberate fire**. A miss also goes on the record. When the shooter returns with the company, there are four days to respond. Follow the names in the notice to check the relationships before you decide.

- **Publish the finding** keeps the original suspension and reassures the people affected.
- **Add six days off duty** keeps the shooter out longer. Even friends who know what he did may object to the extra punishment.
- **Lift the suspension now** restores availability if the shooter is otherwise fit. Letting the deadline pass returns him after the original term. Both decisions can cost you the confidence of the target, witnesses and people close to the target.

The men may lodge a joint refusal against the shooter. A casualty can raise his objection when he gets out of the infirmary. Check **4 → Personnel** before the protest deadline. The company can still lose people to desertion. A ruling changes how soldiers feel about command. It does not make them forgive the shot.

**Iron Gate.** With the two prior accidents in the seed 2006 test, v0.30.0 still has the earlier recording: South and Advance, Hayes shoots Cole at 31.6 seconds, and the squad wins a man short. Under v0.31.0 the same South and Advance deployment is secured, Hayes uses a grenade on the patrol, and Cole lives without the feud coming to a shot. The v0.30.0 center route with Cole one metre closer ends the crossing when covering fire stops. The v0.30.0 north route with Balanced and the same adjustment leaves Cole wounded in the abdomen. Run `node --import tsx --test tests/friendlyFire.test.ts` to compare the deployments.

## Combat v0.29.0 · Wait for fire

With **Adaptive squad** and **Reports + cover**, troops on both sides can call for fire before leaving shelter. A soldier taking a covered move listens for a recent shot on the agreed lane. If the first burst has already passed, the mover stays behind the obstacle and asks for another. The guard still needs a safe shot. If the wait expires, the mover declines and reassesses.

Recruits take longer to react and want fresher fire. Cautious soldiers wait longer for a burst and tend to go back if it stops. Methodical soldiers take an extra moment to commit. Assertive soldiers accept longer pauses and favour finishing a short crossing. Watchful soldiers notice a lull sooner and give nearby alternative cover more weight. A Protective guard can hold a peek longer to help.

A recall takes time to reach the mover. Seeing the guard go down can interrupt a crossing right away. Otherwise a prolonged silence is the warning. The mover checks the way back, the destination, nearby shelter and whether getting low in place would put them out of sight. Incoming fire, casualties and orders can still interrupt the plan.

**Watch both decisions.** Reset Playground, select **Original layout → Karsk Valley** and start the battle. Pause with **Space**. Choose **wait for fire** in the event menu, then click **Next wait for fire**. Repeat with **cover lost**. The camera follows the soldier and **Intent** explains the choice. **Team → Cover** separates the request, the guard’s answer, the actual departure and the end of a move. Waiting time is excluded from crossing time.

Saved battles keep their original rules. Run `node --import tsx --test tests/crossing.test.ts` to check both squads, interrupted crossings and replay.

## Combat v0.28.0 · Friendly fire

After an accidental hit, press **J → Loyalties**. Look at both files. The wounded soldier may accept the explanation immediately, brood over the wound or come around days later. The shooter may try to make amends. A defensive shooter who keeps getting blamed can turn against the injured man. The files retain names, dates, the first incident and subsequent hits even when the short-term memory of cover fades.

**How to intervene.** Discuss the hit in Debrief after the operation. Press **O → Pairs → Clear the air** to bring them together. Kept promises of cover, reassurance and rescues can also repair a relationship. Forgiveness eases the cover penalty and restores some trust. A new incident can reopen the grievance.

**Before deployment.** A warning appears when two soldiers have serious grudges backed by distrust or resentment on both sides. Select the warning to arrange a meeting, or leave one soldier off the detail. The warning includes reserves. A lone grudge or competing for promotion cannot trigger deliberate fire.

**In combat.** Under pressure a soldier who sees a hated teammate weighs the grievance against empathy, discipline, cooperation and composure. He can let the teammate pass, lose sight of him or deliberately fire a single round. The same ammunition, accuracy, cover, armor and injury rules apply. A miss still counts as an attack. The game awards no combat hit or kill for shooting a teammate. Other soldiers must see both people to become eyewitnesses.

**Afterwards.** Open **J → Field** to watch the decision, or read the operation report for the outcome. An attack breaks a partnership between the two men. Witnesses lose trust in the shooter. A serving attacker spends four days off duty. Death is permanent. Older replays retain their original rules, and a dated friendly-fire grievance from a previous version is treated as an accident.

**Reproduce the feud.** Run `node --import tsx --test tests/friendlyFire.test.ts`. The v0.28.0 Iron Gate case supplies two accidental hits by Cole against Hayes in prior operations. It lets the campaign run for a week, then simulates combat with seed 2006. On the center route with Advance, nobody turns on a teammate in the starting formation. Move Cole one metre toward Hayes before deploying and Hayes shoots Cole at 30.725 seconds. Voss misses the incident. Another test verifies a witnessed miss. A separate test starts before deployment and brings the same two men together to avert the danger.

## Combat v0.27.0 · Fire from cover

In **Playground**, choose **Reset setup → Original layout → Karsk Valley** and start the battle. Press **Space**, select **firing peek** in the event menu and click **Next firing peek**. The view jumps to a soldier on either side. Step forward with **0.25s** to see whether they find a clear shot. **Intent** shows the reason, shot count and time until the next check.

Soldiers keep their protected position while they rise over a low obstacle or step around a nearby corner. A personal sighting can prompt a look around a corner. The soldier needs a clear route back, enough space and a lull in incoming fire. Recruits take longer to settle. Cautious soldiers limit their exposure, Watchful soldiers look longer and Assertive soldiers can reach farther around a corner. Protective guards stay up longer for a teammate.

With **Adaptive squad** and **Reports + cover**, a guard can fire short bursts across a teammate’s move. If an enemy ducks out of sight, the guard needs a positive reply and a recent personal sighting to spend up to two rounds on that spot. Cautious soldiers and marksmen wait for a clear look. Movers favour nearby shelter, check it again on arrival and can offer to cover the next move. Review the route and shots in **Team → Cover**.

**Watch a crossing.** Reset Playground, select **Simulation → v0.27.0** and choose **Original layout → Lesna Depot**, seed **42979**. Pause at the first **firing peek** and step forward nine times. At 17.275 seconds Traoré’s intent reads **Cover Costa**. He has fired once at Voss and twice at the last sighting while Costa crosses. Costa reaches shelter at 17.55 seconds.

Run `node --import tsx scripts/peekStudy.ts` to compare 45 seconds of twelve seeded battles per version across the four maps and three objectives. **overlap** counts rounds fired while the named teammate is moving on the agreed route. **covered** counts distinct moves with such a shot. The last three columns use the new peek state. Older recordings retain their original rules.

## Combat v0.26.0 · Breaking ranks

A soldier who understands a move may hesitate, refuse that commander for the rest of the operation, or back a friend who has already refused. The radio can only report a refusal if the reply gets through. Check **J → Field → Watch** to see what the soldier experienced and **J → Company** for the loyalties that shaped the decision.

**In the field.** A fresh round coming in can remind a soldier of the last time the same leader let him down on cover. Repeated defiance and severe betrayals also matter. Someone in open defiance holds his position, defends himself and can still help a casualty. He rejects movement orders and requests to cover that leader’s advance. Switching through Hold or changing the squad’s pace cannot bring him back. He can accept a successor and will withdraw with the squad. Under pressure, a friend in the same clique who sees his signal can join him. A debt to the leader may keep the friend on the other side.

**At roll call.** Press **4** to open Personnel. A persistent refusal or a pattern of refusals can turn into a demand to relieve the commander. Broken pay reviews, broken promises and losing friends to desertion can also prompt a walkout. The same incident carries different weight with different people. Signers draw wages and refuse deployment. Friends decide whether to support them, defend the accused or stay out of it. One night can draw in a friend from another clique. He can bring in someone else the following night.

| Your decision | Consequence |
| --- | --- |
| Accept a change of command | The leader spends four days off the roster and loses morale and confidence. Grudges ease but can survive. |
| Meet a pay or rest demand | The organizer gets a permanent raise, or everyone who signed gets two days off deployment on pay. |
| Send a trusted mediator | He sits out today and speaks to the people shown beside his name. He can peel away supporters. The deadline stays in place. |
| Let the deadline pass | The organizer and committed supporters desert. Some who signed may stay behind. |

**Desertion is permanent.** A contract advances the clock just like a day at base. Check the deadline before deploying. Departures end partnerships and mentorships, stop wages and return issued equipment to stores. Read the journals and service records under **Personnel → Deserters**. The company can lose its entire roster. If you can still afford a recruit, press **5** to start again with the same company and history.

**Two reproducible cases.** Run `node --import tsx --test tests/mutiny.test.ts` for the pay dispute and its alternatives. With seed 1986, hire Cole, promise Hayes a review, then refuse it when it comes due. Hayes stops reporting for duty. Voss signs beside him. On the following day Cole backs Voss. Ignore the demand and all three leave. With seed 1998, Cole can instead bring Voss back at a private hearing.

New campaigns use the expanded maps and under-fire behavior. Existing replays retain their recorded rules, including the temporary refusals in v0.23.0 through v0.25.0.

## Combat v0.25.0 · Staying in cover under fire

In **Playground**, reset the setup and choose **Original layout** on **Karsk Valley**. Start the battle, pause with **Space** and choose **Next under fire**. The camera follows the soldier who made the decision, on either team. At about 17 seconds Petric heads for a building. Keep stepping to see Voss wait behind a crate and Traoré duck when a round hits the stone wall. **Inspector → Intent** shows the warning, the soldier’s experience and when they’ll reconsider advancing.

- **Hold on to good cover.** A near miss, an enemy seen firing this way or a round stopped by nearby cover can interrupt an advance. A shot hitting a wall gives the defender a rough direction without revealing the shooter. More rounds extend the wait. A new objective, an obstructed shot or a teammate offering support won’t send someone out into the same fire. A withdrawal still takes priority.
- **Check the crossing.** Soldiers check which side of the obstacle blocks fire and how much of the route lies in the open, including turns. If the only way to cover is a long exposed run, they can go prone where they are. A pinned soldier can crawl the last few steps. A breach or a shot from the flank triggers a fresh check.
- **Read the lull.** Recruits stay down longer and accept less exposure. Composure, stress and temperament affect the wait. A cautious recruit may still be down when an assertive veteran starts looking for a shot. Soldiers can return fire from shelter before they resume moving.

Run `node --import tsx scripts/underFireStudy.ts` to compare v0.24.0 and v0.25.0. Each training level plays the first 45 seconds of eight seeded daytime battles across four maps and two objectives. The study counts time within 30 cm of a selected shelter position in the 2.3 seconds after a hit or near miss. It excludes reserves, casualties, aid, casualty drags and retreating squads. Wall strikes alone don’t start that measurement. These scenarios illustrate behavior and don’t predict the outcome of a campaign.

| Recruit squads, both sides combined | v0.24.0 | v0.25.0 |
| --- | ---: | ---: |
| Share of time at selected cover after hits or near misses | 42.0% | 66.2% |
| Seconds advancing or moving to clear a firing lane during those windows | 1.15 | 0.325 |
| Seconds moving toward shelter still over six metres away during those windows | 3.85 | 1.3 |
| Total travel over the whole sample | 3,107 m | 3,106 m |
| Shots fired over the whole sample | 153 | 126 |

## Combat v0.24.0 · Wider battlefields

All campaign sites have wider approaches. Scouts can follow the north or south track around the center, then move between the outbuildings, field walls and freight stacks. In **Deploy squad**, use the wheel to inspect cover and **0** to fit the field. Convoy escorts and reconnaissance finish on the far side of the district.

In **Playground**, choose **Battlefield → Major operation** to see the outer ridges and woods. **Original layout** still offers the 100 × 70 m arena. Saved battles keep their original terrain and the Rally drill uses its original Open battles preview setup.

### Open battles

Standard capture now takes **18 uninterrupted seconds** for either side. Capture, elimination and checkpoint routes have no overall time limit. The clock shows elapsed time. **+60s** advances up to one minute and pauses if the battle is still active. If both sides hold position, you can change orders or withdraw.

Rescues and the triage exercise retain their deadlines. A demolition raid starts its extraction window when you arm the charges. Road interception still depends on the courier’s arrival, and Signal hunt ends with the last broadcast. A timed defense is won by surviving the hold. Checkpoint work, enemy control and optional shortcuts still use their own clocks.

At a campaign briefing, open **Deployment → Soldier orders**. Set pace and fire independently for each soldier, including reserves. Choices last one deployment and travel with that soldier in saves and replays.

| Order | Benefit | Cost |
| --- | --- | --- |
| Conserve | 30% less movement fatigue | 12% lower pace |
| Hustle | 10% higher pace | 30% more movement fatigue |
| Deliberate | Single shots with 15% less spread | 0.25s more aim time |
| Snap | 0.18s less aim time | 20% more spread |

Normal pace and Adaptive fire keep the usual behavior. Terrain, formation and injuries still affect speed. Reckless attacks can override fire orders. Fire at a last known position uses the existing covering fire rules. Try different combinations in **Playground → Operator → Soldier orders** on either team.

## Campaign v0.11.5 · Battlefield expansion

**Choose your ground.** Review a contract to see the field dimensions. **Deploy squad** opens a survey before the clock starts. Pick an operator from the roster or press their number, then click in the gold strip. Select an operator again to move them. Keep two metres between positions and leave a route to the objective. The wheel zooms the map. Use the arrows and Enter to place by keyboard, Delete to remove one position and Esc to return to the briefing. **Auto-fill** places the remaining operators along your chosen approach. Reserves wait behind the line. **Start battle** confirms the formation.

**Read the patrol.** The patrol chooses positions before you place your squad. It weighs cover, high ground, open views of the objective and routes around the flanks. A local source or a matching Shortwave watch reveals occupied 20 m squares. Combine both sources for exact starting positions. Enemy reserves stay unmarked. In a live contract, the tactical map shows the enemies your team can see. Use the wheel or + / − to zoom, drag to pan and press 0 to see the whole field.

**Return to familiar ground.** Each company gets a seeded version of each site in its four districts. Karsk has orchard rows and field walls, Lesna has rail sidings and freight, Drava has wooded ridges, and Belov has brickworks and timber yards. The field grows with contract risk and company rank. Multi-stage operations can extend farther. A routine first-day Karsk patrol covers 160 × 112 m. A rank-five high-risk operation at Drava covers 250 × 198 m. A return to the same ground keeps its buildings and damage, and the briefing says when you last fought there. Earlier sectors retain their original structures, and ongoing deployments and recordings retain their signed plans.

### Regional battlefields

Each district contains its original battlefield and five kinds of site. Each of the five is surveyed in four places with their own names, such as Grain Road · Upper Kosna, so a district holds 21 battlefields for every company. Check the caption under the morning reconnaissance photo for the selected contract’s site. Review the contract for a map of the actual roads, elevations and buildings.

| District | Original site | Transport route | Settlement | Outlying site | Crossing | High ground |
| --- | --- | --- | --- | --- | --- | --- |
| Karsk Valley | Karsk Crossroads | Grain Road | Parish Green | Orna Orchards | Orna Bridges | Chapel Hill |
| Lesna Depot | Central Depot | Freight Junction | Station Quarter | Fuel Siding | Canal Basin | Customs Post |
| Drava Pass | Drava Junction | High Saddle | Miners’ Camp | Pine Hollow | Torrent Bridge | Radar Station |
| Belov Mill | Turbine Hall | Timber Road | Workers’ Court | Old Kilns | Mill Race | Clay Pits |

The district’s needs determine the mission. Convoys favor transport routes, village defenses favor settlements, and rescue or reconnaissance jobs often take you farther out. New orders avoid the last site fought over in that district. A second day, a road clearance and a counterattack the day after a loss return to the same ground. The two opening patrols use the original battlefields. Local intelligence and control apply across the district. Open doors, rubble and alternative objectives stay at their own site.

**Try a major operation.** Choose **Playground** from the main menu or press **P** at headquarters. Choose **Drava Pass** under Terrain, **Pine Hollow** under Site and **Major operation** under Battlefield. Select **Deploy squad**. Change the seed to regenerate the same type of terrain. The Playground reveals both sides for testing. Changing the seed, field size, site or district clears custom cover. Choose **Original layout** for the earlier camera and combat demonstrations below. Scripted Lifeline and triage exercises keep their fixed setups.

## Phase 5 · A living Drevnik

**On the morning watch**, point to a contract or use **↑ / ↓** on Overview to bring up the corresponding reconnaissance photograph. These are four archived frames from 14 March. The morning report and sector file track current conditions. Signed figures include yesterday’s deployment and the night that followed. A hollow marker on the pressure bar shows yesterday’s front.

**Press R** at base to switch on the field radio. Click a preset, turn the wheel or use **← / →** to tune. **↑ / ↓** steps through the calls on that channel. **Space** plays a transmission again. **M** toggles receiver sound and remembers the setting. **Esc** closes the set. The synthetic voice clips and their transcripts are included in the offline game. Listening costs no time or money.

| Preset | What comes over the air |
| --- | --- |
| 1 · Radio Drevnik | The morning news, changes of control and Parliament’s latest measures. |
| 2 · CEDAR | American contracts and the one-time Lifeline rescue while available. |
| 3 · VOLNA | Soviet contracts. |
| 4 · District net | Local shelter and supply reports. An active source calls in rival movements for that sector. |
| 5 · LINDEN | Drevnik government contracts. A second day you owe is announced first and marked as due today. |

Opening the set from a briefing tunes to its order. Opening it on the map tunes to local traffic. Use **Review contract** to inspect an offer before deployment or **Open sector map** to follow a report.

**On deployment**, switch on **Sound** beside **Deploy squad** for the opening radio check. Sound starts off for each mission. The live monitor always captions squad traffic in the tactical view. Press **R** with the live roster open to read missed calls. The leader acknowledges your order after the radio delay. The first operator to spot the patrol gives range and bearing. The synthetic English field calls work offline.

**After the operation**, select a call on the **Field net** strip, then use **← / →** to step through the recording. The plot shows friendly routes up to that call, sampled about once per second on the original building footprints. Click a name to highlight their track. The first contact call marks the reported sighting with a red diamond. **Play call** repeats the message. **Watch** opens the replay at half speed with up to two seconds of lead-in. **Back to results** returns to the same call. Older reports keep their original replay without the plot.

Press **0** at base for the Orna district map. Click a sector or use the arrow keys, turn the wheel to zoom and click the zoom readout to reset. The **Front** sheet marks garrisons with crossed rectangles and contested ground with diamonds. Longer arrows show greater pressure from U.S.-backed forces in blue or Soviet-backed forces in red. Gold marks a Drevnik government checkpoint.

Press **F** to switch to the **Contracts** sheet. The envelopes show who will pay your company to operate in each sector, even behind enemy lines. Major Harlan uses **CEDAR** for U.S. orders. Major Sokolov uses **VOLNA** for Soviet orders. Captain Ilic uses **LINDEN** for the Drevnik government. Follow a telex from briefing to field monitor and debrief by its call sign, day and map grid. For example, **VOLNA 001/3473** is the first day’s Soviet order at Belov Mill.

Try recruiting the rail dispatchers at Lesna Depot, then press **N** to rest. Check the district wire for rival activity and compare the next morning’s front, freight rate and contracts. Radio Drevnik covers Parliament and the front. After a deployment, local shelters report how many residents found beds or need help.

- **The war advances one day per deployment or rest.** Washington funds Northstar and Moscow funds Vympel Group. They attempt to open supply routes and move to neighbouring sectors. Taking a job where a rival is active blocks its operation. Control changes when pressure reaches a coloured end of the bar. Neighbouring garrisons reinforce each other, but a long front stretches a sponsor’s reserves. A weakening garrison can withdraw before a rival takes over. A sector you visit gets two nights of respite.
- **Politics and trade affect the field.** Parliament changes policy every three days. The Home Guard backs the Americans and the Workers’ Front favours the Soviets. Control, shortages and VIP missions influence their strength. Strikes, curfews, levies and relief corridors affect supplies or civilian movements. Each sector supplies a dealer. Better stocks and trust lower freight costs after opening day.
- **People remember.** Local trust, displaced residents and supply change after operations. Structural damage can offset a victory. The debrief records the immediate effects, then overnight trade and population movements appear on the map. Sources cost less where your company is trusted. They report rival movements and let a larger deployment bypass one hostile without reducing pay.
- **Contracts reflect local needs.** Shortages and displacement raise larger fees. About four in ten Moderate contracts lead to a second day, and the register names that job before you sign. Win the first and the second heads the next morning’s list, on the same ground, with $1,600 added to its fee before the standing adjustment. The other three offers stay open. Resting or taking other work breaks the agreement and costs one standing point. A field loss ends it.
- **Every company gets its own register.** After the shared first morning, clients, patrols, risks and operation names are dealt from the company seed. Jobs offered yesterday or fought this week are less likely to come straight back. High-risk work moves between districts and pays more for the larger patrols it faces.
- **Side goals and changes to the job.** A side goal pays an extra fifth or quarter of the fee, only with a win. Missing it costs nothing. From the third day some orders carry one change, such as a night move, flak vests or a patrol two men short. The fee and the printed strength already allow for it.
- **Saves and recordings.** Existing companies keep their sector flags, battlefield damage, operation history and live orders. Local conditions start on the day of migration. Replays use the signed objective and leave the campaign alone. Time stops when the game is closed.

### Routes and objectives

The two opening patrols teach capture. Aircrew jobs use beacons and the ambulance. Other campaign contracts now use two or three checkpoints. Review the ground and the work time at each stop before deployment. The first zone starts at least 20 metres beyond the gold strip. The generator keeps checkpoint centres at least 28 metres apart and checks for connected ground around the site's roads, tracks, buildings, cover and slopes.

**Circle roles.** Capture puts the circle in the middle so both sides can fight for it. A defence keeps every circle on ground the squad can hold, and only the patrol can take those circles. An assault puts the circles toward the patrol, which must defend them. Holding an assault circle does not award the patrol the mission.

**Read the survey.** Green dashes give the order of work. A gold line from A to C means a shortcut is available. Finish A by the listed time to bypass B. Miss the window and the squad has to complete B as well. High-risk routes and second-day deployments require all three stops.

**Protect the operator.** At least one operator must be in the circle, unpinned and free to work. For either side to count, the ground-floor walk to the marker must be nine metres or less. Closed doors and walls block access. Clear the patrol from the circle except when recording a signal. On capture, the enemy wins after 12 seconds alone. On a defence route it needs 20. On an assault, the patrol can delay the work by holding the circle, and the squad still has to finish the stops. The patrol’s count starts afresh at each stop. On fresh ground a patrol with reserves can counterattack as you finish A. A returning patrol retains its own relief schedule. Check the roster for the active task and the clock. Hold remains in effect until you change orders. Clearing the patrol still leaves the work to do.

| Assignment | Field objective |
| --- | --- |
| Convoy escort | Form the column and clear the eastern crossing. Contesting the road pauses clearance. |
| Facility protection | Start the generator and restore the exchange. Contesting the site pauses repairs. They fade when nobody is there. |
| Search and rescue | Recover two wounded aircrew at their beacons before the limit shown in the briefing. Each handoff pays half. Operation Lifeline remains a separate one-time rescue. |
| Reconnaissance | Record from different bearings. Contested time counts. Success gives seven days of local intelligence. |
| Evacuation | Hold three separate boarding points for seven seconds each. Every departed bus shelters up to 80 residents, even if the contract fails. |
| Recovery | Bring the film carrier to the western handoff. If they fall, keep a teammate within three metres of F for three seconds with a clear path to the case. |
| Village defense | Secure the school and hold the escape road. Get to each stop before the patrol does. |
| VIP protection | Keep the leader on their feet. They must personally escort the envoy at each stop. If they fall, one deputy takes over for 20% less pay. |
| Demolition raid | Once the charges are armed, any operator must reach the western transport before it leaves. A successful raid shifts pressure toward the client. |
| Supply drop | Signal the aircraft and cover the landing zone. Once the cargo lands, control the zone for seven seconds to resupply the district. |
| Road interception | Take the lookout. Hold the road for the last five seconds before the car arrives. Miss it at B and try again at C. On major operations, stop a different car at each roadblock. Success grants four days of intelligence. |
| Signal hunt | Tune the receiver and follow the bearings. Record 12 seconds across five seven-second broadcasts separated by five seconds of silence. Contested time counts while recording. Success grants six days of intelligence. |

Demolition raids and supply drops enter the contract pool on day four. Road interception and Signal hunt join on day eight. Vehicles, cargo and charges are represented by map objectives, radio calls and timers. The carrier, protective detail and wounded aircrew are individual soldiers. Past recordings and battles already in progress keep their original orders.

**Practice a route.** In **Playground**, choose a district, site and battlefield size, then select one of 11 assignments under **Mission**. Local patrol gives you the shorter variants. Major operation requires every checkpoint. Both squads follow the orders you set. Gold must finish all required stops. Red wins by stopping Gold. On defence routes Red can also overrun a checkpoint. Use **Rematch** to keep the map, stops and deployment or **New seed** to generate a new exercise. Choose **Standard objectives** to return to Capture, Defense and Elimination.

## Campaign v0.11.4 · Returning to the front

After a battle, choose **Review return contract** in the after-action report when another patrol is available in that sector. Your next client may have sponsored yesterday’s opponent. The briefing names the patrol’s posture.

- **Patrol readiness.** For three days the latest engagement in a sector influences the next patrol. An enemy in control starts aggressively and brings up reserves by eight seconds. A returning garrison covers your last approach. A group that withdrew, lost at least half its deployed patrol or still has someone in your custody from that action regroups instead. It opens on Balanced orders and calls reserves by 20 seconds. Other patrols use 14 seconds. Pressure can bring any of them forward earlier. A matching Shortwave watch confirms approach, strength and reserve timing.
- **Standing orders.** Hold back at least one operator in Deployment. Under **Call reserves**, choose manual control, the leader’s first sighting, a known casualty or the enemy starting a claim. The acting leader needs a working radio, command authority and a free channel. The normal command delay applies. You can still order reinforcements before the trigger, and reserves automatically take over if the field team falls. Lifeline keeps its rescue orders.
- **Road clearance.** A timeout, an objective relocation or a structural support collapse can close the local access road for the next three days. Look for **+$300** in the register. Win a return contract with an active operator inside the final zone at ground level or a deployed Engineer still in action. The bonus appears separately in Finances and is included in the report payout. A failed attempt leaves the original repair date in place.
- **Freight.** The Atlantic Line uses Karsk Valley. Volga Export uses Lesna Depot. Press **L** and select **Road contract** to review a blocked route. If a shipment is held solely for a closure, opening the road by the inbox deadline sends it back through customs. Political conditions still apply, including payments from the other side. You can also request an escort, reroute the cargo or return it. Check the deadline before waiting for repairs.
- **Personnel and film.** The prisoner list shows who holds each man and when he goes home. Releases and exchanges can affect future patrol readiness. Service histories record reserve calls, deployment from reserve, custody and road clearance. Use the replay timeline to revisit command calls and shifts of control. Paired films show a shared objective change once.

Existing recordings keep their original plans. New deployments record the sector briefing, standing order and any Engineers eligible for clearance. Replaying a fight never pays the company again.

Run `npm run campaign-warfare` for 62 two-contract campaigns across all four maps. The test uses the same deployment preparation as the briefing, saves and reloads the company after each operation, replays all 124 battles and checks outcomes, event histories, field analysis, income and duplicate settlement. The Belov Mill return compares four starting intervals. On the expanded site in v0.24.0 Voss returns to an open road. In v0.25.0 through v0.30.0 Cole returns without either founder and the patrol loses at all four intervals. In v0.20.0 Hayes recalls the cost of the first victory. With a four-metre interval, Hayes reopens the road. With the same seed and formation, talking to Cole about the war beforehand reduces Hayes’s strain from 60 to 54 and Cole reopens the road instead. Without that conversation the squad also wins at three and five metres and loses at six. The test verifies the earlier wins at five metres in v0.19.0 and v0.18.0 and three metres in v0.17.0.

## Combat v0.23.0 · Divided loyalties

Press **J → Company** at base. Pick a name on the map to read both sides of a relationship. Use **[** and **]** to change whose file is open. **Loyalties** shows the cliques, the incident behind a grudge and the running score against a rival. In **Field**, use **Watch** to jump to a decision while its replay is available.

- **Who gets a chair.** Leave evenings free. A pair can make room for a third soldier over supper. Repeated meetings and help in the field let groups form when every pair has a history of mutual trust. Cliques can overlap, splinter after a dispute or drift apart on separate duties. Members are quicker to follow up one another’s contact reports. Exclusion can turn a regular into a stranger.
- **Whose side he takes.** A friend can hear about a broken promise over supper and hold it against the accused. He might also know the other man better and defend him. A secondhand story stops there. Try **Clear the air** before sending them out together. Time helps, but keeping a promise or pulling someone out of danger can do more than an apology.
- **Who gets there first.** Two comparable performances on shared deployments can give an ambitious soldier a rival. Seeing that rival push ahead makes him more likely to advance. Losing repeatedly can inspire practice or turn into resentment. A rescue can put an end to the contest.
- **Who stays behind.** A soldier who understands a movement order can refuse it once per deployment. His history with the leader, discipline and the immediate danger all matter. Seeing a friend signal a stop can sway someone already wary of the leader. The soldier holds for 3–8 seconds unless circumstances change. The commander can take it personally only if the reply gets through. Withdrawal remains available.
- **Who goes back.** A soldier may accept a more exposed rescue route or move before covering fire is confirmed for someone who once saved him. A promise, a regular seat at supper or strong affection can also tip the decision. A grudge can weaken that pull. He still has to learn of the casualty and find a route. Urgent medical priorities stand.

**Black Water, seed 1987.** Run `node --import tsx scripts/loyaltyStudy.ts` for four contracts with a funded company. Leave the first fourteen evenings free. Cole and Petric start eating together. On Crosswind, Petric lets Hayes down on cover. On Black Water, Cole gives Petric’s call four extra points of search priority. Hayes takes four off. At 21.925 seconds Hayes sees Voss out in front and gives advancing thirteen extra points. Check the replay against the original decisions. The study sets the starting funds, hires and deployments. The soldiers make the rest of the choices.

Try the same briefing with Petric in command. Take the northern route and Hayes follows the move. Take the southern route and incoming fire reminds Hayes of the crossing on Crosswind. At 18.7 seconds he tells Petric, “Hear that? That’s when your gun went quiet last time. I’m staying here.” He holds for four seconds. The study checks both routes with the same people and history.

Existing companies carry forward specific surviving records of rescues, injuries, broken cover and shared meals. Older battle plans and replays keep their original rules.

## Combat v0.22.0 · Ducking back

**Watch Costa lose one angle and find another.** In **Playground**, reset the setup, choose **Original layout** and **Karsk Valley**, and keep seed **42822**. Start the battle and pause with **Space**. Choose **duck back** in the event menu and click **Next duck back**. At 15.15 seconds Costa can see Voss through a window, but his barrel cannot clear the obstruction. Step ahead **0.25s**. From a crouch he can see Hayes instead. **Intent** shows the reason for the move and how long he planned to wait. **History** records the sighting he lost.

Both squads check the angle from their occupied cover. If a standing soldier still cannot get a shot, he can look for a short route to another protected spot. A soldier can also crouch or go prone when the obstacle will hide him. Individuals can use the gap between bursts to duck back. Losing sight breaks aim. Finding an opponent again requires a fresh sighting. A shot held behind a crossing teammate or an obstacle gets a brief second check when the lane opens.

- **Cautious** soldiers stay down longer. **Methodical** soldiers take a measured pause before checking again.
- **Watchful** soldiers keep observing a quiet sector. **Assertive** soldiers stay up at close range. **Protective** soldiers keep watch for a busy teammate they can see.
- An active burst, covering fire, an immediate threat to a friend or a close contact takes priority over a voluntary pause. A second sighting can change the decision early.

Run `node --import tsx scripts/exposureStudy.ts` to compare v0.21.0 with the current version across eight seeded daytime battles, up to 45 seconds each. The study counts time stationary at protective cover with an open sightline to a visible target. Waiting time counts only the gap outside a burst with more than 0.35 seconds left before normal fire. A sustained blockage lasts at least 0.2 seconds. The study also counts shots fired on the first clear tick after such a blockage. Totals combine all soldiers on both sides. Different decisions change how the battles unfold.

| Eight daytime battles | v0.21.0 | v0.22.0 |
| --- | ---: | ---: |
| Exposed while waiting between bursts, soldier-seconds | 42.4 | 31.3 |
| Exposed with a blocked shot at cover, soldier-seconds | 3.075 | 1.4 |
| Shots fired on the first clear tick after a sustained blockage | 2 | 0 |
| Shots fired while stationary at shelter | 96 | 101 |
| All shots | 197 | 189 |

**Belov Mill, seed 2289.** On the return contract with three metres between soldiers, Petric ducks twice, at 36.7 and 39.425 seconds. Hayes reopens the road. With six metres between soldiers, the squad still loses. The campaign check retains the v0.21.0 deployments and verifies the earlier results separately.

## Combat v0.21.0 · Life in the company

Press **J** at base to read a soldier’s **Journal**. Use **[** and **]** to compare files. Follow a name to read the other side of an encounter. Choose **Field** and **Watch** to see when a motive affected a decision in a retained report. Every deployment freezes the squad’s intentions. Telling a different story over supper tomorrow cannot rewrite yesterday’s battle.

**Try following Voss for three days.** He wants to draw a night navigation course. Give him some protected rest, then arrange **Share a meal** on a later day. Somebody tries the course and finds a shorter way. The last step takes an act of service, such as helping someone through an injury. Hayes, meanwhile, wants to send his brother plans for a radio. Each of the 21 projects has three milestones. Finishing one changes how quickly a need returns and can leave a lasting change in personality.

**Look for a confidant.** Over supper a soldier can show a trusted colleague his work in progress. Read the listener’s account too. If the author dies before finishing, that particular listener may put aside his own project to save something of his friend’s. Voss’s friend could take a newcomer out after dark with the map. Someone who remembers Hayes talking about his brother might post the drawings and offer to answer his questions. Doing this on a later day eases strain and restores some purpose.

**Leave an evening free.** Soldiers choose between company, quiet, mastery and purpose. They can visit the ward, do a small favour, work alone, or sit down with someone who wants their company. After three suppers on different days within twelve days, a soldier can start saving a seat. Meeting again eases strain. A lonely regular who sees his friend eating with somebody else can take it personally. Sitting together again can mend the slight. A death can leave someone grieving back at base.

**Watch what travels.** A soldier who had to clear a stoppage can develop a chalk-mark routine. Once he has used it in the field, he can teach it over supper. If he dies and his weapon makes it back, a successor who fires three rounds without a stoppage can pick up the routine from the gun. The journal keeps the names in the chain. Other customs change how long a shock interrupts aim, how far a soldier looks for a teammate to watch, or how readily he checks a report.

A firsthand account can travel through two listeners. Who told it, loyalty to the person involved and the age of the account matter. A story can change how much attention a soldier gives a real radio call. It never supplies a location. Personal experience can overturn the story and change trust in the teller. Receiving aid or hurting a teammate can also leave a promise. Look for the soldier watching that particular person on a later job. If the person dies, a survivor may carry the promise forward to a junior colleague.

**Belov Mill, seed 2289.** In the two-contract test above, Hayes returns after Voss dies. He has learnt *Second bearing* from checking a report against his own sight. He now gives checking contacts more priority. At four metres he reopens the road. At three metres the squad loses a battle it won under v0.20.0. These histories develop in a campaign. A fresh Playground setup has no earlier dinners, debts or teachers.

## Combat v0.20.0 · Character and memory

Press **W** at base and use **[** and **]** to compare soldiers. **On the war** records how they felt when they joined. Select an incident under **What stayed with him** to read their latest account and see what it changes. The field record keeps earlier accounts even after a memory fades. **Watch** opens the relevant moment in a retained replay. In battle, check **Inspector → People** for the soldier’s own words and **Intent** for the priorities behind a decision.

The original sixteen operators draw on their lives before the company. Later recruits draw on the five backgrounds in their service files. The same person can talk differently about being pinned, being wounded, losing someone in sight and hearing the news back at base. A soldier can grieve for a friend and still find purpose in getting other people through the same operation. In the morning log, compare what he remembers on a second sleepless night with what he says when he finally catches up on sleep.

| Experience | What changes in the field |
| --- | --- |
| Sudden fire after an earlier injury, heavy pressure or trauma | For up to five seconds, Methodical soldiers favour regrouping, Assertive soldiers returning fire, Watchful soldiers checking contacts, Cautious soldiers shelter and Protective soldiers watching others. After a vest impact or penetration, going back without a vest at 60% condition or better lengthens the duck. |
| Weapon doubt | A misfire or feed jam changes stress and clearance time. On a later deployment with that weapon, the soldier can pause to check it before a distant shot. Close threats, incoming fire and covering duty take priority. Three or more rounds without a fault on a deployment with that weapon reduce doubt. |
| War weariness | Losing a friend on a successful job, leaving people behind on a rescue or evacuation, a setback under pressure or serving a new client in a familiar district can make someone less willing to advance without covering fire. |
| Purpose | Treating or evacuating a teammate, getting a convoy through, protecting a village or completing a rescue or evacuation can make a soldier watch over a busy teammate or look farther for a safe route to a casualty. |

**Peer support.** Select a difficult memory and choose a listener. Their reply depends on their temperament and whether they were involved. After a successful talk about **Under fire**, **Weapon doubt** or **War weariness**, seeing that listener free within eight metres can soften the reaction. Trust must still be at least 40%. Only soldiers who take part in the operation gain field experience.

**Try the same decision twice.** In **Playground**, use **v0.20.0**, **Original layout**, Belov Mill, daylight and seed **42824**. Leave the default teams in place. Under **Edit soldier → History → Outlook**, give all four Gold operators **Weapon doubt**. At 11.1 seconds Marek Voss checks his CAR-15 where he would have fired. Switch to seed **42822** and give all four **War weariness** instead. At 8.9 seconds Voss seeks cover where he would have advanced. Use **Next reminder** to find when each memory first affected a decision. Older recordings retain their original simulation. Loading a campaign refreshes the old shared descriptions of incoming fire in active memories. The original reports and replay plans stay as recorded.

## Combat v0.19.0 · Moving together

In **Playground**, reset the setup and choose **Original layout** on **Karsk Valley**. Start the battle, pause with **Space**, select **pace change** in the next-event menu and click **Next pace change**. Novak slows behind Traoré. Click again to see Nasser give Novak room to cross. The view frames both soldiers. **Inspector → Intent** explains the change, and **0.25s** steps through it.

Soldiers use a teammate’s last visible stride to judge whether their paths will cross. A follower can slow down behind a squadmate, let someone pass ahead or curve around a stationary blocker without losing their waypoint. A teammate behind a wall or already clear of the route no longer causes an automatic sidestep.

Opponents can block each other at close quarters. A bump from behind can make both soldiers turn to check. They still need to see the other person before identifying them.

Cautious soldiers leave a bigger gap than Assertive soldiers. Protective soldiers and close friends give each other extra room. Wounded teammates and rescuers moving a casualty get priority at crossings. Immediate danger, medical work, retreats and covering assignments take precedence over matching pace.

Run `node --import tsx scripts/spacingStudy.ts` to compare v0.18.0 and current rules on eight seeded daytime battles, up to 45 seconds each. The study counts switches between left and right deviations of more than 27° from the next waypoint within 0.65 seconds near a teammate, and restarts within 0.45 seconds of stopping. It also reports total time moving and yielding, and the number of sustained pace changes available in replay. These measures can include deliberate changes of direction as each battle unfolds.

## Combat v0.18.0 · Fire and movement

In **Playground**, reset the setup, choose **Original layout** on **Karsk Valley** and start the battle. In the next-event menu choose **Next held shot**. The view frames the mover and the visible opponent. **Inspector → Intent** explains the decision and shows speed, time spent holding fire and the remaining distance to shelter when relevant. Step forward with **0.25s** or use **Next shot** to see how the engagement develops.

A soldier running toward cover can track a distant threat and let a teammate provide covering fire. They give the sights a moment to settle as they slow down. If the crossing takes too long, they can fire a short burst while moving. Assertive soldiers shoot sooner. Cautious and Methodical soldiers wait longer, especially with a marksman rifle or machine gun. Immediate danger, a covering assignment, a visible threat to a friend or reckless confidence can override that restraint. A blocked lane or a lost sighting still stops the shot.

After waiting for space, soldiers keep a tighter interval briefly with the teammate they are passing. They can stop beside an occupied position if their chosen obstacle already protects them from the contact. They can also reroute around a blocked corner.

Run `node --import tsx scripts/fireStudy.ts` to compare v0.17.0 and the current version across eight daytime battles, up to 45 seconds each. Running shots are aimed rounds fired at a target more than 12 metres away while travelling faster than 1.6 m/s. Restarts count soldiers moving again within 0.45 seconds of stopping. A held shot is one decision to wait, regardless of how many ticks it lasts. Different decisions can change the rest of a battle.

## Combat v0.17.0 · Movement and attention

In **Playground → Perimeter drill**, select **glance** from the next-event menu and click **Next glance**. The replay pauses as a moving soldier looks aside. In **Perception** the cyan pointer follows the soldier’s gaze and the gold pointer shows which way the body faces. **Inspector → Contacts** gives both bearings. Use **0.25s** to follow the turn.

A soldier can glance across the route without swinging the rifle all the way around. Backpedaling costs speed. Routine changes of stance have time to settle, while a sudden threat can still force an immediate duck. A silent enemy behind the soldier must come into view to be identified, even at close range.

Someone watching a distant opponent can still hear nearby footsteps. A fresh sound from the flank can interrupt aim. Watchful soldiers check more readily, Assertive soldiers stay focused longer and Protective soldiers give more weight to sounds near a busy teammate. A close attacker, covering duty or a burst in progress takes priority. **Check flank** in Intent and History records why the soldier turned. A sound supplies an estimated location. Aimed fire requires a sighting and time to line the weapon up again.

A soldier can hear a nearby squadmate fall and go to help, but confirming a death takes a look. To start a rescue, the soldier needs to discover the casualty or receive a report. In **Rescue drill**, Voss starts with Hayes in his field of view.

Run `node --import tsx scripts/attentionStudy.ts` to compare the first 45 seconds of eight seeded battles under v0.16.0 and current rules. The study counts movement faster than 2 m/s while facing over 120° away from travel, stance changes less than 0.45 seconds apart and turns reversing faster than 1.5 radians/s on consecutive ticks. Outcomes and total movement time can vary between versions.

## Combat v0.16.0 · Perimeter defense

Choose **Playground → Perimeter drill**. Click **Next perimeter** to pause when two guards watch different approaches in Karsk Valley. Click again to follow the next assignment. In **All units**, the selected guard’s sector is cyan and squadmates’ sectors are gold. The dotted line leads to a planned position. **Perception** shows only the selected guard’s plan. **Inspector → Intent** explains the choice.

Both squads can set up a perimeter when the objective is quiet. **Balanced** allows short moves of up to five metres within the objective. A guard looks for a position that offers a standing view and protection when crouched. **Hold** keeps soldiers in place. **Advance** takes them to their assigned destination first. Guards stagger their shoulder checks and turn back to fighting, treatment or supporting a teammate when needed.

Assertive soldiers favor forward approaches. Watchful soldiers check the flanks, Methodical guards prefer long, stable sight lines and Cautious guards place more weight on shelter. A guard remembers a teammate’s observed sector for six seconds. Seeing that teammate occupied or learning that they went down can prompt a handoff. Protective soldiers and close friends give these gaps greater priority.

Run `node --import tsx --test tests/perimeter.test.ts` to check both squads, orders, cover, witnessed and reported casualties, and replay from the middle of a watch.

## Combat v0.15.0 · Rescue under fire

Choose **Playground → Rescue drill**. The battle opens paused in Karsk Valley. Click **Next rescue** to see Marek Voss start pulling Evan Hayes behind the wall as Noah Cole covers them. The dashed line ends at **+ COVER**. Press **Space** to watch, or select **Next pressure** to see Voss work on the wound. **Inspector → Intent** explains the risk Voss accepted for a close friend. **Team** shows the request and Cole’s reply.

Both squads make these decisions during play. A soldier who knows about a bleeding casualty looks for a short, clear pull on the same floor. The destination must shield both people from the known threat and other visible opponents. If there is too little time before critical blood loss, the soldier considers treating the wound on the spot. The original Triage drill and Operation Lifeline keep their collection objectives.

Temperament, empathy, medical training, stress and the soldier’s own bond with the casualty affect how far they will go and when they require covering fire. A close friend can risk an exposed approach. A pinned soldier still has to recover first. A guard needs a clear lane, a matching sighting and an actual shot before confirming support. The rescuer can turn back if support is withdrawn before pickup or if the shelter is compromised.

Pulling takes both hands. The patient keeps bleeding until treated. Reaching cover, securing the dressing and reaching the collection line appear separately in the medical record. Only the last step earns evacuation credit.

Run `node --import tsx --test tests/extraction.test.ts` to check decisions on both sides, failed rescues and replay from the middle of a pull.

## Combat v0.14.0 · Rally and friendship

Choose **Playground → Rally drill → Deploy squad → Auto-fill → Start battle**. Pause with **Space**. The drill sets Evan Hayes’s morale to 15% and uses seed **42848** at Belov Mill. Every decision comes from the regular simulation.

1. With Gold leader Marek Voss selected, choose **Next rally** in the playback controls. At about six seconds he holds fire to call to Hayes, who broke under pressure.
2. Select Hayes and press **Next rally** again. The call shortens his recovery. He stays in shelter until he can regroup.
3. Use **Inspector → Intent** and **Next reaction** to see how each soldier responds to trouble nearby. **People** records who helped whom.

Both sides use the same rules. A leader can reach someone on the same floor with a clear path within 9 m, or up to 15 m with visual contact. A close threat, lost contact, a casualty needing treatment or a covering assignment can interrupt the call. Leadership, empathy and trust affect relief. Each breakdown can receive one successful call.

Soldiers recognize a nearby panic once per episode. A witnessed death can change their priorities even when the casualty was a stranger. Cautious soldiers favor cover, Assertive soldiers favor return fire, Watchful soldiers check contacts, Methodical soldiers favor holding position and Protective soldiers look for someone to guard. Seeing a close friend in trouble can draw a soldier’s attention to that friend’s approach or to a visible opponent firing at them. The previous grief and rare extreme reactions still apply.

New campaign battles combine mixed patrols, equipment decisions and squad morale. Older recordings keep their original rules. For example, v0.12.2 uses mixed patrols while v0.13.0 uses the earlier patrol kits with the newer equipment decisions.

Run `node --import tsx --test tests/rally.test.ts tests/patrolRoles.test.ts` to check both teams, interrupted calls, personal decisions and replay.

## Combat v0.13.0 · Equipment and morale

Open **Playground → Reset setup → Simulation → v0.13.0**. Edit Gold’s **Marek Voss**. Set **Morale** to **15%**, **Career kills** to **12**, **Ammunition** to **9 rounds + 1 spare** and **Weapon fitting** to **4× optic**. Keep Belov Mill on **District operation** with seed **42822**. Choose **Done → Deploy squad → Auto-fill → Start battle**. Follow Voss in **Inspector → Intent**. He changes magazines in cover at the start. Watch his morale around 35 seconds.

- **Equipment.** Both sides reassess their issued weapon, fittings and supplies. A steady soldier can take extra time to aim through a fitted optic at range. Movement, recoil, weapon wear, heat, ammunition and covering duty influence burst length. Medics and demolition specialists keep their own kits.
- **Reloading.** Soldiers compare their remaining rounds with the fullest compatible spare. They look for a short route to shelter, get low for the swap and can ask a teammate for cover. They can spend the last few rounds on a close threat. A pinned soldier or one without a route can reload in place. Each side has one smoke screen and gives priority to exposed soldiers trying to reload or break contact.
- **Morale.** Low morale under pressure can make someone break. They stop firing, leave their squad assignment and try to hide. They cannot command or claim ground until they regroup. The alert, battle events and Inspector explain what happened.
- **Friendship.** Witnessing a close friend’s death usually causes grief and greater caution. A rare response is to flee or rush visible opponents with poorly aimed fire. Temperament and morale affect the odds. Each witness reacts once per loss, even if they saw the friend wounded earlier.
- **Confidence.** Career kills contribute a small lasting bonus. Seeing two or more of their own kills in a battle gives soldiers a temporary confidence boost. A streak can lead to an exposed advance, longer bursts and less accurate fire. Wounds, pressure or time can end it. Hidden deaths give no immediate feedback.

Playground changes stay in the battle record. Earlier recordings retain their rules, including the separate specialist and cover releases. Run `node --import tsx --test tests/readiness.test.ts` to check decisions on both sides.

## Combat v0.12.2 · Campaign patrols

Local militias and private contractors use the same six combat roles as your company. Assault troops lead the push, riflemen support the line, gunners suppress contacts and marksmen cover longer lanes. Medics carry a reusable trauma bag and three dressings. Demolition specialists carry two charges for clearing obstacles. Patrols draw weapons from their own suppliers.

On Moderate and High risk contracts, count the whole patrol, including reserves.

- **Three soldiers** cover assault, rifleman and either marksman or gunner duties.
- **Four or five soldiers** prioritize a demolition specialist when attacking your position and a medic when defending theirs. Five soldiers on High risk bring both specialists.
- **Six or more soldiers** cover all six roles. At ten soldiers the patrol adds another specialist for its objective.

Low risk patrols and the scripted Lifeline rescue keep their original equipment. Press **T** for Shortwave and assign the watch to your client’s station. Confirmed briefings list medic and demolition numbers alongside weapons and armour. The after-action report shows the patrol’s original equipment even if you went in without a watch.

## Combat v0.12.1 · Squad AI and combat roles

Try **Playground → Six roles → Start battle** with **Adaptive squad** and **Reports + cover**. Select a soldier and open **Inspector → Intent** to see how their assignment, surroundings and temperament affect the decision. Open **Team → Cover** to review the route and supporting shots.

- An assault soldier or a rifleman taking the lead can press past a single quiet contact on open ground. Incoming fire, a second threat or losing a shelter can stop the push.
- When two soldiers offer each other cover, they use their combat roles and personal preferences to settle who moves. An assigned **Mover** or **Guard** takes priority over weapon preferences.
- While covering a coordinated move, a gunner follows the squad’s limit of two rounds at the last sighting after the mover confirms. The gunner cannot add another burst at that location. Outside an agreed fire mission, the original gunner burst rules still apply.
- Demolition soldiers with a clear route for a breach keep the obstructing crate or barricade available for their charge. Without a charge, they can use it for cover.

The **Simulation** menu keeps v0.10.1–v0.10.3 for earlier combat roles and v0.11.0–v0.12.0 for the separate squad AI versions. Choose v0.12.1 to use both together.

## Combat v0.12.0 · Fire and movement

Try **Playground → Reset setup → Simulation → v0.12.0**, **Karsk Valley**, **District operation**, seed **43809**. Keep **Adaptive squad** and **Reports + cover**. Choose **Deploy squad → Auto-fill → Start battle** and follow Marek Voss around 25 seconds. In **Inspector → Team → Cover**, select **Cover · Flank left**. **Map call** shows the route. **Watch** replays the exchange. The details count shots in the sector and shots fired during the crossing separately.

- **Who moves?** Both squads use assignments, weapons, personality and past cooperation to choose partners. An Assertive soldier is more likely to move. A Protective soldier is more likely to hold the lane. Cautious movers prefer short crossings and shelter. Watchful soldiers pay extra attention to threats near an announced flank.
- **Where to?** The mover compares forward steps and side routes using local sightings, terrain and the guard’s report. A flank must open a second firing angle, stay out of the supporting lane and leave space for other announced moves. Nearby squadmates receive the route over the radio. A soldier can decline, break off under fire or return cover after arrival.
- **What is suppression?** Guards fire short bursts at visible threats. After the mover confirms, a guard who saw and fired at a contact may send up to two rounds at that last sighting for just over a second. Cautious soldiers and marksmen wait for a fresh sighting. The shots use real ammunition, recoil and flight paths. Close passes can make an enemy duck or lose aim. A blocked lane stops fire.

**Pairs only** retains the previous partner behaviour. **Reports only** and **Radio silence** disable coordinated moves. Earlier recordings retain their original simulation. Run `npm run squad-study` to compare the first 80 seconds of eight matched district battles against v0.11.1. Run `npm run warfare` to compare complete radio transcripts and shot decisions against their replays.

## Combat v0.11.1 · Combat personalities

In **Playground**, choose **Reset setup → Simulation → v0.11.1**. Edit Gold’s Marek Voss and set **Temperament** to **Assertive**. Leave Belov Mill on **District operation**, seed **42822**. Choose **Deploy squad → Auto-fill → Start battle**. Follow Voss in **Inspector → Intent**, then repeat with **Watchful**. Around 12 seconds, look at which direction he checks from the brick wall. In this setup the Assertive Voss moves again at about 13 seconds. The Watchful Voss checks the southeast flank and moves at about 15.5 seconds.

| Temperament | What to watch for |
| --- | --- |
| Assertive | Takes a longer step to a protected position and checks for another angle sooner if a wall blocks a recent sighting. |
| Cautious | Prefers a short crossing and solid cover. Stays put when another angle would require leaving shelter to investigate a lost contact. |
| Methodical | Prefers a clear firing lane and steady targets. Uses a quiet stop behind cover to change a half-empty magazine. |
| Watchful | Looks for open flanks that nearby teammates are leaving unwatched and gives extra attention to threats from the side. |
| Protective | Pauses to watch the approach when a visible teammate is occupied. Gives priority to a shooter firing toward that teammate. |

Both squads use the same rules. **People** shows the personal scores behind each habit. Initiative changes the length and pace of crossings. Empathy and Cooperation influence who offers help and how long they watch. Sensitivity affects how long a stressed soldier checks their surroundings. Guarding ends on contact, a threatened objective or a short deadline. A suspected position can prompt a look or a move to protected ground. Opening fire still requires visual confirmation.

When several enemies are visible, **Intent** shows the personal factor if one applied to the selected target. Open **Contacts → Threat priority** to see all the weights. Select **Simulation → v0.11.0** for the previous movement rules. Saved battles retain their recorded version.

## Combat v0.11.0 · Cover and movement

In **Playground**, choose **Reset setup** and Belov Mill. Select **Deploy squad → Auto-fill → Start battle**. Follow one soldier in **Inspector → Intent**. Watch for **Seek cover** and **Use cover** as the squad approaches the mill. In **Analysis → Cover comparison**, select a route to see the stop and any turn along the way. Dashes in the exposure and protection columns mean the soldier has no contact to measure against.

- **Before contact**, both sides look for a reachable wall, crate, building or tree along their approach. They leave room for teammates and pause briefly to scan before moving again. Watch a stationary guard long enough to see him check behind him.
- **Under fire**, soldiers weigh the exposed stretch ahead against the distance to shelter. They consider other contacts, moving threats, damage to cover and whether they can fire over it. A shot from the flank can change the chosen shelter even while a different target is visible. A sound or radio call alone never authorizes a shot.
- **Orders** still matter. Advance shortens the pause and allows a sideways step to safety. Hold keeps local cover moves within five metres of the assigned position. A threatened objective or a closing deadline cuts short routine stops. A soldier can still duck while reloading or after a near miss.

Select **Simulation → v0.10.0** to compare the same seed or reproduce the earlier Belov Mill examples. Saved battles and replays keep their original rules.

Run `npm run cover-study` to compare v0.10.0 and the latest combat rules across 16 matching capture scenarios on the original layouts. Use `npm run cover-study -- 4` for district operations on seeded terrain, `1` for local patrols or `6` for major operations. Append a baseline version as in `npm run cover-study -- 4 0.11.1` to isolate the squad changes. The study samples each soldier four times a second. Protection means terrain blocks a line to the lower torso from every contact seen or reported within two seconds. The study also counts movement without a cover destination while an opponent is visible, soldiers reaching the zone, battle duration and timeouts.

## Combat v0.10.3 · Six combat roles

Choose **Playground → Six roles → Start battle**. Each side fields one of each role. Select **Gold 02** in **Inspector → Intent** to follow the rifleman. Look under **Last evaluation** to see how he weighed his choices. Use **Simulation → v0.10.2** to compare the same setup with the previous rifleman behavior.

| Role | Assignment | What to watch for |
| --- | --- | --- |
| Rifleman | AKM | Watches the flank, covers advances, rejoins the formation and guards an occupied objective. |
| Assault | CAR-15 | Leads the push and closes on contacts under covering fire. |
| Gunner | RPK | Braces and fires sustained bursts to suppress opponents. |
| Marksman | M14 | Hangs back and picks out exposed shooters and support weapons. |
| Medic | Assign in Personnel | Treats known casualties with dressings. A trauma bag speeds up treatment. |
| Demolition | Assign in Personnel | Uses breach charges to clear obstructing crates and stone barricades. |

A medic or demolition assignment takes precedence over the weapon role. Squad leaders still have a combat role. **Mover** and **Guard** are preferences for how soldiers cooperate.

Under **Balanced** orders, a rifleman watches a visible assault teammate advance, then follows as the gap reaches about six metres. With radio support he can move to a short stop and return covering fire. He scans outward between contacts and gives extra priority to threats he identifies on the flank. He stays inside an occupied zone while his squad secures it and can move on when the objective shifts.

After seeing a casualty or receiving a report, a rifleman can take the lead for a fallen assault soldier, cover other moving teammates after a gunner or marksman falls, or go farther to give first aid after losing a medic. He keeps his own equipment and still needs a dressing to treat a casualty.

## Combat v0.10.2 · Medics and demolition

In **Personnel**, open a soldier’s file and choose **Assign as medic** or **Assign demolition**. Switching duties keeps the issued gear. Buy supplies under **Stores → Dealers → Orna Supply**, then open **Stores** on the receipt and choose **Issue**. Each soldier can have one of these duties alongside squad leadership.

- **Medic.** Issue field dressings and a reusable trauma bag. The bag extends the medic’s reach to known casualties and cuts treatment time for teammates by 25%. Each completed treatment uses a dressing from the medic or the casualty. Press **T** to review triage.
- **Demolition.** Issue up to two breach charges. While advancing, a specialist can clear a crate or a section of stone barricade blocking the route. The explosion changes terrain only. Incoming fire, a visible enemy, a teammate near the obstacle or **Hold** can interrupt the action. Only a completed breach uses a charge. The return sheet lists charges spent.
- **Playground.** Each team can assign a medic with a bag and three dressings and a demolition specialist with two charges. Choose **Breach drill → Start battle** to watch Gold open a route, or **Triage drill** to try medical care. Check **Inspector → Intent** for supplies. Older recordings use their original rules.

## Combat v0.10.1 · Combat roles

Open **Playground → Reset setup** and keep **Balanced** orders. Select a soldier and change his weapon to change how he fights. In battle, check **Inspector → Intent** for the reasons behind each decision. Choose **Simulation → v0.10.0** to compare the same setup under the earlier rules.

- **RPK gunners** can fire seven-round bursts while stationary against moving or firing enemies, or while covering a teammate. Near misses can pin opponents. If a target disappears mid-burst, the gunner can finish up to three rounds at the last sighting within 0.55 seconds. A blocked firing lane cancels the follow-up. Sound and radio alone never start a burst.
- **M14 marksmen** let teammates open a gap of about eight metres and favor upper windows. They prioritize visible support guns, active shooters and steady targets. They catch up when separated or when the objective needs them.
- **CAR-15 assault troops** take the lead on a clear approach and favor closing the distance under covering fire. Close threats, injuries and incoming fire can stop a push. **Guard** removes the extra push preference.
- **AKM riflemen** used general squad behavior through v0.10.2. Squad orders and individual preferences still apply. A **Mover** with an M14 skips the spacing pause.

## Combat v0.10.0 · Emergent warfare

Press **P → Reset setup**, select **Simulation → v0.10.0** and **Original layout**, leave Belov Mill on **Capture** with seed **42822**, and check **Stage reserves**. Start the battle and choose **Director**. Watch Gold call up its last man under pressure, then watch Red deploy its reserve. Select **Resolve → Battle summary** to see where the fight moved. Pick a time in **Field analysis** to replay it at half speed.

- **Control.** Hold the marked ground alone for 12 seconds. After four continuous seconds of both sides contesting it, or if it stands empty from 00:45 onwards, command can switch the objective once. The new point must have an open approach from each deployment strip. A running claim stays intact. There is no switch in the last 12 seconds. Defense, elimination, triage and Operation Lifeline keep their own objectives.
- **Return to the sector.** Capture orders remember the last alternate objective at each site. Contracts with a checkpoint route retain the site's damage and generate their own stops. Completing a scheduled checkpoint does not trigger a road closure.
- **Squad decisions.** A two-second enemy claim raises the priority of getting inside the circle. A changed objective or a closing deadline also encourages movement. Soldiers still obey Hold and consider suppression, danger, support and medical work. The public clock conveys no enemy coordinates.
- **Reinforcements.** Patrols keep one soldier in four back, drawn from their listed strength. On single-zone jobs, a casualty, pressure or a threatened objective can bring the reserves in before the usual 00:14 deadline. Recent campaign fighting can move the deadline to 00:08 or 00:20. In Playground the checkbox stages reserves for both sides. In a campaign you still choose your reserves and use **Reinforce**. If the deployed group falls, available reserves take over.
- **Withdrawal.** A computer-led force can break after three seconds without ammunition or after losing two thirds of its strength while every survivor is under strain. An active claim delays that decision. The company's **Withdraw** order still travels by radio. Once acknowledged, the squad gives up the objective and falls back for up to twelve seconds. Fire, injury and first aid continue. Survivors can leave sooner if everyone reaches the deployment strip.
- **Surrender and custody.** An isolated soldier who can see two opponents within 12 metres can surrender when out of ammunition or close to breaking with high fear or blood loss. Surrender ends combat for that soldier. A guard needs two uninterrupted seconds within five metres, on the same floor with clear sight and no active ally of the prisoner nearby. Losing contact breaks custody. At the end, guards take their prisoners even on withdrawal. The winner takes the remaining surrendered opponents. On a timeout only guarded prisoners change hands. Use **Personnel** for exchanges and releases.
- **Director and review.** The Director frames both sides of a contact, follows care and command changes, and cuts to shifts in control. It selects shots on the simulation clock. **Field analysis** compares deployments, fire, casualties, surrenders and prisoners. Each zone lists its longest continuous claim. A defender can occupy a zone without claiming it. The turning points also appear in archived campaign reports.

Old recordings and deployments in progress keep their recorded combat rules. Choose **Simulation → v0.9.9** for the earlier camera demonstrations.

Run `npm test` for the regression suite and `npm run warfare` for 48 seeded battles plus 48 JSON replays. The latter covers four maps, three objectives, varied squad sizes, weather, radio settings and approach lanes. It checks completion, bounds, reserve inactivity, surrender status and replay agreement, then prints outcomes and event counts by map. Use `npm run warfare -- 3` for three rounds with different seeds.

## v0.11.3 · Blackout at Belov Mill

**14 March 1986, 0615Z.** The mill has moved its crèche into the cellar. The company ward, the shelter wardens and the night detail all want the same trailer generator.

Press **C** at headquarters or open *Blackout order* in the **Inbox**. Select a destination to preview it, then file the order before deploying or resting. The two screens share one decision. Fuel is paid for immediately, even if you accept a different contract.

| Generator assignment | Fuel | Result |
| --- | ---: | --- |
| Public shelter | $180 | The wardens keep the shelter lit. Company reputation rises by 3 at dawn. |
| Company ward | $120 | A second treatment shift cuts an extra day of medical leave for each patient at HQ who needs it. |
| Night detail | $90 | Both sides can still see by the yard lamps at Belov Mill or Lesna Depot. Elsewhere the set powers one building near the objective, subject to damage. |
| Keep in reserve or leave unanswered | $0 | The wardens use hand lamps. All mains lighting in the marked sector fails. |

For the first night, review **Operation Sawmill**. During planning you can press **C** without losing your squad selection. The siren sounds at **00:06** with battle sound enabled. A visible countdown runs until the mains fail at **00:14**. Both squads lose sight range in the dark. Muzzle flashes and the **L** flare still provide light. Cinema records the warning and power cut for review.

**Radio Orna** on **6115 kHz** announces the district and reports on the shelter the next morning. Listening is optional. Later alerts recur every three to five days across the four sectors. A lightning bolt marks the affected contract. If you deploy to another district, you can still assign the generator. Operation Lifeline, Playground scenarios, battles already in progress and earlier recordings retain their original lighting.

## Battlefield detail · Walls and cover

In **P → Reset setup**, choose **Day** and **Clear**. Start the battle and press **C** to follow a soldier. Press **O** for Orbit and use **Q / E** to turn the camera.

- **Karsk Valley, Evan Hayes, 12–13 seconds.** Follow him through the doorway and turn toward the exterior. Look for the enamel house number, folded shutter and brick showing through the green plaster.
- **Karsk Valley, Rafael Costa, 13–15 seconds.** Compare the roadblock in Follow and Orbit. The same slab joints, safety stripe and weathered stone continue along the wall.
- **Belov Mill, Marek Voss, 24–25 seconds.** Turn left toward the entrance to see the steel electrical cabinet, conduit, rusted guards and brick fragments at the foot of the wall.

A breach removes the fittings attached to that section. Surviving slabs keep their original cracks, paint and impact marks. The fittings are visual details and do not affect movement, visibility or ballistics.

## Watching a soldier move

From **P → Reset setup**, choose **Day** and **Clear**. Start a battle, press **C** and select a soldier. Press **O** for Orbit, use the wheel to frame the boots and shoulders, and set **0.25×** for slow motion.

- **Drava Pass, Marek Voss, 8–10 seconds.** Watch the planted boot as he turns. His hips shift over it while the shoulders turn back to steady the rifle.
- **Karsk Valley, Rafael Costa, 15–17 seconds.** Watch the right arm draw in after the hit. Follow him again at 26 seconds to see how a fatal hit interrupts the stride.
- **Belov Mill, Andrej Petric, 8–10 seconds.** Follow the leg wound through the fall. Stay with him to see the medic kneel, dress the wound and lift him.

Playback at normal speed and below fills in movement between simulation ticks. Pause or step through the timeline to inspect the exact recorded tick. The movement pass keeps the existing combat rules and tape format.

## Camera v0.9.9 · Through the doorway

Choose **P → Reset setup → Karsk Valley → Day → Clear** and start the battle. Press **C**, select **Evan Hayes**, then press **O** for Orbit. Slow to **0.5×** and press **H** to hide the controls. From 11 to 13 seconds, follow Hayes past the stairs and out of the house. Watch the patch of sunlight spread across the floor as the double doors swing open. Turn with **Q / E** to see the same moment from the other side.

- In Orbit, sunlight reaches the ground, moving uniforms and airborne dust through windows, open doors and gaps in damaged roofs. Camera cutaways leave the actual shadows intact. Rain and fog soften the light.
- Try **Drava Pass** with **Marek Voss** at 8 to 11 seconds. Zoom with the wheel. As leaves pass the camera, the lens keeps the soldier in focus. Branches cast moving shadows across him.
- The isometric view and Orbit show the same door movement. The swing is visual and leaves the recorded time of entry unchanged.

The camera keeps the low-resolution colour feed, capped at 352 × 288. These examples use v0.9.9 combat rules. Earlier recordings retain their recorded rules.

## v0.11.2 · The morning watch

**14 March 1986, 0600Z.** Press **T** at headquarters, then **Play audio**. Compare the accounts of the Orna crossing on all three presets. Tune with the arrow keys, the mouse wheel or a horizontal drag on the knob. Hold Shift with the keys or wheel for 5 kHz steps. A printed bulletin is always available at a tuned station.

Listen to any broadcast. The duty desk has time to follow up **one source per campaign day**. Select **Assign today’s watch** to check the reports against the source’s convoy, rail or road records. Listening has no effect on your contracts, standing or pay. The assignment survives reloading and clears after an operation or rest day.

| Preset | Service | Daily watch |
| --- | --- | --- |
| 6005 kHz | Forces Radio Europe | Patrol strength, approach, weapons and body armour on available U.S. contracts |
| 6115 kHz | Radio Orna | The government job plus wind and approaching weather fronts across all four sectors |
| 6205 kHz | Moscow Service | Patrol strength, approach, weapons and body armour on available Soviet contracts |

- **At briefing**, a question mark marks an unknown approach. Press **T** to check the receiver without losing your squad or route. A confirmed report marks the patrol’s starting lane. The unit may change direction once the battle starts. Medium and high-risk patrols can have one more or one fewer man than the client budgeted for. The contracted fee stays fixed. Low-risk patrols remain two men.
- **In the Inbox**, look for *The line to Orna Hill* after assigning Radio Orna. Give the observatory a spare field radio for the next fourteen days of forecasts, pay $120 for four days of telephone service, or keep the equipment and money. An active line supplies weather reports even during a military watch.
- **After a deployment**, compare your field return with the following morning’s news. The broadcasters respond to sector changes, rescue outcomes, detentions and stalled freight. Each service has its own account of events.

The stations, frequencies, dispatches and wartime events are fictional. All three broadcast in English. The 51 station IDs and news clips were synthesized locally from original scripts using FFmpeg and CMU Flite. The clips ship with the game, including the offline HTML. To rebuild them after changing `src/shortwave/bulletins.json`, run `node scripts/shortwave.mjs` with a Flite-enabled FFmpeg installation.

Existing saves can continue. New contracts record the patrol’s approach and the seed for its starting positions. Older plans, the Playground’s **Original layout** and the scripted Lifeline exercise retain their original starting positions.

## v0.11.1 · Wartime supply

**L · Freight** opens the quartermaster’s register between operations. On Friday 14 March, choose between immediate release from pre-positioned stock in Orna and a 20% saving on scheduled imports. Both draw on the same dealer allocation. From 15 March the two import houses take prepaid orders only. Local essentials and used equipment remain available for immediate purchase.

| Supplier | Service | Transit point | Departure days |
| --- | --- | --- | --- |
| Atlantic Line · U.S. | Airlift | Karsk Valley | Monday, Wednesday, Friday |
| Volga Export · Soviet | Rail | Lesna Depot | Tuesday, Thursday, Saturday |

Each departure reaches Orna the next morning. Orders from one supplier on the same day share a manifest. Weapons reserve four depot slots including the three loaded magazines. Until the quartermaster signs for a shipment, you cannot issue or resell it. **L** still selects the flare in battle.

**The choice at the checkpoint.** Try ordering a CAR-15 on Atlantic Line, then completing a paid Soviet patrol before it arrives. The briefing warns you that the U.S. liaison will hold the order. Rival control of the transit point, an opposing retainer, a strong influence lead for the rival foreign office or supplier standing of −2 or worse can also block clearance on arrival.

- Request a military escort for delivery the next day. Filing the certificate costs one point of standing with the opposing side.
- Pay a neutral carrier 10% of the invoice, rounded up with a $40 minimum. Delivery takes two more days.
- Return the shipment for an 80% credit. This also happens if the reply deadline passes after two days.

The routes, schedules, rates and clearance rules are fictional assumptions for Drevnik.

**Magazine issue.** The 7.62×39 AKM and RPK accept both 30- and 40-round boxes. The magazine’s serial, capacity and remaining rounds follow it through swaps and battlefield handovers. Combat rules from v0.9.9 onward support these magazines. Older recordings and battles in progress retain their original supply. Legacy 45-round RPK magazines convert to 40 rounds with the surplus returned to loose stores, after check-in if a battle is underway.

## v0.11.0 · Company command

**14 March 1986, Orna bridge.** Press **2** and open the cable from Evan Hayes. He wants a better day rate after the evacuation. Negotiate in $5 steps, promise a hearing in seven days, offer a promotion or refuse. An acting deputy gets first consideration for the second post during deployment. Formal promotion still uses the service and qualification rules. Voss is close to Hayes, so watch what happens to both men. A higher rate can bring a matching request, an appointment can cause a rivalry, and refusal can trigger a retention demand.

- **USA / Drevnik / USSR.** The top bar starts evenly split. Every paid job increases your client’s share. Higher risk, larger opposing forces, kills by your operators and larger fees give it more weight. A partial rescue counts at reduced weight. Rest, unpaid missions, Playground battles and replays leave influence unchanged. Rivals train stronger patrols as they fall behind and can send up to two additional fighters. Old saves estimate starting influence from paid job counts. After a two-job lead the liaison office can offer a four-day retainer. Taking opposing work during that period costs $1,200, including withdrawal. Click the bar to check contracts. Standing still determines offers and import prices.
- **2 · Inbox.** Search cables, filter pending requests and bookmark important traffic. Only answered or informational cables can be archived. Reply before the displayed date. Advancing the day and taking an operation both move the clock. Ignoring pay disputes hurts morale across actual relationships.
- **H · HQ.** Service contracts last 14, 28 or 56 days. Signing costs $5 per day of validity up front. Win bonuses and high-risk allowances are paid to deployed operators only. Expiry ends allowances and puts the operator on a casual rate at an extra $10 a day. Confidence below 40 costs two morale per day and loyalty below 40 costs four.
- **Sick bay.** Standard care is included in the field bill. A surgical referral can clear someone earlier. Supervised rehabilitation improves confidence and shortens residual injury. Neither erases permanent impairments. The full medical history remains in Personnel.
- **Staff and facilities.** Hire a doctor, recruiter, trainer or mechanic. Staff draw a mobilisation fee and daily wages. Quarters start with six bunks, expandable to twelve. Depot expansion increases unassigned storage. Returned gear is always accepted. Improve the infirmary and range to shorten treatment and accelerate training.
- **5 · Recruitment.** Buy a lead from either agency once a day. Agency leads share the regular four-day shortlist and use the same contract negotiation and equipment issue as other applicants.
- **7 · Training.** Open Weekly schedule. Toggle days for each individual program, then select field school, a mentor or attribute training. A skipped day costs no tuition.
- **8 · Finances.** Compare the next seven days of scheduled spending to a budget target. A 14-day war risk policy reimburses 70% of medical bills and surgical referrals. The bank advances $4,000 against twenty $220 instalments.

Regular and Veteran saves retain their existing slots. Older companies start with 28-day papers, accommodation for the existing roster and a work tally reconstructed from surviving reports and service files. Operations absent from all records cannot be counted. The battle engine and recording format retain their existing versions.

## v0.9.8 · Battlefield detail

Reset the Playground setup before trying these shots. Press **C** in battle, choose a soldier and press **O** for Orbit. Use the wheel for a closer look at sleeve badges, pack flaps and the folds in the uniform.

- In **Belov Mill**, follow **Evan Hayes** from 18 to 21 seconds. The paint on the loading lanes runs under the dirt and standing water. The doorway has striped steel guards, exposed pipework and worn brickwork. Lowering the wall for the camera crops the brick courses. Losing a section leaves the surviving paint in place.
- In **Drava Pass**, follow **Marek Voss** from eight to eleven seconds. Ferns lean with the wind and bend underfoot. Boots turn over dry leaves along the trail. The personal recording uses only friendly footprints to animate this movement.

This pass keeps the v0.9.8 rules, save format and camera resolution.

## v0.9.8 · Field lighting

- **Follow a soldier through the mill yard.** Press **P → Reset setup**, choose **Belov Mill → Night → Rain** and start the battle. Press **C**, select **Evan Hayes**, then **O** for Orbit and **H** for a clean frame. At **0.5×**, watch the yard lights catch on his helmet and rifle just before he opens fire around 13.7 seconds. Turn with **Q / E** and zoom with the wheel to see the reflections shift in the puddles.
- **Look down a foggy trail.** Reset the setup and choose **Drava Pass → Day → Fog**. Follow **Marek Voss** in Orbit from eight to eleven seconds. The trail disappears into haze behind him while branches pass close to the lens. The view clears under a roof.
- **Step through a burst.** The muzzle jet, light on nearby surfaces, warm smoke and brief exposure recovery follow the recorded shot. The camera uses up to three nearby lights, including drifting flares. The WebGL and software renderers both use the depth of the visible surface for haze.

This is a visual update. v0.9.7 and v0.9.8 share the same combat rules. Earlier recordings keep their original simulation version and play through the updated camera.

## v0.9.7 · Field camera

The camera and simulation run alongside the v0.10.0 logistics preview, Barracks and combat psychology. The package version retains the company command version with the camera release in its build metadata. The field monitor still uses muted colour at a maximum of 352 × 288 pixels.

- **Watch the woodland crossing.** Press **P → Reset setup**, select **Drava Pass** and start the battle. Press **C**, select **Marek Voss**, then press **O** for Orbit. Choose **0.5×** and press **H** to fill the screen. Between eight and ten seconds, branches pass in front of the lens. Leaves move with the wind and cast broken shade across the trail. The cutaway keeps the soldier in view.
- **Check the issued kit.** At base, press **6** and issue a helmet in Stores. Inspect the soldier with the wheel and arrow keys. The battlefield camera carries the same face, build, uniform, helmet, radio, pack and weapon fittings through the action. Clothing follows bent joints, including when a casualty is being moved.
- **Inspect a hit.** Orbit shows flying wood chips, grit, spray and ricochet sparks. Solid fragments bounce and settle during the engagement. Rewinding reconstructs them from each strike. The extra fragments and leaf shadows are cosmetic. They cannot cause injury or affect what a soldier sees.

Regular and Veteran campaigns have separate save slots. The combined build opens its existing slot first. If it is empty, it copies an older standalone company when available and leaves the original slot intact. Playground lists both versions of v0.9.5 and v0.9.6 by name so you can replay the earlier camera and campaign rules independently.

## Field terminal

The overview combines the morning report, a dithered aerial photograph of the Orna crossing, the contract register and up to two personnel files, with available staff listed first. The 32 fictional identification photos are digitized at 40 × 40 pixels each.

Use **0** for the campaign map, **H** for HQ, **T** for Shortwave, **R** for field radio, **C** for civil defence, **1–9** for company sections, **↑ / ↓** on Overview to select a contract and **Enter** to review it. **Esc** closes a file. **M** opens the manual, **P** the playground, **S** settings, **+** recruitment and **N** the advance-day confirmation. These shortcuts are inactive during battle.

## v0.9.6 · Battlefield camera

For a close look, press **P → Reset setup**, choose **Dusk** and **Rain** at Belov Mill and start the battle. Press **C**, select **Marek Voss** and press **O** for Orbit. Choose **Sweep** and **0.5×**, then press **H** to fill the screen. Around six to nine seconds in, watch his boots as he runs from the grass onto the loading apron.

Rain falls through the scene with the wind. Puddles catch moving silhouettes and muzzle flashes, then drain after a shower. Boot strikes scatter water or grit and bend the grass. Try the same crossing in daylight for the chipped concrete, cracks and tyre tracks. Orbit uses the same muted colour and 352 × 288 maximum field resolution. The new effects follow the replay clock and leave the combat rules and save format unchanged.

## v0.9.6 · Field rescue

Press **P → Reset setup → Start battle**, then **C** for Cinema and **K** for **Next rescue**. The first search runs on a separate replay. Press **K** during the scan to cancel it. Once a case opens, playback starts three quarters of a second before care at half speed. Press **K** again to switch patients. Each casualty has one case even when several soldiers help.

- **Follow the whole rescue.** In the default Belov Mill battle, choose **Rescue chapters → 00:08.55 · Wounded**, then press **Space**. Watch Cole reach Petric at 00:12.10, secure the dressing at 00:16.60 and get him to the collection line at 00:20.05. The chapter menu pauses on the exact frame. The field care monitor shows the responder, blood remaining, treatment progress and distance to handoff as they change.
- **Follow an interrupted evacuation.** Choose **Operation Lifeline**, then **C** and **K**. Hayes reaches Park first. Press **K** again for Voss and Ortega. Choose **00:12.05 · Grip lost** and watch for the next lift at 00:15.90. The chapter list includes changes of rescuer, self-aid and interrupted treatment.
- **Watch the medic work.** The camera moves in as the responder kneels beside the wound, then pulls back for the lift. One hand steadies the dressing as the other unrolls it. A First aid drill changes how soon pressure begins and how long the animation takes. Listen for cloth, equipment and the drag behind the rescuer. Press **H** for a clean picture or drag the mouse to adjust the view.
- **Where it works.** Rescue review is available in the Playground or a recording in the single observer view, even with graphic effects off. Leave paired view with **B** and switch off Personal feed with **V**. Live campaign orders cannot be rewound. Only treatment that actually started or a successful pickup opens a case. The camera and hand placement leave the simulation’s positions and hit volumes unchanged.

New deployments combine battlefield injuries with field memories, off-duty relationships and field school. Press **7** at base to train a responder. **Simulation** in Playground retains the earlier presets. The original v0.9.5 branch used v0.9.1 social rules with battlefield trauma. Its recordings still do.

## v0.9.5 · Battlefield trauma

**Graphic violence is on by default.** Use the droplet button above the battlefield to hide the effects. That setting also applies to the two personal monitors and Field tapes. It has no effect on the simulation. With effects on, limb hits show a torn hole and a blood run that lengthens as the wound stays open, eye damage marks the face, stumps drip, and a graze holds the flinch until the soldier feels the wound.

Open **Playground → Reset setup → Start battle**, press **C** for Cinema, then **J** for **Next impact**. The camera finds the next major injury, frames the affected joint or part of the torso, and plays through the fall at half speed. On limb loss it pulls back to include the landing. Press **J** again to move on. After the last injury the sequence wraps to the first.

For frame-by-frame review, choose **Resolve** and pick a **Battlefield trauma** entry under **Events**. This pauses half a second before the hit. Press **Space** for quarter speed, **H** for a clean picture, or **,** and **.** to step through the recording. Both controls cover both sides and are available only in the single observer view of the Playground or a replay with graphic effects enabled.

For these examples, use Belov Mill in clear daylight with the default squads. Change the seed after resetting the setup.

| Seed | Time | What to watch |
| --- | --- | --- |
| 42822 | 00:08.55 | Petric loses his left lower leg. Follow the fall and wait for evacuation. The boot and leg remain on the road. |
| 42822 | 00:24.32 | Traoré loses his left forearm. |
| 42822 | 00:28.82 | Voss takes a plate hit. The flash subsides and leaves scorched equipment. |
| 42826 | 00:15.10 | Traoré takes an abdominal wound. The exposed tissue moves with his body as he falls. |
| 42830 | 00:16.25 | A head impact dislodges Traoré’s headgear and fractures his skull. |
| 42830 | 00:30.97 | Hayes suffers a chest wound. Turn the camera to inspect the torn vest and exposed ribs. |
| 42830 | 00:34.50 | Nasser is hit upstairs. Watch the spatter strike the walls and floor as you turn the camera. |

The simulation uses the hit region, deposited energy, bone and organ tracks, and previous injuries. Severe joint damage can take off a lower arm or leg. Major chest and abdominal wounds can cause a delayed collapse. A strong plate impact can cause a brief flash burn, pain and lasting scorch marks. These are local burns. There is no spreading fire.

Detached parts start at the animated joints, tumble and settle independently of the casualty. Headgear and boots keep their original shape. With sound on, the first landing is audible at the point of contact.

Follow-up pulses move with the wound and weaken under compression. Droplets stop at cover and larger marks run down vertical surfaces. A moving casualty leaves a smear between pools. Treatment stops further pooling. Outdoors, each boot can pick up fresh blood and leave a fading tread. Rain shortens the trail.

Each campaign sector retains up to 32 detached parts and pieces of headgear and 96 dried pools. Individual droplets and footprints last at most one engagement.

Each existing recording retains its original simulation rules. The example veteran company keeps its v0.9.1 history so the field tape numbers below remain reproducible.

## v0.9.5 · Paired cameras

In the veteran edition open **Marek Voss → Service → Field tapes → 045 Nightjar**. Select **00:22.40 · Report confirmed · Park** and choose **Paired view**. Watch Park make contact and Voss confirm the report. Each monitor shows that soldier’s own observations, weapon state, stress and trust in the other person.

- Press **B** in Cinema during a recording or Playground battle to open a second personal camera. Use the two name menus to select squadmates. The person involved in the recorded exchange takes priority, followed by an assigned partner when available. **B** returns to camera A.
- Turn on battle sound. Click either picture or press **X** to switch the audio between soldiers. The amber header marks the selected listener. Each ear position follows its soldier, and stereo orientation follows that camera.
- Drag either picture to orbit independently. **Q / E** turn the monitored camera, the wheel zooms both, **O** resets the angles and **H** hides the controls. One timeline drives both cameras. Events above the timeline belong to A, those below to B. Comma and period move both views by one frame.
- Watch formation orders travel. When their hands are free, soldiers touch the earpiece or make a visual signal during radio silence. Acknowledgments and radio clicks follow the recipient’s actual delivery time. The animation skips routine repeats. Close views now show bent grass blades and irregular tree crowns.
- The two cameras share a battle and render separate pictures at up to 352 × 288 each. The single view remains available on slower machines. Both views share the same injuries and elapsed time.

## v0.9.4 · Field tapes

Open a soldier’s file and choose **Service → Field tapes**. In the veteran edition, try **Marek Voss → Service → Field tapes → 045 Nightjar → Play moment**. Voss fires as he crosses the track. Press **H** to hide the instruments, turn on sound for stereo playback and use **Sweep** to circle him as the action unfolds.

- **Pick a recording.** The list follows one soldier through the company’s last 30 reports and any separately retained Lifeline rescue. **Career → View field tape** jumps to the matching recording. Earlier written records remain in Career. Soldiers who spent the whole operation in reserve have no footage.
- **Choose a moment.** Use the arrows or the list below the still. The preview is rendered from the original simulation, including that frame’s equipment, weather and damage. Repeated shots and reports are grouped in this list. The Cinema timeline includes the individual events.
- **Play moment** begins up to one second before the selected event in Orbit at half speed. **From deployment** uses Auto at normal speed from the soldier’s arrival, including reinforcements. **Back to tapes** restores the selected recording and moment. Watching leaves the campaign and orders untouched.
- **Inspect the motion.** In Cinema during a recording or Playground battle, press **,** or **.** to pause and move one simulation frame (25 ms) backward or forward. Reloads show the support hand stowing a partial magazine, drawing its replacement and cycling the action when the chamber is empty. Jam clearance moves the bolt with the hand. Load, direction of travel and fatigue change how soldiers carry the rifle.
- **Compatibility.** The camera keeps the miniature isometric view and muted 352 × 288 maximum color signal. Each recording retains its original rules.

## v0.10.0 · Equipment and logistics

Press **6** at base. Select Voss and issue the steel helmet from **Stores**. Rotate the figure with the mouse or arrow keys and zoom with the wheel or magnifier. Switch to Hayes and select **Helmet**. Choose **View Voss**, return the helmet, then issue the same serial to Hayes. Each item belongs to the company and can be held by only one operator.

### Packing for a contract

- **Stores** opens on unassigned gear. Select a loadout slot to see the selected operator’s issue, spares and teammates’ assignments. A new recruit brings a weapon, five full magazines, a radio, a pack and a dressing. Each founding company also has a spare helmet, two dressings and 180 loose rounds.
- **Magazines** keep their own serials and round counts. AKM and RPK magazines are interchangeable and draw from the same 7.62×39 stock. The CAR-15 uses 5.56×45 and the M14 uses 7.62×51. Fill or unload a single magazine, or use **Top up** to draw loose rounds for all issued magazines. Changing weapons returns incompatible magazines and draws up to five loaded ones that fit. A working weapon and at least one loaded magazine are required for deployment, including reserves.
- **Carrying capacity** is 12 kg without a pack, 22 kg with a field pack and 26 kg with the Drava patrol pack. Load affects movement and fatigue. Each operator can carry up to eight magazines and four dressings. Medics still treat wounds faster. Assigning a medic consumes no supplies and creates no extra dressings.
- **Protection and support.** A helmet reduces head impact energy according to its condition. Vest damage persists in individual front and back zones. The displayed vest condition is the weakest zone. A radio enables contact reports, calls for aid, cover requests and long-range formation orders. Without one, a soldier can still follow close visual signals. Optics reduce spread and brakes reduce recoil.

### Supply and recovery

**Faction supply.** Press **6 → Dealers** to see your leading sponsor’s network first. New goods start 12% below list price. As your sponsor pulls ahead, its dealer offers up to another 30% off and guarantees extra stock at each daily restock. A close race restores ordinary terms. Standing and local conditions still affect quotes. Karsk Surplus stays independent.

| Sponsor | Network | Equipment |
| --- | --- | --- |
| USA | Atlantic Line | CAR-15 and M14 rifles with tighter shot groups, plus reinforced vests |
| Drevnik | Orna Supply | Civil Guard AKMs and CAR-15s with less spread and recoil, plus vests and helmets for immediate pickup |
| USSR | Volga Export | AKMs and RPKs with less recoil, plus reinforced helmets |

A lead unlocks **Select** weapons and protection. A dominant lead brings **Elite** issue. Check a listing for the exact improvement. On the loadout, one star marks Select and two mark Elite. A purchase locks the grade and price, including freight still in transit. Changing clients affects future offers. Repairs keep existing upgrades.

**Faction gear.** Press **6 → Faction gear** to see how close you are to each client’s next unlock. Every paid contract adds permanent progress with that client. Higher risk, larger opposing forces, more kills and larger fees give you more progress, using the same weight as the influence bar. Partial rescues earn a share. A small patrol may fill part of a segment. A major operation can unlock several items at once. The Inbox announces each unlock.

Older saves use the signed contracts and kills in your debriefs. Paid work that has already dropped out of the archive earns the weight of a routine patrol.

| Client | Known | Trusted | Preferred | Full access |
| --- | --- | --- | --- | --- |
| USA | Starfire 4× optic | M16A2 | PASGT helmet | M21 |
| Drevnik | Drava patrol pack | Orna K-80 | Civil Guard vest | Drava M83 |
| USSR | Buran brake | AKMS | 6B3 vest | Sokol-82 |

The M16A2 and Orna K-80 take CAR-15 magazines. The M21 and Drava M83 take M14 magazines. The AKMS and Sokol-82 accept both AKM and RPK magazines. The weapons added in v0.43.0 take the magazines of their class.

You keep access when you switch clients. The further your leading client pulls ahead of each rival, the more that rival charges, up to 90% extra. Both rival dealers reduce daily quantities and may withhold individual items for the day, including exclusives. Check the dealer heading for the current surcharge. Orna still restocks ammunition, magazines and dressings daily. Karsk never sells exclusive models.

**Dealers** refresh daily. Orna Supply stocks essentials. Atlantic Line and Volga Export offer different imports, with prices and availability affected by standing after opening day. Karsk Surplus carries single lots, including worn weapons and armor. Track scheduled imports in **Freight [L]**. A weapon purchase includes three full magazines. Separate magazines arrive empty. Loose rounds come in boxes of 60. Selling a spare magazine returns its contents to stores. Purchases, repairs and sales appear in Finances.

**Equipment** in the after-action report lists spent ammunition, used dressings, recovered and lost items, and gear below 60% condition. The company pays for ammunition at purchase. A live chambered or jammed round comes back with its weapon. Passed magazines follow their final carrier. Securing a regular sector recovers dropped magazines and can yield one enemy weapon and magazine. A rescue mission has no battlefield sweep. Unrecovered gear carried by a dead, retired or captured operator is lost. Uncalled reserves keep their issue unchanged.

**Service** lists worn items, including issued equipment. Wear increases the chance of a jam. At zero condition a weapon needs repair before deployment. Repairs restore full condition, including damaged plate zones. Older companies start recording wear when their equipment enters service.

Older saves convert personal weapons and vests to company inventory once. Previously purchased spare weapons go into stores. Battles already underway keep their existing magazine supply and ammunition bill. New campaign plans save the issued kit alongside the selected simulation rules. Older replays retain their original equipment.

## v0.9.6 · Barracks

Press **B** at base or in an active soldier’s file. Use **↑ / ↓** or click a name to compare the squad. The roll call sorts by sleep debt, then strain. Select a morning to see the previous night, the incident that stayed with the soldier and what he has to say about it. The striped blocks show estimated hours awake between lights out at 22:00 and reveille at 06:00. The log holds 14 mornings. Lifetime counts, major changes and conversations stay in the service record.

### The morning after

A soldier can feel calm while still running short of sleep. A burst of fire, a friend’s death or a difficult shot can keep him up late, break his sleep or wake him before dawn. Coping ability and sensitivity affect the outcome. A memory can surface again the following night. A quiet night in the field or a day in class clears less debt than time away from duty. These are game estimates.

- **Keep him on duty.** At two hours owed, he reacts more slowly to his first new sighting. A prior warning halves the added time. At five hours owed, another new sighting at least 25 seconds later can cause a second lapse. The debt caps at eight hours.
- **Accept a volunteer’s offer.** A rested teammate may take his watch. Trust, friendship, past help, mentoring, empathy and disputes matter. The soldier gets two hours back, the volunteer owes one more and both can still deploy. Both remember the exchange. It uses today’s off-duty meeting and the pair must wait three days to meet again.
- **Deploy them together.** If the volunteer and his teammate independently see the same contact, a nearby call can cut the first response by up to 0.10 seconds. They must be on the same floor, within nine metres and in sight of each other. A pinned, panicked or stunned volunteer cannot help.
- **Give protected rest.** The soldier sits out deployment and training for one day, with pay. He can recover up to seven hours by morning. Cancel the order before advancing if plans change.

**Compare the same sighting.** Reset **Playground** and select **Simulation → v0.10.0** and **Original layout**. Keep Belov Mill and daylight, set seed **42825**, then edit Gold’s Marek Voss. Compare **Rested** with **Sleep debt → 6 h owed**. Leave **Morning watch** at **No relief**. Use **Next reminder** on the tired run. At 16.125 seconds the same new sighting takes 0.710 seconds to respond to, up from 0.490. The editor takes the balance after any relief.

## v0.9.5 · Combat psychology

Open a soldier’s file and choose **Outlook**. Press **W** at base to go straight to the soldier carrying the most strain. Use **[** and **]** to compare people. Choose a memory to find out where it began, what the soldier remembers and how it can affect a later decision. **Watch** opens a retained replay at the moment it mattered. A bar in **After deployment** selects one of the last 18 operations. The field record keeps the story after the replay expires.

### What soldiers carry into the next battle

Strain measures the pressure a soldier carries from one day to the next. High strain lowers the threshold for a breakdown. Time pinned down, injuries, friendly fire, confirmed kills and losing someone can all add to it. Temperament, coping ability, help and recovery affect the result. Two people on the same patrol can come home with very different stories.

A memory can still influence a settled soldier. It takes a particular sight, sound or situation to bring it back. The field record logs the first time each response surfaces in an engagement, including who was involved. The inspector shows the incident and the change to the soldier’s decision.

| Memory | What can leave it | What can bring it back |
| --- | --- | --- |
| Second thoughts | A first confirmed kill, a difficult engagement or accidentally hitting a teammate | A clear target at a distance prompts an extra check. Immediate danger takes priority. |
| Under fire | Wounds or heavy pressure | Sudden fire interrupts aim, especially on familiar ground. |
| Isolation | Capture, panic or being alone under pressure | Incoming fire with nobody nearby in sight increases fear and keeps the soldier down longer. |
| Grief | Witnessing a death or losing someone close | Another casualty can draw the soldier towards the wounded or make him seek safety. |
| Doubt | Friendly fire or a teammate withdrawing promised cover | The soldier gives less weight to that teammate’s radio sightings. |
| Safe hands | Aid, evacuation or reassurance | Hearing the same person nearby can steady the soldier sooner. |
| Self-belief | Rallying or coming through sustained pressure | A new burst of fire has less initial shock. |

**Personality and relationships.** Repeated experiences can change initiative, empathy, cooperation and sensitivity. The file compares today’s scores with the soldier’s starting values. Someone can feel safe beside a friend and still question that friend’s reports. A confirmed call or reliable cover from the same person can rebuild confidence. Coming through a reminder safely can ease its effect. The scores describe fictional game behavior and have no clinical meaning.

**Recovery.** Give protected rest for one day to suspend deployment and training while wages continue. Counselling costs $120 once per day. For peer support, choose a concern, check the proposed listener and decide whether to spend today’s off-duty meeting. A trusted listener can help. Strain or resentment can make a soldier decline. Time alone does little to repair doubt about a particular person.

**Compare one call.** In **Playground**, reset the setup, select **Simulation → v0.10.0** and **Original layout** and keep Belov Mill, daylight, seed **42822** and the default soldiers. At 7.325 seconds Marek Voss chooses **Check contact** after Andrej Petric’s report. Edit Gold’s Voss, give him **Outlook → Doubt** about **Andrej Petric**, then repeat the battle. Choose **Next reminder** in the inspector. Voss now chooses **Advance**. The same report reaches him, but he gives it less weight.

## v0.9.4 · Field school

Press **7** at base. Select **Marek Voss → Contact check** and choose **Evan Hayes** as mentor. Compare the next class with independent study, then start the course. Press **N** to review the bill and advance a day. The roster shows who is teaching, who is learning and why a class has paused. **Attribute training** still offers individual skill development and partner coaching.

### How a soldier develops

- **Practice.** Each soldier keeps a separate record for each drill. A relevant experience can earn progress once per drill per deployment, even without a class. Studying the same drill helps him recognise the lesson. Learning rates depend on aptitude, age, adaptability, professionalism and current skill.
- **Workload.** Light classes cost $25 and leave more time to recover. Standard costs $50. Intensive costs $85 and trades fitness for progress. The forecast shows the next change in fitness and the estimated number of classes. Paused classes cost nothing. Changing courses keeps earned credit.
- **Mentoring.** A teacher needs grade 14 in the relevant skill and a two-grade lead, or instructor status in that drill. A soldier can study or teach one pupil at a time. Both must be available at base. A serious dispute can stop instruction. Patient mentors help shaken or sensitive pupils. Demanding mentors get more out of fit, confident pupils. Methodical mentors give consistent guidance. Trust and teaching experience matter. A class fulfils a pupil's matching study promise and uses the day for both people.
- **Deployment.** At 100 points a soldier learns a drill. Two prepared drills travel with him. The first two fill empty slots automatically. Select another learned drill to replace either one. Progress and qualifications stay on file. Two independent applications on separate operations make the drill **Proven**. Four make the soldier an **Instructor**.
- **Pressure.** Pain, shock, stress and fatigue can interrupt a drill. A nearby mentor with a clear view can offer one reminder in a battle. Even a graduate may recover a faltering drill with a former teacher's help. Both remember the exchange. Guided actions earn no independent use credit.
- **Setbacks.** A wound can make a soldier more reluctant to leave shelter. A breakdown can slow his first response to surprise. These effects last up to two personal deployments. Applying the matching drill, receiving a prompt or taking a class in that drill can clear the effect sooner. A repeat incident can start a new setback.

| Drill | One way to learn in the field | What to watch for |
| --- | --- | --- |
| Contact check | Verify a radio report by sight | Gives checking a fresh sound or report more weight before advancing. |
| Cover selection | Reach cover under fire | Favours reachable shelter on contact. |
| Fire discipline | Fire at a distant target | Shortens bursts at range. With an M14, may spend 0.16 seconds longer aiming to reduce dispersion. |
| Magazine change | Complete a reload | Shortens the swap while keeping the same magazines and ammunition. |
| First aid | Complete treatment | Starts pressure earlier and spends less time dressing a wound. |
| Regain focus | Hesitate on contact | Recovers faster from hesitation, surprise and competing threats. |

**Follow a decision.** In **Training → Learning record**, choose **Watch** to open a saved battle paused at the exact lesson with the soldier selected. In **Inspector → People**, use **Next lesson** or click an event time. Once an operation leaves the replay archive, the soldier's career still records the incident. **Teaching record** links each pupil to their progress.

**Compare the same fight.** In **Playground**, reset setup, choose **Simulation → v0.9.4 — Field school** and keep Belov Mill, daylight and seed **42822**. Give Gold's Marek Voss **Initiative 50**. At 7.325 seconds he chooses **Advance**. Repeat with **Prepared drill → Contact check** at **Trained**. Use **Next lesson** to see him choose **Check contact** after Petric's radio call. The drill adds nine priority points without revealing the enemy.

## v0.9.3 · Off duty

Press **O** at base or choose **Off duty** on the duty roster. **Company** lists conversations in date order. **Pairs** puts the most strained relationships first. Select any two people to compare trust, bond and tension in each direction. Use **File ↗** to open that soldier's view of the relationship.

### At base

- Soldiers can seek each other out while off deployment and away from training. A medic recovering in the infirmary might get a visit, or two old hands might talk about a friend they lost. Who approaches whom depends on temperament, shared events and recent conversations. They may argue, apologise or put in a good word for a third colleague. A recommendation can raise trust a little. Only direct experience earns credit for reliability.
- You can arrange **one meeting per company per day**. Wait three days between appointments with the same pair. The soldiers’ own conversations leave this slot available. Sharing a meal helps morale and friendship. Clearing the air eases tension. A serious rivalry can take several talks to resolve.
- **Rehearse calls** or **Watch each other** to set a pair's routine for their next three shared deployments. Choosing one replaces their previous routine. Both must be fit and willing. The arrangement is independent of their assigned field partners. Keep one at base or in reserve to preserve the remaining uses.
- Each conversation stays in both service files. Look below a conversation for the time the pair first used their agreement. **Open report** leads to the original battle while its replay is available. The written record survives after that.

### In combat

| Relationship | What changes |
| --- | --- |
| Short calls | The listener recognises the other soldier’s radio messages 35% faster. The original sighting still ages in transit. |
| Buddy check | A soldier looks for signs of distress earlier, even a little farther away. He must be able to see the other man nearby on the same level. He pauses fire for 0.45 seconds when he checks in. |
| Friction | A dispute, lost cover or friendly fire can add 0.35 seconds to the listener’s radio delay for two shared operations. Mediation or reliable support can end it sooner. |
| Familiar voice | Verified calls, kept cover, reassurance and rescue can earn one step per deployment. Three steps reduce radio delay by 12% without rehearsal. Losing cover or suffering friendly fire costs a step. |
| Returning a favour | A soldier who received help gives his benefactor more weight when choosing whom to cover. Empathy affects the choice. A pinned or unavailable teammate can still be ruled out. |

**Try this in Playground.** Reset setup, choose **Simulation → v0.9.3 — Relationships**, keep Belov Mill in clear daylight with seed **42822**, edit Gold's Marek Voss and select **Teammate → Andrej Petric**. Set **Off duty → Buddy check**, start the battle and choose **Next bond**. At 9.60 seconds Voss checks on Petric. Compare the same setup with **Off duty → None**. Petric has yet to receive that check at ten seconds. **Inspector → People** shows each soldier’s perspective. The Playground editor changes the selected soldier’s side of a relationship. A campaign meeting can affect both people.

## v0.9.2 · Field memories and coaching

Open **Personnel → soldier → Service → Debrief** after a battle. A soldier can trust Petric's radio calls and still hesitate to cross a street under his cover. Select a card under **What he remembers** to read the original incident. **Decisions in the field** shows when a memory or habit influenced a later choice. During playback, select the soldier and open **Inspector → People**. **Next memory** and **Next habit** stop at those decisions.

- Each soldier remembers who kept or lost cover, hit him with friendly fire, made a call he verified, saved him, steadied him or spread panic. These memories fade over three to six deployments together. Time apart preserves them. Witnessing the death of a close teammate can affect his reaction to another casualty over his next three deployments.
- Field experience builds five habits. A soldier learns one after three credits, earning at most one practice credit per habit per deployment. Only one habit is active. A soldier who **Moves in bounds** advances more readily with covering fire and waits longer without it. One who **Checks reports** may pass up a chance to advance while he verifies a contact.
- Choose one topic from the soldier's most recent deployment before he goes out again. **Give feedback** adds a credit toward a habit he practised, or makes an already learned one active. A conversation about a bad experience halves its remaining effect and eases tension by up to eight points. His reply stays in **Career**.

### Watch one memory change a decision

Open **Playground → Reset setup** and choose **Simulation → v0.9.2 — Field memories**. Leave Belov Mill, daylight, seed **42822** and both squads unchanged. Set Marek Voss's **Initiative** to **50**. At 7.325 seconds he rates **Advance** at 71 and **Check contact** at 68.

Run again with **Memory of → Andrej Petric** and **Past incident → Verified call**. Use **Next memory** with Voss selected. He rates **Check contact** at 75 and turns to verify Petric's report. He still needs his own sighting. If the same memory belongs to Evan Hayes, Voss advances as before.

## v0.9.1 · Personalities and partnerships

Open **Personnel** and select a soldier. In **Character → Personality**, the gold tick on each scale marks the original assessment. Experiences in the field can move each score up to 18 points in either direction. A soldier can become more assertive as a leader and still be cautious about crossing open ground.

| Tendency | What to watch for |
| --- | --- |
| Initiative | With a contact ahead, does he push forward or look for shelter? Injuries, ammunition and incoming fire still matter. |
| Empathy | Does he notice someone struggling nearby? How far will he go to treat a casualty? |
| Cooperation | How often does he ask for cover or offer it? How much weight does he give a radio report? |
| Sensitivity | How much does a nearby breakdown shake him? How strongly does he respond to reassurance? |

**Relationships** lets you compare both sides of a friendship. Trust measures confidence in another soldier's judgment. Bond measures closeness, reduced by tension. A soldier may rely on a colleague he barely knows or hesitate to follow a friend who let him down. At 25% tension a rivalry develops. Merely serving together builds familiarity. Closer bonds need shared experiences or a sustained partnership.

- A useful report earns trust when the listener confirms it by sight within five seconds. An explicit refusal to cover an unseen target carries no penalty. Withdrawing support mid-task or hitting a teammate can cost trust.
- Confidence affects cover choices, group cohesion, formation orders and whom a scattered soldier follows. A steady teammate can talk someone down if they are close, can see one another and are on the same floor. A nearby panic can spread fear once per episode.
- Select **Pair with** to assign partners. Assignments follow people through changes of command. In **Development**, start paid training for the less experienced partner. When both stay at base in good health, a partner two grades ahead in that skill can teach. Shared practice improves trust and can end a rivalry.
- Six lessons reward confirming reports, steadying a teammate, keeping cover, treating casualties, regrouping and coaching. Each lesson earns at most one credit per day. Finishing one improves its skill by one grade within the soldier's training limit. Meeting his personal goal also lifts morale.
- Look for **Wants a word** after the second deployment. A soldier may ask for rest, a partner, time apart, command or a training day. Open **Personality** within three days. **Listen only** leaves the assignment open. **Make a promise** gives you four days to deliver. Follow-through affects morale and raises the breaking point by three on the next two field deployments. Breaking your word lowers it by four. A day in reserve does not use up the effect.
- In the Playground or a campaign replay, use **Inspector → People → Next interaction**. Click a time to revisit an exchange or select another soldier to see his perspective. In **Relationships** select a memory to open that deployment in **Career**. These written records survive after the full replay expires.

### Try the same fight twice

Open **Playground → Reset setup** and select **Simulation → v0.9.1 — Personalities**. Keep Belov Mill, clear daylight, seed **42822** and the default squads. Select Gold's Marek Voss. Set **Partner trust** to 5 and play the battle. Repeat with the same v0.9.1 setup and change only that value to 95. Leave Hayes's opinion of Voss alone.

At 7.325 seconds, Voss checks a contact in the first run and advances in the second. With high trust, he chooses Hayes for cover at 10.775 seconds. Gold loses the first fight and secures the mill in the second. This is one reproducible encounter. Trusting a poor report can also send a soldier in the wrong direction.

## v0.9.0 · Soldier careers

Select a name in **Personnel**, a debrief or the duty roster. Applicants have a file under **Recruitment**. Choose **Profile** for kit and development, **Character** for personality, relationships and outlook, or **Service** for career, debrief, field tapes and statistics. Use **[** and **]** to move between people and **Esc** to close a file. A soldier keeps the same record during captivity, after medical retirement and after death. If the company folds, open **Service archive** on the final screen.

Choose **Rename** beside a soldier’s name. Enter a name or callsign of up to 24 characters, then press **Enter** to save or **Esc** to cancel. The soldier keeps their skills, kit and relationships. Earlier reports and replays keep the name used on deployment. You can also rename applicants before hiring them.

- **Profile** shows the posting and personal history each operator brought to the company, a staff assessment and three strengths per discipline. Select **All skills** for all 24 grades across Combat, Mental and Physical. Select a grade to see its effect. Changes beside each grade are measured since the file opened. Endurance is a long-term attribute. Fitness is today's readiness.
- **Career** keeps every new deployment, the people present, field contributions, weapons, awards, pay agreements and major events. Search by operation, location or teammate, or filter for a type of event. Select a ribbon for its citation. **Read in order** groups the record into chapters of ten deployments. **Download record** saves a printable HTML copy. The copy contains the visible career history and cannot be loaded as a campaign.
- **Statistics** breaks performance down by weapon, activity and outcome. Select a bar in the last 50 field ratings to open that operation. The service log outlives the rolling window of 30 full replays.
- **Relationships** tracks shared deployments, friendship and strain from each operator's perspective. A teammate's name opens his file. Leadership, stress, repeated support and caring for casualties can all change a soldier's temperament.
- **Medical** records treatment, loss, counselling, clearance and permanent scars. A severe wound can cost one point of agility, coordination, reflexes or stamina and lower its training ceiling. Limb loss ends field service.
- **Development** offers seven specialties. Selecting one sets the focus to its weaker skill. Each grade retains its own progress. Paid training costs $40 per day and runs on healthy days at base. Learning rates reflect age, aptitude, professionalism and specialty. Qualifications require three deployments and grades of 14 in both skills. A qualified engineer's Explosives grade sets the survey fee for a victory at the depot or a damaged site.
- **Promotion** is a management decision at 3, 10, 25 and 50 deployments. Sergeant requires a qualification. The two senior ranks also require Leadership 12. Field command and medic assignments are separate. Birthdays affect judgment and, later, physical ability.
- **Contract** handles starting terms and reviews after five more deployments or a promotion. Make an offer in $5 steps. A second refusal suspends talks for three days. An overdue review reduces morale at weekly checks. Signing fees stay fixed. Professionalism, loyalty, ambition, injury proneness, potential ability and psychological resilience remain hidden.

### Try a veteran squad

Select **New game** in the regular standalone edition. In the optional veteran edition, choose **Veteran campaign** to open Marek Voss's file after 50 simulated deployments. **Settings → Restore veteran campaign** resets only that example.

In a company with a Barracks history, press **B** from Voss’s file. Pick a soldier and use the list below the morning log to replay a sighting. Press **Esc**, then **6** to inspect the same roster in the Armory. Sleep debt and kit readiness are tracked independently. Before accepting a contract, check that the people you want to deploy are rested, fit and equipped.

To build both editions from source after installing dependencies, run the following commands.

```sh
npm run build
npx tsx scripts/careers.ts > dist/company.json
node scripts/standalone.mjs dist/company.json
```

The script uses seed 1988, pairs Voss and Hayes, schedules classes and mentoring, hires a five-person detail, chooses low-risk contracts, rests the squad, buys equipment and supplies, tops up magazines, repairs gear, accepts volunteer relief, negotiates pay and reloads the campaign after each result. Combat is resolved by the normal simulation. Other seeds may end a career early. The example run illustrates the record system and does not estimate survival odds.

## Cold War campaign

- **Pick a client each morning.** Outside a second-stage commitment, all three offices offer work across the four sectors. On day one, Dustfall is a U.S. contract, Sawmill is a Soviet contract and Iron Gate comes from the Drevnik government.
- **Identify the opposition.** Washington backs Northstar and the Home Guard. Moscow backs Vympel and the Workers’ Front. The government hires your company against these groups, Red Hand terrorists and Free Orna insurgents. A foreign client can send you against the government’s Civil Guard militia.
- **Watch the front.** Capture, escort, facility, recovery and village victories put the sector under your client’s control. Defeat or withdrawal gives it to the patrol’s sponsor. Timeouts and defeats by independent groups leave the sector contested. Government checkpoints hold until a proxy takes over.
- **Manage your rates.** Victory adds two standing points with the client and costs one with the opposing sponsor, if any. Failure costs one point with the client. Partial rescues preserve standing. Each point changes the client’s payout by 5% of base pay, capped at ±20%. Resting leaves rates unchanged unless you abandon a second day.
- **Command by radio.** U.S.-backed patrols favour CAR-15s and M14s. Soviet-backed patrols favour AKMs and RPKs. Mixed patrols and your company can use weapons from either side. Watch the camera feed, select an operator or switch to Director. Gold markers identify your company on every contract.
- **Save locally.** Campaigns retain the original `blackridge.company.1986.v1` storage prefix so existing saves still load. The 2005 save stays intact. The playground still uses its own settings.

## Soldier appearances

Open a **Personnel** file and choose **Kit** to see a contractor in his current gear. Drag him or focus the model and use the arrow keys to turn him. Choose **Inspect equipment** for a closer view.

In **Playground**, choose **PMC**, **U.S. Army** or **Soviet Army** under **Appearance** for each team. **Generate** gives that team new appearances. Select a name to inspect the result. The operator names, skills, weapons, armor and battle seed stay the same, so you can compare runs. The game saves your setup and your choice of simulation automatically. Running a standalone drill leaves your custom setup intact.

The generator uses 32 male face textures and matching dithered ID photos. It assigns faces without replacement across a battle, then varies the jaw, cheekbones, brow, nose, build, grooming and equipment. Contractors mix private and surplus clothing. U.S. troops wear woodland uniforms and fabric-covered helmets with ear protection. Soviet troops wear khaki uniforms, round steel helmets and leather webbing.

Voss and Hayes keep their signature kit. The other original applicants keep their photos and draw gear at the start of each campaign or when their shortlist arrives. Later candidates draw from the full portrait library. Patrols use the contract seed. The appearance generator runs independently of the simulation, so changing a model leaves collision volumes, random draws and replay timing intact.

## v0.9.3 · Orbit camera

In battle, press **C** for Cinema, select a soldier and press **O** for Orbit. Drag sideways to circle the soldier or vertically to change elevation from 16° to 68°. The wheel zooms from a whole figure to the shoulder and sights. **Q** and **E** turn 15° at a time. **O** restores the starting angle and zoom. **H** hides the controls and fills the window with the field monitor. Press **H** or **Esc** to bring the controls back.

**Watch a burst at Belov Mill.** Open **P → Reset setup → Start battle**. Turn on the speaker, press **C** and choose **Moussa Traoré**. Choose **Resolve**, then his first shot in **Events**. Press **O**, turn toward his right side with **Q**, choose **Sweep**, select **0.5×** and press **Space**. He fires at **00:08.35**. Sweep turns 16° per second of battle time. Pause to hold the frame, rewind to repeat the same sweep or drag to take over.

- Orbit projects the terrain heights, stair treads, open interiors, damaged walls, soldiers, brass and magazines into the same 3D scene. Foreground cover cuts away to keep the subject visible. Both renderers keep the muted color and 352 × 288 maximum field resolution.
- As a soldier aims, the cheek settles against the stock and both hands follow the rifle. The muzzle stays in place. Smoke from each shot drifts away from the original firing position. Rain and smoke respond to the camera angle.
- Stereo direction follows the view while the listener stays with the soldier. Nearby ejected cases and magazines sound on impact and again when they settle. The Personal feed omits sounds from opposing brass.
- Orbit is a close-range cutaway. Ground relief uses a sampled grid, rubble uses simplified shapes and smoke is composited over the view. None of these effects change visibility, hits, AI hearing or stored combat rules.

## v0.9.2 · Soldier replay

Press **C** and choose a soldier. In the Playground or a saved replay, press **R** to watch them from deployment with **Auto** framing and the **Personal feed**. Auto moves closer for shots, near misses and weapon handling, then widens as the soldier moves. It stays with the same person through a fall or rescue. **From start** keeps your existing camera choices. Live campaign orders remain irreversible.

**Try a near miss.** Open **P → Reset setup → Start battle**. Turn on the speaker, press **C**, choose **Evan Hayes**, then **Resolve**. Press **R** and choose **00:08.40 · Near miss · Left** in **Events**. Press **1** for quarter speed and **Space** to play. A second round passes on his right at **00:08.55**. Watch his shoulders, grip and stress readout. Left and right refer to the soldier’s facing at the instant of the pass.

- **Track.** The lower-right map shows the route so far against the original cover layout. Amber dots mark close passes. Hover over a route to preview its time and click to rewind. Where paths overlap, the latest visit wins. With the map focused, use **← / →** to move one second and **Enter** to jump. Click **Track** to collapse it. Distance is approximate, sampled four times per second.
- **Movement.** The rifle sling swings with gait and recoil and drapes onto the ground during a fall. The radio aerial flexes. Outdoor boot prints fade over several seconds, with darker tread and a splash in rain. The 80 Hz fall solver now samples moving bystanders and changing cover at 20 Hz for 1.5 seconds. Contacts affect the falling figure and weapon only.
- **Sound.** Close passes produce a local crack or rush. The Personal feed omits the shooter’s identity and exact miss distance. Direct gunfire travels at the speed of sound. While following a soldier, up to three echoes can arrive from different directions, with one or two reflections each. The playback effects leave combat and AI hearing unchanged.
- **Display.** The muted colors, scanlines and 352 × 288 maximum field resolution remain in place. The v0.8.4 preset remains available in Playground.

## v0.9.1 · Visual realism

The 1986 field monitor shows muted colors and fine scanlines. Zoom in to see a soldier plant a boot, shoulder a rifle or change magazines on the same low-resolution feed.

**Follow a single engagement.** Press **P** → **Reset setup** → **Start battle**. Press **C** for Cinema, pick **Moussa Traoré** from the name menu, then choose **Resolve**. Select his first shot in **Events**. Playback pauses half a second before he fires at **00:08.35**. Choose **Close**, press **1** for quarter speed and **Space** to play. Switch to **Contact** to see both ends of the exchange. Use **From start** to watch his whole run.

- **Follow** tracks the soldier through stance changes and falls. It widens to include a nearby rescuer or patient. Try **Operation Lifeline** and follow Marek Voss around **00:15**. **Close** frames the upper body and weapon. **Contact** shows more ground and includes the current target when there is one. The camera follows the soldier between floors.
- **Personal feed** (**V** in Cinema) shows the soldier’s latest observation, radio message or estimated sound bearing alongside their ammunition, stress and floor. The view keeps teammates visible. Contact can only frame opponents the soldier actually sees. Toggle **V** again for the spectator view.
- **Listen to a contact.** In the default battle select Marek Voss, enable the speaker, press **V** and use **Events** after **Resolve** to jump to **Sound · Gunfire** at **00:13.15**. Play through the cue. Voss hears gunfire roughly 28 metres east. A hidden sound comes from the estimated location. For direct gunfire the listener hears muffling from obstructions and can hear wall reflections whose delays depend on the extra distance.
- **Controls.** Click a figure or choose a name to change subjects. Use the mouse wheel or **+ / −** for zoom. Press **C** again to restore the instruments, or **0** to reset the camera. **Director** switches between soldiers automatically. The speaker enables spatial voices, gunfire, impacts, nearby footfalls and reloads. The droplet still controls blood and limb loss.
- **Timeline.** In the Playground and recorded replays, drag to seek or use the five-second rewind and quarter-second step. Events lists shots, injuries, care, terrain interactions, flares, weather changes and weapon actions through the furthest observed tick. The Personal feed adds sightings, sounds, radio messages and decisions from the whole engagement, including entries that rolled out of the Inspector. Rewinding retains the selected soldier. Changing a Playground order after a rewind clears the abandoned future. Live campaign orders remain irreversible.
- **Animation.** Close-ups show sleeves and trousers bending over the elbows and knees. Boots plant on slopes and individual stair treads. A new stance order starts from the current pose, even halfway through a kneel. The support hand follows the magazine during reloads. Rescuers reach for their patient and grip both shoulders during a drag.
- **Impacts.** Direction, injury and movement drive the soldier’s reaction. On a fall, the body and rifle meet the ground, nearby cover and other soldiers. The solver tracks nearby obstacles and follows the body until it comes to rest, within 2.6 seconds. These visual contacts do not push other soldiers or change hit volumes and results.
- **Battlefield.** Lamps and drifting flares cast directional shadows in low light. At close range, dust lifts at footfalls and smoke passes in front of and behind the subject. Spent cases and empty magazines bounce and settle. Up to 192 of these items and 160 ground strikes persist per campaign sector alongside wall, roof and rubble damage. Older saves start with empty histories for new effects.
- **Compatibility.** The Playground Simulation menu includes **v0.8.4**. Earlier recordings keep their stored rules.

## v0.8.4 · Illumination flares

Each **Dusk** or **Night** battle in Playground and the campaign has one illumination flare. It also works during Operation Lifeline. Day battles and the triage drill have no flare.

1. Choose **Playground → Reset setup → Karsk Valley → Night**. Set **Wind to → East**, then start and pause the battle.
2. Press **L** or click **Flare ×1** to aim. The map pauses. The dashed ring shows the initial 24 m radius. The dotted ring shows where the light will drift by burnout. Calm air keeps it in place.
3. Click a point to launch. For keyboard placement, the reticle starts on the objective. Move with the arrow keys, hold **Shift** for five-metre steps, and press **Enter** to launch. **Esc** cancels without spending the flare. The game returns to its previous playback speed and pause state.
4. Choose **Next flare** in the Inspector playback menu to stop at ignition, halfway through the burn and at burnout. These stops are 2, 10 and 18 seconds after launch. Open **Contacts** and compare **Flare light** with the light under **Position and light** for a soldier under cover and one outside.

The flare descends as it drifts. Darkness returns over the last three seconds of the burn. Solid walls, trees, ridges and intact roofs can block the light. A roof breach can admit light upstairs while a solid floor protects the room below. Rain, fog and smoke weaken the light. Both squads can see illuminated targets more easily. They still need a clear sight line. Saves, rewinds and campaign reports preserve the launch time and location.

Run `npm run flares` to compare 16 engagements with the same squads at night. On Lesna Depot with seed **42822** and an eastbound wind, Gold loses without a flare. Launching one at **28, 35 m** after seven seconds leads to victory. Moving it to **50, 35 m** leads to defeat.

## v0.8.3 · Shifting weather

Open **Playground → Reset setup** and choose **Karsk Valley**. Keep **Day**, **Clear** and seed **42822**. Set **Wind to → East**, **Changes to → Fog** and **Starts → 5 s**.

1. Drag **Forecast** to 15 seconds. The western half of the village is filling with fog while the eastern approach is still clear. Use **Home** and **End** on the slider to compare the two extremes.
2. Start the battle and pause. In the Inspector playback menu choose **Next weather change** three times to stop at 5, 15 and 25 seconds. Press **W** or click the forecast to toggle the dashed marker. Its arrows show which way the front travels.
3. At the halfway stop, select a soldier on each side and compare the light under **Contacts → Position and light**. Try the same crossing with rain and press **H** to compare outdoor hearing. Rain also slows exposed soldiers and clears outdoor smoke faster. Roofs and intact floors still provide shelter.

Each battle can have one change starting at 5, 10, 20 or 40 seconds. A front takes 20 seconds to cross the map. Conditions at any one point change over four seconds. With **Calm**, the whole map changes gradually over 20 seconds and smoke spreads without a preferred direction. Wind also controls smoke drift in **Steady** weather.

Playground defaults to **Steady** with the original seed-based east or west wind. Campaign contracts show the starting conditions. Radio Orna or an active observatory line supplies the extended forecast. The same mission keeps its forecast through saves and replays. Select **Simulation → v0.8.2** for the earlier rules. Run `npm run fronts` to compare all five wind settings on each of the four maps.

## v0.8.2 · Battlefield acoustics

Open **Playground → Reset setup**. Leave **Belov Mill**, **Day**, **Clear** and seed **42822** selected. Start the battle, pause and keep Marek Voss selected in the Inspector.

1. Press **H** or click **Hearing** to see how far Voss could hear standing footsteps on his floor. The solid amber outline follows the current walls, doors, terrain and weather. Press **H** again to return to Perception.
2. Choose **Next sound** in the playback menu. At **00:13.15** Voss estimates gunfire about 28 m east. The bright ring marks the estimate. The dashed areas are suspected contacts. A soldier still needs visual confirmation to fire.
3. Open **Contacts** and select a sound under **Hearing** to revisit one of the last six estimates. Rewind five seconds, enable battle sound and press Play. In Hearing, hidden enemy cues play from the estimated direction. The map and log work with sound muted.

- **Listen for movement.** Standing footsteps carry farther than crouched steps. Crawling makes no footstep cue. Opening a nearby door can alert opponents even when they cannot see the person entering. Gunfire temporarily masks quiet sounds.
- **Compare terrain.** Walls, floors, closed doors, brush and ridges reduce hearing range. Openings and stairwells let more sound through. Rain makes exposed sounds harder to place and reduces outdoor footstep range. Soldiers estimate the direct sound path. The reflection in playback does not affect AI hearing.
- **Keep track of the floor.** Sightings, radio reports and their recorded positions distinguish **G** from **2F**. Checking a room downstairs will leave a reported upstairs contact unresolved. A sound alone carries no enemy identity or confirmed floor.
- **Practice Lifeline.** The v0.8.2 through v0.8.4 drills use seed **743**. In clear daylight the center pickup gets both crew out by 00:25.275. South gets Park out first and leaves Ortega behind. Saved missions and earlier Playground versions keep their own seeds and rules.

## v0.8.1 · Floors and visibility

Press **F** on a map with stairs to switch between **Ground** and **2F**, or click a floor beside the zoom controls. The switch applies to every building at once. When you follow a soldier, the view changes level with him on the stairs. A small arrow marks each known soldier on the other level. In Perception, switching floors keeps unseen enemies hidden. Press **0** to return to the whole field at ground level.

To follow a squad into Karsk Valley, open **Playground → Reset setup**, choose **Karsk Valley**, **Day** and **Clear**, and keep seed **42822**. Start the battle, pause and use the Inspector playback menu.

1. **Next door** follows Hayes as he opens a door at 8.25 seconds.
2. **Next floor change** follows Cole upstairs at 13.575 seconds. Switch to **Ground** to see the room below.
3. **Next smoke** follows Costa as he deploys smoke at 15.25 seconds. Rewind five seconds to watch the throw again.

Rain and fog reduce visibility along the exposed part of a sight line. Check **Inspector → Contacts → Position and light** for shelter. A roof breach exposes the room beneath it. A solid floor still shelters the lower room, while an open stairwell can admit rain and smoke. Smoke thrown out of an upper window settles in the street. To replay the original weather and smoke rules in Playground, select **Simulation → v0.8.0**.

## v0.8.0 · The living battlefield

Press **P** for Playground, choose **Reset setup**, then keep the same two four-person squads, Balanced orders, Capture and seed **42822**. Select a terrain, light and weather. Choose **Start battle → Map** for the whole field, or **Perception → Inspector → Contacts** for a soldier’s local light, elevation, brush and smoke. Use the mouse wheel to zoom.

The table shows Gold’s first confirmed contact in one v0.8.4 run with steady weather and no flare at each setting. Use `npm run battlefield` to reproduce all 36 terrain, light and weather combinations. The `heard` column counts new and updated sound estimates across both squads.

| Terrain | Day and clear | Night and fog | What to watch |
| --- | ---: | ---: | --- |
| Karsk Valley | 32 m | 9 m | Doors open along the village road. Watch the striped stairs and the upstairs guard. |
| Lesna Depot | 28 m | 23 m | Raised banks and staggered rooms break up the approach. Try **Next breach** in daytime fog. |
| Drava Pass | 33 m | 9 m | Ridges interrupt sight lines. The same brush that slows a crossing can conceal a low silhouette. |
| Belov Mill | 53 m | 21 m | Long approaches lead through the mill entrances. Yard lamps expose the central lane at night. |

- **Interiors.** Doors open on approach and can shatter under fire. Sills block walking and screen prone figures. The roof lifts for nearby soldiers. Stripes mark the stairs and **2F** marks the upper floor. Balanced squads of three or more can send a guard or rifleman to a window with a clear view of the objective. Medics can reach a casualty in the upper rooms and drag them down the stairs. Only troops on the ground capture the zone.
- **Terrain.** Banks, ridges and slopes affect walking speed, fatigue, vision and bullet flight. The shot profile shows the ground along the route. Trees stop rounds. Brush conceals soldiers and slows movement.
- **Light and weather.** Dusk fades over 90 seconds. Walls and floors block room lights and brief muzzle flashes. A roof collapse cuts the building’s lights. Fog shortens identification range. Rain slows movement outdoors and disperses exposed smoke faster.
- **Smoke.** Each side can deploy one screen under fire. Smoke drifts with the wind, passes through openings and rises through stairwells. Slabs and closed doors separate air volumes. The simulation uses six vertical layers over a one-metre grid. Smoke obscures sight while rounds can still pass through it.
- **Campaign.** The briefing shows conditions at departure and damage from earlier visits. Open doors, weakened walls, roof damage and destroyed sections persist by sector. Fallen wall and roof fragments settle between fights. Later shots and collapses can move them again. Broken crates and stone barricades leave slowing rubble at their footprints. Smoke clears between operations. Reports replay the sector as it was at deployment. Playground rematches start fresh.
- **Drills.** Operation Lifeline and the triage and medic drills work with v0.8 conditions. For the v0.8 Lifeline demonstration use **Day**, **Clear** and the center pickup. Versions 0.8.0 and 0.8.1 use seed 736. For the archived walkthroughs below, choose **Simulation → v0.7.3** before opening Lifeline or Triage, or **v0.7.1** for the Medic drill.

## v0.7.3 — Operation Lifeline

Two wounded convoy crew are stranded west of Belov Mill. Get Luis Ortega and Daniel Park to the ambulance within 75 seconds while a patrol closes in. Taking the mill or clearing the patrol alone cannot win this contract.

- **Practice in Playground → Operation Lifeline.** Start with **Play** or step through **Next stabilization** and **Next evacuation**. Leave the center pickup active and watch Hayes take over after fire interrupts Voss. Both crew reach the post by 00:30.75. Choose **Results → Rematch** and select **South** before you press Play. Park gets out sooner, but Ortega is left behind.
- **Direct the rescue.** Press **T** for triage. The distress call reveals both positions. Prioritize a patient or choose **North**, **Center** or **South**. The green cross marks the active pickup. Even operators already dragging a patient change course. Anyone can help, and medics work faster. Save, rewind and replay preserve pickup orders.
- **Deploy from Contracts → Review rescue.** The contract stays available until you take it, alongside the four regular offers. You have one attempt per campaign. The initial approach sets the pickup. The crew report, including treatment and evacuation times, stays available under **Contracts → View rescue report**. Crew members never join the company or its payroll.
- **Each handoff pays half the fee**, even if you withdraw. Two earn a victory and the usual standing and reputation gains. One earns a partial rescue with unchanged standing and reputation. Zero earns no payment and counts as a loss. Field expenses and payroll still apply. The rescue leaves sector control unchanged.

## v0.7.2 — Triage

### One medic, two casualties

Open **Playground → Triage drill**. The exercise starts paused with one medic, no opposing force and a 60-second evacuation window. Cole is farther away, with about seven seconds left without care. Hayes is closer and has about 30 seconds.

1. Press **Play** to let Voss choose. **Next pressure** stops as he slows Cole’s bleeding at 00:03.30. **Next stabilization** stops when the dressing is secure. Voss treats Hayes before he starts moving either man. Both reach field care by 00:23.
2. Choose **Results → Rematch** and **Prioritize Hayes** before pressing Play. This time Voss reaches Cole too late. The casualty board shows when Cole died and when Hayes reached field care. Select an event in the results to replay the same decisions.
3. **T** switches between the roster and triage. Select a name on the casualty board to follow that soldier. Press **0** to return to the overview. Use the mouse wheel to zoom.

### On deployment

- **The casualty board** lists downed soldiers in order of urgency. It shows blood remaining, current loss per second, shock, helper, treatment progress and evacuation status. Enable **Pause on new friendly casualty** to stop playback as a teammate falls with uncontrolled bleeding. Resolve and event jumps run through that pause.
- **Time without care** is estimated from current blood volume and the untreated loss rate. Immediate covers up to 12 seconds, Urgent up to 30, and Delayed anything longer. These thresholds and treatment effects are fictional game mechanics.
- **Priority** directs the next available helper toward a particular friendly casualty. It works for the PMC in campaign and Gold in Playground. A helper still needs to know about the casualty, have a safe approach and find a dressing. Existing treatment continues. **Clear priority** returns control to the team. Replays preserve your choices. Changing a choice after a Playground rewind replaces later orders in that run.
- **Pressure and supplies.** After 0.4 seconds of hands-on care, pressure slows blood loss by 65%. An interruption removes that benefit and leaves the dressing available. A helper with an empty kit can use a dressing from the casualty. Stabilizing another reachable casualty takes precedence over dragging a stable teammate.
- **Debrief.** Treatment, evacuation and death times appear with the casualty. Rescuers earn trust from the teammate they bring out, including when somebody else applied the dressing. Old campaign records keep their original rules. Select **Simulation → v0.7.1** for the sequence below.

## v0.7.1 — After combat

### Follow a rescue

Choose **Playground → Medic drill → Start battle**. Pause, open **Inspector** and choose **Next evacuation** in the playback menu. The preset uses Belov Mill, seed **42826**, and the second soldier on each team as field medic.

- At **00:44.875**, Traoré stabilizes Nasser. The first **Next evacuation** stops at **00:45.950** as Traoré takes hold of him. Follow the dotted line toward the collection point. Select **Play** to see incoming fire interrupt the rescue at **00:47.175**.
- Traoré returns at **00:51.500**. At **00:54.925** Nasser reaches field care and leaves the map alive. Use the same button to jump to each pickup and the handoff. Rewind five seconds to watch the approach.
- Turn on **battle sound** to hear calls for help, cries of pain, panic, grief, reassurance, evacuation and surrender. Nine AI-generated English recordings ship inside the offline build. Speech is positioned on the field. Captions work with sound off.

### Manage the company

- **Medics.** Open **Personnel** and select an operator to assign or stand down a medic. In Playground use the **Field medic** selector for each team. In the playground medics carry three dressings. Campaign medics use issued supplies. Medics take 35% less time to treat an injury. Anyone can still give first aid. A medic can drag a stable casualty, and an operator can pull out a close friend they just treated. The rescuer moves more slowly and needs both hands. Fire can force them to let go. An evacuated operator stays out of the fight and needs one fewer day of medical leave, with at least one day remaining.
- **Trauma and survivor’s guilt.** Injuries, breakdowns, captivity and witnessing a teammate fall and later die can affect future deployments. Losing a close friend leaves more guilt. Trauma and guilt lower the breaking point. Repeated exposure can bring on PTSD symptoms, including a startle response that interrupts aim. The percentages and thresholds are fictional game mechanics.
- **Recovery and lasting change.** Check **Medical** for symptoms, the last loss and temperament changes. Days off ease trauma and guilt. Counselling costs **$120** once per operator per day and also reduces resentment. A change in temperament from severe trauma, guilt or repeated rescues persists after recovery.
- **Rivalries.** A missed request for support or a friendly-fire injury can build resentment toward a specific teammate. At 25% that person is listed as a rival. Resentment weakens trust and friendship from the affected operator’s perspective. Reliable support and first aid can repair the relationship.
- **Prisoners of war.** Isolated soldiers who see an opponent can surrender when overwhelmed. Securing the field puts surrendered enemies in your custody. Otherwise your surrendered operators become prisoners and keep their roster slots. **Personnel → Prisoners of war** offers a one-for-one exchange with the holding group, a **$600** negotiated return or a voluntary release. Captured operators return six days after capture and held enemies go home after seven days if no earlier action is taken.

The campaign records these changes in the debrief and personnel files. Existing replays use the version saved with the operation. To run the following examples, reset the Playground and select **Simulation → v0.7.0 — The human cost**.

## v0.7.0 — The human cost

### Watch two friends react

With **v0.7.0** selected, keep **Belov Mill** and enter seed **42841**. Start the battle, pause and open **Inspector → Intent**. Select Noah Cole, choose **Next reaction** from the playback menu and press the button.

- At **00:14.85**, Cole hears Petric fall. He wants to help, but he is under fire. Scroll to **Under pressure** to see the bond, fear, adrenaline, exhaustion, field of view and individual breaking point. The marker on the bar shows how much pressure Cole can take.
- Switch to Marek Voss and press **Next reaction** again. At **00:18.80**, Hayes goes down. Voss fights back. He gives more weight to engaging and advancing, and spends less time aiming. He still needs a confirmed target and a clear shot.
- Try seed **42827** with Cole. At **00:14.72** he freezes when Petric falls. He stops moving, drops his aim and shields his head. With seed **42838**, Voss starts treating Hayes at **00:24.37** and stabilizes him at **00:28.77**.

### What changes in combat

- **Wounds and shock.** The condition panel shows individual wound severity, blood loss, pain, shock and consciousness. Shock builds as blood volume falls and slows movement, aim and treatment. Arm injuries impair weapon handling. A leg injury shortens the stride on that side. Soldiers stoop as shock worsens. A dressing stops bleeding, but lost blood and impaired function remain. A stabilized casualty stays out of action.
- **Fear and exhaustion.** Incoming fire raises fear and adrenaline. A short burst of adrenaline speeds reactions. Fear and adrenaline together narrow the actual viewing angle on the perception map. Sustained combat builds exhaustion. High fear or shock makes cover more attractive. Experience, temperament, morale, composure, exhaustion and shock affect the breaking point. Overwhelmed soldiers can panic or freeze. An isolated soldier facing a nearby, visible opponent can surrender if out of ammunition or severely distressed. He leaves the fight, raises his hands and no longer contests the objective. Under v0.7.0 rules surviving contractors return to the company after the operation.
- **Friendship.** New campaign founders start at 75%. Playground partners start at 65%. Shared deployments strengthen bonds, especially when teammates provide support or first aid. A bond of 50% marks a close friend. Only witnesses react directly to a fall. Nearby sound can alert a soldier who was looking away. A death or medical retirement also costs close friends morale back at base.
- **Recovery.** Open **Personnel** to check bonds and remaining rest days. After mandatory medical leave, a soldier on light duty can deploy with residual pain or impairment. Another deployment delays full recovery. Treatment reduces the residual penalty.

The percentages are game scales. Saved battles retain their original rules. To reproduce the 0.6.12 examples below, choose **Simulation → v0.6.12 — Physics** in Playground. Resetting the setup restores v0.41.0.

## Physical reality in 0.6.12

Switching between map versions clears custom cover.

### Try the new physics

In **Playground**, keep the starting four-on-four teams. Select a map and seed, then choose **Resolve → Inspector → Shots**.

| Map and seed | Replay | What to inspect |
| --- | --- | --- |
| Belov Mill · 42822 | Pavel Novak #35 | In **Material contacts**, compare bricks #13 and #14. The round splits #13 and leaves with 19% of its original energy. It stops in #14 and splits it into 0.67 kg and 1.78 kg pieces. The diagram shows the two cut faces. |
| Belov Mill · 42822 | Novak #35 → Replay collapse #1 | At 00:19.95 Novak’s shot opens the first section. The header sags 24.1 mm. The teal ring at joint 2 marks a permanent bend of 0.276°. |
| Belov Mill · 42822 | Replay collapse #1 → **Test a wider gap** | Remove three sections on the separate test wall. A 6 m opening gives breaks at 6.16 m and 11.78 m, releasing a 5.62 m length. Move **Prior strike from left** to 5.4 m and watch the first break move toward the strike. The battle stays unchanged. |
| Karsk Valley · 42825 | Rafael Costa #8 → Cole · chest | **Side view** shows a 22.3 cm permanent channel. Expand **Tissue response** and drag the slider to compare the 19.1 mm peak compression with the recovered shape. The tear profile survives recovery. In **Fluid distribution**, hover over one of the 15 cells to read its retained and clotted amounts. At the end of the match, 6.07 units remain and 4.30 have drained. The 1.97 clotted units are part of the retained amount. |
| Karsk Valley · 42833 | Costa #22 → Map shot | At 00:51.40 the south roof stops the round. **Material contacts** shows a 53.9 cm blind hole along a 68.9 cm sloping path. Compare the four tile cracks with the enlarged cross sections of the hole. The flight log lists 45.9 cm traveled in timber and 8.0 cm in tile. |
| Karsk Valley · 42827 | Costa #34 | Two pieces from the earlier roof collapse intercept the round. Select **Replay collapse #3** to watch them fall. |

The **Tissue response** diagram shows a representative section along the shot axis. The dashed outline is its resting size. The curve uses the same response function as subsequent collision checks. The **Header bend** line uses the solved displacement and slope at each numbered section. The vertical scale is magnified independently for each wall. Teal rings show where the beam has yielded. Coral crosses mark breaks. Gray points mark detached sections. The largest permanent change in angle is listed below the curve. In **Material contacts**, the colored bar shows the distance traveled within each layer. The unfilled portion shows material still ahead of a stopped round.

### Follow a round through multiple contacts

In **Playground**, use the starting four-on-four teams on **Karsk Valley**, seed **42825**. Choose **Resolve → Inspector → Shots**. Select Rafael Costa and open **shot #8**. Both contacts occur at **00:14.97** on the battle clock.

1. Choose the first row under **Body contacts**. The round enters Cole’s left forearm with 96% of its launch energy and carries 67% onward.
2. Select **Cole · chest**. The round reaches the first right rib and right lung and spends the rest of its energy 22.3 cm into this region. **Show anatomy** highlights bone in gold and organs in coral. Turn it off to check the exterior view.
3. Open **Map shot** and switch between the rows. The cursor follows the selected contact. The side view shows the traced distance. The colored strip shows each layer’s length. A dark tail shows the portion the round never reached.
4. Try **Belov Mill**, seed **42822**, Petric’s **shot #2**. At **00:12.97** the round crosses Traoré’s thigh. At **00:13.00** it penetrates cover and hits Costa’s pelvis. Each soldier’s **Hits received** menu opens their part of the flight.

A shot that hits multiple enemy regions counts once in the shooter’s accuracy. The wound history and flight log record each region. A vest can stop an incoming round or catch one leaving the chest.

### Follow a collapse

Use **Playground** with the starting four-on-four teams and **Adaptive squad**. Start the battle and pause. Choose **Next collapse** from the playback menu to go to the next falling wall section or roof strip. Each stop selects the soldier whose shot started the failure.

| Map and seed | Stop | What to check |
| --- | --- | --- |
| Karsk Valley · 42827 | First, 00:49.55 | Costa’s shot #30 opens the first section of the east wall. |
| Karsk Valley · 42827 | Second, 00:50.07 | After shot #31, north section 4 has 4% capacity under a 5% load. The north wall carries about 30% of the transferred weight from the east wall. |
| Karsk Valley · 42827 | Third, 00:50.45 | The roof strip above north section 4 drops. Compare **+0.4 s** and **+1.6 s** to see tiles collide and settle. |
| Belov Mill · 42822 | Fourth, 00:52.82 | Voss’s shot #18 triggers a delayed failure in section 3. |

Select a face under **Share of transferred load** to inspect its sections. The percentages on the four buttons describe the division of extra weight across the house. The gold bars below show demand on each section as a fraction of full capacity. Teal shows remaining capacity. The chart captures the instant before a support failure or just after a direct break or roof drop. **Collisions** counts impulses involving this fall. A collision between two piles appears in both reviews.

The dashed gold outline marks the original footprint. The counts and height refer to the selected section. **Start** restores the instant it gave way. **Shots → Collapses** lists failures observed so far. **Latest** returns to the furthest observed step. A shot can precede a support failure by several steps, so the original shot diagram can still show a standing wall.

### Inspect a building breach

1. In **Playground**, choose **Karsk Valley** with seed **42825** and the starting teams. Choose **Resolve → Inspector → Shots → Breaches**.
2. Select **Hayes #6** at **00:47.82**. **Before** shows 21% integrity left in section 3 of the south wall. **After** shows the two-meter gap.
3. The round reached the wall with 81% of launch energy. Plaster absorbed 35% and timber took the rest. The inner plaster was untouched.
4. Choose **Watch collapse** or **Show full flight**. Earlier in the same flight, the round passed through Costa’s left shoulder. Choose **Latest** after rewinding to return to the last observed step.

**Next breach** finds the next opening caused directly by a shot. Crates, stone barricades, mill walls and house walls all appear in the same list.

### Follow a magazine

Use **Karsk Valley** with the starting teams. Pause the battle and choose **Next malfunction** or **Next reload** from the next-event menu. The first two examples share a seed, so you can see two simultaneous stoppages. Use the second seed to follow a dud and an early reload.

| Seed | Time | Event | What to check |
| --- | --- | --- | --- |
| 42836 | 00:11.47 | Petric · Feed jam | G04-A round 1 is blocked. **Follow clearance** ends at 00:15.00 with the same round in the chamber. |
| 42836 | 00:12.07 | Cole · Feed jam | G03-A round 9 is blocked while Petric is still clearing his weapon. |
| 42827 | 00:37.25 | Costa · Early reload | Costa stows R01-A with four rounds left. At 00:39.85 R01-B holds 30 and round 26 from R01-A remains chambered. |
| 42827 | 00:40.60 | Novak · Misfire | Round 16 is discarded. Clearance chambers round 17 at 00:42.42. |
| 42827 | 00:44.95 | Costa · Shot #26 | The round from R01-A fires with R01-B inserted. |

Campaign magazines use their BR serial. Playground and legacy magazine IDs keep their original team, roster position and letter. **G03-A** is Gold 03’s first magazine. The number on a cartridge is its original feed order. Playground soldiers start with five magazines’ worth of ammunition. Campaign soldiers start with the magazines and rounds issued at base. The first cartridge comes out of the first magazine during setup. The roster shows rounds in the weapon, including the chamber or blocked feed, followed by spare rounds. After an early reload the weapon can hold a full magazine plus one chambered round.

Select a stage in **Weapon history** to inspect removal, insertion or completion. A soldier cannot fire during a reload or stoppage. First aid, a stun or panic can pause an action. Following it advances the whole battle, so overlapping events may appear in the **Both teams** menu. A soldier who falls or a battle that ends can leave a reload unfinished.

Choose a shot in **Weapon history** to see its flight. The flight log records the source cartridge, inserted magazine, load, heat and recoil immediately before firing. **Weapon at launch** pauses the battle at the end of the firing step. It identifies the shot just fired and shows the chamber after the weapon cycled.

### Trace a shot

Open **Playground → Start battle → Inspector → Shots**. Choose **Next shot** from the menu beside Next decision, then press the button. **Track to end** follows an airborne round until it stops, leaves the map or the battle ends. You can also **Resolve** the battle, select a soldier and choose a round. Campaign reports offer the same controls under **Replay**.

- **Map shot** pauses at the last observed step of the round’s flight and frames the whole recorded path. The white crosshair marks the target point at launch. The gold line follows the round. The numbered markers match the flight log.
- **Drag the slider** or select a log entry to move the cursor on both the map and the height profile. Read the elapsed milliseconds, distance traveled and energy remaining. Only the cursor moves. Soldiers, cover and equipment stay at the paused battle time. The cursor interpolates between recorded positions and applies each energy loss at contact.
- **Launch** and **End** jump to the corresponding battle steps. With the map closed, selecting a log entry also jumps to its battle step. **Latest** returns to the furthest step you’ve watched, restoring access to later shots.

### Inspect an impact

Select a soldier in **Inspector → Review → Shots**. **Hits received** lists rounds that have reached that soldier so far, including armor stops. Choose an entry to pause and select the shooter and round. Scroll to **At impact** to see the soldier’s pose and armor when the round arrived. Select the name next to the timestamp to return to that soldier.

- **Along flight** looks in the round’s direction on its final approach. **Side view** shows the round entering from the left. The ring marks first contact. With **Show anatomy** off, gold highlights the region struck and teal marks plate coverage. The images use the same collision volumes as the simulation and omit equipment that does not stop rounds.
- The plate diagram shows the percentage remaining in each zone immediately after the strike. Read both plates from the wearer’s left to right. **Plate integrity** in the equipment panel shows both plates at the current battle time.
- When a plate and body share a timestamp, open **Map shot** and select the numbered contacts separately. The slider alone shows the energy after all contacts at that time.

Use the starting Karsk Valley teams with **Resolve** to check these examples.

| Seed | Inspect | Hits received | What to look for |
| --- | --- | --- | --- |
| 42825 | Marek Voss | Novak #19 at 00:52.00 | The upper center zone stops the round and retains 38% integrity. There is no internal track. |
| 42827 | Marek Voss | Nasser #4 at 00:18.17 | The middle right zone breaks. The round reaches the chest with about 6.5% of launch energy and stops in soft tissue. |

For a first-aid example, choose **Belov Mill** and set both teams to **Pairs only** with seed **42836**. Incoming fire interrupts Voss while treating Hayes at **00:27.80**. Voss returns and stabilizes Hayes at **00:37.22**.

The profile plots height above the map datum against distance traveled. Its vertical scale changes per shot. A miss reports the horizontal offset from the intended target’s centerline, the round’s height over local ground and any movement by the target since launch. The log records the shooter’s stance, balance, fatigue, aim offset and residual recoil at launch. Each impact gives the speed on arrival. A plate and the body behind it can share a timestamp. Select a contact in the flight log with the map open to inspect the energy left after that layer.

### What determines the outcome

- **Flight and cover.** Each round leaves the animated barrel with its own velocity. Gravity changes its pitch and drag reduces its speed. Each step checks the swept segment for the first intersection, then spends any remaining time after a penetration or reflection. The solver measures the thickness of each layer along the shot line. A glancing hit on a crate can clip a plank without reaching the packing. Tree trunks have bark, mill walls have brick and infill, and houses have plaster over timber. The solver evaluates the full path once at entry, even across a step boundary. A strike within 16 cm of a previous chip on the same section can reduce entry resistance by up to 22%, fading with distance in three dimensions. Deeper layers still have their usual section resistance. When a layer stops the round, the inspector estimates the distance reached from the fraction of its resistance overcome. A layer that leaves less than 10% of launch energy absorbs the remainder. Wear lowers resistance and reduces the range of angles that can produce a deflection. Incidence is measured from the surface normal, so 0° is square on and 90° is grazing. Shallow strikes can reflect off stone and masonry. A sight line that crosses the top of low cover is blocked in both directions.
- **Pitched roofs.** Each half of a strip has 4 cm of tile over 8 cm of timber measured vertically. The solver clips the shot against the pitched surfaces and the ends of the strip, then orders the layers from the entry side. A shallow strike can deflect along the slope. The cutaway hides the roof for visibility. An intact strip still intercepts projectiles until the tick it falls. The hole varies in width along its length. Energy and angle affect its size and shape. Tile cracks spread from the struck part of the panel. A later round pays 55% of the normal resistance only where it crosses a crack in the tile. The timber underneath retains its full resistance. A deflection leaves the panel intact. Later shots skip the empty intervals, including overlapping holes. Each hole follows the panel as the supports bend.
- **Destructible cover.** A crate breaks as a single unit. Stone barricades, mill walls and the four walls of each house have independent sections about two meters wide. On the first wall hit the house switches to a cutaway view. The room between opposing walls costs no material energy. A strike weakens its section according to the energy deposited there. Intact sections form one continuous collision volume. When a section fails, the entire height of that section falls. The surviving ends keep their original elevation and damage. Later rounds in the same step can cross the gap. Soldiers reconsider lost shelter and navigation updates at the end of the step. Crate and low barricade rubble is decorative.
- **Loss of support.** A continuous header distributes the extra weight above a gap across surviving sections. Houses transfer weight around all four corners and between opposing walls through the remaining roof strips. A free-standing mill wall distributes loads along its own length. An Euler–Bernoulli beam connects adjacent section centers. Each joint shares displacement and rotation within a wall. The model combines bending stiffness with the surviving supports, corner ties and roof span to determine reactions. Sag lowers the corresponding edges of the pitched roof. Overloaded sections can buckle after a delay. Loss of roof weight can cancel a pending failure. A house roof spans the north and south walls in strips. Each strip releases once, 15 steps after the first end support falls. When bending moment exceeds a joint’s yield limit, the joint retains a permanent change of angle. The solver recalculates support reactions and sag with those new angles, including after a roof drop unloads the wall. The solver compares shear and bending against local strength along each span. A prior strike near the top of the wall weakens the header near that point. The most overloaded point breaks first. After each break the solver redistributes the weight, including through surviving roof ties. A length that loses its last support becomes a falling body bounded by the cuts.
- **Falling debris.** Fragments tumble under gravity, meet standing cover, bounce and settle. Each piece is a chipped prism with a three-axis orientation. The solver checks the normals of both solids and the axes formed by crossing their edges. Off-center impulses can change pitch, roll and spin. Contacts exchange momentum according to mass and relative speed. Friction damps sliding. Pieces may settle on a pile, then move again if struck or if their support moves. A fragment can strike a moving body, disrupting aim and balance and interrupting first aid. Each falling section can stagger a given soldier once. These impacts do not count as gunshot wounds. Settled debris on the ground reduces the desired walking speed by 28% while crossing it. Bullets intersect the moving prism, including the chipped corners. Tile, brick and timber have distinct resistance. The change in projectile momentum moves the fragment. An off-center strike also makes it spin. A resting pile can wake up again. A sufficiently energetic hit can split a piece. The material and area of the new cut set the energy threshold. The impact point and shape determine the cutting plane. Each piece keeps its part of the original polygon, including earlier cut edges. Both pieces inherit motion and separate while conserving total volume, mass and linear momentum. Further hits can split them again.
- **Timing and near misses.** Within each 25 ms step, the earliest contact takes effect first. A round can break a barricade or weaken a plate before a later round reaches it. Exact ties follow launch order. A close pass triggers stress once per soldier per round, when the round passes the soldier with a clear line between them. Cover can shield the soldier. Height above the soldier’s stance counts toward clearance.
- **Body and vest.** The head can turn independently. The skull, jaw, chest, abdomen and pelvis use contoured cross-sections in the current pose. Tapered capsules follow the neck and limbs. The head, chest and abdomen each have a separate path through their connected volumes. Overlapping joints in one limb are merged. Earlier contacts take priority where regions overlap. Front and back plates follow the chest separately, leaving the sides and lower abdomen exposed.
- **Internal contacts.** The articulated skeleton includes the skull, jaw, spine, sternum, twelve pairs of ribs, shoulder girdle, pelvis, arm and leg bones, joints and individual finger and toe segments. The model includes the brain, heart, lungs, trachea, liver, stomach, spleen, kidneys, pancreas, bowel and bladder. Organ volumes follow their local anatomical frame. A path shorter than 4.5 cm that misses bones and organs is a graze.
- **Temporary deformation.** Energy absorbed along the track and blunt work transferred by a plate compress the struck region. It expands across the shot axis to preserve volume. The peak is limited to 22% of the local reference thickness. The strain follows the pose and decays over time. New shots use the recovering volume. The original contact retains the pose and shape it encountered.
- **Permanent channels.** Each penetrating track leaves an irregular channel attached to the struck region. Its length follows the stopping depth. The shape widens and narrows according to energy deposited along the track. A second shot can cross or follow the channel. Only intact material costs energy. A complete pass through empty space causes no new injury or hit credit. A vest in the path can still absorb energy. The flight queue rechecks later rounds when the first shot changes the target or roof in the same step.
- **Fluid movement.** The solver divides each channel at changes in width and at tissue boundaries. Each cell stores a share of the lost blood based on local injury. Its capacity follows the volume between neighboring cross sections. Pressure, gravity and the width of the shared opening govern exchange. Movement speeds the exchange and loosens clots. Dressings stop external drainage. Clotted blood stays in place and reduces flow. When enough has accumulated at the source, the bleeding rate drops. The inspector shows local fill relative to capacity. Coral marks clotted blood and teal marks mobile blood.
- **Continued flight.** The model spends energy once per region at entry. Trauma and bleeding depend on the energy deposited there. Remaining energy sets the speed for the next flight segment. A later region, exit plate, person, wall or terrain can stop the round. The current pose is held fixed while this round crosses a soldier. The next contact only appears in the log once the round reaches it.
- **Plate damage.** Each plate begins a battle with nine intact zones. The angle of the incoming round changes the effective thickness, with a cap at grazing angles. Resistance depends on the struck zone’s integrity. A stop can cause blunt trauma. A penetration breaks the zone and passes residual energy to the body. Zones sharing an edge absorb some damage. A broken zone offers no further resistance. The opposite plate takes no damage.
- **Handling and ammunition.** Recoil carries into the next shot and settles over time. Posture, injuries and balance affect control. A swap takes the fullest spare, keeps a partial magazine separate and drops an empty one. Reloading moves the support hand and its collision volume with the action timer. Nearby teammates with the same weapon can pass a whole magazine. Heat, fatigue and fieldcraft affect the chance of a malfunction. A misfire discards a dud. A feed jam takes longer to clear and retains the round.
- **Movement.** Acceleration limits starting, turning and stopping. Abrupt changes, impacts and firing disturb balance. The weapon, magazines, ammunition, dressing and vest contribute to carried weight. Distance, climbing, stance and changes of speed affect fatigue. Rest restores balance and reduces fatigue.

### Model limits

The dimensions, material strengths, injury effects and movement values are gameplay approximations. The contoured volumes use a finite set of cross-sections. The model groups some small bones and omits finer anatomy. Tissue resistance is applied at entry along a straight path through the region. Compression is uniform within each affected collision volume. Tears use nine-sided cross sections at 13 positions along each region. Fluid moves along each channel in one dimension. Clot formation uses game rates. The model omits individual blood vessels, exchange between separate wounds and long-term healing. New rounds exclude downed soldiers. Poses update once per step and figures are enlarged for readability.

In the v0.6.12 simulation each house has one room. Header bending uses small deflections and relative game loads. Yield is concentrated at section joints. The solver searches for a break within each span and severs that connection once. A detached length falls as a rigid prism. The model omits progressive cracking inside an attached section. Roof bores use four cross sections. Cracks weaken finite bands in tile without creating loose splinters. The roof collision surface uses one sag value per strip end, capped at 25 cm. A bullet tests each loose fragment with its opening orientation and linear velocity for that 25 ms step. Fragment rotation and pile contacts update in substeps. The model uses approximate inertia and a common projectile mass for impulse transfer. Each projectile cut runs through the full thickness of the piece. A fragment can split once per projectile step, with no generation limit. Each child must have at least 0.12 kg of mass, 30 cm² of face area and 4.5 cm of width and depth. The cut must be at least 4.5 cm long. Smaller chips and dust stay with the parent. Earlier walkthroughs and benchmarks below describe their original builds.

## Changes of command in 0.5.2

Select a **Deputy** in campaign deployment or for either Adaptive squad in the playground. **Automatic** is the default. In the playground, the appointment stays with the roster entry when another soldier becomes leader. Promoting the deputy clears the appointment.

- **Succession.** A ready deputy takes priority and needs 40% less time to reorganize. This is a game setting. The first order can take longer if the soldier is shaken or recovering from an impact. Downed soldiers and reserves cannot take command. The automatic choice favors ready candidates, then ranks leadership plus experience minus pressure. Roster order settles ties. When everyone is shaken or recovering, the highest scorer takes over and must recover before issuing orders.
- **Next command** follows the selected team through a succession even if the selected soldier falls. It opens **Team** on the successor and stops again at the first order and each teammate’s first clear instruction from that leader. The observer panel separates receipt from acknowledgment. It tracks the soldiers in the field at succession. Expand **Why** for the original scores and select a timestamp to rewind. In **Results**, select a change of command to review the latest recorded milestone for that handover.
- **Next rally** follows the selected soldier giving or receiving local guidance. A scattered soldier can keep pace with a calm veteran taking initiative within nine meters. Trust, experience and distance affect whom they follow. They need time to react and a clear view. Losing contact or coming under enough pressure to be pinned can interrupt guidance. Each soldier keeps their own objective, orders and contacts.

### Historical replays for v0.5.2

Use Belov Mill with the starting four-on-four teams, Adaptive squad and Reports + cover. Set **Gold deputy** to **Evan Hayes**.

1. With seed **42822**, select **Next command**. Voss falls at **00:43.55**. Hayes issues his first order at **00:45.65**. Cole understands an order at **00:49.42**. Compare with Automatic below. A quicker handover can still leave a soldier waiting longer.
2. With seed **42826**, set **Noah Cole** to **Veteran** and keep Hayes as deputy. Start the match and select **Andrej Petric**. Choose **Next rally**. At **00:35.62**, he starts keeping pace with Cole while Hayes reorganizes. Review both sides in the formation log.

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
2. At **00:09.35**, Voss asks Petric for cover. Expand **Why Petric?** in **Team**. Hayes is his assigned partner, but he is moving. Petric reported the same area and has already stopped. His score of 7.4 beats Cole’s 5.4 and Hayes’s 5.2.
3. Petric agrees at **00:09.80**. Voss starts moving at **00:10.60** and reaches his stop at **00:11.92**. The gold diamond marks the planned stop. The solid line traces actual movement. The meter shows how much of the move Petric could watch. The clock rounds down from 25 ms simulation steps.
4. Select **See return offer**. At **00:12.90**, Voss offers to cover Petric. He loses sight before Petric can move. Use **Watch** to follow his withdrawal. To see Voss cover first aid later, choose **Voss guarded Petric · First aid** in Results.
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
- **Review → Analysis** keeps up to ten responses per soldier. An attempt ends at the first shot, a switch, a lost sighting, incapacitation or the end of battle. Times reflect the main delay on each 25 ms simulation step, with recognition shown separately when a sighting took several scans. Cover comparisons show up to three distinct routes from the last evaluation. Selecting a route pauses the battle and marks it in gold. The best route can still lose to another action.
- **Review → History** records the last 180 changes and samples confidence and stress every quarter-second while active. Select a chart point or a timestamp to pause there. Use the arrow keys and Enter to review the chart from the keyboard. The menu beside **Next decision** can also stop at a sighting, report, shot, cover choice, peek, judgment, wound or aid attempt. A report includes a sound or a radio observation. **Next radio** finds a transmission or receipt, **Next request** finds a request sent or received, **Next support** finds an offer and **Next bound** finds a move accepted by this soldier. **Next assist** finds an acknowledged guard during a reload or treatment. **Next handoff** finds a return offer sent by this soldier. Skipping stops when the soldier goes down or the battle ends, except that Next command follows the team. **Latest** returns to the furthest step watched. Rewinding recreates the simulation from the seed and inputs.
- After the match, open a soldier in **Results** to revisit recent decisions at the corresponding step. Battle log replays still begin three seconds before an event at half speed.

## What changed in 0.4.4

- **Partners and roles.** Select a name in the playground to pair two soldiers or leave someone unpaired. By default, adjacent roster entries form pairs. Changing a pair reconnects the former partners when possible. Roles are preferences. Movers tend to ask for cover, guards offer it more often and either may change jobs. Existing setups default to Flexible. The campaign uses the same decisions and default pairing.
- **Choosing a teammate.** Recent reports, distance, observed activity, assigned role and past responses affect the choice. A recent missed exchange encourages trying someone else for a few seconds. Only messages received by the soldier affect that history. Under the original simulation these memories last one battle. From v0.9.1, personal trust and the written record carry forward. The inspector preserves candidate scores from dispatch.
- **Independent assessment.** A request includes a location estimate. If free, a soldier can briefly search the sector. They require their own visual confirmation to provide cover. Nearby danger, poor firing clearance, injuries, a reload or a higher priority task can prevent agreement. When requests arrive together, first aid takes priority over a reload, followed by movement. Two soldiers asking each other to move use preferred roles, then call timing and roster order to break a tie.
- **Moving together.** A soldier advancing under cover compares up to five short routes. The choice accounts for obstacles, other known threats, the guard’s firing lane, fatigue and temperament. Incoming fire can leave a short-lived memory of an exposed direction. A soldier who reaches the stop can settle, signal readiness and offer cover back when able to shoot. A guard can hold a sector briefly through a lost sighting. Starting a burst still requires a confirmed target.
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

Your contractors wear mixed surplus fatigues, soft caps, bush hats and knit watch caps. Each portrait has a consistent outfit across contracts and replays. The squad leader carries a radio with a whip antenna. Equipping armor adds a flak vest. Campaign opponents also wear mixed local gear. Playground and legacy recordings retain the American woodland and Soviet khaki uniforms. Clothing and headgear are cosmetic.

Select a soldier in the playground setup to rotate the same model used in battle. Click **Inspect equipment** for a close view.

The camera fits terrain, soldiers, smoke and flashes into a shared grid of up to 352 × 288 pixels. Names, orders and map annotations use a separate full-resolution layer. Map views enlarge silhouettes for readability. Close views use metre-scale figures with textured clothing, equipment and moving weapon parts. WebGL and software rendering share the same camera resolution and poses. Software rendering uses simpler lighting. The standalone HTML embeds all textures.

- Individual perception combines attention, repeated glimpses, sounds, radio reports and visual confirmation. Soldiers weigh injuries, fatigue, equipment, personality, experience, cover and supporting fire. They check firing lanes for teammates, can change position and may reload during a lull.
- A hit can interrupt a burst, break a grip, buckle a leg or knock the wind out of someone wearing armor. Pain, stress and accumulated wounds affect how people move, recover and handle a weapon. Wounds can bleed faster during movement.
- Each soldier starts with one dressing, or three for a designated medic from v0.7.1 onward. When the danger subsides, soldiers may tend to themselves or move to a nearby casualty. Threats can interrupt treatment. Completing it stops current bleeding and consumes the dressing. Incapacitated soldiers remain out of action. Serious untreated injuries can add a day of campaign recovery. Helping a teammate contributes to the helper's rating.
- In the playground, click a name to inspect equipment. Drag or use the arrow keys to turn the model. Use the magnifier to see the upper body. After a match, individual reports show injury sites, treatment and replays.

## Battlefield playground

Select **Playground** in the terminal footer or open `#playground`. The initial scenario is a four-on-four capture match at Belov Mill, seed 42822. The playground saves its settings separately and never settles a campaign contract.

1. Choose one of four maps and an objective. Use **Edit cover** to place up to 16 crates and barricades on the map. Click a marked object to remove it. Switching terrain removes the extra cover.
2. Set each team to 1–12 operators. Choose training, approach, doctrine and radio settings for each side. The first operator leads. Select a soldier and choose **Rename** to give them a name for this Playground setup. You can also change identity, individual training, temperament, partner, role or command. The shield toggles a vest. If both teams use Hold, they may spend the whole match out of sight.
3. Start the simulation. The playground is spectator-only. Enable **Director** to track the action or select a figure or name from either team. The ring marks the last position known to the selected soldier. Reset the camera for an overview. The speaker enables stereo sound. The droplet toggles graphic blood and limb loss, on by default. It has no effect on the simulation.
4. In **Results**, select a log entry for a half-speed replay starting up to three seconds earlier. Use **Rematch** to reproduce the original fight, **New seed** to vary it, or **Edit setup** to test a change.

## First deployment

On **Contracts**, select **Dustfall**. Open **Background & pay** for the dispatch and projected rates. Choose a field leader, route, initial doctrine and reserves. Deploy both founders for a two-on-two skirmish. You can buy equipment and sign more operators before deploying.

- Gold marks your company. Red marks the patrol. The camera can see everyone, while soldiers need line of sight to engage.
- Secure a junction by controlling zone A alone for 12 continuous seconds or neutralizing the patrol. The patrol can also capture the zone. On depot defense, keep the patrol from capturing it for one minute.
- Change doctrine, commit reserves or call for withdrawal over the radio. The field leader's skill and stress influence the delay. You cannot move individual soldiers.
- Use the playback controls or Space to pause. Use the mouse wheel or **+ / −** to zoom, drag to pan, or select a name in the field team to follow that operator. Press **0** to reset the camera. Keys **1–5** select the five playback speeds in order. Resolve finishes the same simulation immediately.
- View the report to settle the contract. Survivors keep their equipment and develop the skill selected in Training. Most injuries require days off. Surviving a limb loss leads to medical retirement. Deaths are permanent.
- Each deployment or rest advances the calendar and charges the company for payroll and active training. Check available recruits every four days. Earn 120 reputation points to reach five stars. A client with at least 50% influence can then offer you the operation that decides the war. After victory, keep the company in free play.

The campaign and last 30 reports are stored in this browser's local storage. A battle checkpoint stores the original team, scenario, seed, elapsed ticks and orders. New campaign checkpoints and reports also store the physics version. Unversioned campaign records use v0.6.5 rules and display **Legacy rules**. Versioned v0.6.6 through v0.29.0 records retain their original simulation rules. Records from builds before v0.6.5 can still play out differently. New campaign and Playground battles use v0.40.0. Loading an older company writes a stable identity for each soldier from his service number. The journal starts with new events. Older reports keep their original decisions. The sleep log starts with the first night under Barracks rules. Older companies keep their service histories. Outlook starts recording strain and memories with deployments from v0.9.5 onward. Field school records start with new classes and deployments. Older companies keep their existing trust, bonds, memories and relationships. Off-duty conversations and recognition progress start with new events. When loading a v0.9.1 company, the game reconstructs memories from recorded exchanges. Habits and after-action talks start with new deployments. The older Playground presets remain available under Simulation. Loading a v0.9.0 company creates stable initial personality scores. New interactions are recorded from that point forward. Older companies retain their totals and recover details from surviving reports, including Lifeline. A file identifies any gaps in its history. Moving between a hosted preview and a downloaded copy starts a separate save. Browser storage for local files varies.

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
| `npm run battlefield` | Compare the same squads across all 36 v0.8 map, lighting and weather settings |
| `npm run fronts` | Compare 20 weather changes across four maps and five wind settings |
| `npm run flares` | Compare one unlit run with three flare placements on each map at night |
| `npm run study` | Compare 24 repeatable four-on-four playground battles across the four maps |
| `npm run balance` | Run 224 seeded battles for a balance comparison |
| `npm run build` | Type-check and compile the web app into dist |
| `npm run preview` | Serve the latest build locally |
| `npm run standalone` | Build and inline all assets into dist/Drevnik86.html |

## Simulation checks

The older physics, formation, command, study and balance scripts use the v0.7.3 rules. Historical tables below are labelled by build.

### Shot accounting in v0.6.12

`npm run physics` cycles through all four maps with seeds 42817–42840. The audit checks that every issued magazine ends up in a weapon, in a pouch or discarded empty. Every cartridge that left a magazine must be accounted for exactly once as fired, discarded as a dud, chambered or blocked in a feed. The audit verifies flight times, distance, energy, struck body regions and plate zones. It checks that layer thicknesses add up to the full material path and energy losses add up to the total recorded for the contact. It matches every opening to a shot and checks the history and remaining solid sections of damaged cover. Internal tracks must have continuous layers and account for all energy after armor. Each wall snapshot must balance the weight still connected to supports. Broken spans must transmit zero force. The audit also checks that tissue responses stay within the compression limit, beam results are finite and fragment orientations retain unit length. It checks puncture depths, projectile impulses against the recorded fragments, permanent rotations and zero energy loss inside prior channels. For each wound, retained and drained fluid must add up to the recorded loss. Clotted volume cannot exceed retained volume in any cell. Each recorded split must clear its material threshold and distribute mass in proportion to the two cut areas.

| Outcome across 24 matches | v0.6.0 | v0.6.1 | v0.6.2 | v0.6.3 | v0.6.4 | v0.6.5 | v0.6.6 | v0.6.7 | v0.6.8 | v0.6.9 | v0.6.10 | v0.6.11 | v0.6.12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Left the map | 1,107 | 1,171 | 1,156 | 1,147 | 1,150 | 1,204 | 1,222 | 1,075 | 1,291 | 1,287 | 1,301 | 1,301 | 1,325 |
| Stopped on terrain, cover or armor | 678 | 769 | 760 | 718 | 717 | 715 | 705 | 669 | 799 | 801 | 803 | 803 | 785 |
| Stopped in a body region | 192 | 208 | 207 | 192 | 193 | 193 | 180 | 179 | 66 | 65 | 64 | 64 | 67 |
| Airborne when the battle ended | 3 | 6 | 6 | 2 | 1 | 0 | 1 | 4 | 11 | 12 | 13 | 13 | 11 |
| **Total rounds** | **1,980** | **2,154** | **2,129** | **2,059** | **2,061** | **2,112** | **2,108** | **1,927** | **2,167** | **2,165** | **2,181** | **2,181** | **2,188** |

In v0.6.12, 62 rounds reached multiple body regions. Three reached a second soldier. The table counts the final outcome of each round. The 306 body and armor contacts included 233 passages through a region, 67 stops in tissue and six stops at entry armor. Twenty paths were grazes, 114 contacted bone and 59 reached organs. A single path can contact both bone and organs. The audit verified 3,956 fluid cells across 300 channels. At the end of the matches, 253 channels held some clotted blood. No shot in these matches crossed a prior channel. The repeated-path and same-step cases are covered in the automated tests.

The 24 matches began with 960 magazines. Soldiers began 13 reloads and fired five retained rounds. Seven misfires and eleven feed jams produced no projectiles. There were 551 contacts with destructible cover, including 24 at previous chips. The audit recorded 154 penetrations, 31 deflections and 2,317 close passes. One shot punctured a roof and left four cracks. Eight projectile contacts involved loose fragments. Three of those impacts split a piece.

Shots broke 32 stone sections, 16 mill sections, one house section and 36 crates. Another wall section buckled and one roof strip fell. The 19 falls released 315 fragments, growing to 318 after secondary splits. All 19 involved collisions between pieces and had at least one yielded joint. None reached the span fracture threshold. The separate wall trial demonstrates fracture, and automated tests cover a falling header and four successive generations of cuts. Debris struck soldiers twice.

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

In the earlier campaign, all 224 checks finished before the limit. Difficulty still needs tuning. The eight-person team using Advance won all 32 runs in its scenario. These samples describe play in selected setups. The timing and cooperation models are gameplay approximations.

## Implementation

- `src/logistics.ts` tracks stock, assignment, capacity, ammunition and repairs. `src/market.ts` generates daily dealer offers. `src/returns.ts` reconciles field equipment on settlement. `src/armory.tsx` combines these with the existing soldier inspection model.

- `src/nights.ts` tracks sleep, the morning watch and relationship changes at base. `src/alertness.ts` applies response delays to new sightings. `src/barracks.tsx` connects the duty roster and morning log to replay evidence.
- `src/personalVoices.ts` holds the soldiers’ accounts of home and the war. `src/reflections.ts` selects incident accounts and peer replies.
- `src/outlook.ts` handles reminders in combat. `src/aftercare.ts` turns each soldier’s experiences into memories, changes in personality and recovery between operations. `src/outlookFile.tsx` links those records to replays and support choices.
- `src/school.ts` handles teaching eligibility, daily forecasts, field experience, setbacks and instructor records. `src/drills.ts` evaluates prepared drills and local coaching during combat. `src/fieldSchool.tsx` connects the training plan and both service files to recorded decisions.
- `src/fieldNet.ts` holds the squad radio script and samples friendly tracks for the debrief. `src/fieldRadio.tsx` shows incoming traffic and `src/fieldPlot.tsx` links calls to the replay. Use `node --import tsx scripts/receiver.ts --field` to regenerate only the field recordings.
- `src/broadcast.ts` selects calls and morning headlines from campaign state. `src/fieldReceiver.tsx` and `src/fieldAudio.ts` handle the receiver and metering. The optional command `node --import tsx scripts/receiver.ts` regenerates `src/airwaves` with FFmpeg and CMU Flite. The normal build uses the checked-in MP3 files.
- `src/world.ts` advances regional conditions, handles intelligence and generates campaign contracts. `src/campaignMap.tsx` displays the front. `src/operations.ts` resolves the new objectives.
- `src/model.ts` defines weapons, operator attributes, contracts and the seeded random generator.
- `src/campaign.ts` owns personnel, transactions, date advancement and contract settlement.
- `src/social.ts` tracks individual tendencies, trust, reports and nearby interactions. `src/identity.ts` generates manner, values and tastes, scores how two people fit together, and colours daily needs. `src/growth.ts` connects those events to friendships, coaching and learning. `src/conversations.ts` handles meetings and checks promises against actual assignments.
- `src/yard.ts` runs the evening: one table of rules, each with how much a man wants to do a thing and what follows if he does. `src/nature.ts` makes the man, `src/feelings.ts` decides how he takes it and what he remembers, and `src/annals.ts` keeps the record and its causes. `src/homefront.ts` brings the post, `src/works.ts` describes what they make, `src/fieldYard.ts` reads a finished battle, and `src/matters.ts` handles the few things that need a ruling. `tests/yard.test.ts` covers all of it.
- `src/companyLife.ts` selects off-duty conversations, handles appointments and records how an agreement played out. `src/links.ts` holds the small amount of relationship history needed during combat. `src/offDuty.tsx` presents both perspectives and links them to field reports.
- `src/impressions.ts` defines personal memories and field habits. `src/debrief.ts` turns recorded incidents into memories, tracks practice and applies feedback. `src/afterAction.tsx` connects conversations to the service file.
- `src/career.ts` maintains service files. `src/dossier.tsx` displays them and `src/serviceBook.ts` writes the chapters and printable records.
- `src/arena.ts` defines map layouts, elevation, line of sight and routes on both floors. `src/buildings.ts` constructs the rooms and handles doors, stairs and window assignments.
- `src/acoustics.ts` computes how far sound carries. The simulation and the Hearing map use the same sound paths and listener thresholds.
- `src/floors.ts` selects the visible floor of each building for map rendering and mouse selection.
- `src/flare.ts` calculates drift, light and shadow. `src/flareView.ts` projects the light onto the selected floor. `src/flareControl.tsx` handles aiming.
- `src/environment.ts` computes weather, light, vegetation, smoke transport and visibility. `src/atmosphere.ts` draws the corresponding layers. `src/sector.ts` saves and restores structural damage, open doors and settled fragments.
- `src/triage.ts` ranks casualties and `src/evacuation.ts` manages pickup and extraction. `src/lifeline.ts` defines the convoy rescue and ambulance positions.
- `src/warfare.ts` manages control, reserves, withdrawal and custody. `src/director.ts` selects and frames the action. `src/fieldReview.tsx` displays the comparison and replay links.
- `src/sim.ts` advances the battle at 40 fixed steps per second. `src/tactics.ts` handles suppression, stance and reactions to incoming fire. `src/posture.ts` checks peeks and firing clearance.
- `src/command.ts` selects successors and records handovers. `src/handover.tsx` displays the observer timeline.
- `src/squad.ts` handles veteran guidance, delayed formation orders, acknowledgments, cohesion, initiative and casualty reports. `src/formation.ts` checks assigned stops and nearby alternatives.
- `src/team.ts` manages radio messages, requests, replies, handoffs and withdrawals. `src/cooperation.ts` evaluates partners, short routes and the memory of exposed ground. `src/spacing.ts` checks teammate clearance. `src/radio.tsx` displays the exchange timeline and replay controls.
- `src/perception.ts` maintains personal observations, delayed messages, sensory limits and contact priorities. `src/evidence.ts` combines reports, records historical estimates and models hearing loss after loud shots. `src/judgment.ts` evaluates actions and records changes of intent.
- `src/memory.ts` maintains anonymous areas and estimates movement. `src/cover.ts` compares nearby routes. `src/psychology.ts` handles response timing and judgment errors.
- `src/inspector.tsx` displays decisions and history. `src/observations.tsx` shows comparisons and evidence. `src/review.ts` detects the selected replay event. `src/analysis.tsx` displays timing, cover comparisons and judgment replays. `src/field.ts` renders the perception layer. `src/scenario.ts` converts playground settings into repeatable matches.
- `src/feed.ts` tracks individual magazines, chambered cartridges, jam clearance and reloads. `src/weaponReview.tsx` displays the feed diagram and event history.
- `src/handling.ts` manages recoil, heat, load and stoppages. `src/motion.ts` applies acceleration, weight and exertion.
- `src/material.ts` computes layer thickness, resistance and energy loss. `src/roof.ts` clips flight segments against pitched strips. `src/ballistics.ts` resolves surface intersections and records contact data for `src/shots.tsx`. `src/channels.ts` intersects the ray with prior openings in the material frame. `src/fluid.ts` allocates blood loss and `src/flowPath.ts` models transport and clotting. `src/rupture.ts` locates breaks and measures detached lengths. `src/debrisFlight.ts` handles shots against fragments. `src/sectionCut.ts` clips the footprint and `src/fragmentation.ts` assigns mass and motion to both pieces. `src/fractureReview.tsx` draws profiles and runs the separate wall trial. `src/materialReview.tsx` links contacts to the map and source collapse.
- `src/destruction.ts` tracks damage by section and splits breached walls into surviving pieces. `src/coverImpact.tsx` shows the structure before and after a contact.
- `src/collapse.ts` schedules support failures. `src/structure.ts` distributes loads using the beam elements in `src/bending.ts` and `src/debris.ts` resolves fragment contacts using the shapes in `src/prism.ts` and `src/tumble.ts`. `src/collapseReview.tsx` shows the cause, elapsed time, debris counts and strikes.
- `src/body.ts` shares an articulated pose between collision volumes and animated models. `src/contours.ts` defines section profiles and `src/passages.ts` orders subsequent contacts. `src/anatomy.ts` builds internal volumes and traces their energy losses. `src/physics.ts` handles gravity, penetration, ricochet, damage to cover, injuries and bleeding. `src/care.ts` manages treatment decisions, interruptions and stabilization. `src/deformation.ts` applies transient strain. `src/responsePlots.tsx` draws tissue recovery and header bending.
- `src/figures.ts` and `src/tailoring.ts` use instanced Three.js meshes with an orthographic camera. `src/inspection.tsx` uses the same animated figures for the soldier editor. `src/view.tsx` composites it over painted Canvas terrain and adds shadows, tracers and impact effects. `src/useFigures.ts` switches to the CPU renderer in `src/software.ts` if WebGL 2 is unavailable or the context is lost. `src/sound.ts` mixes wind, shots and impacts with Web Audio from the recorded and synthesized clips in `src/sfx` (sources in `src/sfx/CREDITS.md`). Each gun has recorded takes for the shooter's ear and for near, middle and far range, and gunfire and grenade blasts bypass the compressor. `src/casualty.ts` picks the cries: short ones for light wounds, long screams for severe ones, and moans from conscious men on the ground. The dead and unconscious make no sound, and injury impacts follow the blood and limb-loss setting. It only reads the battle, so combat and AI hearing are unchanged.
- `src/paired.tsx` draws the second monitor from the main animation callback. `src/signals.ts` records formation dispatch and delivery cues in memory for animation, playback and audio.
- `src/tapes.ts` and `src/fieldTapes.tsx` rebuild personal previews from archived orders. `src/weaponMotion.ts` drives the hand, magazine and bolt from the action timers in `src/feed.ts`.
- `src/playground.tsx`, `src/main.tsx`, `src/ui.tsx` and `src/live.tsx` provide the React interface, saves, playback and radio commands.

## Scope

Campaign contracts use four maps and a rotating set of objectives, with up to 12 company operators and 14 opponents. Elimination is a playground option. The mill has open doorways. Soldiers can enter houses after a wall section falls. Crates, low barricades and mill walls can also break. Vegetation at the edges is decorative. Figures are enlarged for readability. The 16 roster identities use four shared facial textures with variation in skin tone, equipment and camouflage. Injury, ballistics and behavior are game approximations.

Generated artwork is under `public/art`. Third-party font, icon and runtime notices are in `public/notices.txt` and included in the standalone build.
