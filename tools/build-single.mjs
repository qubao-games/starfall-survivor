// Builds dist/starfall-survivor.html — whole game in one file, no dependencies.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const stripModule = (src) => src
  .replace(/^import[\s\S]*?;\n/gm, '')
  .replace(/^export /gm, '');
const js = ['js/world.js', 'js/i18n.js', 'js/audio.js', 'js/render.js', 'js/game.js']
  .map((p) => stripModule(read(p))).join('\n');
const dataUrl = (path) => 'data:image/png;base64,' +
  Buffer.from(readFileSync(join(root, path))).toString('base64');
const favicon = dataUrl('assets/sprites/logo.png');
let html = read('index.html')
  .replace('<link rel="icon" href="assets/favicon.svg" type="image/png">',
    `<link rel="icon" href="${favicon}" type="image/svg+xml">`)
  .replace('<link rel="stylesheet" href="css/style.css">',
    `<style>\n${read('css/style.css')}\n</style>`)
  .replace('<script type="module" src="js/game.js"></script>',
    `<script type="module">\n${js}\n</script>`);
const spriteNames = ['logo',
  'player_walk0', 'player_walk1', 'player_walk2', 'player_walk3',
  'player_idle', 'player_attack', 'player_hurt', 'player_dash',
  'player_walkattack0', 'player_walkattack1', 'player_walkattack2', 'player_walkattack3',
  ...['chaser', 'runner', 'brute', 'elite', 'boss']
    .flatMap((t) => [`${t}_walk0`, `${t}_walk1`, `${t}_walk2`])];
for (const name of spriteNames) {
  html = html.split(`assets/sprites/${name}.png`).join(dataUrl(`assets/sprites/${name}.png`));
}
if (html.includes('src="js/game.js"')) throw new Error('bundle replacement failed');
const spriteData = Object.fromEntries(spriteNames.map((name) =>
  [name, dataUrl(`assets/sprites/${name}.png`)]));
html = html.replace("`assets/sprites/${name}.png`",
  'window.__SPRITE_DATA__[name]');
html = html.replace('<script type="module">',
  `<script>window.__SPRITE_DATA__=${JSON.stringify(spriteData)};</script>\n<script type="module">`);
if (html.includes('assets/sprites/${')) throw new Error('sprite path not inlined');
mkdirSync(join(root, 'dist'), { recursive: true });
const out = join(root, 'dist/starfall-survivor.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);
