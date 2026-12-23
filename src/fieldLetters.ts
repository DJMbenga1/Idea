import { biography, type Specialty } from './attributes'
import type { Soldier } from './model'

// The original six have individual stories. Later arrivals bring an account
// from their previous trade, even if they retrain after joining the company.
const originals = [
  [
    'The boys from my first section gave me this map case. See that little cross? That’s where I took a wrong turn on my own navigation course.',
    'I left the case open on the table tonight. Someone pencilled in a way home I’d missed. I used to make them rub those marks out.',
    'I’m giving the case to whoever takes the next point. I want to see the route they pick before I tell them mine.',
  ],
  [
    'My brother thinks I fix radios here. I keep meaning to tell him what I was doing on that last truck over the Orna.',
    'Got a letter today. He spent my money on a broken receiver. Wants to know how to wind a coil. First time he’s ever asked me to teach him anything.',
    'He got the receiver working. I told him about the convoy. He stayed on the line until we ran out of things to say.',
  ],
  [
    'I still send my old gun crew a card from every posting. I never know what to write on the back.',
    'A reply came from the youngest of them. He remembers how I’d tap his boot twice before we moved. I did it again today without thinking.',
    'This time I drew the hand signals our lot worked out. If the old crew can use just one of them, that’s worth the postage.',
  ],
  [
    'I used to count the windows at the mill from our workshop. I can still draw the whole bank from memory.',
    'I’ve started marking the routes the families take. They don’t use any of the crossings on our maps.',
    'I sent a clean copy to the ferrymen. My father taught me to fix what people brought in. I think this counts.',
  ],
  [
    'I keep a book of every bridge we reopened. Today I turned to a blank page and couldn’t think what to put there.',
    'I’ve put the names of the repair crews in the book. A span is just a length of steel until someone walks it.',
    'The book’s going to the railway school. I’ve left the last pages for the next crew.',
  ],
  [
    'There’s a boat for sale in the harbour back home. I know exactly how many paydays stand between me and that boat.',
    'An old recruit sent me the harbour listings. He says I’ll need someone who knows engines. He’s right.',
    'I wrote back. Two shares in the boat, equal say on the heading. Took me long enough to learn that bit.',
  ],
]
const trades: Record<Specialty, string[]> = {
  Commander: [
    'I used to rehearse every order.',
    'I ask for a second route now.',
    'The quietest voice gets the first word at my table.',
  ],
  Rifleman: [
    'I used to look straight down the road.',
    'I’ve learned to watch the windows above it.',
    'At practice I let the new hands show me what I missed.',
  ],
  Gunner: [
    'I learned to count a belt by its weight.',
    'I count the seconds the others need to move now.',
    'We drill the pauses as carefully as the bursts.',
  ],
  Scout: [
    'I always walked alone on patrol.',
    'A second set of eyes found a path I’d walked past twice.',
    'I take a different partner every time I teach the route.',
  ],
  Engineer: [
    'My first foreman taught me to read cracks in stone.',
    'I’ve started sketching every wall we pass.',
    'The sketches are on the school wall. Even the bad guesses.',
  ],
  Medic: [
    'I used to lay out the bag in the dark to test myself.',
    'Now I make sure the others know where everything goes.',
    'Everyone in my class can find a dressing with either hand.',
  ],
  Marksman: [
    'On the range I could wait all day for one shot.',
    'I’ve learned to call out what I see before I fire.',
    'I start my pupils with an empty rifle and a field telephone.',
  ],
}

export function fieldLetter(s: Soldier, chapter: 0 | 1 | 2) {
  return (originals[s.id] ?? trades[biography(s).specialty])[chapter]
}
