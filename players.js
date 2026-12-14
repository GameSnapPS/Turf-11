// Turf 11 player stats.
// Each team is listed by its code, then each player by shirt number (the comment says where they play).
// Shooting stats go from 1 to 99:
//   fin  finishing: how accurate their shots are
//   pow  shot power: how hard they hit it
//   cur  curve: how much a finesse shot bends, and how accurate it is
//   lng  long shots: accuracy from outside the box (and how far out the computer will try one)
//   cmp  composure: how well they keep their accuracy with a defender close
// and their feet:
//   foot  stronger foot, 'L' or 'R'
//   wf    weaker foot, 1 (hardly uses it) to 5 (as good as the other)
// and how they look:
//   ht    height in metres (1.50 to 2.15; 1.80 if left out). It only changes how big they are drawn, not how they play.
// Change any number, save, and reload the game. A player who is left out uses a default for their position.
window.TURF_STATS = {
  ENG: { // England
    1:  { fin: 18, pow: 55, cur: 18, lng: 19, cmp: 43, foot: 'L', wf: 4, ht: 1.91 }, // GK
    2:  { fin: 50, pow: 66, cur: 53, lng: 45, cmp: 57, foot: 'R', wf: 3, ht: 1.84 }, // FB
    3:  { fin: 44, pow: 62, cur: 55, lng: 52, cmp: 49, foot: 'R', wf: 2, ht: 1.80 }, // FB
    4:  { fin: 60, pow: 73, cur: 68, lng: 74, cmp: 71, foot: 'R', wf: 2, ht: 1.76 }, // CM
    5:  { fin: 41, pow: 69, cur: 32, lng: 44, cmp: 53, foot: 'R', wf: 4, ht: 1.88 }, // CB
    6:  { fin: 32, pow: 62, cur: 38, lng: 38, cmp: 52, foot: 'R', wf: 4, ht: 1.91 }, // CB
    7:  { fin: 60, pow: 68, cur: 78, lng: 59, cmp: 62, foot: 'R', wf: 3, ht: 1.75 }, // WM
    8:  { fin: 61, pow: 70, cur: 64, lng: 75, cmp: 72, foot: 'R', wf: 4, ht: 1.83 }, // CM
    9:  { fin: 83, pow: 83, cur: 55, lng: 63, cmp: 79, foot: 'L', wf: 3, ht: 1.77 }, // ST
    10: { fin: 77, pow: 75, cur: 72, lng: 68, cmp: 76, foot: 'R', wf: 3, ht: 1.74 }, // ST
    11: { fin: 61, pow: 62, cur: 74, lng: 62, cmp: 63, foot: 'R', wf: 2, ht: 1.78 }  // WM
  },
  SCO: { // Scotland
    1:  { fin: 13, pow: 53, cur: 17, lng: 13, cmp: 34, foot: 'L', wf: 2, ht: 1.88 }, // GK
    2:  { fin: 41, pow: 60, cur: 52, lng: 42, cmp: 53, foot: 'R', wf: 4, ht: 1.83 }, // FB
    3:  { fin: 44, pow: 57, cur: 53, lng: 44, cmp: 53, foot: 'R', wf: 2, ht: 1.73 }, // FB
    4:  { fin: 61, pow: 61, cur: 62, lng: 65, cmp: 57, foot: 'L', wf: 3, ht: 1.83 }, // CM
    5:  { fin: 30, pow: 57, cur: 35, lng: 31, cmp: 49, foot: 'R', wf: 4, ht: 1.91 }, // CB
    6:  { fin: 36, pow: 65, cur: 26, lng: 29, cmp: 51, foot: 'R', wf: 4, ht: 1.89 }, // CB
    7:  { fin: 61, pow: 62, cur: 75, lng: 62, cmp: 54, foot: 'L', wf: 2, ht: 1.75 }, // WM
    8:  { fin: 62, pow: 74, cur: 68, lng: 74, cmp: 68, foot: 'R', wf: 4, ht: 1.75 }, // CM
    9:  { fin: 76, pow: 74, cur: 57, lng: 58, cmp: 74, foot: 'R', wf: 3, ht: 1.76 }, // ST
    10: { fin: 75, pow: 71, cur: 65, lng: 70, cmp: 66, foot: 'L', wf: 4, ht: 1.77 }, // ST
    11: { fin: 58, pow: 69, cur: 68, lng: 57, cmp: 56, foot: 'R', wf: 2, ht: 1.79 }  // WM
  },
  WAL: { // Wales
    1:  { fin: 10, pow: 55, cur: 15, lng: 12, cmp: 36, foot: 'R', wf: 3, ht: 1.93 }, // GK
    2:  { fin: 43, pow: 55, cur: 58, lng: 45, cmp: 48, foot: 'R', wf: 2, ht: 1.77 }, // FB
    3:  { fin: 38, pow: 58, cur: 59, lng: 41, cmp: 54, foot: 'R', wf: 2, ht: 1.79 }, // FB
    4:  { fin: 52, pow: 66, cur: 64, lng: 64, cmp: 66, foot: 'L', wf: 2, ht: 1.85 }, // CM
    5:  { fin: 31, pow: 58, cur: 25, lng: 29, cmp: 53, foot: 'R', wf: 2, ht: 1.93 }, // CB
    6:  { fin: 33, pow: 68, cur: 29, lng: 38, cmp: 51, foot: 'L', wf: 4, ht: 1.89 }, // CB
    7:  { fin: 65, pow: 68, cur: 76, lng: 60, cmp: 64, foot: 'L', wf: 4, ht: 1.75 }, // WM
    8:  { fin: 61, pow: 68, cur: 64, lng: 78, cmp: 61, foot: 'R', wf: 3, ht: 1.84 }, // CM
    9:  { fin: 73, pow: 76, cur: 51, lng: 63, cmp: 75, foot: 'R', wf: 2, ht: 1.78 }, // ST
    10: { fin: 70, pow: 74, cur: 64, lng: 69, cmp: 65, foot: 'L', wf: 2, ht: 1.76 }, // ST
    11: { fin: 59, pow: 57, cur: 76, lng: 53, cmp: 63, foot: 'R', wf: 2, ht: 1.74 }  // WM
  },
  IRL: { // Ireland
    1:  { fin: 10, pow: 54, cur: 16, lng: 15, cmp: 39, foot: 'R', wf: 4, ht: 1.94 }, // GK
    2:  { fin: 42, pow: 60, cur: 50, lng: 47, cmp: 45, foot: 'R', wf: 3, ht: 1.73 }, // FB
    3:  { fin: 38, pow: 56, cur: 52, lng: 45, cmp: 52, foot: 'R', wf: 4, ht: 1.82 }, // FB
    4:  { fin: 59, pow: 62, cur: 63, lng: 72, cmp: 58, foot: 'R', wf: 4, ht: 1.82 }, // CM
    5:  { fin: 34, pow: 63, cur: 36, lng: 32, cmp: 48, foot: 'R', wf: 4, ht: 1.87 }, // CB
    6:  { fin: 30, pow: 60, cur: 33, lng: 39, cmp: 52, foot: 'R', wf: 4, ht: 1.90 }, // CB
    7:  { fin: 63, pow: 68, cur: 75, lng: 57, cmp: 60, foot: 'L', wf: 3, ht: 1.78 }, // WM
    8:  { fin: 52, pow: 70, cur: 61, lng: 74, cmp: 62, foot: 'R', wf: 3, ht: 1.81 }, // CM
    9:  { fin: 85, pow: 72, cur: 52, lng: 63, cmp: 67, foot: 'R', wf: 4, ht: 1.85 }, // ST
    10: { fin: 72, pow: 71, cur: 74, lng: 67, cmp: 70, foot: 'L', wf: 3, ht: 1.92 }, // ST
    11: { fin: 55, pow: 60, cur: 78, lng: 58, cmp: 63, foot: 'R', wf: 2, ht: 1.79 }  // WM
  },
  FRA: { // France
    1:  { fin: 26, pow: 66, cur: 28, lng: 19, cmp: 49, foot: 'L', wf: 2, ht: 1.93 }, // GK
    2:  { fin: 46, pow: 70, cur: 66, lng: 58, cmp: 58, foot: 'R', wf: 2, ht: 1.74 }, // FB
    3:  { fin: 51, pow: 65, cur: 59, lng: 54, cmp: 58, foot: 'R', wf: 2, ht: 1.74 }, // FB
    4:  { fin: 66, pow: 82, cur: 77, lng: 73, cmp: 75, foot: 'L', wf: 3, ht: 1.84 }, // CM
    5:  { fin: 37, pow: 66, cur: 42, lng: 48, cmp: 64, foot: 'R', wf: 3, ht: 1.88 }, // CB
    6:  { fin: 39, pow: 68, cur: 43, lng: 39, cmp: 56, foot: 'R', wf: 4, ht: 1.86 }, // CB
    7:  { fin: 67, pow: 76, cur: 86, lng: 64, cmp: 68, foot: 'R', wf: 4, ht: 1.76 }, // WM
    8:  { fin: 72, pow: 80, cur: 74, lng: 86, cmp: 71, foot: 'R', wf: 2, ht: 1.78 }, // CM
    9:  { fin: 89, pow: 82, cur: 70, lng: 69, cmp: 86, foot: 'R', wf: 2, ht: 1.89 }, // ST
    10: { fin: 76, pow: 84, cur: 76, lng: 79, cmp: 81, foot: 'R', wf: 2, ht: 1.75 }, // ST
    11: { fin: 65, pow: 77, cur: 82, lng: 61, cmp: 71, foot: 'R', wf: 2, ht: 1.74 }  // WM
  },
  ESP: { // Spain
    1:  { fin: 25, pow: 63, cur: 25, lng: 19, cmp: 44, foot: 'R', wf: 4, ht: 1.92 }, // GK
    2:  { fin: 46, pow: 63, cur: 66, lng: 47, cmp: 57, foot: 'L', wf: 2, ht: 1.79 }, // FB
    3:  { fin: 51, pow: 72, cur: 58, lng: 58, cmp: 60, foot: 'R', wf: 2, ht: 1.79 }, // FB
    4:  { fin: 70, pow: 83, cur: 75, lng: 72, cmp: 69, foot: 'R', wf: 3, ht: 1.77 }, // CM
    5:  { fin: 41, pow: 63, cur: 39, lng: 48, cmp: 66, foot: 'R', wf: 4, ht: 1.92 }, // CB
    6:  { fin: 39, pow: 76, cur: 37, lng: 44, cmp: 60, foot: 'L', wf: 3, ht: 1.85 }, // CB
    7:  { fin: 67, pow: 75, cur: 81, lng: 69, cmp: 72, foot: 'R', wf: 3, ht: 1.72 }, // WM
    8:  { fin: 64, pow: 85, cur: 73, lng: 77, cmp: 78, foot: 'R', wf: 3, ht: 1.79 }, // CM
    9:  { fin: 88, pow: 78, cur: 65, lng: 73, cmp: 77, foot: 'R', wf: 3, ht: 1.77 }, // ST
    10: { fin: 87, pow: 86, cur: 74, lng: 74, cmp: 78, foot: 'R', wf: 2, ht: 1.89 }, // ST
    11: { fin: 71, pow: 79, cur: 81, lng: 68, cmp: 71, foot: 'R', wf: 4, ht: 1.68 }  // WM
  },
  GER: { // Germany
    1:  { fin: 23, pow: 63, cur: 30, lng: 23, cmp: 44, foot: 'R', wf: 2, ht: 1.95 }, // GK
    2:  { fin: 52, pow: 61, cur: 63, lng: 49, cmp: 55, foot: 'L', wf: 4, ht: 1.76 }, // FB
    3:  { fin: 49, pow: 73, cur: 60, lng: 57, cmp: 61, foot: 'L', wf: 2, ht: 1.77 }, // FB
    4:  { fin: 65, pow: 80, cur: 78, lng: 73, cmp: 68, foot: 'R', wf: 3, ht: 1.75 }, // CM
    5:  { fin: 45, pow: 69, cur: 44, lng: 46, cmp: 61, foot: 'L', wf: 3, ht: 1.92 }, // CB
    6:  { fin: 39, pow: 69, cur: 40, lng: 42, cmp: 64, foot: 'L', wf: 3, ht: 1.84 }, // CB
    7:  { fin: 73, pow: 76, cur: 83, lng: 64, cmp: 69, foot: 'R', wf: 3, ht: 1.76 }, // WM
    8:  { fin: 73, pow: 76, cur: 77, lng: 83, cmp: 72, foot: 'R', wf: 4, ht: 1.85 }, // CM
    9:  { fin: 87, pow: 81, cur: 66, lng: 74, cmp: 85, foot: 'R', wf: 4, ht: 1.85 }, // ST
    10: { fin: 77, pow: 77, cur: 76, lng: 73, cmp: 75, foot: 'L', wf: 3, ht: 1.82 }, // ST
    11: { fin: 74, pow: 77, cur: 89, lng: 70, cmp: 64, foot: 'R', wf: 2, ht: 1.78 }  // WM
  },
  NED: { // Netherlands
    1:  { fin: 19, pow: 55, cur: 17, lng: 18, cmp: 46, foot: 'R', wf: 2, ht: 1.93 }, // GK
    2:  { fin: 41, pow: 66, cur: 60, lng: 51, cmp: 50, foot: 'L', wf: 2, ht: 1.75 }, // FB
    3:  { fin: 51, pow: 58, cur: 58, lng: 47, cmp: 57, foot: 'R', wf: 4, ht: 1.83 }, // FB
    4:  { fin: 67, pow: 70, cur: 66, lng: 71, cmp: 67, foot: 'R', wf: 4, ht: 1.83 }, // CM
    5:  { fin: 37, pow: 59, cur: 41, lng: 44, cmp: 58, foot: 'R', wf: 3, ht: 1.83 }, // CB
    6:  { fin: 35, pow: 65, cur: 41, lng: 32, cmp: 58, foot: 'R', wf: 3, ht: 1.84 }, // CB
    7:  { fin: 71, pow: 71, cur: 73, lng: 68, cmp: 68, foot: 'R', wf: 3, ht: 1.70 }, // WM
    8:  { fin: 57, pow: 72, cur: 73, lng: 76, cmp: 65, foot: 'L', wf: 3, ht: 1.86 }, // CM
    9:  { fin: 88, pow: 81, cur: 56, lng: 62, cmp: 81, foot: 'R', wf: 3, ht: 1.84 }, // ST
    10: { fin: 75, pow: 79, cur: 75, lng: 72, cmp: 72, foot: 'R', wf: 2, ht: 1.88 }, // ST
    11: { fin: 61, pow: 64, cur: 80, lng: 63, cmp: 59, foot: 'R', wf: 3, ht: 1.76 }  // WM
  },
  POR: { // Portugal
    1:  { fin: 21, pow: 59, cur: 23, lng: 11, cmp: 36, foot: 'L', wf: 2, ht: 1.90 }, // GK
    2:  { fin: 49, pow: 60, cur: 61, lng: 46, cmp: 53, foot: 'L', wf: 2, ht: 1.77 }, // FB
    3:  { fin: 43, pow: 68, cur: 55, lng: 52, cmp: 48, foot: 'R', wf: 3, ht: 1.72 }, // FB
    4:  { fin: 64, pow: 69, cur: 66, lng: 75, cmp: 67, foot: 'R', wf: 3, ht: 1.81 }, // CM
    5:  { fin: 39, pow: 60, cur: 38, lng: 35, cmp: 54, foot: 'R', wf: 2, ht: 1.84 }, // CB
    6:  { fin: 36, pow: 71, cur: 36, lng: 38, cmp: 53, foot: 'L', wf: 3, ht: 1.82 }, // CB
    7:  { fin: 64, pow: 73, cur: 83, lng: 57, cmp: 67, foot: 'R', wf: 3, ht: 1.75 }, // WM
    8:  { fin: 67, pow: 75, cur: 65, lng: 73, cmp: 64, foot: 'R', wf: 3, ht: 1.85 }, // CM
    9:  { fin: 86, pow: 83, cur: 60, lng: 60, cmp: 80, foot: 'R', wf: 4, ht: 1.90 }, // ST
    10: { fin: 74, pow: 72, cur: 69, lng: 65, cmp: 71, foot: 'R', wf: 3, ht: 1.91 }, // ST
    11: { fin: 69, pow: 62, cur: 79, lng: 61, cmp: 58, foot: 'R', wf: 3, ht: 1.78 }  // WM
  },
  ITA: { // Italy
    1:  { fin: 22, pow: 55, cur: 27, lng: 14, cmp: 34, foot: 'R', wf: 2, ht: 1.94 }, // GK
    2:  { fin: 44, pow: 60, cur: 63, lng: 49, cmp: 49, foot: 'R', wf: 3, ht: 1.73 }, // FB
    3:  { fin: 41, pow: 62, cur: 58, lng: 46, cmp: 49, foot: 'R', wf: 3, ht: 1.73 }, // FB
    4:  { fin: 63, pow: 72, cur: 68, lng: 67, cmp: 67, foot: 'L', wf: 2, ht: 1.82 }, // CM
    5:  { fin: 42, pow: 70, cur: 35, lng: 42, cmp: 50, foot: 'R', wf: 3, ht: 1.93 }, // CB
    6:  { fin: 35, pow: 71, cur: 41, lng: 36, cmp: 57, foot: 'R', wf: 2, ht: 1.90 }, // CB
    7:  { fin: 66, pow: 64, cur: 77, lng: 65, cmp: 60, foot: 'R', wf: 3, ht: 1.73 }, // WM
    8:  { fin: 64, pow: 72, cur: 72, lng: 77, cmp: 64, foot: 'R', wf: 3, ht: 1.72 }, // CM
    9:  { fin: 88, pow: 76, cur: 61, lng: 61, cmp: 70, foot: 'R', wf: 3, ht: 1.91 }, // ST
    10: { fin: 73, pow: 80, cur: 74, lng: 70, cmp: 74, foot: 'R', wf: 3, ht: 1.76 }, // ST
    11: { fin: 67, pow: 73, cur: 73, lng: 59, cmp: 61, foot: 'L', wf: 3, ht: 1.76 }  // WM
  },
  BRA: { // Brazil
    1:  { fin: 28, pow: 62, cur: 26, lng: 20, cmp: 45, foot: 'R', wf: 3, ht: 1.87 }, // GK
    2:  { fin: 50, pow: 68, cur: 66, lng: 52, cmp: 64, foot: 'R', wf: 2, ht: 1.74 }, // FB
    3:  { fin: 56, pow: 68, cur: 60, lng: 47, cmp: 63, foot: 'L', wf: 4, ht: 1.73 }, // FB
    4:  { fin: 64, pow: 75, cur: 74, lng: 78, cmp: 67, foot: 'L', wf: 3, ht: 1.84 }, // CM
    5:  { fin: 40, pow: 69, cur: 38, lng: 37, cmp: 60, foot: 'R', wf: 2, ht: 1.88 }, // CB
    6:  { fin: 42, pow: 77, cur: 37, lng: 49, cmp: 61, foot: 'R', wf: 3, ht: 1.88 }, // CB
    7:  { fin: 75, pow: 77, cur: 85, lng: 69, cmp: 72, foot: 'R', wf: 3, ht: 1.80 }, // WM
    8:  { fin: 63, pow: 84, cur: 72, lng: 87, cmp: 67, foot: 'L', wf: 2, ht: 1.75 }, // CM
    9:  { fin: 94, pow: 85, cur: 66, lng: 74, cmp: 83, foot: 'R', wf: 3, ht: 1.80 }, // ST
    10: { fin: 84, pow: 86, cur: 81, lng: 73, cmp: 75, foot: 'R', wf: 2, ht: 1.85 }, // ST
    11: { fin: 69, pow: 69, cur: 82, lng: 67, cmp: 68, foot: 'R', wf: 3, ht: 1.78 }  // WM
  },
  ARG: { // Argentina
    1:  { fin: 28, pow: 64, cur: 31, lng: 21, cmp: 51, foot: 'R', wf: 3, ht: 1.91 }, // GK
    2:  { fin: 50, pow: 68, cur: 63, lng: 48, cmp: 54, foot: 'L', wf: 2, ht: 1.75 }, // FB
    3:  { fin: 55, pow: 72, cur: 64, lng: 48, cmp: 63, foot: 'L', wf: 3, ht: 1.80 }, // FB
    4:  { fin: 73, pow: 80, cur: 74, lng: 74, cmp: 70, foot: 'R', wf: 3, ht: 1.84 }, // CM
    5:  { fin: 49, pow: 65, cur: 37, lng: 40, cmp: 64, foot: 'L', wf: 3, ht: 1.87 }, // CB
    6:  { fin: 45, pow: 79, cur: 44, lng: 38, cmp: 57, foot: 'R', wf: 2, ht: 1.91 }, // CB
    7:  { fin: 70, pow: 76, cur: 88, lng: 67, cmp: 71, foot: 'R', wf: 3, ht: 1.74 }, // WM
    8:  { fin: 64, pow: 80, cur: 70, lng: 88, cmp: 69, foot: 'R', wf: 4, ht: 1.80 }, // CM
    9:  { fin: 94, pow: 86, cur: 69, lng: 69, cmp: 78, foot: 'L', wf: 4, ht: 1.79 }, // ST
    10: { fin: 85, pow: 86, cur: 80, lng: 71, cmp: 82, foot: 'L', wf: 2, ht: 1.91 }, // ST
    11: { fin: 71, pow: 76, cur: 79, lng: 62, cmp: 66, foot: 'R', wf: 3, ht: 1.69 }  // WM
  },
  CRO: { // Croatia
    1:  { fin: 13, pow: 58, cur: 18, lng: 13, cmp: 37, foot: 'R', wf: 3, ht: 1.95 }, // GK
    2:  { fin: 44, pow: 59, cur: 61, lng: 46, cmp: 52, foot: 'L', wf: 4, ht: 1.80 }, // FB
    3:  { fin: 51, pow: 58, cur: 59, lng: 48, cmp: 53, foot: 'R', wf: 4, ht: 1.75 }, // FB
    4:  { fin: 61, pow: 72, cur: 69, lng: 71, cmp: 70, foot: 'R', wf: 4, ht: 1.80 }, // CM
    5:  { fin: 32, pow: 66, cur: 31, lng: 34, cmp: 58, foot: 'L', wf: 2, ht: 1.87 }, // CB
    6:  { fin: 34, pow: 64, cur: 34, lng: 34, cmp: 53, foot: 'L', wf: 2, ht: 1.93 }, // CB
    7:  { fin: 65, pow: 69, cur: 72, lng: 61, cmp: 62, foot: 'R', wf: 2, ht: 1.80 }, // WM
    8:  { fin: 58, pow: 75, cur: 66, lng: 78, cmp: 65, foot: 'L', wf: 3, ht: 1.80 }, // CM
    9:  { fin: 89, pow: 77, cur: 64, lng: 69, cmp: 77, foot: 'L', wf: 2, ht: 1.81 }, // ST
    10: { fin: 83, pow: 80, cur: 75, lng: 71, cmp: 70, foot: 'L', wf: 3, ht: 1.80 }, // ST
    11: { fin: 66, pow: 72, cur: 75, lng: 61, cmp: 67, foot: 'R', wf: 2, ht: 1.68 }  // WM
  },
  USA: { // USA
    1:  { fin: 17, pow: 47, cur: 14, lng: 10, cmp: 29, foot: 'L', wf: 2, ht: 1.91 }, // GK
    2:  { fin: 45, pow: 61, cur: 50, lng: 37, cmp: 52, foot: 'R', wf: 3, ht: 1.78 }, // FB
    3:  { fin: 37, pow: 59, cur: 48, lng: 39, cmp: 44, foot: 'R', wf: 4, ht: 1.80 }, // FB
    4:  { fin: 58, pow: 62, cur: 64, lng: 67, cmp: 68, foot: 'R', wf: 2, ht: 1.81 }, // CM
    5:  { fin: 36, pow: 56, cur: 26, lng: 37, cmp: 46, foot: 'L', wf: 3, ht: 1.94 }, // CB
    6:  { fin: 32, pow: 65, cur: 26, lng: 34, cmp: 57, foot: 'R', wf: 4, ht: 1.89 }, // CB
    7:  { fin: 62, pow: 60, cur: 68, lng: 53, cmp: 63, foot: 'R', wf: 4, ht: 1.79 }, // WM
    8:  { fin: 55, pow: 69, cur: 62, lng: 74, cmp: 67, foot: 'R', wf: 4, ht: 1.73 }, // CM
    9:  { fin: 81, pow: 78, cur: 49, lng: 61, cmp: 76, foot: 'R', wf: 2, ht: 1.81 }, // ST
    10: { fin: 74, pow: 69, cur: 72, lng: 62, cmp: 74, foot: 'R', wf: 2, ht: 1.91 }, // ST
    11: { fin: 60, pow: 65, cur: 70, lng: 54, cmp: 65, foot: 'R', wf: 2, ht: 1.80 }  // WM
  },
  MEX: { // Mexico
    1:  { fin: 16, pow: 48, cur: 11, lng: 10, cmp: 41, foot: 'L', wf: 4, ht: 1.95 }, // GK
    2:  { fin: 43, pow: 53, cur: 54, lng: 38, cmp: 54, foot: 'R', wf: 2, ht: 1.83 }, // FB
    3:  { fin: 38, pow: 52, cur: 54, lng: 48, cmp: 54, foot: 'L', wf: 3, ht: 1.80 }, // FB
    4:  { fin: 54, pow: 63, cur: 63, lng: 65, cmp: 57, foot: 'L', wf: 3, ht: 1.74 }, // CM
    5:  { fin: 37, pow: 57, cur: 33, lng: 34, cmp: 51, foot: 'L', wf: 2, ht: 1.88 }, // CB
    6:  { fin: 36, pow: 67, cur: 36, lng: 28, cmp: 51, foot: 'L', wf: 2, ht: 1.87 }, // CB
    7:  { fin: 63, pow: 59, cur: 77, lng: 60, cmp: 64, foot: 'R', wf: 2, ht: 1.77 }, // WM
    8:  { fin: 60, pow: 72, cur: 64, lng: 70, cmp: 69, foot: 'R', wf: 3, ht: 1.79 }, // CM
    9:  { fin: 84, pow: 75, cur: 58, lng: 58, cmp: 65, foot: 'L', wf: 3, ht: 1.74 }, // ST
    10: { fin: 78, pow: 67, cur: 68, lng: 68, cmp: 69, foot: 'L', wf: 2, ht: 1.80 }, // ST
    11: { fin: 65, pow: 63, cur: 76, lng: 51, cmp: 59, foot: 'R', wf: 4, ht: 1.79 }  // WM
  },
  JPN: { // Japan
    1:  { fin: 10, pow: 51, cur: 21, lng: 14, cmp: 41, foot: 'R', wf: 2, ht: 1.87 }, // GK
    2:  { fin: 44, pow: 58, cur: 57, lng: 43, cmp: 45, foot: 'R', wf: 2, ht: 1.73 }, // FB
    3:  { fin: 36, pow: 57, cur: 54, lng: 39, cmp: 53, foot: 'L', wf: 4, ht: 1.75 }, // FB
    4:  { fin: 62, pow: 71, cur: 62, lng: 67, cmp: 68, foot: 'R', wf: 2, ht: 1.85 }, // CM
    5:  { fin: 34, pow: 63, cur: 29, lng: 34, cmp: 45, foot: 'R', wf: 4, ht: 1.90 }, // CB
    6:  { fin: 30, pow: 68, cur: 34, lng: 34, cmp: 46, foot: 'R', wf: 3, ht: 1.85 }, // CB
    7:  { fin: 57, pow: 68, cur: 72, lng: 51, cmp: 54, foot: 'R', wf: 2, ht: 1.79 }, // WM
    8:  { fin: 56, pow: 74, cur: 68, lng: 68, cmp: 66, foot: 'R', wf: 2, ht: 1.76 }, // CM
    9:  { fin: 82, pow: 69, cur: 59, lng: 62, cmp: 66, foot: 'R', wf: 3, ht: 1.81 }, // ST
    10: { fin: 73, pow: 68, cur: 64, lng: 64, cmp: 65, foot: 'R', wf: 3, ht: 1.88 }, // ST
    11: { fin: 58, pow: 59, cur: 70, lng: 63, cmp: 65, foot: 'R', wf: 4, ht: 1.77 }  // WM
  },
  NGA: { // Nigeria
    1:  { fin: 11, pow: 59, cur: 23, lng: 10, cmp: 39, foot: 'R', wf: 2, ht: 1.94 }, // GK
    2:  { fin: 42, pow: 55, cur: 52, lng: 39, cmp: 47, foot: 'R', wf: 4, ht: 1.78 }, // FB
    3:  { fin: 39, pow: 62, cur: 53, lng: 49, cmp: 52, foot: 'R', wf: 2, ht: 1.74 }, // FB
    4:  { fin: 53, pow: 68, cur: 59, lng: 63, cmp: 66, foot: 'L', wf: 2, ht: 1.82 }, // CM
    5:  { fin: 36, pow: 57, cur: 27, lng: 36, cmp: 49, foot: 'R', wf: 3, ht: 1.86 }, // CB
    6:  { fin: 38, pow: 68, cur: 31, lng: 38, cmp: 56, foot: 'R', wf: 3, ht: 1.90 }, // CB
    7:  { fin: 66, pow: 59, cur: 76, lng: 55, cmp: 55, foot: 'R', wf: 3, ht: 1.76 }, // WM
    8:  { fin: 58, pow: 72, cur: 63, lng: 71, cmp: 65, foot: 'R', wf: 3, ht: 1.77 }, // CM
    9:  { fin: 84, pow: 79, cur: 50, lng: 61, cmp: 73, foot: 'R', wf: 3, ht: 1.87 }, // ST
    10: { fin: 74, pow: 66, cur: 74, lng: 61, cmp: 66, foot: 'R', wf: 4, ht: 1.87 }, // ST
    11: { fin: 57, pow: 63, cur: 68, lng: 57, cmp: 59, foot: 'R', wf: 3, ht: 1.74 }  // WM
  },
  MAR: { // Morocco
    1:  { fin: 17, pow: 52, cur: 23, lng: 12, cmp: 42, foot: 'L', wf: 4, ht: 1.93 }, // GK
    2:  { fin: 42, pow: 61, cur: 61, lng: 46, cmp: 54, foot: 'R', wf: 2, ht: 1.76 }, // FB
    3:  { fin: 47, pow: 58, cur: 54, lng: 47, cmp: 50, foot: 'R', wf: 2, ht: 1.76 }, // FB
    4:  { fin: 60, pow: 71, cur: 73, lng: 75, cmp: 71, foot: 'L', wf: 2, ht: 1.73 }, // CM
    5:  { fin: 32, pow: 68, cur: 37, lng: 39, cmp: 51, foot: 'R', wf: 2, ht: 1.93 }, // CB
    6:  { fin: 40, pow: 65, cur: 33, lng: 38, cmp: 54, foot: 'L', wf: 3, ht: 1.89 }, // CB
    7:  { fin: 61, pow: 65, cur: 78, lng: 57, cmp: 63, foot: 'R', wf: 3, ht: 1.80 }, // WM
    8:  { fin: 60, pow: 75, cur: 70, lng: 84, cmp: 68, foot: 'R', wf: 2, ht: 1.82 }, // CM
    9:  { fin: 79, pow: 76, cur: 60, lng: 66, cmp: 71, foot: 'R', wf: 3, ht: 1.88 }, // ST
    10: { fin: 81, pow: 77, cur: 80, lng: 70, cmp: 69, foot: 'R', wf: 2, ht: 1.82 }, // ST
    11: { fin: 68, pow: 71, cur: 79, lng: 57, cmp: 62, foot: 'L', wf: 3, ht: 1.70 }  // WM
  }
};
