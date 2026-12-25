// The man he was before he signed: temper and tastes in the old sense of the
// word, what he holds to be true, the people he left behind and, for most of
// them, one thing he would rather nobody knew. Generation is stable for a
// service number and a company seed, and never touches a battle's own rolls.
import { clamp, dealer, type Soldier } from './model'
import { identityOf } from './identity'
import { disposition } from './social'
import type { Nature as Traits } from './career'

type Dealt = ReturnType<typeof dealer>
type Reading = [low: string, high: string, lowText: string, highText: string]
export const leanings = {
  Temper: [
    'Placid',
    'Quick-tempered',
    'It takes a great deal to make him angry.',
    'He loses his temper quickly and regrets it slowly.',
  ],
  Gloom: [
    'Cheerful',
    'Melancholy',
    'He wakes up cheerful, which not everyone forgives.',
    'He expects the worst, and is sad when he turns out to be right.',
  ],
  Envy: [
    'Unenvious',
    'Envious',
    'Another man’s luck does not trouble him.',
    'He notices what other men have, and works out why it ought to be his.',
  ],
  Greed: [
    'Careless of money',
    'Grasping',
    'Money goes through his hands without leaving a mark.',
    'He counts his pay twice and other people’s once.',
  ],
  Spite: [
    'Forgetful of wrongs',
    'Vengeful',
    'He forgets a wrong almost as soon as it has been done to him.',
    'He keeps every injury, dated and in order.',
  ],
  Gratitude: [
    'Ungrateful',
    'Grateful',
    'He takes help as he takes the weather.',
    'He remembers a kindness for years and looks for a chance to return it.',
  ],
  Mischief: [
    'Straight-faced',
    'Mischievous',
    'He does not joke, and is slow to notice that someone else has.',
    'He cannot see a closed door without wanting to balance something on it.',
  ],
  Nosiness: [
    'Incurious',
    'Prying',
    'He minds his own business and hopes it will catch on.',
    'He reads letters upside down across a table.',
  ],
  Guile: [
    'Guileless',
    'Sly',
    'He could not keep a lie going if his supper depended on it.',
    'He lies easily and well, and sometimes only for the practice.',
  ],
  Daring: [
    'Careful',
    'Reckless',
    'He looks at the ice for some time before he puts a boot on it.',
    'He likes a risk for its own sake and gets restless without one.',
  ],
  Stubbornness: [
    'Easily led',
    'Immovable',
    'He can be talked round, and often back again.',
    'He has never knowingly lost an argument, only left one.',
  ],
  Suspicion: [
    'Trusting',
    'Suspicious',
    'He takes people at their word until it costs him.',
    'He wants to know what a favour is for before he will accept it.',
  ],
  Tidiness: [
    'Untidy',
    'Orderly',
    'His end of the hut looks as if it had been searched.',
    'Everything he owns has a place, and he can tell when it has been moved.',
  ],
  Tenderness: [
    'Hard-hearted',
    'Soft-hearted',
    'Other people’s troubles stay other people’s.',
    'He cannot walk past a man in trouble, or a dog.',
  ],
  Fancy: [
    'Literal-minded',
    'Dreamy',
    'He sees what is in front of him and nothing else.',
    'Half of him is generally somewhere else, making something up.',
  ],
  Thirst: [
    'Abstemious',
    'A drinker',
    'He leaves half his beer and means to.',
    'He is never the first to say the bottle is empty.',
  ],
  Generosity: [
    'Tight-fisted',
    'Open-handed',
    'He lends nothing and says so in advance.',
    'He would give away his blanket and then complain of the cold.',
  ],
  Duty: [
    'Does as he pleases',
    'Dutiful',
    'He keeps the rules he agrees with.',
    'If he said he would do it, it is done, and the floor swept after.',
  ],
} satisfies Record<string, Reading>
export type Leaning = keyof typeof leanings
export const leaningNames = Object.keys(leanings) as Leaning[]

// Beliefs run from −50 to 50. Near nought he has never had to decide.
type Creed = {
  against: string
  towards: string
  con: readonly string[]
  pro: readonly string[]
}
export const beliefs = {
  Rank: {
    against: 'an order has to earn its keep',
    towards: 'a company without obedience is a crowd with rifles',
    con: [
      'A bad order in a loud voice is still a bad order.',
      'I’ve buried men who did exactly as they were told.',
      'I salute the ones who came with us. The others get a nod.',
      'He outranked me. The mine didn’t know that.',
    ],
    pro: [
      'Somebody has to say go. We can’t hold a vote in a ditch.',
      'You can hate the man. You still move when he says.',
      'I’ve seen a company argue about a river. The river won.',
      'It isn’t about him being right. It’s about all of us turning up.',
    ],
  },
  God: {
    against: 'nobody is keeping count up there',
    towards: 'somebody is watching over all of this',
    con: [
      'If He was at the ford that day, He had His back to us.',
      'I looked up once. It was just weather.',
      'My aunt prayed for all of us. She’s got one left.',
      'I’m not angry with Him. I just stopped writing.',
    ],
    pro: [
      'I don’t ask for much. I ask to be there when it matters.',
      'I’ve said the same prayer since I was six. I’m still here to say it.',
      'You needn’t believe it. You can stand next to me while I do.',
      'There’s no reason I got up that morning and he didn’t. So there’s a reason.',
    ],
  },
  Money: {
    against: 'some things should never be paid for',
    towards: 'everything has a price and an honest man names it',
    con: [
      'You can’t send a rate sheet to a widow.',
      'The day I do it only for the money, take the rifle off me.',
      'They offered me double for a school. I asked for my coat.',
      'If I’m for sale then so’s the man behind me.',
    ],
    pro: [
      'We’re paid. Call it something finer if it helps you sleep.',
      'At least a wage tells you the truth about what you’re worth to them.',
      'Flags change. I’ve never had a dollar refuse to be a dollar.',
      'Principles are for men whose rent is paid.',
    ],
  },
  Mercy: {
    against: 'mercy gets the wrong men killed',
    towards: 'a beaten man should be let go',
    con: [
      'The one you let go knows where you sleep.',
      'I was kind once. Two of ours paid for it.',
      'He cried and I let him go. I’ve been waiting for him ever since.',
      'Kindness is a thing you do with a wall behind you.',
    ],
    pro: [
      'He had his hands up. After that he’s just a man with his hands up.',
      'I want to be able to tell my mother about it. That’s the rule.',
      'One day it’ll be me on my knees. I’d like the custom to be established.',
      'You carry the ones you didn’t have to. The others get lighter.',
    ],
  },
  Truth: {
    against: 'a kind lie does no harm',
    towards: 'a man is owed the truth, however bad',
    con: [
      'I told him it was only a scratch. I’d do it again.',
      'Truth’s for people who are going to live long enough to use it.',
      'His wife asked if it was quick. What would you have said?',
      'I’ve never once felt better for being told.',
    ],
    pro: [
      'Tell me straight. I can’t plan round a kindness.',
      'Every lie I ever told, I had to feed.',
      'If you’re lying about the soup, what else are you lying about?',
      'I can stand anything if I hear it first and from you.',
    ],
  },
  Home: {
    against: 'a country is only where you happened to be standing',
    towards: 'a man owes something to the ground he came from',
    con: [
      'My country never once wrote back.',
      'They move the border and suddenly you’re a different sort of man. Rubbish.',
      'Home’s where they know how you take your tea. That’s here, God help us.',
      'I left with one bag. I’ve never missed what wasn’t in it.',
    ],
    pro: [
      'I could find my way round it blind. That has to be worth something.',
      'You only talk like that because you can go back to yours.',
      'My father’s in that hill. You don’t sell a hill with your father in it.',
      'I still set my watch by the bell. It’s four hundred miles off.',
    ],
  },
  Luck: {
    against: 'luck is what lazy men call planning',
    towards: 'luck is real and can be offended',
    con: [
      'Check your magazine and you’ll be amazed how lucky you get.',
      'The rabbit had four of those feet and look at him.',
      'You weren’t lucky. You were lying down.',
      'I knew a man with a lucky coin. We used it to pay for the wreath.',
    ],
    pro: [
      'I’ve worn the same socks since Karsk. Don’t laugh. Look who’s still walking.',
      'You can do everything right and still be standing where it lands.',
      'Don’t say it’s quiet. Put your hand on something wooden and say sorry.',
      'Third out of the lorry. Always third. Ask me why I’m alive.',
    ],
  },
  War: {
    against: 'every war is a swindle',
    towards: 'some things have to be fought for',
    con: [
      'Show me one village that was better off for us coming.',
      'Same men get rich every time. Never met one in a trench.',
      'The bridge we died for? They’ve moved the road.',
      'Nobody ever drew me a map with a reason on it.',
    ],
    pro: [
      'Somebody stood in the road for us once. I’d like to have been him.',
      'You can wait for them to stop on their own. Bring a book.',
      'You didn’t see the village before we got there. I did.',
      'I’d sooner be doing something wrong about it than nothing right.',
    ],
  },
  Comrades: {
    against: 'every man has to look out for himself',
    towards: 'nobody gets left, whatever it costs',
    con: [
      'I like you all. I came here on my own and I’ll go home on my own.',
      'You can’t carry everybody. I’ve tried.',
      'When it starts there’s you and there’s the wall.',
      'I’ll help him if I can. I’m not going to put it on a plaque.',
    ],
    pro: [
      'You go back for him. You don’t do the sums first.',
      'I don’t much care who wins. I care who’s at supper.',
      'He’d complain the whole way back. I’d carry him for the pleasure of it.',
      'I know how each of you snores. You can’t leave a man after that.',
    ],
  },
  Side: {
    against: 'Washington is the better of two bad landlords',
    towards: 'Moscow at least remembers who does the work',
    con: [
      'At least the Americans let you complain about them.',
      'Ask a Pole how he liked being liberated.',
      'I’ve queued for bread under one lot and for films under the other. I’ll take the films.',
      'In the West they only watch you if you’re interesting.',
    ],
    pro: [
      'The Russians built the hospital. The other lot sent a film crew.',
      'Nobody ever got evicted by a slogan.',
      'My mother learnt to read in a room they paid for.',
      'The Americans were going to come in fifty-six. We kept the kettle on.',
    ],
  },
} satisfies Record<string, Creed>
export type Belief = keyof typeof beliefs
export const beliefNames = Object.keys(beliefs) as Belief[]
export const firm = 20

export type Kinship =
  | 'mother'
  | 'father'
  | 'brother'
  | 'sister'
  | 'wife'
  | 'sweetheart'
  | 'son'
  | 'daughter'
  | 'uncle'
  | 'grandmother'
  | 'cousin'
  | 'old friend'
export type Trouble = {
  kind: 'Illness' | 'Roof' | 'Law' | 'Debt'
  since: number
  need: number
  asked?: boolean
  helped?: boolean
}
export type Kin = {
  as: Kinship
  name: string
  note?: string
  gone?: number
  trouble?: Trouble
}
export type Past = {
  kin: Kin[]
  turning: number
  secret?: SecretKind
  fear: Fear
  quirk: number
  // Who has been told about what. Secrets are tracked in the annals instead.
  told: Partial<Record<'home' | 'turning', number[]>>
  news?: number
  // News he has had already, newest last. A family does not repeat itself.
  had?: string[]
}

type Shift = Partial<Record<Leaning, number>>
type Lean = Partial<Record<Belief, number>>
export type Turning = { title: string; text: string; tale: string; leans: Shift; holds: Lean }
// One thing that happened before any of this. Told in the third person on his
// file and in his own words across a table.
export const turnings: Turning[] = [
  {
    title: 'The hungry winter',
    text: 'One winter when he was nine the family ate seed potatoes. He has never left food on a plate since.',
    tale: 'We ate the seed potatoes in February. Everyone round the table knew what it meant and nobody said it.',
    leans: { Greed: 12, Generosity: -8, Duty: 6 },
    holds: { Money: 14 },
  },
  {
    title: 'The priest’s cellar',
    text: 'A priest hid the family in his cellar for eleven days. He took the bread down to them himself.',
    tale: 'Eleven days. He used to knock twice so we’d know it was him. I still wait for the second knock.',
    leans: { Gratitude: 16, Suspicion: -6 },
    holds: { God: 20, Comrades: 8 },
  },
  {
    title: 'The picket line',
    text: 'His father was on the strike committee. He saw him brought home on a door.',
    tale: 'Four of them carried him in on somebody’s front door. My mother made them wipe their feet.',
    leans: { Spite: 12, Stubbornness: 10 },
    holds: { Rank: -20, Side: 16 },
  },
  {
    title: 'The card debt',
    text: 'His father lost the shop at cards. They moved out on a handcart in the middle of the morning.',
    tale: 'He could have waited till dark. He said he wasn’t ashamed. I was ashamed enough for the two of us.',
    leans: { Greed: 10, Daring: -10, Thirst: -8 },
    holds: { Luck: -16, Truth: 10 },
  },
  {
    title: 'The schoolmistress',
    text: 'A schoolmistress lent him books and never asked for them back. He has carried one of them through every posting.',
    tale: 'She used to say she’d mislaid them. Every week, another one mislaid on my desk.',
    leans: { Fancy: 18, Tenderness: 6 },
    holds: { Money: -10 },
  },
  {
    title: 'The night crossing',
    text: 'He crossed a border at night at the age of twelve, holding the belt of a man he had never seen before.',
    tale: 'I never saw his face. I’d know the belt anywhere. Brass buckle, one tooth missing.',
    leans: { Suspicion: 12, Daring: 8 },
    holds: { Home: -16, Side: -14 },
  },
  {
    title: 'The burned farm',
    text: 'Soldiers burned the farm next door and asked his family for a drink of water afterwards. His grandmother gave it to them.',
    tale: 'She used the good glasses. I was so angry with her. I think I understand it now. I’m not sure.',
    leans: { Spite: 10, Tenderness: 8 },
    holds: { War: -14, Mercy: 14 },
  },
  {
    title: 'The county title',
    text: 'He boxed for the county at seventeen and won. Nothing since has been quite as simple.',
    tale: 'They held my arm up and I thought, well, that’s me sorted out. I was seventeen.',
    leans: { Daring: 14, Envy: 6, Temper: 8 },
    holds: { Luck: -8 },
  },
  {
    title: 'The long illness',
    text: 'He spent a year in bed as a boy and learned the ceiling by heart. He still wakes early to be sure he can.',
    tale: 'There was a stain like a horse. By the spring I’d given him a whole life story.',
    leans: { Fancy: 14, Gloom: 10, Tidiness: 6 },
    holds: { God: 8 },
  },
  {
    title: 'The good officer',
    text: 'His first lieutenant sent the platoon back and stayed at the bridge. He was twenty-three.',
    tale: 'He gave me his watch to hold. Said he’d want it back. I had it eleven years before it stopped.',
    leans: { Duty: 16, Gratitude: 8 },
    holds: { Rank: 20, Comrades: 12 },
  },
  {
    title: 'The bad officer',
    text: 'He was once ordered across a field the captain had only seen on a map. Nine of them started.',
    tale: 'I asked him afterwards if he’d like to come and see it. He said he had paperwork.',
    leans: { Suspicion: 14, Stubbornness: 8 },
    holds: { Rank: -22, War: -10 },
  },
  {
    title: 'The travelling circus',
    text: 'He ran off with a travelling circus at fifteen. He put up tents for a summer and was happier than he has been since.',
    tale: 'I was only ever the lad with the mallet. But from inside the ring, when the lamps came up… Well.',
    leans: { Mischief: 18, Fancy: 10, Gloom: -10 },
    holds: { Home: -12 },
  },
  {
    title: 'The verdict',
    text: 'He gave evidence at a trial and told the truth. The village did not speak to the family for two years.',
    tale: 'Even the baker. She’d put the loaf on the counter and look at the wall.',
    leans: { Stubbornness: 12, Suspicion: 8 },
    holds: { Truth: 22, Comrades: -8 },
  },
  {
    title: 'The lottery ticket',
    text: 'His mother won a small lottery. It bought a cooker, a coat and four good years.',
    tale: 'She framed the ticket. Not the cheque, the ticket. It’s still over the cooker.',
    leans: { Gloom: -14, Generosity: 10 },
    holds: { Luck: 22 },
  },
]

type Secret = {
  // What the file would say, if the file knew.
  text: string
  confession: string
  // The belief that turns a listener against him, and which way it must lean.
  offends: [Belief, 1 | -1]
  gravity: 1 | 2 | 3
  open: string
}
export const secrets = {
  Deserted: {
    text: 'He walked away from his first regiment, and his papers skip the year.',
    confession:
      'I put my rifle against a tree and walked home. It took nine days. Nobody has ever asked me about the gap.',
    offends: ['Comrades', 1],
    gravity: 2,
    open: 'walked away from his first regiment',
  },
  Informer: {
    text: 'He once gave a friend’s name to the police to get himself out of a room.',
    confession: 'They only wanted one name. I gave them one. I can still tell you what he was wearing.',
    offends: ['Comrades', 1],
    gravity: 3,
    open: 'gave a friend’s name to the police',
  },
  Papers: {
    text: 'The name in his pay book is not the one he was christened with.',
    confession:
      'The man whose name I’m using died of pneumonia in Trieste. I send his mother a card at Christmas.',
    offends: ['Truth', 1],
    gravity: 2,
    open: 'is serving under another man’s name',
  },
  Eye: {
    text: 'He has almost no sight in his left eye. He learned the chart by heart from the man in front.',
    confession:
      'Covered the good one and read it off from memory. If the doctor ever buys a new chart I’m finished.',
    offends: ['Truth', 1],
    gravity: 2,
    open: 'is all but blind in one eye',
  },
  Ring: {
    text: 'He took a wedding ring from a dead man and still has it.',
    confession:
      'I told myself I’d find the wife. There’s a name inside the band. I’ve never once written to her.',
    offends: ['God', 1],
    gravity: 2,
    open: 'took a wedding ring off a dead man',
  },
  Prison: {
    text: 'He served fourteen months for theft before he ever put on a uniform.',
    confession: 'Fourteen months. It was a lorry load of coats. I didn’t even get to keep one.',
    offends: ['Money', -1],
    gravity: 2,
    open: 'did fourteen months for theft',
  },
  Round: {
    text: 'He killed one of his own section by accident. The report blamed the enemy.',
    confession:
      'The sergeant wrote it up as a sniper. He thought he was doing me a kindness. I’ve met the parents.',
    offends: ['Comrades', 1],
    gravity: 3,
    open: 'shot one of his own section, and let the report lie about it',
  },
  Brother: {
    text: 'He has family serving with one of the militias on the other bank.',
    confession: 'Every time we count them afterwards I have to be the one who turns them over. In case.',
    offends: ['Comrades', 1],
    gravity: 2,
    open: 'has family carrying rifles for the other side',
  },
  Sick: {
    text: 'He is sick before every deployment, and has told the others it is the food.',
    confession:
      'It’s not the eggs. It’s never been the eggs. I’ve been letting that poor cook take the blame for months.',
    offends: ['War', 1],
    gravity: 1,
    open: 'is sick with fright before every job',
  },
  Course: {
    text: 'He never passed the course he says he taught.',
    confession: 'I swept the hall. I listened. I probably know it better than the ones who passed.',
    offends: ['Truth', 1],
    gravity: 1,
    open: 'never passed the course he says he taught',
  },
  Crowd: {
    text: 'He once fired into a crowd because he was told to.',
    confession:
      'They said over their heads. I don’t know if I did. That’s the honest answer. I don’t know.',
    offends: ['Mercy', 1],
    gravity: 3,
    open: 'fired into a crowd on somebody’s order',
  },
  House: {
    text: 'He lost his parents’ house on a horse, and they think it was the bank.',
    confession: 'I went with my father to shout at the bank manager. I stood there and I let him shout.',
    offends: ['Truth', 1],
    gravity: 2,
    open: 'gambled away his parents’ house and let them blame the bank',
  },
} satisfies Record<string, Secret>
export type SecretKind = keyof typeof secrets
export const secretKinds = Object.keys(secrets) as SecretKind[]

export const fears = [
  'deep water',
  'dogs',
  'being shut in',
  'thunder',
  'needles',
  'heights',
  'moths',
  'telephones that ring at night',
  'rats',
  'mirrors in the dark',
] as const
export type Fear = (typeof fears)[number]

export const quirks: [habit: string, name: string][] = [
  ['Taps the door frame twice before he goes out.', 'Knocker'],
  ['Folds sweet papers into boats and leaves them on window sills.', 'Admiral'],
  ['Sleeps with his boots on the pillow and his head at the other end.', 'Boots'],
  ['Counts the stairs under his breath, including stairs he climbs every day.', 'Abacus'],
  ['Winds a watch that has not worked for years.', 'Tick-Tock'],
  ['Salts his food before he has tasted it.', 'Salty'],
  ['Reads the last page of a book first, to see whether it is worth the walk.', 'Epilogue'],
  ['Talks to machinery, and waits for an answer.', 'The Vicar'],
  ['Cuts his own hair, badly, on the first of the month.', 'Hedge'],
  ['Keeps every ticket he has ever been sold.', 'Tickets'],
  ['Whistles two bars of a tune and never finishes it.', 'Half a Tune'],
  ['Always knows which way north is, and mentions it.', 'Compass'],
  ['Saves the crusts for the birds and pretends they are for later.', 'Crumbs'],
  ['Signs off his letters “weather permitting”.', 'Forecast'],
  ['Lines his cutlery up with the edge of the table.', 'The Butler'],
  ['Laughs a full second after everyone else.', 'Echo'],
  ['Carries a spare button in his cheek when he is thinking.', 'Buttons'],
  ['Will not be photographed without his hat.', 'The Hat'],
]

const names: Record<string, [men: string[], women: string[]]> = {
  Poland: [
    ['Tadek', 'Henryk', 'Leszek', 'Piotr', 'Staszek'],
    ['Halina', 'Danuta', 'Ewa', 'Zofia', 'Basia'],
  ],
  'United States': [
    ['Walt', 'Danny', 'Curtis', 'Ray', 'Tommy'],
    ['Lorraine', 'Peggy', 'Denise', 'Ruth', 'Carol'],
  ],
  'United Kingdom': [
    ['Alf', 'Trevor', 'Colin', 'Dennis', 'Stan'],
    ['Maureen', 'Jean', 'Sheila', 'Elsie', 'Linda'],
  ],
  Drevnik: [
    ['Bohdan', 'Milo', 'Radek', 'Vuk', 'Tomaš'],
    ['Jelka', 'Mirna', 'Danica', 'Vesna', 'Olga'],
  ],
  Bulgaria: [
    ['Georgi', 'Dimitar', 'Petko', 'Stoyan', 'Hristo'],
    ['Rada', 'Elena', 'Tsveta', 'Mariya', 'Yana'],
  ],
  France: [
    ['Marcel', 'Yves', 'Bernard', 'Gilles', 'Henri'],
    ['Odile', 'Simone', 'Colette', 'Hélène', 'Jeanne'],
  ],
  'South Korea': [
    ['Sung-ho', 'Min-jae', 'Dong-hyun', 'Young-su', 'Chul'],
    ['Mi-kyung', 'Eun-ju', 'Soon-ja', 'Hye-jin', 'Yoon-hee'],
  ],
  Norway: [
    ['Arne', 'Leif', 'Odd', 'Trygve', 'Knut'],
    ['Ingrid', 'Solveig', 'Berit', 'Randi', 'Astrid'],
  ],
  Portugal: [
    ['Tiago', 'Joaquim', 'Nuno', 'Zé', 'Armando'],
    ['Fátima', 'Teresa', 'Graça', 'Luísa', 'Inês'],
  ],
  Mali: [
    ['Boubacar', 'Seydou', 'Oumar', 'Modibo', 'Amadou'],
    ['Aïssata', 'Fanta', 'Kadiatou', 'Mariam', 'Djeneba'],
  ],
  Czechoslovakia: [
    ['Karel', 'Zdeněk', 'Jirka', 'Vladimír', 'Ota'],
    ['Jana', 'Věra', 'Alena', 'Marie', 'Zuzana'],
  ],
  Lebanon: [
    ['Sami', 'Fouad', 'Nabil', 'Walid', 'Georges'],
    ['Salma', 'Nadia', 'Hoda', 'Leila', 'Rima'],
  ],
  Australia: [
    ['Bruce', 'Kev', 'Barry', 'Glenn', 'Merv'],
    ['Shirley', 'Noelene', 'Joan', 'Beryl', 'Kylie'],
  ],
  Ireland: [
    ['Declan', 'Eamon', 'Pádraig', 'Brendan', 'Dermot'],
    ['Bridie', 'Nuala', 'Siobhán', 'Maeve', 'Kathleen'],
  ],
}
const women: Kinship[] = ['mother', 'sister', 'wife', 'sweetheart', 'daughter', 'grandmother']
export const female = (k: Kin) =>
  women.includes(k.as) ||
  (k.as === 'cousin' && Object.values(names).some(([, girls]) => girls.includes(k.name)))
export const she = (k: Kin) => (female(k) ? 'she' : 'he')
export const her = (k: Kin) => (female(k) ? 'her' : 'his')
// What the letters and biographies already in the game say about the first
// sixteen. Nobody loses a brother between two pages of the same file.
const known: Partial<Record<number, Kinship[]>> = {
  1: ['brother', 'mother'],
  3: ['father'],
  6: ['father'],
  8: ['cousin', 'cousin'],
  12: ['daughter', 'son'],
  13: ['old friend'],
}
const parents: Kinship[] = ['mother', 'father']

function family(s: Soldier, d: Dealt): Kin[] {
  const cycle = Math.floor(s.id / 16)
  const list: Kinship[] = [...((!cycle && known[s.face]) || [])]
  if (cycle && (s.face + cycle) % 5 === 0) list.push('uncle')
  const add = (k: Kinship, chance: number) => {
    if (d.rng() < chance && !list.includes(k) && list.length < 4) list.push(k)
  }
  add('mother', s.age > 44 ? 0.3 : 0.65)
  add('father', s.age > 44 ? 0.15 : 0.4)
  add('brother', 0.35)
  add('sister', 0.45)
  if (list.includes('son') || list.includes('daughter')) add('wife', 0.6)
  else if (s.age >= 28) add('wife', 0.45)
  if (!list.includes('wife')) add('sweetheart', 0.4)
  if (list.includes('wife')) {
    add('daughter', 0.45)
    add('son', 0.4)
  }
  if (!list.length) list.push(d.pick(['sister', 'grandmother', 'old friend'] as const))
  const [men, girls] = names[s.origin] ?? names['United Kingdom']
  const spare = { men: d.shuffle(men), women: d.shuffle(girls) }
  return list.map((as) => {
    const girl = women.includes(as) || (as === 'cousin' && d.rng() < 0.4)
    const name = (girl ? spare.women : spare.men).pop() ?? (girl ? girls[0] : men[0])
    return { as, name }
  })
}
export const parent = (k: Kin) => parents.includes(k.as) || k.as === 'grandmother'

export type Mind = {
  leans: Record<Leaning, number>
  holds: Record<Belief, number>
  born: { leans: Record<Leaning, number>; holds: Record<Belief, number> }
  past: Past
  purse: number
  recent: import('./feelings').Feeling[]
  lasting: import('./feelings').Feeling[]
  core: import('./feelings').Core[]
  swing?: { day: number; morale: number; strain: number }
  nickname?: { name: string; by: number; day: number; why: string; from?: number }
  making?: import('./works').Making
  skill?: number
}

export function makeMind(s: Soldier, traits: Traits | undefined, seed = 0): Mind {
  const d = dealer(seed, s.id + 1, 0x3a7f1)
  const { facets, values } = identityOf(s, seed)
  const v = s.character ?? disposition(s, seed)
  const from = (n: number, weight: number) => (n - 50) * weight
  const trait = (k: keyof Traits) => ((traits?.[k] ?? 11) - 11.5) * 1.6
  const pull: Partial<Record<Leaning, number>> = {
    Temper: from(v.Initiative, 0.25) + from(facets.Candor, 0.2) - trait('coping'),
    Gloom: from(v.Sensitivity, 0.35) - from(facets.Warmth, 0.2),
    Envy: from(facets.Pride, 0.4) + trait('ambition') * 0.6,
    Greed: trait('ambition') * 0.6 - trait('loyalty') * 0.5,
    Spite: from(facets.Steadfastness, 0.45) - from(v.Empathy, 0.25),
    Gratitude: from(facets.Steadfastness, 0.3) + from(v.Empathy, 0.3),
    Mischief: from(facets.Warmth, 0.25) - from(facets.Steadfastness, 0.2),
    Nosiness: from(facets.Curiosity, 0.6),
    Guile: from(facets.Candor, -0.45) - trait('professionalism') * 0.4,
    Daring: from(v.Initiative, 0.5) + trait('proneness') * 0.5,
    Stubbornness: from(facets.Steadfastness, 0.3) + from(facets.Pride, 0.3),
    Suspicion: from(facets.Warmth, -0.3) - from(v.Cooperation, 0.3),
    Tidiness: trait('professionalism') * 0.8 + from(facets.Steadfastness, 0.15),
    Tenderness: from(v.Empathy, 0.55),
    Fancy: from(facets.Curiosity, 0.3) + from(v.Sensitivity, 0.2),
    Thirst: trait('proneness') * 0.6 - trait('professionalism') * 0.4,
    Generosity: from(facets.Warmth, 0.4) + trait('loyalty') * 0.4,
    Duty: trait('professionalism') + trait('loyalty') * 0.5,
  }
  const turning = Math.floor(d.rng() * turnings.length)
  const event = turnings[turning]
  // Two rolls lean towards the middle. A few traits are then pushed to the
  // edge, so nobody is only average and no two men are odd in the same way.
  const marked = new Set(d.shuffle(leaningNames).slice(0, 4))
  const leans = Object.fromEntries(
    leaningNames.map((k) => {
      let n = 50 + (d.rng() + d.rng() - 1) * 34 + (pull[k] ?? 0) + (event.leans[k] ?? 0)
      if (marked.has(k)) n += Math.sign(n - 50 || 1) * (14 + d.rng() * 16)
      return [k, Math.round(clamp(n, 3, 97))]
    }),
  ) as Record<Leaning, number>
  const taught: Lean = {
    Rank: trait('professionalism') + (values.includes('Loyalty') ? 6 : 0),
    Money: from(leans.Greed, 0.3),
    Mercy: from(leans.Tenderness, 0.4) + (values.includes('Fairness') ? 6 : 0),
    Truth: from(facets.Candor, 0.4) - from(leans.Guile, 0.3),
    Comrades: from(v.Cooperation, 0.4) + (values.includes('Fellowship') ? 10 : 0),
    War: values.includes('Courage') ? 10 : 0,
    Home: s.origin === 'Drevnik' ? 22 : 0,
    Side: { 'United States': -16, Poland: -14, Bulgaria: 14, Mali: 8 }[s.origin] ?? 0,
  }
  const held = new Set(d.shuffle(beliefNames).slice(0, 5))
  const holds = Object.fromEntries(
    beliefNames.map((k) => {
      const spread = held.has(k) ? 34 : 12
      const n = (d.rng() + d.rng() - 1) * spread * 1.5 + (taught[k] ?? 0) + (event.holds[k] ?? 0)
      return [k, Math.round(clamp(n, -48, 48)) || 0]
    }),
  ) as Record<Belief, number>
  const secret = d.rng() < 0.72 ? d.pick(secretKinds) : undefined
  return {
    leans,
    holds,
    born: { leans: { ...leans }, holds: { ...holds } },
    past: {
      kin: family(s, d),
      turning,
      ...(secret ? { secret } : {}),
      fear: d.pick(fears),
      quirk: Math.floor(d.rng() * quirks.length),
      told: {},
    },
    purse: Math.round(30 + d.rng() * 60),
    recent: [],
    lasting: [],
    core: [],
  }
}

// Middling traits say nothing. List only what a stranger would notice, the
// strongest first.
export function marks(m: Mind, limit = 7) {
  return leaningNames
    .map((k) => ({ k, n: m.leans[k], edge: Math.abs(m.leans[k] - 50) }))
    .filter((r) => r.edge >= 18)
    .sort((a, b) => b.edge - a.edge || a.k.localeCompare(b.k))
    .slice(0, limit)
    .map(({ k, n }) => ({
      key: k,
      n,
      label: leanings[k][n > 50 ? 1 : 0],
      text: leanings[k][n > 50 ? 3 : 2],
    }))
}
export const convictionsOf = (m: Mind) =>
  beliefNames
    .filter((k) => Math.abs(m.holds[k]) >= firm)
    .sort((a, b) => Math.abs(m.holds[b]) - Math.abs(m.holds[a]) || a.localeCompare(b))
    .map((k) => ({ key: k, n: m.holds[k], text: beliefs[k][m.holds[k] > 0 ? 'towards' : 'against'] }))
export const relation = (k: Kin) => 'his ' + k.as + ' ' + k.name

export const bend = (m: Mind, k: Leaning, by: number) => {
  // A man changes, but the boy he was stays within reach.
  const start = m.born.leans[k]
  const before = m.leans[k]
  m.leans[k] = clamp(before + by, Math.max(2, start - 26), Math.min(98, start + 26))
  return m.leans[k] - before
}
export const persuade = (m: Mind, k: Belief, by: number) => {
  const before = m.holds[k]
  m.holds[k] = clamp(before + by, -50, 50)
  return m.holds[k] - before
}
