// These belong to the service histories in attributes.ts. A callsign change
// doesn't change a man's past. Later recruits have their own five backgrounds.
import type { Soldier } from './model'

type Voice = {
  war: string
  fire: string
  wound: string
  purpose: string
}

const originals: Voice[] = [
  {
    // Voss
    war: 'My first section bought me this map case. The brass corners have worn right through two sets of maps. I wonder who’ll be drawing the borders on the third.',
    fire: 'I used to make the lads find north in the dark. Down there with my nose in the dirt I couldn’t have told you which way we’d come.',
    wound:
      'I tried to give an order and all that came out was a little cough. So that’s how much a section can depend on one man.',
    purpose:
      'On the way back I caught myself giving a lesson again. Showed them how to find the road if I go down. I’d missed teaching.',
  },
  {
    // Hayes
    war: 'My kid brother thinks I fix sets for a living. I do, sometimes. Anyway the money gets there on Fridays.',
    fire: 'Funny what cuts through. All that racket and I could hear my own teeth knock together like a loose plug.',
    wound:
      'First thing I thought was, who knows where to send my brother’s money? Hell of a thing to have to ask somebody.',
    purpose:
      'I think I’ll tell my brother a little more about the job. I’ve finally got a bit I’d like him to hear.',
  },
  {
    // Cole
    war: 'The boys from my first crew still write to me. Half of them reckon I’m a fool to be here. The other half want the address.',
    fire: 'I used to walk behind the recruits bawling at them to keep their heads up. Owe a few of those boys an apology.',
    wound:
      'Had a lovely little speech for a lad who’d got himself hit. Couldn’t remember a bloody word of it when it was my turn.',
    purpose:
      'There’s a bit for the next letter to my old crew. They’ll know exactly what it cost to get that right.',
  },
  {
    // Petric
    war: 'Everybody’s got a name for this war. Back at the workshop we just called it the week the orders stopped coming in.',
    fire: 'For a second it was the mill starting up. That first hard clatter before the belts catch. God, I wanted it to be the mill.',
    wound:
      'All those years on the border, and somebody finally puts a hole in me this close to home. Don’t tell my people till I can go myself.',
    purpose:
      'I’d like to take you round the workshop one day. Show you what all this ground is good for when we’ve finished fighting over it.',
  },
  {
    // Orlov
    war: 'I used to put a tick by a town when the first train got through. I’m rubbing out more ticks than I make lately.',
    fire: 'You can feel a bad rail joint through your boots. I could feel the shooting that way. Even with my ears ringing I knew it hadn’t stopped.',
    wound:
      'Put my hand to it and thought, that’ll hold till the next station. We were nowhere near a railway.',
    purpose:
      'I put a tick in my book tonight. First one in a while. Left room beside it for the date the trains come back.',
  },
  {
    // Aubert
    war: 'Three intakes of young men I trained. Every time a new lot arrives here I find myself looking for familiar faces and hoping like hell.',
    fire: 'I went through the names of every boat for sale in the harbour. Even the ugly little green one. Anything to keep my head where it was.',
    wound:
      'Well, there goes the money for an outboard. Don’t laugh. The thought of rowing all winter kept me quite angry enough to live.',
    purpose:
      'I was going to take the boat out alone when I got home. Might be room aboard for one or two of this lot after all.',
  },
  {
    // Park
    war: 'At a match I knew the name of the man either side of me. We’d have tea after. I miss knowing who else is on the range.',
    fire: 'My hands used to stop shaking the minute I picked up a pair of tweezers. I’ve had the back off this watch an hour.',
    wound:
      'Father always asked about the other men when he was sick. Now I understand. I could use some news that isn’t about me.',
    purpose:
      'For once I can write to Father about the men here without having to leave the end of the story out.',
  },
  {
    // Berg
    war: 'We brought people off the mountain for free. I’ve never quite worked out how I came to charge by the day down here.',
    fire: 'The lid on my compass kept tapping. I put my thumb on it so they wouldn’t hear. Imagine, with all that going on.',
    wound:
      'I know the questions they ask to see if you’re still with them. I was trying to think of the answers before anybody asked.',
    purpose:
      'Felt like coming down off the mountain with somebody’s weight on your shoulder. Tired all through and glad of it.',
  },
  {
    // Costa
    war: 'My cousins say there’ll be good money hauling brick when this is over. I wish they’d stop sounding so pleased about it.',
    fire: 'You know when the back wheels go and there’s a second before you know if they’ll grip? It was that second for a very long time.',
    wound:
      'There’s a lorry at home with my share still owing on it. I kept trying to work out what the cousins would get for my share.',
    purpose:
      'I won’t mind driving this road again. Might even slow down and point the place out to my cousins.',
  },
  {
    // Traoré
    war: 'The nurse who trained me wants to know what to send. I can fill a whole page and still have to write “more” at the bottom.',
    fire: 'I found my fingers on my own wrist. The count was so fast I thought I’d picked up somebody else’s pulse as well.',
    wound:
      'All the times I’ve said “Just a little pressure here.” Somebody ought to have told me what a liar I was.',
    purpose:
      'I’ve started a fresh sheet for the nurse. Just for today I can tell her what we managed with what we had.',
  },
  {
    // Novak
    war: 'A bridge takes a hundred men most of a year. You can pay two men to drop it before breakfast. Guess which job pays better.',
    fire: 'I was digging my thumbnail into the stock. Made a little crescent. I keep running my thumb over it to see if it’s really there.',
    wound:
      'I’ve a half-finished swallow in my pocket. Thought what a shame it would be if somebody found it and took it for a fish.',
    purpose:
      'I think I’ll finish that little bird tonight. Might give it to one of the boys if I can do it without making a speech.',
  },
  {
    // Nasser
    war: 'I asked the bookseller to keep the price in pencil. At this rate I’ll have enough for the clinic before I can afford the books.',
    fire: 'I could picture the handles of a stretcher so clearly I had to open my hands to see what I was holding.',
    wound:
      'A man on a stretcher sees mostly chins. I’ll remember to bend down a bit more next time I take one end.',
    purpose:
      'I’ve added a book on convalescence to the list. I’m used to handing people over. I’d like to know what comes after.',
  },
  {
    // Reid
    war: 'Kids put the cricket scores in the post. By the time I get them I know who won. Read every blessed run just the same.',
    fire: 'Tried to name the whole side in batting order. Got stuck on the openers. My youngest would have been disgusted.',
    wound:
      'I’ve written “small scratch” three times and torn it up three times. Bloody kids can smell a lie from the other side of the world.',
    purpose:
      'Same feeling as the floods, when the last little boat came in. You find you’ve got breath enough to shout for somebody else.',
  },
  {
    // Reed
    war: 'On the docks if I didn’t like the look of a load I could walk away. My roommate keeps asking why I don’t do that here.',
    fire: 'I wanted a steel door between me and that noise. Kept thinking of those big sliding ones down at the docks.',
    wound:
      'Don’t let my roommate get hold of the story before I get home. By the time he tells it I’ll have died twice.',
    purpose:
      'That’s one I can tell back at the docks. They’ll say it took the whole gang to do it. They’ll be right.',
  },
  {
    // Ryan
    war: 'I’ve got a roll of film in here from before the fighting. I’m saving the last frame for the day the road opens both ways.',
    fire: 'Every time I shut an eye to look down the sights the other one filled with water. Try explaining that to a shooting coach.',
    wound:
      'My first thought was for the camera. I know. It was a damn sight easier to look for a hole in that.',
    purpose:
      'Nearly used that last frame today. I’d like to remember the looks on their faces when it was done.',
  },
  {
    // Kral
    war: 'I surveyed roads through country like this. These days a good road is the first thing the locals learn to stay off.',
    fire: 'Kept seeing the little red survey flags we used to plant. One every ten metres. I’d have given a lot to gain one flag.',
    wound:
      'On winter patrol you’d keep a man talking so he wouldn’t drift off. I started telling myself the names of all the passes.',
    purpose:
      'I got out the old survey pencils. Drew the way back for the next lot. Saves them finding out the hard way.',
  },
]

const later: Voice[] = [
  {
    war: 'My uncle says he can hold my place till harvest. He said that last harvest too.',
    fire: 'I kept wishing I could roll under a lorry and look up at something I knew how to fix.',
    wound:
      'My uncle still works with two stiff fingers. I was working out which bits of his job I could still do.',
    purpose:
      'Uncle used to say you could tell a good crew by the way they packed up together. He’d like this bunch.',
  },
  {
    war: 'I send the old section postcards of places I’ve been. Getting harder to find one that looks anything like the place now.',
    fire: 'There’s a postcard in my pocket with the ink rubbed off one corner. I had it in my fist the whole time.',
    wound:
      'I can hear the old section now. Send us a picture of the other fellow. I don’t think I will.',
    purpose:
      'I’ve got something worth putting on the back of a card for once. Going to need very small writing.',
  },
  {
    war: 'On nights at the freight yard you could tell what a town needed by what came off the wagons. Here it’s wire and more wire.',
    fire: 'Sounded like a whole rake of wagons shunting loose. I could almost see the sparks off the wheels.',
    wound: 'There’s a bench at the yard for men on light duties. I used to think they had it easy.',
    purpose:
      'Maybe I’ll get that depot one day. If I do, I know the sort of men I want on the night shift.',
  },
  {
    war: 'Look at this rescue party photograph. We’re all grinning because nobody needed us that day. Haven’t had many days like that here.',
    fire: 'I went flat on my pay book. There’s a crease right across the faces in the photograph now.',
    wound:
      'I’d have been a rotten patient for the old rescue party. Kept wanting to tell people how to do their jobs.',
    purpose:
      'I’m going to need a second photograph for the pay book. Get us all together before the light goes.',
  },
  {
    war: 'My family have kept a stool for me behind the counter. I’ve a feeling I’ll be serving their grandchildren by the time I sit on it.',
    fire: 'I could hear the little bell over the shop door. I knew it was my ears ringing. I still wanted to look up.',
    wound:
      'I turned down a good desk and a warm office for this. My family are going to enjoy that part.',
    purpose: 'First time in months I haven’t thought about that desk job on the way back.',
  },
]

export function personalVoice(s: Soldier) {
  const cycle = Math.floor(s.id / 16)
  return cycle ? later[(s.face + cycle) % later.length] : originals[s.face]
}
