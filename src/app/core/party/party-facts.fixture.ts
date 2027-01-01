// The stories of the three steps of three real plays, from the simulator of story S3a, with what the
// page reads of them for its comparison and its usual course (no links, deeds or Hit Points):
//   close: four heroes of level 5 against a Young Black Dragon and a Wyvern (the fights of CLOSE_50)
//   big:   six heroes against three Hill Giants, four Ogres and six Worgs
//   lost:  three heroes against an Ancient Gold Dragon and four Balors
// A fact is "kind|a|b|the fights of each row of the ladder", a row of the course
// "what|who|deed|round|fights"; a node is its counts, then its turns by row of the ladder.

const FIELDS = [
  'came',
  'acted',
  'attacked',
  'helpedOnly',
  'helped',
  'other',
  'lost',
  'down',
  'dead',
  'struckBack',
  'wentDownFights',
  'firstDownRoundSum',
  'downBeforeFirstTurnFights',
  'broughtDown',
  'fallen',
];

const numbers = (text: string) => text.split(',').map(Number);
const rows = (text: string) =>
  text
    .trim()
    .split('\n')
    .map((row) => row.split('|'));

function step(raw: {
  ladder: number[];
  rounds: { sum: number; min: number; max: number };
  endedIn: Record<'won' | 'lost' | 'undecided', Record<string, number>>;
  nodes: string;
  facts: string;
  course: string;
}) {
  const nodes = Object.fromEntries(
    rows(raw.nodes).map(([id, counts, firstTurn]) => {
      const values = numbers(counts);
      const named = Object.fromEntries(FIELDS.map((field, i) => [field, values[i]]));
      return [id, { ...named, firstTurn: numbers(firstTurn) }];
    }),
  );
  const facts = rows(raw.facts).map(([kind, a, b, n]) => ({ kind, a, b, n: numbers(n) }));
  const course = rows(raw.course).map(([what, who, deed, round, fights]) => ({
    what,
    who: who || null,
    deed: deed || null,
    round: +round,
    fights: +fights,
  }));
  return { ...raw, nodes, facts, course };
}

export const CLOSE_SIDES = {
  party: [
    ['Brakka', 'fighter', 5],
    ['Sister Wren', 'cleric', 5],
    ['Orlo', 'wizard', 5],
    ['Nim', 'rogue', 5],
  ],
  enemies: [
    ['young-black-dragon', 1],
    ['wyvern', 1],
  ],
};

export const CLOSE_STEPS = [
  step({
    ladder: [14, 11, 5, 0, 20, 0],
    rounds: { sum: 311, min: 2, max: 10 },
    endedIn: {
      won: { '5': 1, '6': 10, '7': 15, '9': 3, '10': 1 },
      lost: { '2': 1, '3': 4, '4': 3, '5': 4, '6': 3, '7': 2, '8': 2, '10': 1 },
      undecided: {},
    },
    nodes: `
hero|291,252,224,0,0,28,0,34,5,55,44,159,0,17,86|14,11,5,0,20,0
hero-2|278,236,226,10,135,0,0,38,4,4,27,114,0,13,29|14,11,5,0,20,0
hero-3|285,248,248,0,0,0,0,30,7,9,28,110,0,14,41|14,11,5,0,20,0
hero-4|297,261,261,0,0,0,0,33,3,17,24,84,0,24,32|14,11,5,0,20,0
young-black-dragon|291,204,184,0,0,20,70,0,17,97,30,192,0,152,30|14,11,5,0,20,0
wyvern|280,132,88,0,0,44,39,0,109,43,38,153,0,36,38|14,11,5,0,20,0`,
    facts: `
open|hero-4|Shortbow|14,11,5,0,20,0
landed|hero-4|Shortbow|13,8,5,0,19,0
open|hero-2|Guiding Bolt|11,8,5,0,20,0
before|hero|wyvern|10,11,4,0,15,0
before|hero-4|wyvern|11,9,4,0,16,0
open|hero-3|Hypnotic Pattern|14,8,5,0,9,0
landed|hero-3|Hypnotic Pattern|14,8,4,0,9,0
before|hero-3|wyvern|9,7,5,0,12,0
before|hero-4|young-black-dragon|11,9,4,0,9,0
landed|hero-2|Guiding Bolt|9,7,4,0,11,0
before|hero-2|wyvern|6,7,3,0,13,0
open|young-black-dragon|Acid Breath|11,9,4,0,4,0
landed|young-black-dragon|Acid Breath|11,9,4,0,4,0
before|hero|young-black-dragon|12,9,3,0,4,0
open|hero|Javelin|5,2,0,0,17,0
before|hero-3|young-black-dragon|10,6,5,0,2,0
caught2|hero-3|Hypnotic Pattern|6,4,4,0,4,0
open|hero-3|Fireball|0,3,0,0,11,0
landed|hero|Javelin|1,2,0,0,11,0
landed|hero-3|Fireball|0,3,0,0,11,0
caught2|hero-3|Fireball|0,3,0,0,11,0
before|hero-2|young-black-dragon|2,6,1,0,3,0
open|wyvern|Bite|4,0,3,0,1,0
open|hero-2|Sacred Flame|3,3,0,0,0,0
landed|hero-2|Sacred Flame|1,2,0,0,0,0
landed|wyvern|Bite|1,0,2,0,0,0
open|young-black-dragon|Rend|1,0,1,0,0,0
landed|young-black-dragon|Rend|1,0,0,0,0,0
caught2|young-black-dragon|Acid Breath|0,0,0,0,1,0`,
    course: `
bigDeed|hero-2|Guiding Bolt|1|44
bigDeed|hero-3|Hypnotic Pattern|1|36
firstTurn|hero-4||1|22
lostTurn|young-black-dragon||1|17
bigDeed|hero-3|Fireball|1|14
bigDeed|young-black-dragon|Acid Breath|1|14
firstTurn|young-black-dragon||1|12
wentDown|hero||1|7
lostTurn|wyvern||1|7
bigDeed|hero-2|Healing Word|1|6
firstTurn|hero||1|5
firstTurn|wyvern||1|5
firstTurn|hero-3||1|4
broughtBackUp|hero||1|3
firstTurn|hero-2||1|2
bigDeed|hero-3|Fireball|2|28
lostTurn|young-black-dragon||2|26
bigDeed|hero-2|Guiding Bolt|2|24
bigDeed|hero-2|Healing Word|2|21
bigDeed|young-black-dragon|Acid Breath|2|15
lostTurn|wyvern||2|14
wentDown|hero-3||2|10
bigDeed|hero-3|Hypnotic Pattern|2|10
wentDown|hero||2|8
wentDown|hero-4||2|7
broughtBackUp|hero||2|7
wentDown|hero-2||2|6
broughtBackUp|hero-3||2|6
bigDeed|hero-3|Scorching Ray|2|4
bigDeed|hero-3|Scorching Ray|3|36
bigDeed|hero-2|Healing Word|3|23
lostTurn|young-black-dragon||3|19
wentDown|hero||3|16
oneBroughtDown|wyvern||3|16
lastBroughtDown|wyvern||3|16
bigDeed|hero-2|Guiding Bolt|3|14
bigDeed|young-black-dragon|Acid Breath|3|14
wentDown|hero-4||3|10
broughtBackUp|hero||3|8
lostTurn|wyvern||3|8
wentDown|hero-3||3|7
wentDown|hero-2||3|4
broughtBackUp|hero-4||3|4
ended|||3|4
broughtBackUp|hero-3||3|2
bigDeed|hero-3|Hypnotic Pattern|3|2
bigDeed|hero-3|Shield|3|2
bigDeed|hero-3|Scorching Ray|4|34
bigDeed|hero-2|Healing Word|4|26
bigDeed|young-black-dragon|Acid Breath|4|15
wentDown|hero||4|14
broughtBackUp|hero||4|14
oneBroughtDown|wyvern||4|14
lastBroughtDown|wyvern||4|14
lostTurn|young-black-dragon||4|8
lostTurn|wyvern||4|7
bigDeed|hero-2|Guiding Bolt|4|7
wentDown|hero-2||4|5
wentDown|hero-3||4|5
bigDeed|hero-2|Cure Wounds|4|4
wentDown|hero-4||4|3
broughtBackUp|hero-4||4|3
ended|||4|3
killed|hero-3||4|2
broughtBackUp|hero-3||4|2
bigDeed|hero-3|Scorching Ray|5|35
bigDeed|hero-2|Healing Word|5|21
bigDeed|young-black-dragon|Acid Breath|5|19
wentDown|hero||5|15
wentDown|hero-2||5|9
broughtBackUp|hero||5|9
wentDown|hero-3||5|7
wentDown|hero-4||5|7
oneBroughtDown|young-black-dragon||5|5
lastBroughtDown|young-black-dragon||5|5
bigDeed|hero-2|Guiding Bolt|5|5
ended|||5|5
bigDeed|hero-3|Shield|5|4
lostTurn|wyvern||5|3
bigDeed|hero-2|Cure Wounds|5|3
killed|hero-2||5|2
broughtBackUp|hero-4||5|2
bigDeed|hero-2|Healing Word|6|17
ended|||6|13
wentDown|hero||6|12
bigDeed|hero-3|Burning Hands|6|10
broughtBackUp|hero||6|8
oneBroughtDown|young-black-dragon||6|8
lastBroughtDown|young-black-dragon||6|8
wentDown|hero-3||6|5
bigDeed|young-black-dragon|Acid Breath|6|5
bigDeed|hero-3|Scorching Ray|6|4
wentDown|hero-4||6|3
broughtBackUp|hero-3||6|3
wentDown|hero-2||6|2
broughtBackUp|hero-4||6|2
oneBroughtDown|wyvern||6|2
lastBroughtDown|wyvern||6|2
bigDeed|hero-2|Cure Wounds|6|2
bigDeed|hero-2|Guiding Bolt|6|2
hurtAllStanding|young-black-dragon|Acid Breath|6|2
ended|||7|17
oneBroughtDown|young-black-dragon||7|12
lastBroughtDown|young-black-dragon||7|12
wentDown|hero||7|9
bigDeed|hero-2|Healing Word|7|8
bigDeed|young-black-dragon|Acid Breath|7|6
broughtBackUp|hero||7|5
wentDown|hero-3||7|3
oneBroughtDown|wyvern||7|3
lastBroughtDown|wyvern||7|3
bigDeed|hero-3|Burning Hands|7|3
wentDown|hero-4||7|2
broughtBackUp|hero-3||7|2
bigDeed|hero-3|Shield|7|2
wentDown|hero-3||8|4
wentDown|hero||8|3
bigDeed|hero-3|Burning Hands|8|3
bigDeed|young-black-dragon|Acid Breath|8|3
wentDown|hero-2||8|2
broughtBackUp|hero||8|2
bigDeed|hero-2|Healing Word|8|2
ended|||8|2
ended|||9|3
oneBroughtDown|young-black-dragon||9|2
lastBroughtDown|young-black-dragon||9|2
ended|||10|2`,
  }),
  step({
    ladder: [53, 16, 10, 0, 71, 0],
    rounds: { sum: 902, min: 3, max: 11 },
    endedIn: {
      won: { '4': 1, '5': 14, '6': 24, '7': 22, '8': 15, '9': 2, '11': 1 },
      lost: { '3': 8, '4': 21, '5': 16, '6': 9, '7': 5, '8': 7, '9': 3, '10': 1, '11': 1 },
      undecided: {},
    },
    nodes: `
hero|827,684,608,0,0,76,3,122,18,139,133,435,0,33,259|53,16,10,0,71,0
hero-2|818,640,615,25,360,0,0,164,14,13,85,309,0,35,95|53,16,10,0,71,0
hero-3|816,681,681,0,0,0,0,114,21,21,87,334,0,44,116|53,16,10,0,71,0
hero-4|847,730,730,0,0,0,0,106,11,63,87,341,0,71,111|53,16,10,0,71,0
young-black-dragon|846,638,573,0,0,65,168,0,40,271,81,497,0,477,81|53,16,10,0,71,0
wyvern|805,394,244,0,0,150,106,0,305,105,102,373,1,104,102|52,16,10,0,71,0`,
    facts: `
open|hero-4|Shortbow|53,16,10,0,71,0
open|hero-2|Guiding Bolt|48,16,9,0,66,0
landed|hero-4|Shortbow|53,14,9,0,63,0
before|hero-4|wyvern|39,9,5,0,57,0
open|hero-3|Hypnotic Pattern|47,14,9,0,38,0
before|hero|wyvern|40,12,6,0,50,0
landed|hero-2|Guiding Bolt|36,9,5,0,45,0
before|hero-4|young-black-dragon|46,8,6,0,32,0
landed|hero-3|Hypnotic Pattern|43,14,9,0,24,0
before|hero-2|wyvern|30,9,5,0,45,0
before|hero-3|wyvern|26,10,5,0,46,0
open|young-black-dragon|Acid Breath|43,10,7,0,22,0
landed|young-black-dragon|Acid Breath|43,10,7,0,22,0
before|hero|young-black-dragon|43,10,5,0,21,0
open|hero|Javelin|11,7,7,0,51,0
before|hero-2|young-black-dragon|31,9,4,0,22,0
before|hero-3|young-black-dragon|29,9,6,0,16,0
landed|hero|Javelin|7,5,2,0,33,0
open|hero-3|Fireball|6,2,1,0,33,0
landed|hero-3|Fireball|6,2,1,0,33,0
caught2|hero-3|Fireball|6,2,1,0,33,0
caught2|hero-3|Hypnotic Pattern|23,8,5,0,4,0
open|hero-2|Sacred Flame|5,0,1,0,5,0
open|wyvern|Bite|5,4,1,0,1,0
landed|hero-2|Sacred Flame|4,0,0,0,3,0
caught2|young-black-dragon|Acid Breath|0,0,4,0,0,0
open|young-black-dragon|Rend|2,1,0,0,0,0
landed|wyvern|Bite|2,1,0,0,0,0
landed|young-black-dragon|Rend|2,0,0,0,0,0`,
    course: `
bigDeed|hero-2|Guiding Bolt|1|139
bigDeed|hero-3|Hypnotic Pattern|1|108
bigDeed|young-black-dragon|Acid Breath|1|48
firstTurn|hero-4||1|46
bigDeed|hero-3|Fireball|1|42
lostTurn|young-black-dragon||1|39
firstTurn|hero||1|35
firstTurn|young-black-dragon||1|30
firstTurn|hero-2||1|21
lostTurn|wyvern||1|19
wentDown|hero||1|18
firstTurn|hero-3||1|14
bigDeed|hero-2|Healing Word|1|11
broughtBackUp|hero||1|8
bigDeed|hero-3|Fireball|2|76
lostTurn|young-black-dragon||2|65
bigDeed|hero-2|Guiding Bolt|2|65
bigDeed|young-black-dragon|Acid Breath|2|62
bigDeed|hero-2|Healing Word|2|60
wentDown|hero||2|40
bigDeed|hero-3|Hypnotic Pattern|2|40
lostTurn|wyvern||2|33
wentDown|hero-3||2|32
wentDown|hero-2||2|29
broughtBackUp|hero||2|26
wentDown|hero-4||2|20
oneBroughtDown|wyvern||2|15
lastBroughtDown|wyvern||2|15
broughtBackUp|hero-3||2|11
bigDeed|hero-3|Scorching Ray|2|10
bigDeed|hero-3|Scorching Ray|3|98
bigDeed|hero-2|Healing Word|3|66
wentDown|hero||3|56
lostTurn|young-black-dragon||3|50
oneBroughtDown|wyvern||3|47
lastBroughtDown|wyvern||3|47
bigDeed|young-black-dragon|Acid Breath|3|46
broughtBackUp|hero||3|36
bigDeed|hero-2|Guiding Bolt|3|33
lostTurn|wyvern||3|28
wentDown|hero-4||3|24
wentDown|hero-3||3|21
wentDown|hero-2||3|20
broughtBackUp|hero-4||3|10
ended|||3|8
broughtBackUp|hero-3||3|7
bigDeed|hero-2|Cure Wounds|3|7
bigDeed|hero-3|Scorching Ray|4|95
bigDeed|hero-2|Healing Word|4|66
bigDeed|young-black-dragon|Acid Breath|4|52
wentDown|hero||4|50
broughtBackUp|hero||4|35
wentDown|hero-4||4|28
bigDeed|hero-2|Guiding Bolt|4|23
ended|||4|22
oneBroughtDown|wyvern||4|21
lastBroughtDown|wyvern||4|21
wentDown|hero-3||4|19
lostTurn|wyvern||4|18
wentDown|hero-2||4|17
lostTurn|young-black-dragon||4|12
broughtBackUp|hero-4||4|7
oneBroughtDown|young-black-dragon||4|7
lastBroughtDown|young-black-dragon||4|7
bigDeed|hero-3|Scorching Ray|5|77
bigDeed|hero-2|Healing Word|5|67
wentDown|hero||5|42
broughtBackUp|hero||5|35
ended|||5|30
bigDeed|young-black-dragon|Acid Breath|5|28
wentDown|hero-4||5|20
oneBroughtDown|young-black-dragon||5|20
lastBroughtDown|young-black-dragon||5|20
wentDown|hero-3||5|16
bigDeed|hero-3|Shield|5|9
wentDown|hero-2||5|7
lostTurn|wyvern||5|7
oneBroughtDown|wyvern||5|7
lastBroughtDown|wyvern||5|7
bigDeed|hero-2|Cure Wounds|5|7
bigDeed|hero-2|Healing Word|6|45
ended|||6|33
wentDown|hero||6|27
oneBroughtDown|young-black-dragon||6|21
lastBroughtDown|young-black-dragon||6|21
broughtBackUp|hero||6|16
bigDeed|hero-3|Burning Hands|6|16
bigDeed|young-black-dragon|Acid Breath|6|16
wentDown|hero-2||6|13
wentDown|hero-3||6|11
bigDeed|hero-3|Scorching Ray|6|11
broughtBackUp|hero-4||6|8
wentDown|hero-4||6|7
ended|||7|27
bigDeed|hero-2|Healing Word|7|18
oneBroughtDown|young-black-dragon||7|15
lastBroughtDown|young-black-dragon||7|15
wentDown|hero||7|13
bigDeed|young-black-dragon|Acid Breath|7|12
broughtBackUp|hero||7|11
wentDown|hero-3||7|10
bigDeed|hero-3|Burning Hands|7|10
wentDown|hero-4||7|8
oneBroughtDown|wyvern||7|7
lastBroughtDown|wyvern||7|7
ended|||8|22
oneBroughtDown|young-black-dragon||8|13
lastBroughtDown|young-black-dragon||8|13
wentDown|hero||8|11
bigDeed|hero-3|Burning Hands|8|7`,
  }),
  step({
    ladder: [108, 41, 15, 0, 136, 0],
    rounds: { sum: 1863, min: 3, max: 15 },
    endedIn: {
      won: { '5': 19, '6': 55, '7': 45, '8': 30, '9': 8, '10': 6, '11': 1 },
      lost: { '3': 20, '4': 29, '5': 35, '6': 16, '7': 14, '8': 15, '9': 3, '11': 3, '15': 1 },
      undecided: {},
    },
    nodes: `
hero|1721,1383,1208,0,0,175,19,278,41,300,282,893,0,87,580|108,41,15,0,136,0
hero-2|1691,1343,1299,43,823,1,0,324,24,21,163,587,0,71,181|108,41,15,0,136,0
hero-3|1679,1435,1435,0,0,0,0,208,36,49,162,612,0,75,208|108,41,15,0,136,0
hero-4|1760,1521,1521,0,0,0,0,222,17,112,169,678,0,154,196|108,41,15,0,136,0
young-black-dragon|1736,1273,1155,0,0,118,312,0,151,560,170,1034,0,947,170|108,41,15,0,136,0
wyvern|1676,781,493,0,0,288,318,0,577,240,217,875,1,218,217|107,41,15,0,136,0`,
    facts: `
open|hero-4|Shortbow|108,41,15,0,136,0
landed|hero-4|Shortbow|102,39,13,0,126,0
open|hero-2|Guiding Bolt|89,34,12,0,127,0
open|hero-3|Hypnotic Pattern|98,33,12,0,81,0
before|hero|wyvern|76,37,13,0,91,0
before|hero-4|wyvern|72,29,13,0,90,0
before|hero-4|young-black-dragon|84,27,13,0,65,0
landed|hero-3|Hypnotic Pattern|88,30,10,0,57,0
landed|hero-2|Guiding Bolt|62,24,6,0,90,0
open|young-black-dragon|Acid Breath|84,34,11,0,46,0
landed|young-black-dragon|Acid Breath|84,34,11,0,46,0
before|hero-3|wyvern|57,26,13,0,78,0
before|hero|young-black-dragon|83,35,12,0,43,0
before|hero-2|wyvern|57,25,9,0,82,0
open|hero|Javelin|34,5,3,0,97,0
before|hero-2|young-black-dragon|56,22,9,0,52,0
before|hero-3|young-black-dragon|65,23,10,0,32,0
caught2|hero-3|Hypnotic Pattern|47,13,5,0,22,0
landed|hero|Javelin|23,4,1,0,49,0
open|hero-3|Fireball|10,8,3,0,55,0
landed|hero-3|Fireball|10,8,3,0,55,0
caught2|hero-3|Fireball|10,8,3,0,55,0
open|wyvern|Bite|22,6,4,0,7,0
open|hero-2|Sacred Flame|19,7,3,0,9,0
landed|hero-2|Sacred Flame|15,3,2,0,6,0
landed|wyvern|Bite|9,2,0,0,3,0
open|young-black-dragon|Rend|6,2,0,0,1,0
caught2|young-black-dragon|Acid Breath|1,0,1,0,5,0
landed|young-black-dragon|Rend|2,1,0,0,1,0
open|wyvern|Sting|1,0,0,0,0,0`,
    course: `
bigDeed|hero-2|Guiding Bolt|1|262
bigDeed|hero-3|Hypnotic Pattern|1|224
bigDeed|young-black-dragon|Acid Breath|1|115
firstTurn|hero-4||1|107
bigDeed|hero-3|Fireball|1|76
lostTurn|young-black-dragon||1|70
firstTurn|hero||1|59
wentDown|hero||1|56
lostTurn|wyvern||1|56
firstTurn|young-black-dragon||1|53
firstTurn|hero-2||1|38
bigDeed|hero-2|Healing Word|1|38
broughtBackUp|hero||1|26
firstTurn|hero-3||1|22
firstTurn|wyvern||1|21
bigDeed|hero-3|Fireball|2|145
bigDeed|hero-2|Healing Word|2|133
lostTurn|young-black-dragon||2|125
bigDeed|young-black-dragon|Acid Breath|2|123
bigDeed|hero-2|Guiding Bolt|2|118
lostTurn|wyvern||2|95
bigDeed|hero-3|Hypnotic Pattern|2|76
wentDown|hero||2|67
wentDown|hero-3||2|65
broughtBackUp|hero||2|60
wentDown|hero-2||2|53
wentDown|hero-4||2|30
bigDeed|hero-3|Scorching Ray|2|29
broughtBackUp|hero-3||2|19
oneBroughtDown|wyvern||2|16
lastBroughtDown|wyvern||2|16
bigDeed|hero-3|Scorching Ray|3|209
bigDeed|hero-2|Healing Word|3|161
wentDown|hero||3|123
oneBroughtDown|wyvern||3|107
lastBroughtDown|wyvern||3|107
lostTurn|young-black-dragon||3|95
lostTurn|wyvern||3|83
bigDeed|young-black-dragon|Acid Breath|3|80
broughtBackUp|hero||3|71
bigDeed|hero-2|Guiding Bolt|3|52
wentDown|hero-4||3|43
wentDown|hero-2||3|37
wentDown|hero-3||3|29
ended|||3|20
bigDeed|hero-3|Scorching Ray|4|201
bigDeed|hero-2|Healing Word|4|148
wentDown|hero||4|113
bigDeed|young-black-dragon|Acid Breath|4|95
broughtBackUp|hero||4|84
lostTurn|wyvern||4|56
wentDown|hero-4||4|50
wentDown|hero-2||4|40
wentDown|hero-3||4|40
oneBroughtDown|wyvern||4|37
lastBroughtDown|wyvern||4|37
bigDeed|hero-2|Guiding Bolt|4|34
ended|||4|29
oneBroughtDown|young-black-dragon||4|26
lastBroughtDown|young-black-dragon||4|26
lostTurn|young-black-dragon||4|18
bigDeed|hero-3|Scorching Ray|5|174
bigDeed|hero-2|Healing Word|5|133
wentDown|hero||5|98
broughtBackUp|hero||5|69
bigDeed|young-black-dragon|Acid Breath|5|58
ended|||5|54
wentDown|hero-4||5|32
oneBroughtDown|young-black-dragon||5|29
lastBroughtDown|young-black-dragon||5|29
wentDown|hero-3||5|28
wentDown|hero-2||5|27
lostTurn|wyvern||5|20
bigDeed|hero-2|Guiding Bolt|5|16
broughtBackUp|hero-4||5|15
bigDeed|hero-2|Healing Word|6|101
ended|||6|71
wentDown|hero||6|64
broughtBackUp|hero||6|56
bigDeed|hero-3|Burning Hands|6|46
oneBroughtDown|young-black-dragon||6|41
lastBroughtDown|young-black-dragon||6|41
bigDeed|young-black-dragon|Acid Breath|6|41
bigDeed|hero-3|Scorching Ray|6|22
wentDown|hero-4||6|21
oneBroughtDown|wyvern||6|21
lastBroughtDown|wyvern||6|21
wentDown|hero-2||6|15
ended|||7|59
bigDeed|hero-2|Healing Word|7|49
oneBroughtDown|young-black-dragon||7|35
lastBroughtDown|young-black-dragon||7|35
wentDown|hero||7|34
broughtBackUp|hero||7|24
bigDeed|hero-3|Burning Hands|7|24
ended|||8|45
oneBroughtDown|young-black-dragon||8|21
lastBroughtDown|young-black-dragon||8|21
bigDeed|hero-2|Healing Word|8|20`,
  }),
];

export const BIG_SIDES = {
  party: [
    ['Hilde', 'barbarian', 5],
    ['Tamsin', 'bard', 5],
    ['Brother Ash', 'cleric', 5],
    ['Vex', 'warlock', 5],
    ['Ivo', 'sorcerer', 5],
    ['Sable', 'monk', 5],
  ],
  enemies: [
    ['hill-giant', 3],
    ['ogre', 4],
    ['worg', 6],
  ],
};

export const BIG_STEPS = [
  step({
    ladder: [36, 5, 5, 0, 4, 0],
    rounds: { sum: 219, min: 2, max: 8 },
    endedIn: {
      won: { '2': 2, '3': 11, '4': 11, '5': 13, '6': 7, '7': 1, '8': 1 },
      lost: { '3': 2, '4': 1, '6': 1 },
      undecided: {},
    },
    nodes: `
hero|201,170,160,0,0,10,0,31,0,40,21,41,0,113,59|36,5,5,0,4,0
hero-2|196,196,192,4,129,0,0,0,0,0,4,16,0,24,4|36,5,5,0,4,0
hero-3|199,192,192,0,117,0,0,7,0,1,5,18,0,34,6|36,5,5,0,4,0
hero-4|193,165,165,0,0,0,0,28,0,21,15,22,6,149,40|36,5,5,0,1,0
hero-5|203,196,196,0,0,0,0,7,0,6,4,11,0,233,4|36,5,5,0,4,0
hero-6|203,144,128,0,0,16,0,50,9,15,38,50,0,74,73|36,5,5,0,4,0
hill-giant|561,250,250,0,0,0,150,0,161,52,48,106,8,120,140|36,5,5,0,4,0
ogre|762,265,265,0,0,0,45,0,452,23,50,78,9,48,190|36,5,5,0,4,0
worg|1150,246,182,0,0,64,110,0,794,5,50,51,45,13,297|34,5,5,0,4,0`,
    facts: `
open|hero-5|Fireball|36,5,5,0,4,0
landed|hero-5|Fireball|36,5,5,0,4,0
caught2|hero-5|Fireball|36,5,5,0,4,0
open|hero-4|Fireball|36,5,5,0,1,0
landed|hero-4|Fireball|36,5,5,0,1,0
caught2|hero-4|Fireball|36,5,5,0,1,0
open|hero|Longsword|28,4,5,0,4,0
landed|hero|Longsword|27,4,4,0,4,0
open|hero-6|Unarmed Strike|26,5,2,0,3,0
open|hill-giant|Tree Club|26,1,4,0,2,0
open|hero-3|Guiding Bolt|23,2,3,0,2,0
open|hero-2|Hypnotic Pattern|27,1,0,0,0,0
landed|hero-2|Hypnotic Pattern|27,1,0,0,0,0
caught2|hero-2|Hypnotic Pattern|27,1,0,0,0,0
open|ogre|Javelin|20,4,1,0,2,0
landed|hero-6|Unarmed Strike|19,4,2,0,1,0
before|hero-6|hill-giant|19,1,3,0,3,0
landed|hill-giant|Tree Club|19,1,3,0,2,0
open|ogre|Greatclub|16,1,4,0,2,0
before|hero-6|ogre|17,0,4,0,2,0
open|worg|Bite|17,1,3,0,1,0
before|hero-3|hill-giant|14,2,4,0,2,0
before|hero-5|ogre|18,2,1,0,1,0
landed|hero-3|Guiding Bolt|16,2,2,0,0,0
before|hero-2|hill-giant|20,0,0,0,0,0
before|hero-5|hill-giant|17,1,1,0,1,0
open|hero-3|Sacred Flame|12,3,2,0,2,0
open|hero-2|Vicious Mockery|9,1,5,0,3,0
before|hero-2|ogre|17,1,0,0,0,0
open|hill-giant|Trash Lob|10,4,1,0,2,0
landed|worg|Bite|12,1,3,0,1,0
before|hero-3|ogre|10,2,3,0,2,0
before|hero|hill-giant|13,1,2,0,0,0
before|hero|ogre|11,2,2,0,1,0
landed|ogre|Greatclub|9,1,4,0,1,0
before|hero-4|hill-giant|15,0,0,0,0,0
before|hero-6|worg|10,0,4,0,1,0
landed|hero-2|Vicious Mockery|6,1,4,0,3,0
landed|hero-3|Sacred Flame|10,2,1,0,1,0
landed|ogre|Javelin|12,1,0,0,1,0
before|hero-5|worg|12,1,1,0,0,0
before|hero-4|ogre|13,0,0,0,0,0
landed|hill-giant|Trash Lob|5,4,1,0,2,0
before|hero-2|worg|10,0,0,0,1,0
before|hero-3|worg|4,0,3,0,1,0
before|hero|worg|5,1,1,0,0,0
before|hero-4|worg|5,0,0,0,0,0
open|hero|Handaxe|1,0,0,0,0,0
open|hero-2|Light Crossbow|0,1,0,0,0,0
open|hero-3|Mace|1,0,0,0,0,0
landed|hero|Handaxe|1,0,0,0,0,0
landed|hero-2|Light Crossbow|0,1,0,0,0,0
landed|hero-3|Mace|1,0,0,0,0,0`,
    course: `
bigDeed|hero|Rage|1|50
bigDeed|hero-5|Fireball|1|50
oneBroughtDown|worg||1|49
bigDeed|hero-4|Fireball|1|47
wentDown|hero-6||1|31
bigDeed|hero-3|Guiding Bolt|1|30
bigDeed|hero-2|Hypnotic Pattern|1|28
lostTurn|hill-giant||1|27
oneBroughtDown|ogre||1|24
bigDeed|hero-2|Healing Word|1|19
lostTurn|worg||1|18
bigDeed|hero-3|Healing Word|1|17
firstTurn|worg||1|15
lostTurn|ogre||1|14
broughtBackUp|hero-6||1|13
firstTurn|hero-6||1|9
wentDown|hero-4||1|8
oneBroughtDown|hill-giant||1|8
firstTurn|hero-5||1|7
firstTurn|hero-2||1|6
downBeforeFirstTurn|hero-4||1|6
broughtBackUp|hero-4||1|6
wentDown|hero||1|5
firstTurn|hero||1|4
firstTurn|hero-3||1|4
lastBroughtDown|worg||1|4
firstTurn|ogre||1|3
bigDeed|hero-2|Cure Wounds|1|3
firstTurn|hero-4||1|2
killed|hero-6||1|2
broughtBackUp|hero||1|2
oneBroughtDown|ogre||2|44
bigDeed|hero-3|Healing Word|2|41
bigDeed|hero-5|Fireball|2|40
bigDeed|hero-2|Healing Word|2|39
oneBroughtDown|worg||2|32
oneBroughtDown|hill-giant||2|28
lostTurn|hill-giant||2|27
lastBroughtDown|ogre||2|26
broughtBackUp|hero-6||2|24
wentDown|hero||2|18
wentDown|hero-6||2|18
lostTurn|worg||2|17
lastBroughtDown|worg||2|14
bigDeed|hero-4|Hex|2|14
bigDeed|hero-4|Hypnotic Pattern|2|14
wentDown|hero-4||2|13
broughtBackUp|hero-4||2|13
broughtBackUp|hero||2|12
bigDeed|hero-3|Guiding Bolt|2|9
bigDeed|hero-4|Fireball|2|9
lostTurn|ogre||2|6
bigDeed|hero-5|Scorching Ray|2|6
bigDeed|hero-5|Shield|2|5
bigDeed|hero|Rage|2|4
downBeforeFirstTurn|hero-4||2|3
killed|hero-6||2|3
wentDown|hero-5||2|2
lastBroughtDown|hill-giant||2|2
ended|||2|2
oneBroughtDown|hill-giant||3|32
bigDeed|hero-3|Healing Word|3|30
bigDeed|hero-2|Healing Word|3|28
bigDeed|hero-5|Scorching Ray|3|22
lostTurn|hill-giant||3|18
oneBroughtDown|ogre||3|17
broughtBackUp|hero||3|16
lostTurn|worg||3|16
oneBroughtDown|worg||3|15
lastBroughtDown|hill-giant||3|13
lastBroughtDown|ogre||3|13
ended|||3|13
wentDown|hero||3|11
lastBroughtDown|worg||3|10
bigDeed|hero-3|Guiding Bolt|3|10
bigDeed|hero|Rage|3|9
broughtBackUp|hero-4||3|8
broughtBackUp|hero-6||3|8
wentDown|hero-4||3|7
bigDeed|hero-5|Burning Hands|3|6
wentDown|hero-6||3|5
lostTurn|ogre||3|4
wentDown|hero-3||3|3
downBeforeFirstTurn|hero-4||3|2
wentDown|hero-2||3|2
bigDeed|hero-4|Hex|3|2
bigDeed|hero-5|Shield|3|2
oneBroughtDown|hill-giant||4|26
bigDeed|hero-2|Healing Word|4|21
bigDeed|hero-5|Scorching Ray|4|21
bigDeed|hero-3|Healing Word|4|18
lostTurn|worg||4|12
ended|||4|12
lostTurn|hill-giant||4|11
lastBroughtDown|hill-giant||4|11
oneBroughtDown|worg||4|10
wentDown|hero||4|9
broughtBackUp|hero||4|9
lastBroughtDown|worg||4|8
bigDeed|hero-3|Guiding Bolt|4|8
broughtBackUp|hero-6||4|5
oneBroughtDown|ogre||4|5
lastBroughtDown|ogre||4|4
wentDown|hero-4||4|3
wentDown|hero-6||4|3
lostTurn|ogre||4|3
bigDeed|hero|Rage|4|3
broughtBackUp|hero-4||4|2
bigDeed|hero-5|Burning Hands|4|2
oneBroughtDown|hill-giant||5|16
lastBroughtDown|hill-giant||5|14
bigDeed|hero-5|Scorching Ray|5|14
ended|||5|13
bigDeed|hero-2|Healing Word|5|11
lostTurn|worg||5|8
oneBroughtDown|worg||5|8
bigDeed|hero-3|Healing Word|5|8
lastBroughtDown|worg||5|7
bigDeed|hero-3|Guiding Bolt|5|7
broughtBackUp|hero||5|5
wentDown|hero||5|4
broughtBackUp|hero-4||5|2
broughtBackUp|hero-6||5|2
oneBroughtDown|ogre||5|2
lastBroughtDown|ogre||5|2
bigDeed|hero|Rage|5|2
ended|||6|8
oneBroughtDown|hill-giant||6|5
bigDeed|hero-2|Healing Word|6|5
oneBroughtDown|worg||6|4
lastBroughtDown|hill-giant||6|4
lastBroughtDown|worg||6|4
broughtBackUp|hero||6|3
bigDeed|hero-5|Scorching Ray|6|3
wentDown|hero||6|2
lostTurn|worg||6|2
bigDeed|hero-3|Healing Word|6|2
bigDeed|hero-2|Healing Word|7|2`,
  }),
  step({
    ladder: [106, 18, 17, 0, 9, 0],
    rounds: { sum: 612, min: 2, max: 8 },
    endedIn: {
      won: { '2': 11, '3': 34, '4': 49, '5': 30, '6': 14, '7': 2, '8': 1 },
      lost: { '3': 2, '4': 5, '5': 2 },
      undecided: {},
    },
    nodes: `
hero|556,501,473,0,0,28,2,51,2,126,51,99,0,354,147|106,18,17,0,9,0
hero-2|545,545,518,27,354,0,0,0,0,1,9,36,0,79,9|106,18,17,0,9,0
hero-3|546,537,535,2,349,0,1,8,0,3,9,29,0,90,9|106,18,17,0,9,0
hero-4|552,488,488,0,0,0,0,64,0,61,50,67,20,461,120|105,17,17,0,4,0
hero-5|550,520,520,0,0,0,0,30,0,22,21,47,1,650,25|106,18,17,0,8,0
hero-6|563,395,345,0,0,50,2,130,36,51,107,147,0,244,193|106,18,17,0,9,0
hill-giant|1561,706,705,0,0,1,381,0,474,160,148,316,25,305,432|105,18,17,0,9,0
ogre|2074,795,795,0,0,0,188,0,1091,67,145,236,26,135,571|104,18,17,0,9,0
worg|3162,731,528,0,0,203,293,0,2138,11,150,153,128,45,875|105,18,17,0,9,0`,
    facts: `
open|hero-5|Fireball|106,18,17,0,8,0
landed|hero-5|Fireball|106,18,17,0,8,0
caught2|hero-5|Fireball|106,18,17,0,8,0
open|hero-4|Fireball|102,16,17,0,4,0
landed|hero-4|Fireball|102,16,17,0,4,0
caught2|hero-4|Fireball|102,16,17,0,4,0
open|hero|Longsword|74,14,10,0,9,0
open|hero-6|Unarmed Strike|78,13,6,0,8,0
landed|hero|Longsword|69,14,10,0,7,0
open|hill-giant|Tree Club|71,7,13,0,2,0
landed|hero-6|Unarmed Strike|59,12,5,0,8,0
open|ogre|Javelin|59,10,4,0,8,0
open|hero-2|Hypnotic Pattern|70,3,5,0,1,0
landed|hero-2|Hypnotic Pattern|70,3,5,0,1,0
before|hero-6|hill-giant|58,6,13,0,2,0
caught2|hero-2|Hypnotic Pattern|69,3,5,0,1,0
open|hero-3|Guiding Bolt|61,6,5,0,3,0
open|hero-3|Sacred Flame|42,12,12,0,6,0
landed|hill-giant|Tree Club|55,6,7,0,2,0
open|ogre|Greatclub|45,8,13,0,1,0
before|hero-6|ogre|47,6,12,0,2,0
open|worg|Bite|46,6,11,0,2,0
before|hero-2|hill-giant|51,3,5,0,1,0
before|hero-3|hill-giant|45,5,4,0,3,0
before|hero-5|hill-giant|45,6,4,0,2,0
open|hill-giant|Trash Lob|34,11,4,0,7,0
before|hero-4|hill-giant|49,1,5,0,1,0
landed|hero-3|Sacred Flame|30,9,10,0,6,0
before|hero-2|ogre|48,4,2,0,1,0
landed|hero-3|Guiding Bolt|45,5,2,0,2,0
before|hero|hill-giant|44,3,6,0,0,0
open|hero-2|Vicious Mockery|25,8,11,0,6,0
before|hero|ogre|40,2,7,0,1,0
before|hero-3|ogre|40,3,4,0,3,0
before|hero-6|worg|31,6,11,0,2,0
before|hero-5|ogre|42,4,1,0,2,0
landed|hill-giant|Trash Lob|27,10,4,0,6,0
before|hero-4|ogre|37,2,5,0,2,0
landed|ogre|Greatclub|28,5,8,0,1,0
landed|hero-2|Vicious Mockery|20,7,9,0,5,0
landed|worg|Bite|25,3,9,0,1,0
landed|ogre|Javelin|27,4,2,0,3,0
before|hero-2|worg|24,3,1,0,1,0
before|hero-5|worg|23,4,2,0,0,0
before|hero-4|worg|23,1,3,0,0,0
before|hero|worg|20,1,3,0,0,0
before|hero-3|worg|18,2,2,0,2,0
open|hero|Handaxe|11,4,4,0,0,0
landed|hero|Handaxe|9,4,4,0,0,0
open|hero-2|Light Crossbow|7,1,1,0,1,0
landed|hero-2|Light Crossbow|6,1,1,0,1,0
open|hero-3|Mace|3,0,0,0,0,0
open|hero-4|Eldritch Blast|3,0,0,0,0,0
landed|hero-4|Eldritch Blast|3,0,0,0,0,0
open|hero-4|Hypnotic Pattern|0,1,0,0,0,0
landed|hero-3|Mace|1,0,0,0,0,0
landed|hero-4|Hypnotic Pattern|0,1,0,0,0,0
caught2|hero-4|Hypnotic Pattern|0,1,0,0,0,0`,
    course: `
bigDeed|hero|Rage|1|150
bigDeed|hero-5|Fireball|1|149
oneBroughtDown|worg||1|147
bigDeed|hero-4|Fireball|1|137
bigDeed|hero-2|Hypnotic Pattern|1|79
wentDown|hero-6||1|77
bigDeed|hero-3|Guiding Bolt|1|75
bigDeed|hero-3|Healing Word|1|65
lostTurn|hill-giant||1|61
bigDeed|hero-2|Healing Word|1|60
oneBroughtDown|ogre||1|58
lostTurn|worg||1|47
lostTurn|ogre||1|45
firstTurn|worg||1|43
firstTurn|hero-6||1|35
wentDown|hero-4||1|35
broughtBackUp|hero-6||1|33
broughtBackUp|hero-4||1|31
oneBroughtDown|hill-giant||1|25
firstTurn|hero-5||1|20
downBeforeFirstTurn|hero-4||1|20
firstTurn|hero-2||1|15
wentDown|hero||1|15
lastBroughtDown|worg||1|12
firstTurn|hero||1|11
bigDeed|hero-2|Cure Wounds|1|11
firstTurn|hero-3||1|8
firstTurn|hero-4||1|7
bigDeed|hero-5|Shield|1|7
oneBroughtDown|ogre||2|137
bigDeed|hero-3|Healing Word|2|123
bigDeed|hero-5|Fireball|2|123
oneBroughtDown|worg||2|119
bigDeed|hero-2|Healing Word|2|113
oneBroughtDown|hill-giant||2|99
lostTurn|hill-giant||2|89
lastBroughtDown|ogre||2|77
lastBroughtDown|worg||2|59
broughtBackUp|hero-6||2|56
bigDeed|hero-4|Hypnotic Pattern|2|48
bigDeed|hero-4|Fireball|2|47
wentDown|hero-6||2|46
lostTurn|worg||2|43
wentDown|hero||2|40
wentDown|hero-4||2|36
broughtBackUp|hero||2|34
broughtBackUp|hero-4||2|31
lostTurn|ogre||2|31
bigDeed|hero-4|Hex|2|25
bigDeed|hero-3|Guiding Bolt|2|21
lastBroughtDown|hill-giant||2|15
wentDown|hero-5||2|12
bigDeed|hero-5|Shield|2|12
bigDeed|hero|Rage|2|11
bigDeed|hero-5|Scorching Ray|2|11
ended|||2|11
killed|hero-6||2|9
downBeforeFirstTurn|hero-4||2|7
oneBroughtDown|hill-giant||3|107
bigDeed|hero-3|Healing Word|3|89
bigDeed|hero-2|Healing Word|3|87
bigDeed|hero-5|Scorching Ray|3|73
lostTurn|hill-giant||3|54
oneBroughtDown|ogre||3|51
lostTurn|worg||3|43
broughtBackUp|hero||3|41
oneBroughtDown|worg||3|38
lastBroughtDown|hill-giant||3|37
ended|||3|36
lastBroughtDown|ogre||3|32
wentDown|hero||3|30
bigDeed|hero-3|Guiding Bolt|3|29
broughtBackUp|hero-6||3|27
lastBroughtDown|worg||3|25
bigDeed|hero|Rage|3|24
wentDown|hero-6||3|19
broughtBackUp|hero-4||3|14
lostTurn|ogre||3|14
wentDown|hero-4||3|12
bigDeed|hero-5|Burning Hands|3|11
bigDeed|hero-2|Cure Wounds|3|7
oneBroughtDown|hill-giant||4|78
lastBroughtDown|hill-giant||4|55
ended|||4|54
bigDeed|hero-5|Scorching Ray|4|53
bigDeed|hero-2|Healing Word|4|42
bigDeed|hero-3|Healing Word|4|41
lostTurn|worg||4|29
bigDeed|hero-3|Guiding Bolt|4|28
oneBroughtDown|ogre||4|24
oneBroughtDown|worg||4|21
broughtBackUp|hero||4|18
lastBroughtDown|ogre||4|18
lastBroughtDown|worg||4|17
lostTurn|hill-giant||4|16
wentDown|hero||4|15
broughtBackUp|hero-4||4|12
broughtBackUp|hero-6||4|12
bigDeed|hero|Rage|4|12
wentDown|hero-6||4|11
wentDown|hero-4||4|9
lostTurn|ogre||4|7
oneBroughtDown|hill-giant||5|33
ended|||5|32
lastBroughtDown|hill-giant||5|28
oneBroughtDown|worg||5|21
bigDeed|hero-5|Scorching Ray|5|20
bigDeed|hero-2|Healing Word|5|19
bigDeed|hero-3|Healing Word|5|18
lastBroughtDown|worg||5|16
lostTurn|worg||5|15
bigDeed|hero-3|Guiding Bolt|5|14
oneBroughtDown|ogre||5|12
lastBroughtDown|ogre||5|12
broughtBackUp|hero-6||5|7
ended|||6|14
oneBroughtDown|worg||6|13
lastBroughtDown|worg||6|13
bigDeed|hero-3|Healing Word|6|8`,
  }),
  step({
    ladder: [245, 16, 26, 0, 13, 0],
    rounds: { sum: 1260, min: 2, max: 9 },
    endedIn: {
      won: { '2': 22, '3': 65, '4': 97, '5': 62, '6': 32, '7': 5, '8': 2, '9': 2 },
      lost: { '3': 1, '4': 6, '5': 2, '6': 3, '7': 1 },
      undecided: {},
    },
    nodes: `
hero|1130,1032,977,0,0,55,3,92,3,260,97,213,0,758,237|245,16,26,0,13,0
hero-2|1126,1126,1071,55,736,0,0,0,0,1,13,62,0,164,13|245,16,26,0,13,0
hero-3|1102,1081,1078,3,685,0,0,19,2,3,17,69,0,207,18|245,16,26,0,13,0
hero-4|1139,1011,1011,0,0,0,0,124,4,95,79,101,33,834,205|245,16,26,0,5,0
hero-5|1136,1091,1091,0,0,0,0,45,0,21,18,48,1,1304,21|245,16,26,0,12,0
hero-6|1173,853,735,0,0,118,28,244,48,127,217,295,0,532,419|245,16,26,0,13,0
hill-giant|3188,1343,1342,0,0,1,807,0,1038,287,292,620,56,542,867|243,16,26,0,13,0
ogre|4251,1575,1575,0,0,0,400,0,2276,110,295,451,51,240,1163|244,16,26,0,13,0
worg|6562,1495,1111,0,0,384,611,0,4456,31,300,303,248,101,1769|239,16,26,0,13,0`,
    facts: `
open|hero-5|Fireball|245,16,26,0,12,0
landed|hero-5|Fireball|245,16,26,0,12,0
caught2|hero-5|Fireball|245,16,26,0,12,0
open|hero-4|Fireball|239,16,26,0,4,0
landed|hero-4|Fireball|239,16,26,0,4,0
caught2|hero-4|Fireball|239,16,26,0,4,0
open|hero|Longsword|170,13,17,0,13,0
landed|hero|Longsword|163,13,16,0,11,0
open|hero-6|Unarmed Strike|169,11,8,0,11,0
open|hill-giant|Tree Club|160,9,20,0,3,0
landed|hero-6|Unarmed Strike|141,8,7,0,8,0
before|hero-6|hill-giant|133,7,19,0,3,0
open|ogre|Javelin|128,9,11,0,11,0
before|hero-6|ogre|124,8,19,0,3,0
open|hero-2|Hypnotic Pattern|137,6,5,0,0,0
open|hero-3|Guiding Bolt|133,6,7,0,2,0
landed|hero-2|Hypnotic Pattern|137,6,5,0,0,0
landed|hill-giant|Tree Club|121,9,15,0,3,0
caught2|hero-2|Hypnotic Pattern|137,6,5,0,0,0
open|hero-3|Sacred Flame|105,10,19,0,7,0
open|ogre|Greatclub|116,7,15,0,2,0
open|worg|Bite|109,7,18,0,3,0
before|hero-5|hill-giant|108,6,14,0,3,0
before|hero-2|hill-giant|116,4,6,0,0,0
before|hero-4|hill-giant|109,7,5,0,1,0
before|hero-4|ogre|101,8,8,0,2,0
open|hero-2|Vicious Mockery|79,9,16,0,11,0
landed|hero-3|Sacred Flame|83,9,14,0,7,0
landed|hero-3|Guiding Bolt|101,6,3,0,2,0
before|hero-5|ogre|90,4,13,0,5,0
open|hill-giant|Trash Lob|83,7,6,0,10,0
before|hero-2|ogre|94,3,7,0,1,0
before|hero-6|worg|79,5,18,0,3,0
before|hero|hill-giant|90,7,7,0,0,0
before|hero-3|hill-giant|83,3,6,0,2,0
before|hero|ogre|74,6,6,0,0,0
before|hero-3|ogre|69,4,8,0,4,0
landed|hero-2|Vicious Mockery|56,7,14,0,6,0
landed|ogre|Greatclub|65,3,10,0,1,0
landed|worg|Bite|62,3,12,0,2,0
landed|hill-giant|Trash Lob|59,5,3,0,8,0
landed|ogre|Javelin|60,6,4,0,5,0
before|hero-2|worg|64,0,2,0,0,0
before|hero-5|worg|52,2,6,0,1,0
before|hero-4|worg|53,1,3,0,1,0
before|hero-3|worg|37,0,5,0,1,0
before|hero|worg|33,3,3,0,0,0
open|hero|Handaxe|30,1,7,0,0,0
landed|hero|Handaxe|29,1,7,0,0,0
open|hero-2|Light Crossbow|9,0,2,0,1,0
open|hero-3|Mace|7,0,0,0,4,0
landed|hero-2|Light Crossbow|9,0,2,0,0,0
landed|hero-3|Mace|6,0,0,0,4,0
open|hero-4|Eldritch Blast|5,0,0,0,0,0
landed|hero-4|Eldritch Blast|5,0,0,0,0,0
open|hero-4|Hypnotic Pattern|1,0,0,0,1,0
landed|hero-4|Hypnotic Pattern|1,0,0,0,1,0
caught2|hero-4|Hypnotic Pattern|1,0,0,0,1,0`,
    course: `
bigDeed|hero|Rage|1|300
bigDeed|hero-5|Fireball|1|299
oneBroughtDown|worg||1|297
bigDeed|hero-4|Fireball|1|284
wentDown|hero-6||1|159
bigDeed|hero-2|Hypnotic Pattern|1|148
bigDeed|hero-3|Guiding Bolt|1|148
oneBroughtDown|ogre||1|146
bigDeed|hero-3|Healing Word|1|136
bigDeed|hero-2|Healing Word|1|127
lostTurn|hill-giant||1|124
lostTurn|worg||1|97
firstTurn|worg||1|89
firstTurn|hero-6||1|82
broughtBackUp|hero-6||1|79
lostTurn|ogre||1|78
wentDown|hero-4||1|59
broughtBackUp|hero-4||1|51
oneBroughtDown|hill-giant||1|48
firstTurn|hero-2||1|36
downBeforeFirstTurn|hero-4||1|33
firstTurn|hero-5||1|29
bigDeed|hero-2|Cure Wounds|1|25
lastBroughtDown|worg||1|23
firstTurn|hero-4||1|21
wentDown|hero||1|18
firstTurn|hero||1|16
bigDeed|hero-5|Shield|1|15
oneBroughtDown|ogre||2|272
bigDeed|hero-5|Fireball|2|259
bigDeed|hero-3|Healing Word|2|238
bigDeed|hero-2|Healing Word|2|226
oneBroughtDown|worg||2|207
oneBroughtDown|hill-giant||2|197
lostTurn|hill-giant||2|196
broughtBackUp|hero-6||2|152
lastBroughtDown|ogre||2|151
bigDeed|hero-4|Hypnotic Pattern|2|127
lastBroughtDown|worg||2|102
lostTurn|worg||2|100
wentDown|hero-6||2|97
lostTurn|ogre||2|78
bigDeed|hero-4|Fireball|2|71
wentDown|hero||2|69
broughtBackUp|hero||2|61
wentDown|hero-4||2|56
broughtBackUp|hero-4||2|55
bigDeed|hero-4|Hex|2|48
bigDeed|hero-3|Guiding Bolt|2|45
lastBroughtDown|hill-giant||2|27
bigDeed|hero-5|Scorching Ray|2|22
ended|||2|22
killed|hero-6||2|16
bigDeed|hero-5|Shield|2|16
oneBroughtDown|hill-giant||3|224
bigDeed|hero-5|Scorching Ray|3|171
bigDeed|hero-3|Healing Word|3|163
bigDeed|hero-2|Healing Word|3|156
lostTurn|hill-giant||3|128
oneBroughtDown|ogre||3|102
oneBroughtDown|worg||3|87
lostTurn|worg||3|86
lastBroughtDown|hill-giant||3|79
bigDeed|hero-3|Guiding Bolt|3|72
lastBroughtDown|ogre||3|66
ended|||3|66
lastBroughtDown|worg||3|61
broughtBackUp|hero-6||3|59
broughtBackUp|hero||3|53
lostTurn|ogre||3|51
wentDown|hero||3|44
bigDeed|hero|Rage|3|43
wentDown|hero-6||3|41
broughtBackUp|hero-4||3|28
wentDown|hero-4||3|25
bigDeed|hero-5|Burning Hands|3|22
oneBroughtDown|hill-giant||4|157
bigDeed|hero-5|Scorching Ray|4|115
ended|||4|103
lastBroughtDown|hill-giant||4|101
bigDeed|hero-2|Healing Word|4|90
bigDeed|hero-3|Healing Word|4|89
lostTurn|worg||4|56
oneBroughtDown|ogre||4|54
oneBroughtDown|worg||4|49
bigDeed|hero-3|Guiding Bolt|4|45
lastBroughtDown|worg||4|42
lastBroughtDown|ogre||4|40
lostTurn|hill-giant||4|36
broughtBackUp|hero||4|32
wentDown|hero||4|28
bigDeed|hero|Rage|4|28
broughtBackUp|hero-6||4|25
lostTurn|ogre||4|22
broughtBackUp|hero-4||4|15
oneBroughtDown|hill-giant||5|74
lastBroughtDown|hill-giant||5|67
ended|||5|64
bigDeed|hero-5|Scorching Ray|5|48
bigDeed|hero-2|Healing Word|5|47
bigDeed|hero-3|Healing Word|5|40
oneBroughtDown|worg||5|39
lostTurn|worg||5|35
lastBroughtDown|worg||5|29
bigDeed|hero-3|Guiding Bolt|5|26
broughtBackUp|hero||5|19
oneBroughtDown|ogre||5|18
wentDown|hero||5|16
ended|||6|35
oneBroughtDown|worg||6|25
bigDeed|hero-2|Healing Word|6|25
lastBroughtDown|worg||6|24`,
  }),
];

export const LOST_SIDES = {
  party: [
    ['Ginger', 'ranger', 5],
    ['Wizard 1', 'wizard', 5],
    ['Paladin 1', 'paladin', 5],
  ],
  enemies: [
    ['ancient-gold-dragon', 1],
    ['balor', 4],
  ],
};

export const LOST_STEPS = [
  step({
    ladder: [0, 0, 0, 0, 46, 4],
    rounds: { sum: 52, min: 1, max: 2 },
    endedIn: { won: {}, lost: { '1': 48, '2': 2 }, undecided: {} },
    nodes: `
hero|23,17,17,0,0,0,4,2,0,0,50,51,33,0,55|0,0,0,0,15,2
hero-2|21,3,3,0,0,0,15,3,0,0,50,50,47,0,51|0,0,0,0,3,0
hero-3|18,9,2,7,7,0,9,0,0,0,50,51,41,0,50|0,0,0,0,7,2
ancient-gold-dragon|50,50,50,0,0,0,0,0,0,4,0,0,0,150,0|0,0,0,0,46,4
balor|96,96,6,0,0,90,0,0,0,1,0,0,0,6,0|0,0,0,0,36,2`,
    facts: `
open|ancient-gold-dragon|Fire Breath|0,0,0,0,44,4
landed|ancient-gold-dragon|Fire Breath|0,0,0,0,44,4
caught2|ancient-gold-dragon|Fire Breath|0,0,0,0,44,4
before|hero|ancient-gold-dragon|0,0,0,0,19,3
before|hero-2|ancient-gold-dragon|0,0,0,0,18,2
before|hero-3|ancient-gold-dragon|0,0,0,0,16,2
open|hero|Longbow|0,0,0,0,15,2
before|hero|balor|0,0,0,0,11,3
before|hero-2|balor|0,0,0,0,6,0
before|hero-3|balor|0,0,0,0,2,2
open|hero-2|Ray of Frost|0,0,0,0,3,0
landed|hero|Longbow|0,0,0,0,2,1
open|balor|Flame Whip|0,0,0,0,2,0
open|hero-3|Javelin|0,0,0,0,2,0
landed|balor|Flame Whip|0,0,0,0,2,0
open|ancient-gold-dragon|Rend|0,0,0,0,1,0
open|ancient-gold-dragon|Weakening Breath|0,0,0,0,1,0
landed|ancient-gold-dragon|Rend|0,0,0,0,1,0
landed|ancient-gold-dragon|Weakening Breath|0,0,0,0,1,0
landed|hero-3|Javelin|0,0,0,0,1,0
caught2|ancient-gold-dragon|Weakening Breath|0,0,0,0,1,0`,
    course: `
wentDown|hero-2||1|50
wentDown|hero||1|49
wentDown|hero-3||1|49
bigDeed|ancient-gold-dragon|Fire Breath|1|48
hurtAllStanding|ancient-gold-dragon|Fire Breath|1|48
ended|||1|48
downBeforeFirstTurn|hero-2||1|47
killed|hero-2||1|44
bigDeed|ancient-gold-dragon|Banish|1|41
downBeforeFirstTurn|hero-3||1|40
bigDeed|ancient-gold-dragon|Guiding Bolt|1|36
downBeforeFirstTurn|hero||1|33
firstTurn|balor||1|26
killed|hero||1|21
bigDeed|hero|Hunter's Mark|1|17
lostTurn|hero-2||1|15
killed|hero-3||1|14
firstTurn|ancient-gold-dragon||1|12
firstTurn|hero||1|9
lostTurn|hero-3||1|9
bigDeed|hero-3|Cure Wounds|1|7
broughtBackUp|hero||1|5
lostTurn|hero||1|4
firstTurn|hero-2||1|3
bigDeed|hero-2|Shield|1|3
bigDeed|ancient-gold-dragon|Weakening Breath|1|2
ended|||2|2`,
  }),
  step({
    ladder: [0, 0, 0, 0, 143, 7],
    rounds: { sum: 157, min: 1, max: 2 },
    endedIn: { won: {}, lost: { '1': 143, '2': 7 }, undecided: {} },
    nodes: `
hero|100,76,76,0,0,0,9,14,1,2,150,153,77,0,166|0,0,0,0,74,1
hero-2|73,12,12,0,0,0,53,6,2,0,150,152,138,0,151|0,0,0,0,11,1
hero-3|68,37,10,27,27,0,30,1,0,0,150,154,113,0,150|0,0,0,0,36,1
ancient-gold-dragon|151,151,151,0,0,0,0,0,0,19,0,0,0,444,0|0,0,0,0,143,7
balor|328,328,24,0,0,304,0,0,0,1,0,0,0,23,0|0,0,0,0,118,7`,
    facts: `
open|ancient-gold-dragon|Fire Breath|0,0,0,0,122,7
landed|ancient-gold-dragon|Fire Breath|0,0,0,0,122,7
caught2|ancient-gold-dragon|Fire Breath|0,0,0,0,122,7
before|hero|ancient-gold-dragon|0,0,0,0,91,3
open|hero|Longbow|0,0,0,0,74,1
before|hero-2|ancient-gold-dragon|0,0,0,0,65,2
before|hero-3|ancient-gold-dragon|0,0,0,0,65,1
before|hero|balor|0,0,0,0,44,0
landed|hero|Longbow|0,0,0,0,31,1
before|hero-2|balor|0,0,0,0,17,1
open|balor|Flame Whip|0,0,0,0,11,1
open|hero-2|Ray of Frost|0,0,0,0,11,1
before|hero-3|balor|0,0,0,0,11,0
open|hero-3|Javelin|0,0,0,0,9,1
open|ancient-gold-dragon|Weakening Breath|0,0,0,0,9,0
landed|ancient-gold-dragon|Weakening Breath|0,0,0,0,9,0
open|ancient-gold-dragon|Guiding Bolt|0,0,0,0,8,0
landed|ancient-gold-dragon|Guiding Bolt|0,0,0,0,8,0
landed|balor|Flame Whip|0,0,0,0,7,1
landed|hero-2|Ray of Frost|0,0,0,0,8,0
caught2|ancient-gold-dragon|Weakening Breath|0,0,0,0,6,0
landed|hero-3|Javelin|0,0,0,0,4,1
open|ancient-gold-dragon|Rend|0,0,0,0,4,0
landed|ancient-gold-dragon|Rend|0,0,0,0,3,0`,
    course: `
wentDown|hero-2||1|148
wentDown|hero||1|147
wentDown|hero-3||1|146
ended|||1|143
downBeforeFirstTurn|hero-2||1|136
bigDeed|ancient-gold-dragon|Banish|1|135
bigDeed|ancient-gold-dragon|Fire Breath|1|129
hurtAllStanding|ancient-gold-dragon|Fire Breath|1|129
killed|hero-2||1|125
bigDeed|ancient-gold-dragon|Guiding Bolt|1|115
downBeforeFirstTurn|hero-3||1|111
firstTurn|balor||1|77
downBeforeFirstTurn|hero||1|77
bigDeed|hero|Hunter's Mark|1|75
killed|hero||1|71
lostTurn|hero-2||1|53
firstTurn|hero||1|40
lostTurn|hero-3||1|29
killed|hero-3||1|24
bigDeed|hero-3|Cure Wounds|1|22
firstTurn|ancient-gold-dragon||1|17
broughtBackUp|hero||1|16
firstTurn|hero-2||1|12
bigDeed|ancient-gold-dragon|Weakening Breath|1|10
lostTurn|hero||1|9
bigDeed|hero-2|Shield|1|9
bigDeed|hero-3|Divine Smite|1|8
ended|||2|7`,
  }),
  step({
    ladder: [0, 0, 0, 0, 282, 18],
    rounds: { sum: 306, min: 1, max: 2 },
    endedIn: { won: {}, lost: { '1': 294, '2': 6 }, undecided: {} },
    nodes: `
hero|204,146,146,0,0,0,35,23,0,1,300,302,159,0,325|0,0,0,0,136,9
hero-2|125,15,15,0,0,0,99,9,2,0,300,300,285,0,303|0,0,0,0,12,3
hero-3|133,75,15,60,60,0,52,6,0,0,300,304,225,0,301|0,0,0,0,74,1
ancient-gold-dragon|300,300,300,0,0,0,0,0,0,44,0,0,0,902,0|0,0,0,0,282,18
balor|604,604,27,0,0,577,0,0,0,1,0,0,0,27,0|0,0,0,0,232,17`,
    facts: `
open|ancient-gold-dragon|Fire Breath|0,0,0,0,254,18
landed|ancient-gold-dragon|Fire Breath|0,0,0,0,254,18
caught2|ancient-gold-dragon|Fire Breath|0,0,0,0,252,16
before|hero|ancient-gold-dragon|0,0,0,0,185,13
open|hero|Longbow|0,0,0,0,136,9
before|hero-3|ancient-gold-dragon|0,0,0,0,121,5
before|hero-2|ancient-gold-dragon|0,0,0,0,112,7
before|hero|balor|0,0,0,0,105,7
landed|hero|Longbow|0,0,0,0,56,3
before|hero-2|balor|0,0,0,0,30,4
before|hero-3|balor|0,0,0,0,34,0
open|hero-2|Ray of Frost|0,0,0,0,12,3
open|hero-3|Javelin|0,0,0,0,15,0
open|ancient-gold-dragon|Guiding Bolt|0,0,0,0,14,0
landed|ancient-gold-dragon|Guiding Bolt|0,0,0,0,13,0
open|ancient-gold-dragon|Weakening Breath|0,0,0,0,12,0
landed|ancient-gold-dragon|Weakening Breath|0,0,0,0,12,0
open|balor|Flame Whip|0,0,0,0,7,3
landed|balor|Flame Whip|0,0,0,0,7,3
landed|hero-3|Javelin|0,0,0,0,7,0
caught2|ancient-gold-dragon|Weakening Breath|0,0,0,0,7,0
landed|hero-2|Ray of Frost|0,0,0,0,3,0
open|ancient-gold-dragon|Rend|0,0,0,0,2,0
landed|ancient-gold-dragon|Rend|0,0,0,0,2,0`,
    course: `
wentDown|hero-2||1|300
wentDown|hero||1|298
wentDown|hero-3||1|296
ended|||1|294
downBeforeFirstTurn|hero-2||1|285
bigDeed|ancient-gold-dragon|Banish|1|273
bigDeed|ancient-gold-dragon|Fire Breath|1|272
hurtAllStanding|ancient-gold-dragon|Fire Breath|1|268
killed|hero-2||1|252
bigDeed|ancient-gold-dragon|Guiding Bolt|1|234
downBeforeFirstTurn|hero-3||1|223
downBeforeFirstTurn|hero||1|159
bigDeed|hero|Hunter's Mark|1|145
firstTurn|balor||1|141
killed|hero||1|135
lostTurn|hero-2||1|99
firstTurn|hero||1|91
killed|hero-3||1|53
lostTurn|hero-3||1|52
bigDeed|hero-3|Cure Wounds|1|38
lostTurn|hero||1|35
firstTurn|ancient-gold-dragon||1|33
broughtBackUp|hero||1|25
bigDeed|hero-3|Bless|1|22
firstTurn|hero-3||1|20
firstTurn|hero-2||1|15`,
  }),
];
