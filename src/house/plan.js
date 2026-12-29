// The house, traced from floor_plans/main_floor.jpg and floor_plans/lower_floor.jpg.
//
// Everything horizontal is in the plan images' own pixels, so any number here can be checked by hovering
// the drawing. Both sheets share one origin and one scale: 16.67 px per foot, which reproduces the room
// sizes printed on them. Plan "up" is the rear of the house (-z), plan "down" is the street (+z).
// Heights are NOT on the plans; they are the assumptions in HEIGHTS.

export const PX_PER_FT = 16.67;
export const M = 0.3048 / PX_PER_FT; // metres per plan pixel
export const X = (px) => (px - 515.5) * M;
export const Z = (py) => (py - 640) * M;

export const HEIGHTS = {
  cut: 1.35, // where an opened level is sliced, as on a floor plan
  floor: 0.34, // floor structure between the two levels
  lower: 2.6, // lower floor, floor to ceiling
  main: 2.75, // main floor, floor to ceiling
  riser: 0.196, // 15 risers, counted from the two stair runs drawn
  garageStep: 0.16, // the step drawn at the garage's house door
};
export const MAIN_Y = HEIGHTS.lower + HEIGHTS.floor;

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// ---- openings, by position along their wall ----
const win = (a, b, n = 1, sill = 0.9, head = 2.2) => ({ t: 'win', a, b, n, sill, head });
const cased = (a, b, head = 2.2) => ({ t: 'cased', a, b, head });
// a door leaf hangs on `hinge` (one end of the opening) and stands open towards `tip`, as drawn
const door = (a, b, hinge, tip, o = {}) => ({ t: 'door', a, b, hinge, tip, head: 2.06, ...o });
const pocket = (a, b, ...leaves) => ({ t: 'pocket', a, b, leaves, head: 2.06 });
const wall = (x0, y0, x1, y1, open = [], out = null) => ({ x0, y0, x1, y1, open, out });

// ------------------------------------------------------------------ main floor
const mainWalls = [
  // exterior, clockwise from the kitchen corner. `out` is the weather side.
  wall(47, 249, 52, 1086, [win(502, 541, 1, 1.15), win(611, 650, 1, 1.15), win(912, 951, 1, 1.15)], '-x'),
  wall(47, 249, 354, 254, [cased(107, 156, 2.2), win(203, 244, 1, 1.1)], '-z'),
  wall(349, 216, 354, 254, [], '-x'),
  wall(349, 216, 717, 223, [win(375, 457, 2, 0.45, 2.35), win(492, 574, 2, 0.45, 2.35), win(610, 690, 2, 0.45, 2.35)], '-z'),
  wall(712, 216, 717, 254, [], '+x'),
  wall(700, 249, 984, 254, [win(820, 916, 2, 0.75)], '-z'),
  wall(979, 249, 984, 785, [win(343, 406, 2, 0.95), win(517, 586, 2, 1.0)], '+x'),
  wall(437, 780, 984, 785, [
    win(494, 507, 1, 0.12, 2.1),
    door(508, 558, 508, [542, 743], { ext: 'front' }),
    win(559, 574, 1, 0.12, 2.1),
    win(642, 724, 2, 0.75), win(828, 906, 2, 1.0),
  ], '+z'),
  wall(444, 779, 449, 1086, [door(813, 857, 857, [412, 826], { ext: 'plain' })], '+x'),
  wall(47, 1080, 449, 1086, [{ t: 'garage', a: 82, b: 231, head: 2.25 }, { t: 'garage', a: 265, b: 415, head: 2.25 }], '+z'),
  // sunroom
  wall(65, 9, 70, 251, [win(50, 91, 1, 0.45, 2.35), win(96, 180, 2, 0.45, 2.35), win(185, 225, 1, 0.45, 2.35)], '-x'),
  wall(269, 9, 274, 251, [win(50, 91, 1, 0.45, 2.35), win(96, 180, 2, 0.45, 2.35)], '+x'),
  wall(65, 14, 274, 20, [win(92, 121, 1, 0.45, 2.35), win(128, 210, 2, 0.45, 2.35), win(217, 246, 1, 0.45, 2.35)], '-z'),

  // interior
  wall(349, 254, 354, 396),
  wall(360, 216, 365, 254), wall(349, 249, 365, 254),
  wall(700, 216, 705, 254),
  wall(47, 472, 90, 478), wall(84, 472, 90, 495), wall(47, 489, 182, 495),
  wall(164, 469, 170, 495), wall(163, 469, 182, 474),
  wall(177, 469, 182, 729, [door(519, 559, 519, [146, 549]), door(608, 652, 608, [145, 640])]),
  wall(177, 506, 287, 511), wall(269, 469, 275, 511), wall(282, 469, 287, 511), wall(269, 469, 287, 474),
  wall(47, 595, 182, 601), wall(47, 724, 182, 730),
  wall(177, 712, 443, 717, [door(225, 273, 273, [238, 677])]),
  wall(287, 567, 293, 717, [door(584, 618, 618, [263, 593]), { t: 'double', a: 634, b: 701, head: 2.06, tips: [[263, 657], [263, 677]] }]),
  wall(287, 623, 332, 628), wall(327, 567, 332, 717), wall(287, 567, 489, 573),
  wall(327, 704, 366, 709), wall(360, 704, 365, 717),
  wall(437, 704, 443, 785), wall(437, 704, 483, 709),
  wall(477, 704, 482, 785, [door(721, 762, 762, [512, 733])]),
  wall(582, 567, 587, 785, [pocket(631, 714, [631, 652], [693, 714])]),
  wall(582, 567, 806, 572, [door(737, 769, 769, [747, 594])]),
  wall(779, 567, 784, 785),
  wall(717, 495, 722, 572, [door(512, 554, 554, [766, 554])]),
  wall(700, 495, 984, 500, [cased(743, 795), pocket(846, 887, [867, 887])]),
  wall(800, 495, 806, 582), wall(779, 577, 843, 582),
  wall(779, 648, 984, 653, [door(847, 887, 847, [876, 682])]),
  wall(734, 249, 739, 500),
  // living-room fireplace and the chases beside it
  wall(700, 324, 739, 329), wall(700, 336, 739, 341), wall(700, 324, 705, 341),
  wall(700, 408, 739, 413), wall(700, 420, 739, 425), wall(700, 408, 705, 425),
  wall(700, 483, 739, 489), wall(700, 483, 705, 500),
];

// hollow spaces between double walls, capped in plaster instead of black
const mainChases = [
  [354, 223, 360, 249], [705, 223, 712, 249], [52, 478, 84, 489], [170, 474, 177, 489], [275, 474, 282, 506],
  [705, 329, 734, 336], [705, 413, 734, 420], [705, 489, 734, 495], [332, 709, 360, 712], [784, 572, 800, 577],
];

const mainRooms = [
  { id: 'kitchen', name: 'Kitchen', kind: 'kitchen', size: ['17′-8″', '13′-1″'], box: [52, 254, 349, 472],
    poly: [[52, 254], [349, 254], [349, 469], [170, 469], [164, 469], [164, 489], [90, 489], [90, 472], [52, 472]],
    notes: ['Range on the left wall, sink under the rear window', 'Island in the middle', 'Wide opening to the sunroom'] },
  { id: 'dining', name: 'Dining', kind: 'living', size: ['10′-0″', '18′-8″'], box: [354, 254, 527, 566],
    poly: [[365, 223], [527, 223], [527, 567], [354, 567], [354, 254], [365, 254]],
    notes: ['Oval table for six', 'Open to the living room', 'Rear window bay'] },
  { id: 'living', name: 'Living', kind: 'living', size: ['10′-0″', '18′-8″'], box: [527, 254, 700, 566],
    poly: [[527, 223], [700, 223], [700, 500], [717, 500], [717, 567], [527, 567]],
    notes: ['Fireplace between built-in cabinets', 'Two rear window pairs', 'Sofa and three armchairs'] },
  { id: 'sunroom', name: 'Sunroom', kind: 'hall', size: ['11′-10″', '13′-8″'], box: [70, 20, 269, 249], poly: rect(70, 20, 269, 249),
    notes: ['Windows on three sides', 'Round table for four', 'Opens from the kitchen'] },
  { id: 'mbr', name: 'Master bedroom', kind: 'bedroom', size: ['14′-5″', '14′-5″'], box: [739, 254, 979, 495], poly: rect(739, 254, 979, 495),
    notes: ['Windows to the rear and the side', 'Pocket door to its own bath', 'Reached through a small vestibule'] },
  { id: 'mbath', name: 'Master bath', kind: 'bath', label: 'Bath', box: [806, 500, 979, 648],
    poly: [[806, 500], [979, 500], [979, 648], [784, 648], [784, 582], [843, 582], [843, 577], [806, 577]],
    notes: ['Oval tub under the side window', 'Separate shower', 'Leads to the walk-in closet'] },
  { id: 'wic', name: 'Walk-in closet', kind: 'dressing', label: 'WIC', box: [784, 653, 979, 780], poly: rect(784, 653, 979, 780),
    notes: ['Hanging rails on three walls', 'Dresser under the front window'] },
  { id: 'den', name: 'Den', kind: 'study', size: ['11′-5″', '12′-5″'], box: [587, 572, 779, 780], poly: rect(587, 572, 779, 780),
    notes: ['Double pocket doors from the foyer', 'Second door to the master vestibule', 'Window onto the front porch'] },
  { id: 'foyer', name: 'Foyer', kind: 'hall', box: [482, 572, 582, 780], poly: [[489, 567], [582, 567], [582, 780], [482, 780], [482, 704], [489, 704]],
    notes: ['Front door with a sidelight on each side', 'Coat closet', 'Stair down to the lower floor'] },
  { id: 'hall', name: 'Rear hall', kind: 'hall', box: [182, 511, 287, 712],
    poly: [[182, 511], [287, 511], [287, 469], [349, 469], [349, 396], [354, 396], [354, 567], [287, 567], [287, 712], [182, 712]],
    notes: ['Joins the garage, laundry, bath and kitchen', 'Two closets'] },
  { id: 'bath', name: 'Bath', kind: 'bath', box: [52, 495, 177, 595], poly: rect(52, 495, 177, 595), notes: ['Off the rear hall', 'Side window'] },
  { id: 'laundry', name: 'Laundry', kind: 'bath', box: [52, 601, 177, 724], poly: rect(52, 601, 177, 724),
    notes: ['Sink under the side window', 'Washer and dryer below the counter', 'Fold-down ironing board'] },
  { id: 'garage', name: 'Garage', kind: 'concrete', drop: HEIGHTS.garageStep, size: ['23′-4″', '21′-4″'], printed: ['21′-4″', '23′-4″'], /* depth first on the drawing */ box: [52, 717, 444, 1080],
    poly: [[52, 730], [182, 730], [182, 717], [437, 717], [437, 785], [444, 785], [444, 1080], [52, 1080]],
    notes: ['Two cars, a door each', 'Step up to the rear hall', 'Side door to the front porch'] },
  { id: 'porch', name: 'Front porch', kind: 'flagstone', drop: 0.1, box: [449, 785, 984, 918], poly: rect(449, 785, 984, 918),
    notes: ['Four posts', 'Runs from the garage to the corner of the house'] },
  // no label, not selectable
  { id: 'vest', kind: 'hall', quiet: true, poly: rect(722, 500, 800, 567) },
  { id: 'c1', kind: 'hall', quiet: true, poly: rect(293, 573, 327, 623) },
  { id: 'c2', kind: 'hall', quiet: true, poly: rect(293, 628, 327, 712) },
  { id: 'c3', kind: 'hall', quiet: true, poly: rect(443, 709, 477, 780) },
];

// [kind, centre x, centre y, width, depth, facing, options]; width is along the piece's back.
// facing: compass letter on the plan (S = towards the street) or a [dx, dy] direction.
const mainItems = [
  ['counterL', 71, 301, 94, 38, 'E'], ['range', 72, 374, 52, 38, 'E'], ['counterL', 71, 435.5, 71, 38, 'E'],
  ['counterL', 182, 272, 36, 36, 'S', { dishwasher: true }], ['sinkBase', 224, 272, 48, 36, 'S'], ['counterL', 298.5, 272, 101, 36, 'S'],
  ['island', 231.5, 374.5, 101, 43, 'S'], ['shelf', 127, 480, 74, 18, 'N'],
  ['fridge', 204, 488, 43, 34, 'N'], ['tallUnit', 247, 488, 43, 34, 'N'],
  ['ovalTable', 415.5, 374, 51, 100, 'S'],
  ['dchair', 415.5, 324, 26, 24, 'S'], ['dchair', 415.5, 424, 26, 24, 'N'],
  ['dchair', 387, 357, 26, 24, 'E'], ['dchair', 387, 391, 26, 24, 'E'], ['dchair', 444, 357, 26, 24, 'W'], ['dchair', 444, 391, 26, 24, 'W'],
  ['sofa', 591, 300, 126, 44, 'S'], ['coffeeTable', 591, 359, 50, 34, 'S'],
  ['armchair', 514, 392, 41, 39, [0.92, 0.39]], ['armchair', 527, 455.5, 41, 39, [0.71, -0.71]], ['armchair', 590, 468, 41, 39, [-0.45, -0.89]],
  ['sideTable', 566, 416, 34, 34, 'S'], ['console', 416, 549, 84, 34, 'N'],
  ['builtin', 717, 288, 64, 30, 'W'], ['builtin', 717, 453.5, 55, 30, 'W'], ['fireplace', 717, 374, 66, 34, 'W', { hearth: 11 }],
  ['bench', 197, 687, 50, 28, 'E'],
  ['bed', 919, 374, 100, 116, 'W'], ['armchair', 765, 284, 41, 39, [0.71, 0.71]],
  ['vanity', 822, 538.5, 74, 32, 'E'], ['ovalTub', 950, 550, 50, 79, 'S'], ['toilet', 957, 622, 26, 42, 'W'],
  ['shower', 808, 615, 48, 66, 'E', { screen: 835, from: 582, door: [610, 646], tip: [861, 621] }],
  ['rail', 799.5, 716, 124, 25, 'E'], ['rail', 936, 669, 85, 25, 'S'], ['rail', 940.5, 762.5, 75, 25, 'N'],
  ['dresser', 867, 768.5, 66, 23, 'N'], ['dresser', 968, 717, 50, 22, 'W'],
  ['credenza', 683, 588.5, 92, 29, 'S'], ['desk', 683, 668, 84, 40, 'S'], ['dchair', 683, 643, 30, 26, 'S', { desk: true }],
  ['armchair', 632, 751, 41, 34, 'E'], ['armchair', 734, 751, 41, 34, 'W'], ['sideTable', 683, 751, 26, 26, 'S'],
  ['vanity', 141, 579, 70, 32, 'N'], ['toilet', 77.5, 572, 26, 43, 'N'],
  ['laundryL', 71, 662, 123, 37, 'E'], ['laundryRun', 133, 701.5, 88, 45, 'N'], ['ironing', 114, 631, 22, 59, 'S'],
  ['rail', 310, 670, 84, 25, 'W'], ['rail', 459, 744.5, 71, 25, 'E'],
  ['roundTable', 168, 103, 59, 59, 'S'],
  ['dchair', 141, 77, 28, 25, [0.71, 0.71]], ['dchair', 195, 77, 28, 25, [-0.71, 0.71]],
  ['dchair', 141, 129, 28, 25, [0.71, -0.71]], ['dchair', 195, 129, 28, 25, [-0.71, -0.71]],
  ['step', 248.5, 725.5, 67, 17, 'S'],
  ['suv', 156.5, 927.5, 89, 237, 'N'], ['sedan', 340, 925.5, 100, 261, 'N'],
];

// ------------------------------------------------------------------ lower floor
const lowerWalls = [
  wall(47, 249, 63, 718, [], '-x'),
  wall(47, 249, 354, 265, [win(120, 217, 2, 0.8, 2.1)], '-z'),
  wall(349, 249, 717, 258, [
    win(375, 457, 2, 0.8, 2.1),
    { t: 'french', a: 490, b: 575, head: 2.15, tips: [[528, 275], [537, 275]] },
    win(609, 690, 2, 0.8, 2.1),
  ], '-z'),
  wall(717, 249, 984, 258, [win(818, 916, 2, 0.8, 2.1)], '-z'),
  wall(968, 249, 984, 647, [win(342, 407, 2, 0.8, 2.1)], '+x'),
  wall(975, 647, 984, 914, [], '+x'),
  // foundations under the garage and porch; the gap is on the drawing
  wall(47, 718, 59, 1085, [], '-x'),
  wall(437, 718, 448, 1085, [], '+x'),
  wall(47, 1073, 449, 1085, [cased(79, 234, 2.6)], '+z'),
  wall(437, 902, 984, 914, [], '+z'),
  wall(47, 704, 454, 718),
  wall(437, 704, 453, 790),
  wall(437, 771, 592, 790),
  wall(592, 776, 984, 790, [door(767, 817, 817, [817, 725])]),
  // interior
  wall(349, 258, 354, 499, [pocket(316, 432, [316, 345], [403, 432])]),
  wall(63, 492, 984, 499, [
    cased(110, 159), cased(362, 469), cased(479, 586),
    door(725, 746, 725, [739, 517]), door(770, 813, 770, [801, 461]), pocket(889, 929, [889, 909]),
  ]),
  wall(98, 499, 104, 578, [{ t: 'double', a: 507, b: 572, head: 2.06, tips: [[128, 531], [128, 549]] }]),
  wall(63, 578, 170, 583, [door(115, 153, 153, [153, 622])]),
  wall(164, 499, 170, 617), wall(164, 612, 220, 617), wall(215, 612, 220, 704),
  wall(260, 499, 265, 572), wall(260, 566, 332, 572, [door(276, 318, 318, [320, 615])]),
  wall(332, 566, 466, 574, [cased(345, 386)]),
  wall(327, 566, 332, 704),
  wall(437, 638, 592, 645, [cased(466, 565)]),
  wall(449, 641, 454, 704, [{ t: 'niche', a: 655, b: 695, sill: 0.9, head: 2.06 }]),
  wall(585, 566, 592, 790), wall(592, 566, 597, 617), wall(585, 609, 710, 617), wall(704, 566, 710, 617),
  wall(704, 566, 833, 574, [door(767, 817, 817, [817, 624])]),
  wall(828, 492, 833, 647, [door(514, 552, 514, [860, 541])]),
  wall(828, 567, 973, 571, [cased(884, 933)]),
  wall(828, 638, 984, 647),
  wall(711, 249, 717, 499),
  wall(751, 258, 756, 499, [door(271, 312, 271, [785, 300]), cased(324, 391), door(404, 445, 445, [786, 417])]),
  wall(711, 319, 756, 324), wall(711, 391, 756, 396), wall(711, 461, 756, 466),
  wall(678, 323, 717, 328), wall(678, 335, 717, 340), wall(678, 323, 683, 340),
  wall(678, 408, 717, 413), wall(678, 419, 717, 425), wall(678, 408, 683, 425),
];

const lowerChases = [[683, 328, 711, 335], [683, 413, 711, 419]];

const lowerRooms = [
  { id: 'family', name: 'Family room', kind: 'living', size: ['21′-5″', '14′-0″'], box: [354, 258, 711, 492], poly: rect(354, 258, 711, 492),
    notes: ['French doors to the rear', 'Fireplace, below the living-room one', 'Open to the hall between two posts'] },
  { id: 'exercise', name: 'Exercise room', kind: 'bedroom', size: ['17′-0″', '13′-7″'], box: [63, 265, 349, 492], poly: rect(63, 265, 349, 492),
    notes: ['Shown with a bed on the plan, so it can be a bedroom', 'Pocket doors to the family room', 'Its own bath'] },
  { id: 'bdrm', name: 'Bedroom', kind: 'bedroom', size: ['12′-8″', '14′-0″'], box: [756, 258, 968, 492], poly: rect(756, 258, 968, 492),
    notes: ['Two closets with a niche between them', 'Pocket door to the bath', 'Windows to the rear and the side'] },
  { id: 'lbath', name: 'Bath', kind: 'bath', box: [833, 499, 968, 638], poly: rect(833, 499, 968, 638),
    notes: ['Shared by the bedroom and the hall', 'Shower and WC behind an inner opening'] },
  { id: 'ebath', name: 'Exercise bath', kind: 'bath', label: 'Bath', box: [63, 583, 215, 704],
    poly: [[63, 583], [164, 583], [164, 617], [215, 617], [215, 704], [63, 704]], notes: ['Tub in its own alcove', 'Reached from the exercise room'] },
  { id: 'nook', name: 'Nook', kind: 'study', box: [454, 645, 585, 771], poly: rect(454, 645, 585, 771), notes: ['A reading corner beside the stair'] },
  { id: 'lhall', name: 'Lower hall', kind: 'hall', box: [265, 499, 828, 566],
    poly: [[265, 499], [828, 499], [828, 567], [585, 566], [585, 638], [500, 638], [500, 574], [466, 574], [466, 566], [265, 566]],
    notes: ['Runs the width of the house', 'Wet bar across from the family room'] },
  { id: 'storage', name: 'Storage', kind: 'concrete', box: [592, 617, 975, 776],
    poly: [[710, 574], [828, 574], [828, 647], [975, 647], [975, 776], [592, 776], [592, 617], [710, 617]],
    notes: ['The largest unfinished space', 'Door to the space under the porch'] },
  { id: 'mech', name: 'Mechanical', kind: 'concrete', label: 'Mech.', box: [220, 572, 327, 704],
    poly: [[170, 499], [260, 499], [260, 572], [327, 572], [327, 704], [220, 704], [220, 612], [170, 612]], notes: ['Off the lower hall'] },
  { id: 'bar', kind: 'hall', quiet: true, poly: rect(597, 566, 704, 609) },
  { id: 'v1', kind: 'hall', quiet: true, poly: rect(104, 499, 164, 578) },
  { id: 'v2', kind: 'hall', quiet: true, poly: rect(63, 499, 98, 578) },
  { id: 'k1', kind: 'bedroom', quiet: true, poly: rect(717, 258, 751, 319) },
  { id: 'k2', kind: 'bedroom', quiet: true, poly: rect(717, 324, 751, 391) },
  { id: 'k3', kind: 'bedroom', quiet: true, poly: rect(717, 396, 751, 461) },
  { id: 'k4', kind: 'hall', quiet: true, poly: rect(717, 466, 751, 492) },
  { id: 'stairwell', kind: 'hall', quiet: true, poly: [[332, 574], [500, 574], [500, 638], [449, 638], [449, 704], [332, 704]] },
  { id: 'under', kind: 'gravel', quiet: true, poly: rect(449, 790, 975, 902) },
  { id: 'fill', kind: 'gravel', quiet: true, poly: rect(59, 718, 437, 1073) },
];

const lowerItems = [
  ['bed', 126, 373.5, 84, 116, 'E'], ['dresser', 216.5, 478, 83, 28, 'N'],
  ['roundTable', 427, 374, 50, 50, 'S'],
  ['dchair', 405, 352, 28, 25, [0.71, 0.71]], ['dchair', 449, 352, 28, 25, [-0.71, 0.71]],
  ['dchair', 405, 397, 28, 25, [0.71, -0.71]], ['dchair', 449, 397, 28, 25, [-0.71, -0.71]],
  ['sofa', 532, 373.5, 103, 44, 'E'], ['coffeeTable', 599, 374, 51, 34, 'E'], ['armchair', 571, 466.5, 41, 38, [0.71, -0.71]],
  ['fireplace', 695, 374, 66, 32, 'W', { hearth: 11 }], ['cornerUnit', 0, 0, 0, 0, 'S', { poly: [[711, 425], [678, 425], [645, 458], [645, 492], [711, 492]] }],
  ['rail', 733.5, 287.5, 55, 25, 'E'], ['rail', 733.5, 427.5, 59, 25, 'E'],
  ['bed', 908, 374, 84, 117, 'W'],
  ['vanity', 951.5, 532.5, 67, 33, 'W'], ['toilet', 945, 605, 26, 42, 'W'],
  ['shower', 858, 605, 50, 64, 'E', { screen: 883, from: 571, door: null }],
  ['vanity', 80, 617, 68, 34, 'E'], ['toilet', 85, 676, 26, 43, 'E'], ['tub', 192, 658.5, 83, 44, 'W', { along: true }],
  ['barSink', 650.5, 591, 107, 35, 'N'],
  ['armchair', 554.5, 741, 41, 38, [-0.71, -0.71]], ['sideTable', 511, 755, 26, 26, 'S'],
];

export const LEVELS = [
  { n: 2, id: 'main', name: 'Main floor', base: MAIN_Y, height: HEIGHTS.main, walls: mainWalls, chases: mainChases, rooms: mainRooms, items: mainItems,
    text: 'Kitchen, dining and living across the rear, a master suite on the right, and a two-car garage and porch towards the street.' },
  { n: 1, id: 'lower', name: 'Lower floor', base: 0, height: HEIGHTS.lower, walls: lowerWalls, chases: lowerChases, rooms: lowerRooms, items: lowerItems,
    text: 'A family room that opens to the rear garden, a bedroom, an exercise room with its own bath, and storage under the front of the house.' },
];

// the main floor's structure (with the stair opening) and the bodies the roof is built from
export const MAIN_SLAB = [[56, 7], [283, 7], [283, 249], [349, 249], [349, 216], [717, 216], [717, 249], [984, 249], [984, 785], [437, 785], [437, 717], [182, 717], [182, 730], [47, 730], [47, 249], [56, 249]];
export const CEILING = [[56, 7], [283, 7], [283, 249], [349, 249], [349, 216], [717, 216], [717, 249], [984, 249], [984, 785], [449, 785], [449, 1086], [47, 1086], [47, 249], [56, 249]];
export const STAIR = { x0: 332, x1: 483, y0: 573, y1: 704, landing: 395, mid: 640, tread: 14.7, start: 498 };
export const FOOTPRINT = [[47, 249, 984, 785], [449, 785, 984, 918], [47, 785, 449, 1086]];
export const PORCH_POSTS = [[465, 902], [599, 902], [766, 902], [967, 902]];
export const REAR_POSTS = [[356, 224], [707, 224]];
export const PIERS = [[57, 6, 90, 40], [248, 6, 283, 40]]; // masonry piers that carry the sunroom
export const SIDE_WALL = [65, 6, 75, 249]; // full-height wall under the sunroom's outer side
export const WING_WALLS = [[457, 182, 466, 249], [599, 182, 608, 249]]; // either side of the French doors

// ---- helpers ----
export const polyArea = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0)) / 2 * M * M;
export function feet(px) {
  const inches = Math.round((px / PX_PER_FT) * 12);
  return `${Math.floor(inches / 12)}′-${inches % 12}″`;
}
