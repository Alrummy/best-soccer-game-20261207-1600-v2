// Harbour Lights Derby — shared constants: canvas, pitch geometry, teams, physics, palette.
// Everything here is plain data so the world, renderer and shot stager agree on one geometry.

export const CFG = {
  width: 1280,
  height: 720,
  tick: 1 / 60,
  matchLength: 120,          // seconds, counts down from 2:00
  playerSpeed: 212,          // px/s, controlled outfield player
  aiSpeed: 200,
  keeperSpeed: 158,
  keeperDiveSpeed: 310,
  playerAccel: 1500,         // px/s^2
  ballR: 7.5,
  playerR: 13,
  ballDrag: 0.62,            // exponential drag lambda: v *= exp(-lambda*dt)
  kickPower: 620,
  passMin: 300,
  passMax: 590,
  dribbleRadius: 27,
  controlRadius: 46,
  hudHeight: 70,
  font: '"Trebuchet MS", "Segoe UI", Verdana, sans-serif',
  mono: '"Consolas", "Courier New", monospace',
};

// Pitch geometry in canvas pixels: the touchline rectangle the 1040x504 field is drawn inside,
// with its centre used for kick-offs and the halfway line. Keep these in step with the markings
// drawn by the renderer — the simulation places players and the ball from the same numbers.
export const PITCH = {
  left: 120,
  top: 132,
  right: 1160,
  bottom: 636,
  w: 1040,
  h: 504,
  cx: 640,
  cy: 384,
};

export const GOAL = {
  depth: 27,
  top: 309,
  bottom: 459,
  mouth: 150,
  post: 5,
};

export const BOX = { depth: 120, top: 274, bottom: 494 };
export const SIX = { depth: 46, top: 324, bottom: 444 };
export const PENALTY_SPOT = 82;
export const CENTRE_R = 72;

export const PAL = {
  ink: '#0b1219',
  night: '#0e1822',
  hud: '#111c26',
  hudHi: '#1a2836',
  cream: '#f4eeda',
  creamDim: 'rgba(244,238,218,0.72)',
  gold: '#d9b45a',
  chalk: 'rgba(247,243,228,0.92)',
  chalkSoft: 'rgba(247,243,228,0.16)',
  grassLight: '#5a9440',
  grassDark: '#487c33',
  grassBase: '#4e8538',
  apron: '#2f5326',
  net: 'rgba(246,242,228,0.30)',
  post: '#f2ecda',
  skin: ['#e8b98e', '#c98f5f', '#8b5a3a', '#f0c9a4', '#a9714a'],
  hair: ['#2b2118', '#4a3524', '#141210', '#6b4a2a', '#33261c'],
  crowd: ['#2c6bdc', '#1c4a9c', '#d8452f', '#8f2418', '#e8dcc0', '#c9a24a', '#4c5a66', '#222b33', '#7fa7d9', '#dd7a5c'],
};

export const TEAMS = {
  blue: {
    id: 'blue',
    name: 'HARBOUR LIGHTS',
    plain: 'Harbour Lights',
    tag: 'HOME',
    dir: 1,
    defend: 'left',
    color: '#2c6bdc',
    mid: '#2358bb',
    dark: '#15306b',
    light: '#9dc6ff',
    keeper: '#f0cf4c',
    keeperDark: '#8a6f16',
    shorts: '#152a55',
    sock: '#1b3f86',
    players: ['Pip', 'Moss', 'Ada', 'Kip', 'Rosa'],
    nums: [1, 4, 5, 8, 9],
    spots: [
      [0.055, 0.50, 'GK'],
      [0.235, 0.28, 'DF'],
      [0.235, 0.72, 'DF'],
      [0.365, 0.50, 'MF'],
      [0.455, 0.33, 'ST'],
    ],
  },
  red: {
    id: 'red',
    name: 'MARKET ROVERS',
    plain: 'Market Rovers',
    tag: 'AWAY',
    dir: -1,
    defend: 'right',
    color: '#d8452f',
    mid: '#bd3624',
    dark: '#7a1f13',
    light: '#ffb0a0',
    keeper: '#57c6a4',
    keeperDark: '#1d6653',
    shorts: '#5c1710',
    sock: '#8f2418',
    players: ['Fenn', 'Bram', 'Ivo', 'Nia', 'Tom'],
    nums: [1, 3, 6, 7, 11],
    spots: [
      [0.055, 0.50, 'GK'],
      [0.235, 0.28, 'DF'],
      [0.235, 0.72, 'DF'],
      [0.365, 0.50, 'MF'],
      [0.455, 0.67, 'ST'],
    ],
  },
};

export const TEAM_ORDER = ['blue', 'red'];
