// Arena, enemy types, upgrade pool and progression curve.
export const ARENA = 2600; // square world, centred on 0,0
export const RUN_LENGTH = 300; // survive 5 minutes
export const BOSS_AT = 240;

export const ENEMY_TYPES = {
  chaser: { hp: 18, speed: 74, r: 17, dmg: 9, xp: 1, color: '#7a5fd0', dark: '#4c3794' },
  runner: { hp: 11, speed: 128, r: 13, dmg: 7, xp: 1, color: '#d05f8a', dark: '#94405f' },
  brute: { hp: 95, speed: 46, r: 27, dmg: 16, xp: 4, color: '#5f8ad0', dark: '#3a5a94' },
  elite: { hp: 520, speed: 62, r: 38, dmg: 22, xp: 25, color: '#e0a63c', dark: '#9c6f1e' },
  boss: { hp: 2600, speed: 52, r: 58, dmg: 30, xp: 120, color: '#d84a3c', dark: '#8f2a20' },
};
export const UPGRADE_IDS = [
  'damage', 'rate', 'multi', 'speed', 'magnet', 'vitality', 'orbit', 'nova',
];
export const xpForLevel = (level) => 5 + (level - 1) * 4 + Math.floor((level - 1) ** 1.6);
