// Flat 2D canvas renderer: starfall meadow, vector characters, particles.
import { ARENA, ENEMY_TYPES } from './world.js';

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

const SPRITE_PATHS = Object.fromEntries(
  ['player_walk0', 'player_walk1', 'player_walk2', 'player_walk3',
      'player_idle', 'player_attack', 'player_hurt', 'player_dash',
   'player_walkattack0', 'player_walkattack1', 'player_walkattack2', 'player_walkattack3',
   ...['chaser', 'runner', 'brute', 'elite', 'boss']
     .flatMap((t) => [`${t}_walk0`, `${t}_walk1`, `${t}_walk2`])]
    .map((name) => [name, `assets/sprites/${name}.png`]));
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = {};
    this.spriteWhite = {};
    if (typeof Image !== 'undefined') {
      for (const [name, path] of Object.entries(SPRITE_PATHS)) {
        const img = new Image();
        img.onload = () => {
          this.sprites[name] = img;
          // white silhouette for hit flash
          const c = document.createElement('canvas');
          c.width = img.width; c.height = img.height;
          const g = c.getContext('2d');
          g.drawImage(img, 0, 0);
          g.globalCompositeOperation = 'source-in';
          g.fillStyle = '#ffffff';
          g.fillRect(0, 0, c.width, c.height);
          this.spriteWhite[name] = c;
        };
        img.src = path;
      }
    }
    this.w = 0; this.h = 0; this.dpr = 1;
    this.quality = 'auto';
  }
  resize(w, h, dpr) {
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    // pre-render background gradient + vignette once per size (perf)
    if (typeof document !== 'undefined') {
      const bg = document.createElement('canvas');
      bg.width = Math.max(2, Math.round(w / 2));
      bg.height = Math.max(2, Math.round(h / 2));
      const g = bg.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, bg.height);
      grad.addColorStop(0, '#1d2b3a');
      grad.addColorStop(1, '#24382f');
      g.fillStyle = grad;
      g.fillRect(0, 0, bg.width, bg.height);
      const vg = g.createRadialGradient(bg.width / 2, bg.height / 2,
        Math.min(bg.width, bg.height) * 0.42,
        bg.width / 2, bg.height / 2, Math.max(bg.width, bg.height) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(4,10,16,0.42)');
      g.fillStyle = vg;
      g.fillRect(0, 0, bg.width, bg.height);
      this.bgCanvas = bg;
    }
  }
  setQuality(q) { this.quality = q; }

  draw(state, time) {
    const { ctx, w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = state.player;
    const shake = state.shake > 0 ? state.shake : 0;
    const camX = p.x - w / 2 + (shake ? (Math.random() - 0.5) * shake * 14 : 0);
    const camY = p.y - h / 2 + (shake ? (Math.random() - 0.5) * shake * 14 : 0);
    this.camX = camX; this.camY = camY;
    // night meadow background (pre-rendered)
    if (this.bgCanvas) ctx.drawImage(this.bgCanvas, 0, 0, w, h);
    else { ctx.fillStyle = '#20303c'; ctx.fillRect(0, 0, w, h); }
    // ground speckles / grass tufts / fallen stars on a grid
    const cell = 92;
    const x0 = Math.floor(camX / cell), x1 = Math.floor((camX + w) / cell);
    const y0 = Math.floor(camY / cell), y1 = Math.floor((camY + h) / cell);
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const sx = gx * cell - camX, sy = gy * cell - camY;
        const r1 = hash(gx, gy), r2 = hash(gy, gx + 40);
        if (r1 > 0.55) {
          ctx.strokeStyle = 'rgba(120,170,120,0.35)';
          ctx.lineWidth = 1.6;
          const bx = sx + r2 * cell, by = sy + r1 * cell;
          ctx.beginPath();
          ctx.moveTo(bx, by); ctx.lineTo(bx - 3, by - 8);
          ctx.moveTo(bx + 4, by); ctx.lineTo(bx + 6, by - 9);
          ctx.stroke();
        }
        if (r2 > 0.93) { // fallen star shard
          ctx.fillStyle = 'rgba(240,220,150,0.8)';
          ctx.beginPath();
          ctx.arc(sx + r1 * cell, sy + r2 * cell, 2.2, 0, 6.29);
          ctx.fill();
        }
      }
    }
    // arena boundary
    ctx.strokeStyle = 'rgba(240,220,150,0.5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(-ARENA / 2 - camX, -ARENA / 2 - camY, ARENA, ARENA);
    ctx.setLineDash([]);
    const toX = (x) => x - camX;
    const toY = (y) => y - camY;
    const seen = (o, m = 120) => o.x > camX - m && o.x < camX + w + m
      && o.y > camY - m && o.y < camY + h + m;
    // XP gems
    for (const gem of state.gems) {
      if (!seen(gem)) continue;
      const x = toX(gem.x), y = toY(gem.y) + Math.sin(time * 0.005 + gem.x) * 2;
      ctx.fillStyle = gem.value >= 10 ? '#ffd76a' : '#6ae0c8';
      ctx.beginPath();
      ctx.moveTo(x, y - 7); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 5, y);
      ctx.closePath(); ctx.fill();
    }
    // hearts
    for (const heart of state.hearts) {
      const x = toX(heart.x), y = toY(heart.y);
      ctx.fillStyle = '#e05f7a';
      ctx.beginPath();
      ctx.arc(x - 5, y - 3, 6, 0, 6.29);
      ctx.arc(x + 5, y - 3, 6, 0, 6.29);
      ctx.moveTo(x - 10, y); ctx.lineTo(x, y + 13); ctx.lineTo(x + 10, y);
      ctx.fill();
    }
    // orbit blades
    if (state.orbitLevel > 0) {
      const blades = 1 + state.orbitLevel;
      for (let i = 0; i < blades; i++) {
        const a = state.elapsed * 4.2 + (i / blades) * 6.283;
        const x = toX(p.x + Math.cos(a) * 74), y = toY(p.y + Math.sin(a) * 74);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a + time * 0.01);
        ctx.fillStyle = '#cfd8ff';
        ctx.beginPath();
        ctx.moveTo(0, -13); ctx.lineTo(4.5, 0); ctx.lineTo(0, 13); ctx.lineTo(-4.5, 0);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    // enemies
    for (const e of state.enemies) {
      if (seen(e, 200)) this.drawEnemy(e, toX(e.x), toY(e.y), time);
    }
    // projectiles
    ctx.fillStyle = '#ffe9a8';
    for (const pr of state.projectiles) {
      ctx.beginPath();
      ctx.arc(toX(pr.x), toY(pr.y), 4.2, 0, 6.29);
      ctx.fill();
    }
    // nova ring
    if (state.novaFx > 0) {
      ctx.strokeStyle = `rgba(255,215,106,${state.novaFx * 0.8})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(toX(p.x), toY(p.y), (1 - state.novaFx) * (state.novaRadius || 170) + 16, 0, 6.29);
      ctx.stroke();
    }
    this.drawPlayer(state, toX(p.x), toY(p.y), time);
    // particles
    if (state.animations !== false && this.quality !== 'low') {
      for (const pt of state.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(toX(pt.x), toY(pt.y), pt.r, 0, 6.29);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // damage numbers
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const txt of state.texts) {
      ctx.globalAlpha = Math.max(0, txt.life);
      ctx.fillStyle = '#fff3cf';
      ctx.fillText(txt.text, toX(txt.x), toY(txt.y));
    }
    ctx.globalAlpha = 1;
    // fixed virtual joystick: base disc + knob, always visible in play
    if (state.joy.visible && state.screen === 'playing') {
      const j = state.joy;
      ctx.fillStyle = 'rgba(16,28,38,0.42)';
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(j.baseX, j.baseY, 56, 0, 6.29); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(j.baseX, j.baseY, 38, 0, 6.29); ctx.stroke();
      const kx = j.active ? j.x : j.baseX;
      const ky = j.active ? j.y : j.baseY;
      const knobGrad = ctx.createRadialGradient(kx - 8, ky - 10, 4, kx, ky, 30);
      knobGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
      knobGrad.addColorStop(1, 'rgba(190,205,220,0.75)');
      ctx.fillStyle = knobGrad;
      ctx.beginPath(); ctx.arc(kx, ky, 27, 0, 6.29); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.stroke();
    }
  }
  drawEnemy(e, x, y, time) {
    const { ctx } = this;
    const bob = 0;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + e.r * 0.92, e.r * 0.95, e.r * 0.3, 0, 0, 6.29);
    ctx.fill();
    const walkCycle = [0, 1, 2, 1];
    const frameName = `${e.type}_walk${walkCycle[Math.floor(e.phase || 0) % 4]}`;
    const img = e.flash > 0 && this.spriteWhite[frameName]
      ? this.spriteWhite[frameName] : this.sprites[frameName];
    const hgt = e.r * 3.1;
    if (img) {
      const wid = hgt * (img.width / img.height);
      // spawn pop-in with overshoot + squash-and-stretch waddle
      const tAge = Math.min(1, (e.age || 0) * 3.2);
      const pop = 1 + 2.2 * Math.pow(tAge - 1, 3) + 1.2 * Math.pow(tAge - 1, 2);
      ctx.save();
      ctx.translate(x, y - Math.abs(Math.sin((e.phase || 0) * Math.PI)) * e.r * 0.10);
      ctx.rotate(Math.sin((e.phase || 0) * Math.PI) * 0.04);
      ctx.scale((Math.cos(e.face) < 0 ? -1 : 1) * pop, pop);
      ctx.drawImage(img, -wid / 2, -hgt * 0.72, wid, hgt);
      ctx.restore();
    } else {
      ctx.fillStyle = ENEMY_TYPES[e.type].color;
      ctx.beginPath();
      ctx.arc(x, y, e.r, 0, 6.29);
      ctx.fill();
    }
    // hp bar for tough enemies
    if ((e.type === 'elite' || e.type === 'boss' || e.type === 'brute') && e.hp < e.maxHp) {
      const bw = e.r * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x - bw / 2, y - e.r * 1.9, bw, 5);
      ctx.fillStyle = '#e05f7a';
      ctx.fillRect(x - bw / 2, y - e.r * 1.9, bw * Math.max(0, e.hp / e.maxHp), 5);
    }
  }
  drawPlayer(state, x, y, time) {
    const { ctx } = this;
    const p = state.player;
    const bob = 0;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(x, y + 24, 17, 6, 0, 0, 6.29);
    ctx.fill();
    // dash afterimages
    if (this.sprites.player_dash) {
      for (const tr of state.trails) {
        ctx.save();
        ctx.globalAlpha = tr.life * 1.1;
        const th = 68, tw = th * (this.sprites.player_dash.width / this.sprites.player_dash.height);
        ctx.translate(tr.x - this.camX, tr.y - this.camY);
        if (Math.cos(tr.face) < 0) ctx.scale(-1, 1);
        ctx.drawImage(this.sprites.player_dash, -tw / 2, -th * 0.74, tw, th);
        ctx.restore();
      }
    }
    // distinct actions: walk / stand-attack / walk-while-attacking
    const frameName = p.dashTime > 0 ? 'player_dash'
      : state.hurtTimer > 0 ? 'player_hurt'
      : state.moving && state.attackTimer > 0
        ? `player_walkattack${Math.floor(state.walkPhase) % 4}`
      : state.attackTimer > 0.12 ? 'player_attack'
      : state.moving ? `player_walk${Math.floor(state.walkPhase) % 4}`
      : 'player_idle';
    const img = this.sprites[frameName];
    ctx.save();
    if (p.invuln > 0 && state.hurtTimer <= 0 && Math.floor(time / 70) % 2 === 0) ctx.globalAlpha = 0.45;
    if (img) {
      const hgt = 68;
      const wid = hgt * (img.width / img.height);
      const stride = Math.sin(state.walkPhase * Math.PI);
      const bobY = state.speedNow > 12 ? Math.abs(stride) * 2.4 : Math.sin(time * 0.004) * 1.1;
      ctx.translate(x, y - bobY);
      ctx.rotate((state.lean || 0) + (state.speedNow > 12 ? stride * 0.03 : 0));
      ctx.scale(Math.cos(p.face) < 0 ? -1 : 1, 1);
      ctx.drawImage(img, -wid / 2, -hgt * 0.74, wid, hgt);
      // crossfade into next walk frame for fluid motion between frames
      if (frameName.startsWith('player_walk') && !frameName.includes('attack')) {
        const frac = state.walkPhase % 1;
        const next = this.sprites[`player_walk${(Math.floor(state.walkPhase) + 1) % 4}`];
        if (next && frac > 0.55) {
          ctx.globalAlpha = (frac - 0.55) / 0.45 * 0.55;
          ctx.drawImage(next, -wid / 2, -hgt * 0.74, wid, hgt);
          ctx.globalAlpha = 1;
        }
      }
    } else {
      ctx.fillStyle = '#2e6f6a';
      ctx.beginPath();
      ctx.arc(x, y - bob, 17, 0, 6.29);
      ctx.fill();
    }
    ctx.restore();
    // hp bar above player
    const bw = 46;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - bw / 2, y - 56, bw, 6);
    ctx.fillStyle = p.hp / p.maxHp > 0.3 ? '#7ad07a' : '#e05f7a';
    ctx.fillRect(x - bw / 2, y - 56, bw * Math.max(0, p.hp / p.maxHp), 6);
  }
}
