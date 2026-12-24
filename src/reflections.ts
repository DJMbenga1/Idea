import type { Soldier, Temperament } from './model'
import { personality } from './career'
import type { Trace } from './outlook'
import { personalVoice } from './personalVoices'

// Keep the lines about what the speaker knows. A death reported at base, for
// instance, must never turn into a recollection of watching someone fall.
type Lines = Record<Temperament, string>
function voices(
  Methodical: string,
  Assertive: string,
  Watchful: string,
  Cautious: string,
  Protective: string,
): Lines {
  return { Methodical, Assertive, Watchful, Cautious, Protective }
}

const incidents = {
  fire: voices(
    'I can count the spaces between shots in my sleep. I’d give quite a lot to be wrong about the next one.',
    'I was furious with the ground for being so flat. As if the bloody hillside had done it on purpose.',
    'It was the quiet at the sides that got to me. I kept turning my head till my neck hurt.',
    'I was trying to make my whole body fit behind the heel of my boot.',
    'I went through the names in my head. Lost my place every time the shooting picked up.',
  ),
  pinned: voices(
    'I set myself a little job. Get one elbow forward. Took me all that time to do half of it.',
    'I’d have gone anywhere to get off that patch. Couldn’t get my knees to agree.',
    'I know every inch of dirt in front of my nose. Couldn’t tell you what was going on a yard beyond it.',
    'I could feel a stone under my ribs. I let it stay there. Moving an inch seemed a poor bargain.',
    'What if somebody needed a hand while I was down there? That’s the bit I can’t get past.',
  ),
  breach: voices(
    'I want the plate back from stores. I need to see how much of it the round got through.',
    'I paid for that plate in sweat all the way out. What the hell did I carry it for?',
    'I keep lining up the hole in the plate with the hole in my shirt. They don’t quite match.',
    'If it got through that, how thick a wall am I going to need?',
    'Have a look at the others’ plates while you’re at it. Mine looked all right to me.',
  ),
  stopped: voices(
    'I’ve measured the dent with the end of a pencil. I can feel precisely the same shape on my ribs.',
    'I take back everything I said about the weight of that vest.',
    'There was a little puff of dust off my own chest. I could see it hanging there.',
    'I took the vest off and put it straight back on. Took a while to feel safe without it.',
    'I’m going round checking the boys have their plates in properly. They can tell me to shut up if they like.',
  ),
  wound: voices(
    'I know how long it takes for a wound to close now. I’m getting tired of knowing.',
    'I was going to shrug it off this time. Then I tried moving.',
    'I went looking for the hole before I felt a thing. I’m getting quick at that.',
    'I keep finding new reasons to put off taking the dressing off and looking.',
    'Every time I get hit somebody else has to make room for me in their plans. I hate doing that to them.',
  ),
  trauma: voices(
    'There was a moment when I was quite sure it was the other day happening all over again. Had to say today’s date aloud.',
    'I was ready for the noise this time. What I wasn’t ready for was how angry I’d get at hearing it.',
    'It sounded so much like last time I looked for the same bit of cover. Took me a moment to see where I was.',
    'My mouth went dry before the shooting started up properly. Somehow my body got there first.',
    'I wanted to hear everybody speak. Just a word apiece so I could put the right people back in the right places.',
  ),
  firstKill: voices(
    'They asked how many rounds I used. I knew that. Then they asked how I was.',
    'I wanted my first one over with. Well, it’s over with. How come I’m still sitting here?',
    'I keep wondering what he was looking at just before. Whether he saw me too.',
    'I was so relieved it wasn’t me. I wish I could leave that part out.',
    'Somebody’s going to have to go through his pockets and work out where to send things.',
  ),
  killing: voices(
    'There’s a column for it in the book. I’d rather you did the adding up from here on.',
    'I still want to be quicker than the other fellow. I’d like to feel a bit less pleased when I am.',
    'I remember more of the men I’ve shot at than of some of the men I’ve served with.',
    'I keep thinking there must have been another second to make sure. Was there?',
    'How long do you suppose his people go on setting a place for him?',
  ),
  retaliation: voices(
    'I remember making the decision. I could give you the time to the second.',
    'They asked me if I knew it was {name}. That was the whole point.',
    'I can tell you who was there. I can tell you which ones saw me do it.',
    'Part of me kept hoping the rifle would jam.',
    'I used to count heads twice to make sure I’d got everyone home. Now look at me.',
  ),
  betrayal: voices(
    'I keep finding reasons to check the roster. Is {name} going too?',
    'They want me in the same truck with {name}. Give me the keys. I’ll walk.',
    'I saw him turn before I heard the report. Nobody else had moved.',
    'I’ve moved my bed. I can see the door now.',
    'I used to worry about getting him back alive. Now I have to worry about getting past him.',
  ),
  mistake: voices(
    'I’ve drawn it six ways and the same thing comes out every time. I should have checked that lane.',
    'I was quick. Ask {name} how much good that did us.',
    'I looked straight through {name}. How do you miss a face you know that well?',
    'I’m afraid I’ll see {name} in the sights every time somebody moves.',
    'I was supposed to be keeping {name} safe. I can’t seem to finish a sentence about what I did instead.',
  ),
  panic: voices(
    'I got as far as the first step and forgot the rest. It’s a drill I could teach blindfold.',
    'If anybody asks, tell them I lost my nerve. I’d rather they heard it from me.',
    'I could hear myself breathing louder and louder. There wasn’t room for anything else.',
    'I wanted somebody to tell me exactly where to put my feet. One at a time.',
    'I’m worried somebody saw me come apart and thought that meant we were finished.',
  ),
  alone: voices(
    'I checked the interval twice. Still couldn’t put a man on either side of me.',
    'I’ve always liked a bit of room. Turns out there’s an upper limit.',
    'I kept looking back to catch a sleeve moving. A boot. Anything of ours.',
    'There’s a point where you stop being sure anybody would know where to look for you.',
    'It’s hard to tell who’s been left behind when you can’t see a single one of them.',
  ),
  captive: voices(
    'I’m going to keep count of the days. Somebody back at the company had better be counting too.',
    'I thought I’d have something clever to say if they ever took me. All I could do was nod.',
    'I’m learning the sound of their footsteps. I’d give a month’s pay to hear a pair I know.',
    'I wonder how long it’ll be before anybody knows I’m alive.',
    'I hope nobody comes rushing in here after me without a plan to get out again.',
  ),
  sawLoss: voices(
    'I can put a finger on the exact spot where {name} fell. Don’t ask me what happened after.',
    'Come on, up you get. That’s what I kept thinking. As if {name} was just being stubborn.',
    'I looked away for a moment after {name} went down. I still feel bad about looking away.',
    'When {name} fell, part of me was trying to work out how close I’d been standing.',
    'I keep trying to remember if {name} could see any of us from down there.',
  ),
  heardLoss: voices(
    'I know where I was when I heard about {name}. I could mark it to the metre.',
    'I want to know who was with {name}. I’m scared I’ll start an argument if I ask.',
    'There’s so much I don’t know about how {name} died. My head keeps filling it in.',
    'I was all right till I tried to say {name} out loud.',
    'I keep hoping somebody will tell me {name} had company at the end.',
  ),
  news: voices(
    'I put {name} down on tomorrow’s list. Had to go back and draw a line through it.',
    'I was going to give {name} hell for being late. Had the whole thing worked out.',
    'When the others came in I kept looking past them for {name}.',
    'They told me twice about {name}. I thought there must be somebody else by that name.',
    'I’ve still got a thing or two of {name}’s. I don’t want to hand them in just yet.',
  ),
  friendlyFire: voices(
    'I want {name} to walk the lane with me. I need to see how we both thought it was clear.',
    'I know it was an accident. I also know which side of {name} I’m standing on from now on.',
    'I’m already dividing my attention between the other side and where {name} is pointing.',
    'When {name} turns my way I feel myself getting smaller.',
    'I’d like to tell {name} we’re all right. I don’t think I could make it sound true.',
  ),
  cover: voices(
    'We had an agreement, {name} and me. I’m going to need the end of it repeated back next time.',
    'I can make the dash alone. What I can’t do is guess when {name} is going to pack it in.',
    'I heard the gap where {name} should have been firing. Now I listen for it whenever I move.',
    'I’m making for the nearest shelter next time. Even if {name} says I can go farther.',
    'Maybe {name} was in trouble too. I wish I knew. It’d make it easier to go on relying on him.',
  ),
  aid: voices(
    'I could follow what {name} was doing step by step. That helped almost as much as the dressing.',
    'I was all set to argue with {name} about needing help. Glad he got on with it.',
    'I watched {name}’s hands. They were steady. That seemed a very good sign.',
    'As soon as {name} got to work I could think about getting home again.',
    'Next time {name} has his hands full, I’d like to be the one keeping an eye out.',
  ),
  carried: voices(
    'I counted the stops on the way out. Every time, {name} got us moving again.',
    'I’m heavier than I look. Ask {name}. I owe him more than a drink.',
    'Funny the things you notice when you’re being hauled out. I could pick out {name}’s boots anywhere now.',
    'I was afraid {name} would have to let go. I’d have understood if he had.',
    'I’m glad {name} got out too. All that way I was thinking what I’d do if he got hit.',
  ),
  voice: voices(
    'One thing at a time. That’s what I took from hearing {name}. I could manage one thing.',
    'I didn’t think I needed anybody talking me down. Apparently {name} knew better.',
    'I can pick {name}’s voice out of a whole room now.',
    'I was getting short of breath. Tried breathing at the speed {name} was talking. It worked.',
    'I thought I’d managed to hide it. I’m glad {name} was paying attention.',
  ),
  rally: voices(
    'I started with something I knew how to do. Then the next bit came back to me.',
    'I’d like the boys to know I got back into it. You can leave the first part in too.',
    'First the edges of things came back into focus. Then I could see a way through.',
    'I was still scared when I got moving again. I didn’t know you could do both.',
    'I got to thinking about the others and quite forgot I couldn’t do it.',
  ),
  steady: voices(
    'I remember making a small correction to my aim. With all that going on I still had room for a small correction.',
    'There was a moment when I knew I could take my time. I don’t often let myself do that.',
    'I could hear the little noises again before the big ones had finished.',
    'For once my hands settled while I still needed them.',
    'I had enough left in me to worry about how the others were doing. That’s a good day.',
  ),
  misfire: voices(
    'I keep trying to remember the feel of that trigger. Was there any warning at all?',
    'I had him and I got a click for my trouble. I’d like a word with whoever packed that box.',
    'Never thought I’d hear a little click that clearly with my ears covered.',
    'I keep thinking how long I’d have had if he’d been closer when it clicked.',
    'Worst of it is somebody may have been counting on hearing that shot.',
  ),
  feed: voices(
    'I’d like that magazine kept separate till I’ve had a look at the lips.',
    'I could have thrown the bloody thing farther than it was willing to shoot.',
    'I could feel the bolt stop short. Even now I find myself checking it’s all the way forward.',
    'I had to take my eyes off the front to look at the feed. Hated every second of that.',
    'When the feed stuck I wanted a third hand to wave the others down.',
  ),
  repeatFault: voices(
    'I’m starting a separate page for this one. Dates, magazines, lot numbers. There’s a pattern somewhere.',
    'If it’s going to be a club again I’d like a longer one.',
    'Every time it cycles I’m listening to find out if I get another shot.',
    'Let somebody else take the first watch while I see if this thing will run.',
    'I don’t want anybody crossing on my say-so till I know it’ll keep feeding.',
  ),
  divided: voices(
    'Same district, different paymaster. I’ve kept both sets of orders. I’d like somebody to read them out together.',
    'Do we get paid twice for taking the same ground for two different people?',
    'I’m starting to recognise the roads better than I recognise whose side we’re on.',
    'I wonder what the people here think when they see us back in somebody else’s pay.',
    'I’d hate to have to explain to a family here why we’ve changed employers again.',
  ),
  cost: voices(
    'All the figures on the contract came out right. Try making the roll call come out right.',
    'If anybody wants to toast the victory they can find somebody else to stand the round.',
    'I keep looking for the part in the report where it says how quiet the ride back was.',
    'I used to think a win meant we could sleep easy for a night.',
    'They’ll put a pin in the map for what we won. What do we put there for who we lost?',
  ),
  setback: voices(
    'I’ve gone over the orders again. I’d quite like to know who worked out what this job was going to cost us.',
    'I don’t mind being beaten. I mind knowing they can hire us to go and do it all over again.',
    'I keep looking at the roads on the way back and wondering which one they’ll send us up tomorrow.',
    'Next time somebody says it’s worth the risk I want to know if they’re coming along.',
    'I’m getting tired of asking people to stick their necks out for a line on a map.',
  ),
  unfinished: voices(
    'I can enter a time for when we stopped trying. I can’t put a time against what happened after we left.',
    'I want another go at getting them out. I don’t care whose name is on the cheque.',
    'I keep looking back along the road as if somebody might still make it out that way.',
    'I’m glad to be away from there. That’s a rotten thing to feel when we couldn’t finish getting people out.',
    'They’ll be wondering if we’re coming back. What are we supposed to tell them?',
  ),
  purpose: voices(
    'Put me down to cover the next man. I’ve got a fair idea now how long he’ll need.',
    'Tell the boys they can take their time. I’ll do the worrying about who’s coming up behind them.',
    'I like having somebody in the corner of my eye. Gives me a reason to keep looking past him.',
    'I can keep watch for somebody else even when I’m frightened. That’s worth knowing.',
    'I used to want a clear road home. Now I want to see who’s on it with me.',
  ),
}

export type Incident = keyof typeof incidents

// Return to a familiar subject without repeating the first telling. Longer
// tours rotate across several follow-ups, even when the cause stays the same.
const later = {
  mistake: [
    'I ought to be able to tell {name} how it happened. I keep getting stuck on the word again.',
    'I’d take the wound off {name} myself if I could. What good is being sorry after the fact?',
    'I keep seeing {name} just as I press the trigger. I need to learn to look up sooner.',
    'I still cannot say {name}’s name without seeing the lane.',
    'Sorry is a small word for what I did to {name}.',
  ],
  breach: [
    'That’s another one through. I can’t keep telling myself the last one was bad luck.',
    'The first thing I do now is look for the hole on the inside.',
    'Let me look the replacement over before you buckle me into it.',
  ],
  stopped: [
    'I suppose the bruise is a fair price. I’d like a day to get my breath back.',
    'I’m getting a collection of cracked plates. I’d quite like to stop collecting them.',
    'I’ve learnt to check for blood before I start congratulating myself.',
  ],
  trauma: [
    'For an instant I could smell the last place it happened. I was back there, sure as anything.',
    'Same little jump in my stomach. Only now I know how long it takes to go away.',
    'I keep two dates in my head on a day like this. Today, and the first time it happened.',
    'The smell comes back before the picture. Then I know where I am not.',
    'I tell myself the date out loud. It helps for a minute.',
  ],
  captive: [
    'I know how slowly a day can go in here. I’m trying to think in hours.',
    'I promised myself the last time that I’d never be taken again.',
    'I’m counting the things I can remember about home. Trying to make them last.',
    'I talk to the wall so I do not forget my own voice.',
    'If they ask me to sign something, I will ask to see a face I know first.',
  ],
  fire: [
    'I’m learning the shape of the ground the hard way. Cheek first.',
    'It’s the getting up afterwards. Everybody seems to know when it’s safe except me.',
    'I was thinking how ordinary it felt this time. That frightened me more than the noise.',
    'Back here I keep choosing the seat with the thickest wall behind it.',
    'I caught myself ducking before I’d worked out what the sound was. Spilled half my tea.',
    'I can still taste the dirt. Funny, that. The noise I can almost put down.',
    'Every doorway looks like a place a man could be waiting.',
    'I slept in my boots. Taking them off felt like agreeing the day was over.',
    'I still flinch when a door bangs. The others pretend not to see it.',
    'The quiet afterwards is worse. At least the noise told me where it was.',
    'I keep my back to the wall now. It is not manners. It is the day.',
  ],
  wound: [
    'I know what the inside of the medical tent smells like before they even open it.',
    'I’ve stopped promising people at home I’ll be more careful.',
    'I’m running out of places I’m comfortable lying on.',
    'The dressing pulls when I laugh. I have not laughed much.',
    'I keep checking the edges to see if it has started again.',
    'I measure the day by how far I can walk before it pulls.',
    'They ask if it hurts. I say less than yesterday. That is not the same as no.',
  ],
  'Second thoughts': [
    'The faces are getting harder to keep apart. I don’t know if that’s a kindness.',
    'I take longer over a shot these days. Still have to live with it afterwards.',
    'I’d like a job where being good at it didn’t mean this.',
    'I see the face later, when the mess is quiet.',
    'Being careful has started to feel like being late.',
  ],
  Isolation: [
    'I still look for a second shadow beside mine.',
    'Some nights I leave the door open just to hear the fellows turning over.',
    'Put me where I can see somebody give me a nod now and then.',
    'I keep a chair turned toward the door now.',
    'Silence used to be a rest. Now I listen for what it is hiding.',
    'I count the voices at supper. If one is missing I cannot settle.',
    'Put me on a watch with somebody. Alone is a different kind of dark.',
  ],
  Doubt: [
    'I thought we’d got past this, {name} and me. I’ll be checking for myself again.',
    'I still listen when {name} calls. I just need a second opinion.',
    'I’d rather have a frank row with {name} than another day like that.',
  ],
  'Safe hands': [
    'I think {name} knows the signs before I do now.',
    'One of these days I’m going to get to say thank you to {name} without having to sit down first.',
    'I used to feel ashamed of needing {name}. That’s wearing off.',
  ],
  'Self-belief': [
    'I recognised the point where it could have gone either way. I know how to get past it now.',
    'I can feel the fear coming and make room for it. Didn’t used to be able to do that.',
    'I might be able to show somebody else the way back from that.',
    'The fear still comes. I know the door out of it now.',
    'I can stand the first minute. That used to be the whole fight.',
  ],
  'Weapon doubt': [
    'One good shot out of it and I start to hope. Then we’re back at the bench.',
    'I’m getting very good at sorting out a fault I’d rather never see again.',
    'I’ll believe it’s fixed when it’s hot and dirty and still working.',
    'I sleep with the rifle where I can reach it. Trust comes slower than repair.',
    'A clean bench is not the same as a clean shot.',
  ],
  'War weariness': [
    'I stopped trying to follow the arrows in the papers. Just look at the dates now.',
    'The men who pay us can afford to be patient. We’re the ones getting older out here.',
    'When I first came here I could tell you who I thought ought to win.',
    'There’s a good living to be made here if you don’t mind what it does to you.',
    'I used to unpack properly. Now I leave the bag half done.',
    'Another road, another name for the same tiredness.',
    'I used to want the next contract. Now I want a night that ends.',
    'The work still gets done. I am not sure I am still in it.',
  ],
  Purpose: [
    'I’ve started learning how the others do their jobs. Makes it easier to know when to step in.',
    'Whatever becomes of this place, there’s somebody here who’ll be glad I came.',
    'I like being the last one back in. You can see who made it.',
    'If I can get one man through, the day has a shape.',
    'I keep a list of who still needs a hand. It is shorter than it was.',
  ],
}

export function account(s: Soldier, trait: Temperament, t: Trace, incident: Incident, peer?: string) {
  const voice = personalVoice(s)
  const n = t.count
  const pressure = incident === 'fire' || incident === 'pinned'
  if (n === 1 && (pressure || incident === 'wound' || incident === 'purpose'))
    return voice[pressure ? 'fire' : incident === 'wound' ? 'wound' : 'purpose']
  // A different cause deserves its own telling, even on the same trace.
  // A first friendly hit after a kill is not another story about a kill.
  const personal = pressure || incident === 'purpose' || incident === 'wound'
  const changed = t.incident != null && t.incident !== incident
  const pool =
    incident === 'retaliation' || incident === 'betrayal'
      ? undefined
      : incident === 'mistake' ||
          incident === 'captive' ||
          incident === 'trauma' ||
          incident === 'breach' ||
          incident === 'stopped'
        ? later[incident]
        : t.kind === 'Grief'
          ? undefined
          : t.kind === 'Under fire'
            ? incident === 'wound'
              ? later.wound
              : later.fire
            : later[t.kind]
  const followUp = !changed && n > (personal || incident === 'repeatFault' ? 2 : 1)
  const line = followUp && pool ? pool[(s.id + n - 2) % pool.length] : incidents[incident][trait]
  return line.replaceAll('{name}', () => peer ?? t.name ?? 'a teammate')
}

// Only upgrade the two stock accounts on the current roster. Neither a
// recorded plan nor an archived tour should be rewritten on loading.
export function restoreAccount(s: Soldier) {
  const t = s.outlook?.traces.find((t) => t.kind === 'Under fire')
  if (!t || t.quote) return
  const old = t.detail.match(
    /^(Wounded during the operation|Pinned for [0-9.]+ seconds|Overwhelmed by incoming fire)\. “(?:I keep waiting for the next burst|I can still hear those rounds when we step out)\.”$/u,
  )
  if (!old) return
  const incident = old[1].startsWith('Wounded')
    ? 'wound'
    : old[1].startsWith('Pinned')
      ? 'pinned'
      : 'fire'
  t.quote = account(s, personality(s), t, incident)
  t.incident = incident
  t.detail = old[1] + '. “' + t.quote + '”'
}

const replies = {
  'Under fire': voices(
    'Let’s walk through it once, slowly. Start with the last thing you remember before it got loud.',
    'You got down. Good. Next time you want a hand getting up, shout for me.',
    'When you look round, what are you looking for? I can keep an eye on that side.',
    'I still get low when a truck backfires. You can sit here till your hands settle.',
    'You can talk about the part that scared you. I’m staying for that bit too.',
  ),
  'Second thoughts': voices(
    'Tell me what you could see at the time. We can leave out what we found out later.',
    'I can take a turn out in front if you want a little time off the sights.',
    'What do you remember most clearly? Start there if you like.',
    'I think about my own shots too. We could sit a bit without trying to settle it.',
    'What was the first thing you wished somebody had said to you when you got back?',
  ),
  Isolation: voices(
    'Show me where you lost touch. Let’s agree on a place to find each other if it happens again.',
    'If you want me alongside next time, say so. I can stand a bit of company.',
    'How about a hand signal for when you can see me and I haven’t seen you yet?',
    'I know that feeling. Sometimes I just want to hear somebody clear his throat.',
    'You’re here now. Pull the chair over. I’ll get us something hot.',
  ),
  Grief: voices(
    'I’m writing down what people remember about {name}. What would you like me to put in?',
    'I’m sick of everybody talking in whispers. Tell me something funny about {name}.',
    'What’s the first thing you think of when somebody says {name}?',
    'I never know what to say about somebody dying. I’m quite good at listening though.',
    'Tell me about a day with {name} when nothing much happened. We’ve got time.',
  ),
  Doubt: voices(
    'We can go over what happened together. Then you can decide what to say to {name}.',
    'I’d take that straight to {name}. I’ll come with you if you want.',
    'What would you need to see from {name} to feel safe again?',
    'I can see why you’d check. I’d be slow to take anybody’s word after that.',
    'I won’t carry tales to {name}. You can tell me the whole thing.',
  ),
  own: voices(
    'Let’s work out exactly where I let you down. I want us both clear on it.',
    'Fair enough. I owe you a better showing. Watch what I do next time.',
    'I didn’t see it the same way. Show me where you were standing.',
    'I was afraid you’d stopped trusting me. At least now we can talk about it.',
    'I’m sorry I put you in that position. What do you need me to do differently?',
  ),
  'Weapon doubt': voices(
    'Bring it over to the lamp. We’ll go through it together, one part at a time.',
    'Well, I’ve got a date with the armourer too. Let’s go make a nuisance of ourselves.',
    'I’ll stand on the other side when you test it. Might see something you can’t.',
    'I’d want to see it run properly too. Take all the time you need.',
    'I can help with the cleaning. Give you a chance to get those hands warm again.',
  ),
  'War weariness': voices(
    'Leave the map rolled up for a minute. What would have made the job worth doing for you?',
    'The people signing the cheques can look after themselves. We’ve got a say in how we look after each other.',
    'I’ve been reading both sides’ papers. Some days even the weather’s different.',
    'I don’t know how it ends either. I can manage thinking about tomorrow if we do it together.',
    'I’m still here for the people in this room. Some days that has to be enough.',
  ),
  strain: voices(
    'One thing at a time. What’s keeping you up tonight?',
    'Come on then. Say the bit you keep swallowing.',
    'I’ve noticed you getting quiet after we come back. Want to tell me why?',
    'We can just sit here for a minute if it helps.',
    'I’ve got the rest of the evening. Where do you want to start?',
  ),
}

export function supportLines(s: Soldier, v: Soldier, ready: boolean, concern?: Trace): [string, string] {
  if (!ready)
    return [
      voices(
        'I need to sort this out in my own head first.',
        'Leave it, will you? I’m in no mood for company.',
        'There are too many ears in here tonight.',
        'I’m not sure I can talk about it yet.',
        'You’ve got enough on your plate without this.',
      )[personality(s)],
      voices(
        'All right. Another day then.',
        'Fair enough. You know where I am.',
        'I’ll keep it to myself.',
        'Take your time.',
        'I’ll save you a seat at supper.',
      )[personality(v)],
    ]
  const topic = concern?.kind
  const answer =
    concern?.kind === 'Doubt' && concern.peer === v.id
      ? replies.own
      : topic && topic !== 'Safe hands' && topic !== 'Self-belief' && topic !== 'Purpose'
        ? replies[topic]
        : replies.strain
  return [
    concern?.quote ??
      concern?.detail.match(/“(.+)”/u)?.[1] ??
      'I’m bringing the whole day back to the bunk with me.',
    answer[personality(v)].replaceAll('{name}', () => concern?.name ?? 'him'),
  ]
}

// The next morning can bring a different part of the same incident back.
// A second night is possible even for someone who stayed behind at base.
const secondNight = {
  Grief: voices(
    'Counted the days I knew {name}. I wish I’d spent a few more of them talking to him.',
    'I was having a splendid row with {name} in my sleep. I’d give anything to finish it.',
    'Last night I could remember {name}’s laugh. This morning all I can get is the sound of his boots.',
    'I lay there trying to think what I’d say if someone from {name}’s family wrote to me.',
    'Had a dream we were all at supper. I kept passing things down the table to {name}.',
  ),
  'Under fire': voices(
    'I made a list of what I could have done differently. Read it over about four in the morning. Short list.',
    'In my sleep I was shouting at them to get on with it. Woke with my jaw aching.',
    'Somebody turned over in the next bunk and I knew the exact direction and distance.',
    'I put my mattress down on the floor. I know it’s silly. It helped a bit.',
    'Lay listening to the others breathe. Took me until morning to stop counting them.',
  ),
  Isolation: voices(
    'I went over every turn on the way out. In the dark I can always find the others.',
    'Went looking for somebody to play cards with. Would’ve settled for somebody to lose to.',
    'I could hear voices all night. Every time I got close enough to make out the words I woke up.',
    'Slept with the light on till I could see the window getting pale.',
    'I dreamt somebody was looking for me. The worst bit was how tired he sounded.',
  ),
  Doubt: voices(
    'I was still rehearsing what I wanted to say to {name} when the sun came up.',
    'Had it out with {name} about three times last night. All in my head, unfortunately.',
    'I kept putting myself where {name} was. Things do look different from there.',
    'I’d get to sleep and then I’d hear {name} calling for me to move.',
    'I wonder if {name} has slept any better than I have.',
  ),
  'Second thoughts': voices(
    'Spent half the night going through it backwards. Still get stuck at the same second.',
    'I was hoping to be angry about it again. I can sleep when I’m angry.',
    'I thought if I left the light on I’d stop seeing it. All I got was a better look at the ceiling.',
    'I let myself get nearly to sleep, then I’d sit up again. I knew what was coming.',
    'I wrote a letter to somebody whose address I don’t know. Folded it up at dawn.',
  ),
  'Weapon doubt': voices(
    'I took it apart in my head. When I got to the last piece I started over.',
    'Dreamt the bloody thing worked perfectly. Woke up cross enough to throw it out the window.',
    'A spring came loose in my dream. Spent the rest of the night looking for it in the grass.',
    'I kept reaching down to make sure the spare magazine was there. In my nightshirt.',
    'I was supposed to be covering somebody in my dream. All I could do was shout.',
  ),
  'War weariness': voices(
    'I tried to work out how many more paydays I need. Depends what I mean by enough.',
    'I left the war behind last night. Walked straight out of it. Waking up here was a blow.',
    'Dreamt they’d changed all the place names. Even the one where I live.',
    'I went home in a dream and couldn’t think of a thing to say about where I’d been.',
    'I kept trying to picture all of us doing ordinary jobs. I got quite fond of the idea.',
  ),
}
export function overnight(s: Soldier, t: Trace) {
  if (t.kind === 'Self-belief' || t.kind === 'Safe hands' || t.kind === 'Purpose') return
  return secondNight[t.kind][personality(s)].replaceAll('{name}', () => t.name ?? 'him')
}
