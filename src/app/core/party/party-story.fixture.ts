// The stories of the three steps of one real play, from the simulator of S1: four heroes of level 5 against a
// Young Black Dragon and a Wyvern. Only the fields the page reads.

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
const node = (...counts: number[]) =>
  Object.fromEntries(FIELDS.map((field, i) => [field, counts[i]]));

export const CLOSE_50 = {
  ladder: [14, 11, 5, 0, 20, 0],
  rounds: { sum: 311, min: 2, max: 10 },
  endedIn: {
    won: { '5': 1, '6': 10, '7': 15, '9': 3, '10': 1 },
    lost: { '2': 1, '3': 4, '4': 3, '5': 4, '6': 3, '7': 2, '8': 2, '10': 1 },
    undecided: {},
  },
  nodes: {
    hero: node(291, 252, 224, 0, 0, 28, 0, 34, 5, 55, 44, 159, 0, 17, 86),
    'hero-2': node(278, 236, 226, 10, 135, 0, 0, 38, 4, 4, 27, 114, 0, 13, 29),
    'hero-3': node(285, 248, 248, 0, 0, 0, 0, 30, 7, 9, 28, 110, 0, 14, 41),
    'hero-4': node(297, 261, 261, 0, 0, 0, 0, 33, 3, 17, 24, 84, 0, 24, 32),
    'young-black-dragon': node(291, 204, 184, 0, 0, 20, 70, 0, 17, 97, 30, 192, 0, 152, 30),
    wyvern: node(280, 132, 88, 0, 0, 44, 39, 0, 109, 43, 38, 153, 0, 36, 38),
  },
};

export const CLOSE_150 = {
  ladder: [53, 16, 10, 0, 71, 0],
  rounds: { sum: 902, min: 3, max: 11 },
  endedIn: {
    won: { '4': 1, '5': 14, '6': 24, '7': 22, '8': 15, '9': 2, '11': 1 },
    lost: { '3': 8, '4': 21, '5': 16, '6': 9, '7': 5, '8': 7, '9': 3, '10': 1, '11': 1 },
    undecided: {},
  },
  nodes: {
    hero: node(827, 684, 608, 0, 0, 76, 3, 122, 18, 139, 133, 435, 0, 33, 259),
    'hero-2': node(818, 640, 615, 25, 360, 0, 0, 164, 14, 13, 85, 309, 0, 35, 95),
    'hero-3': node(816, 681, 681, 0, 0, 0, 0, 114, 21, 21, 87, 334, 0, 44, 116),
    'hero-4': node(847, 730, 730, 0, 0, 0, 0, 106, 11, 63, 87, 341, 0, 71, 111),
    'young-black-dragon': node(846, 638, 573, 0, 0, 65, 168, 0, 40, 271, 81, 497, 0, 477, 81),
    wyvern: node(805, 394, 244, 0, 0, 150, 106, 0, 305, 105, 102, 373, 1, 104, 102),
  },
};

export const CLOSE_300 = {
  ladder: [108, 41, 15, 0, 136, 0],
  rounds: { sum: 1863, min: 3, max: 15 },
  endedIn: {
    won: { '5': 19, '6': 55, '7': 45, '8': 30, '9': 8, '10': 6, '11': 1 },
    lost: { '3': 20, '4': 29, '5': 35, '6': 16, '7': 14, '8': 15, '9': 3, '11': 3, '15': 1 },
    undecided: {},
  },
  nodes: {
    hero: node(1721, 1383, 1208, 0, 0, 175, 19, 278, 41, 300, 282, 893, 0, 87, 580),
    'hero-2': node(1691, 1343, 1299, 43, 823, 1, 0, 324, 24, 21, 163, 587, 0, 71, 181),
    'hero-3': node(1679, 1435, 1435, 0, 0, 0, 0, 208, 36, 49, 162, 612, 0, 75, 208),
    'hero-4': node(1760, 1521, 1521, 0, 0, 0, 0, 222, 17, 112, 169, 678, 0, 154, 196),
    'young-black-dragon': node(
      1736,
      1273,
      1155,
      0,
      0,
      118,
      312,
      0,
      151,
      560,
      170,
      1034,
      0,
      947,
      170,
    ),
    wyvern: node(1676, 781, 493, 0, 0, 288, 318, 0, 577, 240, 217, 875, 1, 218, 217),
  },
};
