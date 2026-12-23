// Each project belongs to a service history. Its milestones require things
// that actually happened, on different days. A name change cannot reroll it.
import type { Soldier } from './model'
export const needs = ['Company', 'Quiet', 'Mastery', 'Purpose'] as const
export type Need = (typeof needs)[number]
export type Appetite = Record<Need, number>
export const pursuits = {
  Company: 'Spend an evening with someone or share a meal.',
  Quiet: 'Take protected rest or spend an evening alone.',
  Mastery: 'Train, tend equipment or fire three rounds without a stoppage.',
  Purpose: 'Help someone, teach a custom or finish protective work.',
}
export const dimensions = {
  Company: 'Cooperation',
  Quiet: 'Sensitivity',
  Mastery: 'Initiative',
  Purpose: 'Empathy',
} as const
// The middle step asks for something different. Someone absorbed in his
// work may need another person before he can make any more progress.
type Project = {
  title: string
  steps: [Need, Need, Need]
  lines: [string, string, string, string]
  // The friend’s side of the conversation and what he could save after a loss.
  reply: string
  memorial: string
}
const projects: Project[] = [
  {
    title: 'A course without a compass',
    steps: ['Quiet', 'Company', 'Purpose'],
    reply:
      'He covered half his map with a napkin. Asked me which way the water would go. I can still see the hill.',
    memorial:
      'I took the new man out after dark with his map. We found our way home. I left his name at the top.',
    lines: [
      'I want to put my old night course on paper. Start a man anywhere and he should be able to get home.',
      'Left the landmarks off the first sheet. You start with the slope under your feet.',
      'Tried it on someone here. He found a shorter route than mine. I’ve put them both in.',
      'Made a spare copy. If I’m the only one who can lead them out, I’ve taught them nothing.',
    ],
  },
  {
    title: 'A good receiver',
    steps: ['Mastery', 'Quiet', 'Company'],
    reply:
      'He thinks his brother will build the set exactly as he says. I told him about my little brother.',
    memorial:
      'Posted the drawings. I put my address on the back in case the lad has trouble getting a signal.',
    lines: [
      'My brother’s set picks up the kitchen light better than it picks up music. I owe him a drawing.',
      'Found a way to wind it with the wire he’s got. He can borrow a knitting needle off Mum.',
      'I’ve drawn the whole thing twice. Left room at the bottom to ask how school is going.',
      'Read it aloud before I sealed it. Funny how you sound just like your father giving instructions.',
    ],
  },
  {
    title: 'The gun crew’s song',
    steps: ['Company', 'Quiet', 'Company'],
    reply:
      'We got as far as rhyming the cook with something unprintable. He made me promise to remember the tune.',
    memorial:
      'I sang the first line twice. Then somebody joined in. I didn’t have to sing his verse alone.',
    lines: [
      'We had a verse for every man on the old crew. I’d like to hear what this lot rhyme with Cole.',
      'They can have their fun with my name if I’m allowed a go at theirs.',
      'Wrote a quiet verse for the men who won’t hear it. I’ll keep that one to myself.',
      'We sang the whole disgraceful thing. By the end nobody could remember who’d started it.',
    ],
  },
  {
    title: 'Light in the workshop',
    steps: ['Mastery', 'Company', 'Purpose'],
    reply:
      'He laid the whole shop out on the table. My cup was the stove. He kept moving it nearer the boy.',
    memorial:
      'Sent the drawing to the mill. I added a note about the stove. He was particular about that.',
    lines: [
      'When the mill opens again I want to take on an apprentice. First I need a bench fit for two.',
      'Worked out how to hang a second vice on the end without splitting the plank.',
      'Asked around. Apparently what a new boy really needs is a stool high enough to see what I’m doing.',
      'I know who I’d have wanted to teach me at sixteen. I think I can be that man.',
    ],
  },
  {
    title: 'The first train back',
    steps: ['Quiet', 'Mastery', 'Purpose'],
    reply:
      'I named a village so small I thought he’d be stumped. He gave me the time of the last train out.',
    memorial:
      'Copied his timetable out fair for the station. I made sure they could read the names of the little places.',
    lines: [
      'I want a timetable ready for the first day we can run a passenger train again.',
      'I’ve put the smallest stations back on. There might only be one passenger. He’ll be expecting us.',
      'Allowed for a walking inspection before every bridge. Still just time to make the connection.',
      'Pencilled in the first departure. Left the date to whoever gets the line open.',
    ],
  },
  {
    title: 'The green boat',
    steps: ['Mastery', 'Company', 'Quiet'],
    reply: 'I asked how much he meant to spend on that boat. He said it depended on who was asking.',
    memorial:
      'Put the drawing up over the sink. Every man who stands here doing the washing up has a view of the sea.',
    lines: [
      'I know where she leaks. I want to know what else I’ll have to put right before I buy her.',
      'I reckon I can make the ribs myself if I can borrow a long enough shed.',
      'Had a second opinion. I’ll be needing a longer shed.',
      'Drew her at anchor this evening. Put two mugs in the cockpit. That surprised me.',
    ],
  },
  {
    title: 'Time for Father',
    steps: ['Quiet', 'Mastery', 'Company'],
    reply:
      'He held the watch up to my ear. We sat there with our heads touching like a pair of old women at church.',
    memorial:
      'Wrapped the watch up in my best handkerchief. Wrote to his father about the night we listened to it.',
    lines: [
      'Father’s watch loses four minutes a day. He says that’s four minutes more than he used to have.',
      'Found the bent tooth. Takes quiet to hear a thing that small.',
      'It’s running level with the wall clock now. I keep checking the wall clock.',
      'Somebody asked why I’d fixed it. I suppose I wanted him to know I still had time for him.',
    ],
  },
  {
    title: 'A mountain register',
    steps: ['Purpose', 'Company', 'Quiet'],
    reply: 'He wanted to know how I spelled my middle name. Says there’s plenty of room in the book.',
    memorial: 'I put in the names he missed. Started a fresh page for tomorrow.',
    lines: [
      'At the hut we kept a register of everyone who came down. I could start another one here.',
      'First name in. Feels good to be writing it for this reason.',
      'There’s a column for what they want for breakfast now. That was a popular suggestion.',
      'I read the names through twice. It’s a better book than the one we keep in the office.',
    ],
  },
  {
    title: 'A lorry of our own',
    steps: ['Mastery', 'Quiet', 'Company'],
    reply:
      'We figured out what you could carry for the price of an axle. I had to lend him the back of my pay slip.',
    memorial:
      'Found the sums on that old pay slip. I sent them to his cousins with a few words about him.',
    lines: [
      'I promised the cousins I’d work out how to keep the old girl running another winter.',
      'We can get another year out of the engine if we stop hauling double loads.',
      'Did the sums. A second trip costs less than a cracked axle. They’ll want proof.',
      'Tried the argument on the boys. I’m sending the figures and keeping the speech.',
    ],
  },
  {
    title: 'Notes for the ward',
    steps: ['Purpose', 'Quiet', 'Purpose'],
    reply:
      'He asked what I remember most about being ill. I said waiting for someone to tell me what was happening.',
    memorial:
      'Left his notes on the ward. The night nurse read them through and started writing in the margin.',
    lines: [
      'I’m collecting small things for the new nurses. Things they leave out of the books.',
      'First one. Tell him what you’re reaching for before you put your hand in the bag.',
      'Crossed out half the medical words. You should be able to read this by a bad light.',
      'The last page is blank. Whoever reads it will have things to teach me too.',
    ],
  },
  {
    title: 'A pair of swallows',
    steps: ['Quiet', 'Mastery', 'Company'],
    reply: 'He passed me a piece of wood. Took a moment to see where he’d found a bird in it.',
    memorial:
      'I put a little wire round the feet and hung it up. The draught from the door makes the bird turn.',
    lines: [
      'A swallow on its own looks lost. I’ve another piece of wood just the right size.',
      'Found the line of the wing under the bark.',
      'Both birds stand up now. It’s harder to make the feet than the wings.',
      'Offered the pair away. Got asked to make a third. That’s the trouble with being good at something.',
    ],
  },
  {
    title: 'A waiting room',
    steps: ['Quiet', 'Company', 'Purpose'],
    reply: 'He wanted to know what colour I’d paint a ceiling if I had to look at it all day.',
    memorial: 'I sent his plan to the clinic. Wrote on the back that I’d go for a very pale blue.',
    lines: [
      'I’ve a plan of the clinic in my pocket. I keep moving the door.',
      'Put a window where a man on a stretcher could see out.',
      'Asked what people hate about waiting. Turns out it’s being able to hear the patient inside.',
      'There’s a little garden between the two rooms now. I’ll have to learn something about flowers.',
    ],
  },
  {
    title: 'A scorecard for home',
    steps: ['Company', 'Quiet', 'Company'],
    reply:
      'He’s asked me if I can bat. I said I’d look the part in a photograph, provided nobody threw anything.',
    memorial: 'Sent the team sheet home to the kids. I put him down as captain. Nobody objected.',
    lines: [
      'The kids want a team sheet. Eleven men, even if I have to put the cook in twice.',
      'Found an opening bat. Says he’s only ever played on a beach. Good enough.',
      'Wrote a little scouting report for each man. Kept it to things I’d say in front of his mother.',
      'The captaincy went to a show of hands. I shall have to admit to the children that I lost.',
    ],
  },
  {
    title: 'The dockside test',
    steps: ['Mastery', 'Purpose', 'Company'],
    reply: 'He tied my spoon to the mug. Took me the whole of supper to get it free.',
    memorial:
      'I tied his knot round the parcel of his things. Left the end sticking out so they could get in.',
    lines: [
      'My roommate bets I’ve forgotten every knot I knew. I’ll send him a parcel he can’t open.',
      'Got the trick of it back. The hands remember before the head does.',
      'I remember what those knots were for now. Someone always had to trust the lift.',
      'Asked a man here to try the parcel. He used a knife. I expect my roommate will too.',
    ],
  },
  {
    title: 'One frame left',
    steps: ['Quiet', 'Company', 'Purpose'],
    reply: 'He held his thumbs up like a little frame. I moved over so he’d be in it too.',
    memorial:
      'Had the film developed. Slipped a picture of him in beside the others before I sent them on.',
    lines: [
      'I’m trying to decide who ought to be in the last photograph.',
      'Sketched the picture in my head. There’s more room at the sides than I thought.',
      'Someone pointed out I’m missing from every picture I take. I’ll need the timer.',
      'I know the picture I want now. A group walking away, carrying their own bags.',
    ],
  },
  {
    title: 'The winter road',
    steps: ['Mastery', 'Quiet', 'Purpose'],
    reply: 'He draws roads the way other men tell stories. You get cold just listening to him.',
    memorial:
      'I made the drivers a copy. There’s a place to wait out bad weather with his name beside it now.',
    lines: [
      'I want to draw a road a driver can follow after the stakes disappear under the snow.',
      'Measured it in turns of a wheel. A driver knows his own tyres.',
      'Added the places where a man could wait the night out.',
      'It’s ready for someone else to use. That was always the best bit of surveying.',
    ],
  },
  {
    title: 'A lighter harvest',
    steps: ['Mastery', 'Quiet', 'Company'],
    reply:
      'He had me hold the spoon without using my thumb. I hadn’t thought about how often you need it.',
    memorial: 'Cut a strip off my old belt for the loop and sent it to his uncle with the drawing.',
    lines: [
      'I’d like to make a handle my uncle can grip with his bad hand.',
      'A leather loop would take some of the weight.',
      'I’ve drawn it the size of his hand from memory.',
      'Got someone to try it with two fingers tucked in. I think it’ll do.',
    ],
  },
  {
    title: 'Postcards',
    steps: ['Quiet', 'Company', 'Purpose'],
    reply: 'I asked him to put some pigeons in the square. He gave me the pencil.',
    memorial: 'Found his picture again. I finished the pigeons and put a stamp on it.',
    lines: [
      'One decent picture for the old section. That’s all I’m after.',
      'Drew the square without the trucks.',
      'Someone here remembers where the trees stood.',
      'I’ve left the people in. It’s their town.',
    ],
  },
  {
    title: 'Night freight',
    steps: ['Company', 'Mastery', 'Quiet'],
    reply: 'He’s found a shift for every sort of sleeper. Asked me when I do my best thinking.',
    memorial:
      'Pinned the roster to the board. Tried his hours for a night. Everyone got a turn at the stove.',
    lines: [
      'I’m putting together a crew list for my own depot.',
      'Found a man I’d trust with the keys.',
      'Worked out the shifts without anyone doing two nights running.',
      'Put myself on the first night. I’d miss the quiet.',
    ],
  },
  {
    title: 'The next rescue party',
    steps: ['Purpose', 'Company', 'Mastery'],
    reply:
      'He asked what I’d leave behind on a long carry. We agreed it would have to be somebody else’s bag.',
    memorial:
      'Took the bag apart and packed it his way. Left the list in the top so the next man can do it too.',
    lines: [
      'I want the next lot to have better kit than we did.',
      'Started with the things we actually used.',
      'Everyone’s got a different idea about what weighs too much.',
      'Packed it twice. Got it all down to one bag.',
    ],
  },
  {
    title: 'The shop window',
    steps: ['Quiet', 'Mastery', 'Company'],
    reply:
      'We used the salt pot for a lamp and a scrap of paper for his shop sign. He tried out his name on it.',
    memorial: 'Sent the sketch home. Wrote his name on the sign just where he’d tried it.',
    lines: [
      'I’d like a hand in the window display when I get home.',
      'Drew it with the old sign still up.',
      'Worked out how to put a light behind the glass.',
      'The lads think I should put my name on the sign too. I might.',
    ],
  },
]
export function project(s: Soldier) {
  const cycle = Math.floor(s.id / 16)
  return projects[cycle ? 16 + ((s.face + cycle) % 5) : s.face]
}
