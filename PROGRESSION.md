# Campaign progression audit

**A contract is a vote for who governs Drevnik.** The player can take a lucrative job for a rival, work toward an ally's victory, or spend a day preparing the people who will have to win it. The company, its veterans and the terms of the ceasefire give the player a way to judge what that victory cost.

## What was missing

The previous field manual asked the player to stay solvent and reach rank five. Bankruptcy ended a campaign, but reaching the top rank left the same open-ended rotation of work. Influence already affected resistance and trade. Operators already learned, formed bonds and suffered lasting injuries. Much of that information lived in separate screens, making it hard to answer four questions before accepting a job.

| Player question | Change | Where to look |
| --- | --- | --- |
| Who benefits if we win? | Compare political aims, shares of influence and held districts. Preview the minimum reward and see the actual changes after battle. | Overview, Contracts **[3]**, briefing and field report |
| What will these people become? | Read letters from the field, see the next requirement and choose an elite specialty that improves combat skills and teaching. | Operator performance, Personnel → Profile → Development, Field School |
| What will another payday buy? | See progress toward specific equipment, hire more people, expand Quarters or invest in reconnaissance. Each target links to the relevant screen. | Contracts **[3]**, Armory, Recruitment and HQ |
| When is the war over? | Win a final operation for the chosen office. Revisit the settlement, paid work by client, surviving veterans and fallen even after the battle report expires. | Final debrief and Reports **[9]** |

In one opening battle, the two founders secured **Dustfall** for the USA. Its displayed influence rose from 33% to 41%, it gained its first district, and the company earned 10 reputation and reached 92% of the way to the Starfire 4× sight. Both men wrote home. The next job for another client could erode that political lead, but the sight progress would remain.

## How the campaign builds

- **Opening.** Two founders, $8,000 and six bunks. Every paid job shifts influence toward its client. Pay, risk, opposition and kills affect the size of the shift. Briefings assume zero kills and the lowest publicly known patrol count. Partial rescues earn partial credit. Permanent gear access accumulates independently for each client.
- **First veterans.** Field letters arrive after deployments one and three for operators who come home. The six original characters have individual stories. Later hires share stories by original specialty. At three deployments an operator can be promoted to Corporal and can qualify with both specialty skills at 14. Waiting in an uncalled reserve earns no deployment.
- **Expansion.** Rank two opens veteran hiring. Upgrading Quarters takes capacity from six to ten to twelve. Each client has four equipment unlocks. At rank three, $2,400 buys a direction finder. Two starting operators with radios can locate occupied 20 m squares. Combine that with local intelligence or a matching radio watch to pinpoint starting positions. Enemy reserves stay hidden.
- **Elite service.** After six deployments, a medically cleared Corporal or higher can choose one earned qualification permanently. The choice finishes their story, adds one grade to each specialty skill up to the training limit and adds eight points to lessons they teach. An instructor still has to meet the usual teaching requirements.
- **Decision.** Rank five needs 120 reputation. Wins pay 10, 15 or 20 reputation, so a company with an unbroken run can qualify in six to twelve victories. A single client needs at least 50% influence. Resolve or let any two-day commitment lapse first. The finale appears alongside regular offers. The player can still switch employers.

## The final choice

| Client | Operation | What changes if the company succeeds |
| --- | --- | --- |
| USA | **Negative Space** · recover film at Drava Pass | Evidence forces a Soviet withdrawal. The Home Guard takes the passes and signs a defence pact with Washington. |
| Drevnik | **Open Session** · protect the minister in Karsk Valley | Parliament secures a disarmament vote and rejects both foreign garrisons. |
| USSR | **Iron Schedule** · escort fuel to Lesna Depot | The Workers’ Front forms a government and gives Moscow exclusive railway access. |

Each operation uses an existing three-stage objective with its own briefing and ending. Each friendly district removes one opponent from the base force of eleven. Resistance, patrol strength and a local guide still matter. A loss costs up to four reputation and leaves the war undecided. An ordinary win can never choose the government.

A successful final contract records the result before overnight changes. The record includes the displaced population, client work and company service roll. Free play keeps the front moving and the company intact, with the original settlement preserved. Existing saves can qualify immediately. Earlier battles receive no retroactive verdict or invented report history.

## Evidence and next playtest

Run `npm test` for the regression suite. The eight tests in [progression.test.ts](tests/progression.test.ts) use controlled outcomes to exercise campaign rules, including changing sides, retries, old reports, save and resume, mentoring and radio requirements. Browser checks of the standalone build covered 1280 × 720 and 1728 × 972.

Run `node --import tsx scripts/finales.ts` for the combat sample, or append a seed to replay its three battles. Each day-nine test company had twelve operators, two elites, joining equipment, three friendly districts and 70% influence. Squads advanced through the centre with automatic placement and no further orders. The simulator resolved each fight. The setup skips the expense and risk of building the roster.

| Client | Wins in five battles | Company deaths across all five |
| --- | ---: | ---: |
| USA | 4 | 14 |
| Drevnik | 2 | 4 |
| USSR | 4 | 12 |

All three Drevnik defeats came at the opening rendezvous. Test whether players understand whom to protect and how to change the approach before tuning enemy numbers. One successful Soviet convoy cost seven operators. Check whether players see the cost in the service roll and feel the loss in the next deployment.

### From the first hire to the final offer

In a separate simulation from the $8,000 start (seed 1986), the company hired three people before the first job and favoured low-risk USA work. It lost co-founder Marek Voss on day six, installed the direction finder on day eight and had three elite operators by day eleven. After twelve wins and four rest days, USA influence stood at 85%. On day seventeen the company had ten operators, five elites, two friendly districts and $7,127. Only seven operators could deploy immediately. The squad attempted Negative Space without further orders and lost, with two more deaths. Resting before the attempt was a real choice.

The sample is too small to establish relative difficulty. A player test should measure the day of the first elite designation, roster size at the first finale offer, and whether players can explain which client they are helping after a single contract. A fast run could unlock the finale on the same day as the first elite. Watch whether players choose to train a replacement or expand the squad before signing.
