// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Flat shapes (turkey, farmer, obstacles, collectibles), canvas
// text for the HUD and the panels. Text that holds a number is rebuilt only when
// the number changes, so a frame allocates nothing.

import { FIELD, FONT, LIVES, PALETTE, ZONES, MAX_ZONE, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN, PLAYER, FARMER, OBSTACLE_KINDS, OBSTACLE, COLLECTIBLE } from './config.js';
import { KIND_OBSTACLE, KIND_COLLECTIBLE, KIND_FARMER } from './world.js';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 640, top: 120, line: 36, bottom: 80 };
const LIFE_SIZE = 24;
const LIFE_GAP = 10;

// Revised: added LIFE_GAP constant for consistent spacing.

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score: ');
  const distLabel = cachedLabel('Distance: ');
  const zoneLabel = cachedLabel('Zone: ');
  const bestLabel = cachedLabel('Best: ');
  const finalScoreLabel = cachedLabel('Score: ');
  const finalDistLabel = cachedLabel('Distance: ');
  const finalBestLabel = cachedLabel('Best: ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align = 'left', baseline = 'top') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + w - r, y);
    context.quadraticCurveTo(x + w, y, x + w, y + r);
    context.lineTo(x + w, y + h - r);
    context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    context.lineTo(x + r, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  /** Draw the turkey: body, tail fan, head, wattle, eye, legs. */
  function drawTurkey(player, time) {
    const cx = player.x + player.width / 2;
    const base = player.y + player.height;
    const runOffset = Math.sin(time * 15) * 3 * (player.runFrame % 2 === 0 ? 1 : -1);

    // Tail fan (3 layers)
    for (let index = 0; index < 3; index += 1) {
      context.fillStyle = PALETTE.tail[index];
      context.beginPath();
      context.ellipse(cx - 8 * player.facing, base - 10 + runOffset, player.width * (0.55 - index * 0.1), player.height * (0.5 - index * 0.1), 0, Math.PI * 0.15, Math.PI * 1.85);
      context.fill();
    }

    // Body
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.ellipse(cx, base - 14 + runOffset, player.width * 0.3, player.height * 0.55, 0, 0, Math.PI * 2);
    context.fill();

    // Head
    const headX = cx + player.facing * 22;
    context.fillStyle = PALETTE.head;
    context.beginPath();
    context.ellipse(headX, base - 48 + runOffset, 16, 18, 0, 0, Math.PI * 2);
    context.fill();

    // Beak
    context.fillStyle = '#e8a33c';
    context.beginPath();
    context.moveTo(headX + player.facing * 16, base - 47 + runOffset);
    context.lineTo(headX + player.facing * 28, base - 43 + runOffset);
    context.lineTo(headX + player.facing * 16, base - 39 + runOffset);
    context.closePath();
    context.fill();

    // Wattle
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(headX + player.facing * 10, base - 32 + runOffset, 6, 8, 0, 0, Math.PI * 2);
    context.fill();

    // Eye
    context.fillStyle = PALETTE.eye;
    context.beginPath();
    context.arc(headX + player.facing * 6, base - 50 + runOffset, 3, 0, Math.PI * 2);
    context.fill();

    // Legs (running animation)
    const legPhase = player.runFrame * Math.PI / 2;
    for (let leg = 0; leg < 2; leg++) {
      const legX = cx + (leg === 0 ? -10 : 10);
      const legY = base + Math.sin(legPhase + leg * Math.PI) * 8;
      context.strokeStyle = '#c97a3d';
      context.lineWidth = 3;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(legX, base + runOffset);
      context.lineTo(legX, legY);
      context.stroke();
      // Foot
      context.beginPath();
      context.moveTo(legX - 6, legY);
      context.lineTo(legX + 10, legY);
      context.stroke();
    }

    // Blink while invulnerable
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) {
      context.fillStyle = PALETTE.backdrop;
      context.fillRect(player.x, player.y, player.width, player.height);
    }
  }

  /** Draw the farmer chasing. */
  function drawFarmer(farmer, time) {
    const cx = farmer.x + farmer.width / 2;
    const base = farmer.y + farmer.height;
    const runOffset = Math.sin(time * 12) * 4;

    // Legs
    const legPhase = time * 12;
    for (let leg = 0; leg < 2; leg++) {
      const legX = farmer.x + (leg === 0 ? 18 : 42);
      const legY = base + Math.sin(legPhase + leg * Math.PI) * 10;
      context.strokeStyle = PALETTE.farmerPants;
      context.lineWidth = 6;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(legX, farmer.y + farmer.height - 10);
      context.lineTo(legX, legY);
      context.stroke();
      // Boots
      context.fillStyle = PALETTE.farmerBoots;
      context.beginPath();
      context.ellipse(legX, legY, 10, 6, 0, 0, Math.PI * 2);
      context.fill();
    }

    // Body
    context.fillStyle = PALETTE.farmerShirt;
    context.beginPath();
    context.roundRect(farmer.x + 10, farmer.y + 20, farmer.width - 20, farmer.height - 40, 8);
    context.fill();

    // Overalls straps
    context.fillStyle = '#2a2a4a';
    context.fillRect(farmer.x + 20, farmer.y + 20, 8, farmer.height - 50);
    context.fillRect(farmer.x + farmer.width - 28, farmer.y + 20, 8, farmer.height - 50);

    // Arms (swinging when attacking)
    const armSwing = farmer.swingTimer > 0 ? Math.sin((FARMER.swingDuration - farmer.swingTimer) * 10) * 0.8 : Math.sin(time * 8) * 0.3;
    // Left arm
    context.strokeStyle = PALETTE.farmerBody;
    context.lineWidth = 10;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(farmer.x + 10, farmer.y + 30);
    context.lineTo(farmer.x - 10 + armSwing * 30, farmer.y + 60 + armSwing * 20);
    context.stroke();
    // Right arm (holding cleaver when swinging)
    context.beginPath();
    context.moveTo(farmer.x + farmer.width - 10, farmer.y + 30);
    context.lineTo(farmer.x + farmer.width + 10 - armSwing * 30, farmer.y + 60 - armSwing * 20);
    context.stroke();

    // Cleaver in hand when swinging
    if (farmer.swingTimer > FARMER.swingDuration * 0.2) {
      const cleaverX = farmer.x + farmer.width + 5 - armSwing * 30;
      const cleaverY = farmer.y + 55 - armSwing * 20;
      context.fillStyle = PALETTE.cleaver;
      context.beginPath();
      context.moveTo(cleaverX, cleaverY);
      context.lineTo(cleaverX + 40, cleaverY - 10);
      context.lineTo(cleaverX + 45, cleaverY + 15);
      context.lineTo(cleaverX + 5, cleaverY + 25);
      context.closePath();
      context.fill();
      // Edge highlight
      context.strokeStyle = PALETTE.cleaverEdge;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(cleaverX + 2, cleaverY + 2);
      context.lineTo(cleaverX + 38, cleaverY - 8);
      context.stroke();
    }

    // Head
    context.fillStyle = PALETTE.head;
    context.beginPath();
    context.ellipse(cx, farmer.y + 18, 22, 24, 0, 0, Math.PI * 2);
    context.fill();

    // Hat
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.moveTo(cx - 30, farmer.y + 2);
    context.lineTo(cx + 30, farmer.y + 2);
    context.lineTo(cx + 20, farmer.y - 20);
    context.lineTo(cx - 20, farmer.y - 20);
    context.closePath();
    context.fill();
    // Hat brim
    context.fillRect(cx - 35, farmer.y, 70, 6);

    // Face
    context.fillStyle = PALETTE.eye;
    context.beginPath();
    context.arc(cx - 8, farmer.y + 14, 3, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(cx + 8, farmer.y + 14, 3, 0, Math.PI * 2);
    context.fill();
    // Mustache
    context.strokeStyle = PALETTE.farmerBody;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(cx - 14, farmer.y + 28);
    context.lineTo(cx + 14, farmer.y + 28);
    context.stroke();
  }

  /** Draw an obstacle based on its type. */
  function drawObstacle(item, time) {
    const def = OBSTACLE[item.type];
    switch (item.type) {
      case OBSTACLE_KINDS.OVEN: {
        // Brick oven
        context.fillStyle = PALETTE.oven;
        context.fillRect(item.x, item.y, item.width, item.height);
        // Door
        context.fillStyle = PALETTE.ovenDoor;
        context.fillRect(item.x + 12, item.y + 10, item.width - 24, item.height - 20);
        // Window
        context.fillStyle = PALETTE.ovenWindow;
        context.fillRect(item.x + 20, item.y + 15, item.width - 40, 18);
        // Flame inside window
        const flameTime = time * 8;
        for (let f = 0; f < 3; f++) {
          context.fillStyle = `hsl(${20 + Math.sin(flameTime + f) * 15}, 100%, ${50 + Math.sin(flameTime * 1.3 + f) * 15}%)`;
          context.beginPath();
          context.moveTo(item.x + item.width / 2 + (f - 1) * 12, item.y + 25);
          context.lineTo(item.x + item.width / 2 + (f - 1) * 12 - 4, item.y + 10);
          context.lineTo(item.x + item.width / 2 + (f - 1) * 12 + 4, item.y + 10);
          context.closePath();
          context.fill();
        }
        // Chimney
        context.fillStyle = '#4a4a4a';
        context.fillRect(item.x + item.width - 20, item.y - 18, 16, 20);
        break;
      }
      case OBSTACLE_KINDS.KNIFE: {
        // Carving knife - blade
        context.fillStyle = PALETTE.knife;
        context.beginPath();
        context.moveTo(item.x + item.width / 2, item.y);
        context.lineTo(item.x + item.width, item.y + item.height / 2);
        context.lineTo(item.x + item.width * 0.6, item.y + item.height);
        context.lineTo(item.x, item.y + item.height);
        context.lineTo(item.x + item.width * 0.4, item.y + item.height / 2);
        context.closePath();
        context.fill();
        // Handle
        context.fillStyle = PALETTE.handle;
        context.fillRect(item.x + item.width * 0.35, item.y + item.height, item.width * 0.3, 12);
        // Rivets
        context.fillStyle = '#8a8a8a';
        context.beginPath();
        context.arc(item.x + item.width * 0.4, item.y + item.height + 4, 2, 0, Math.PI * 2);
        context.arc(item.x + item.width * 0.6, item.y + item.height + 4, 2, 0, Math.PI * 2);
        context.fill();
        break;
      }
      case OBSTACLE_KINDS.CLEAVER: {
        // Heavy cleaver
        context.fillStyle = PALETTE.cleaver;
        context.beginPath();
        context.moveTo(item.x, item.y);
        context.lineTo(item.x + item.width, item.y);
        context.lineTo(item.x + item.width * 0.8, item.y + item.height);
        context.lineTo(item.x + item.width * 0.2, item.y + item.height);
        context.closePath();
        context.fill();
        // Edge
        context.strokeStyle = PALETTE.cleaverEdge;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(item.x + 2, item.y + 2);
        context.lineTo(item.x + item.width - 2, item.y + 2);
        context.stroke();
        // Handle
        context.fillStyle = PALETTE.handle;
        context.fillRect(item.x + item.width * 0.25, item.y + item.height, item.width * 0.5, 10);
        // Hole in blade
        context.fillStyle = PALETTE.backdrop;
        context.beginPath();
        context.arc(item.x + item.width / 2, item.y + item.height / 2, 6, 0, Math.PI * 2);
        context.fill();
        break;
      }
      case OBSTACLE_KINDS.ROLLING_PIN: {
        // Rolling pin - cylinder with handles
        const spin = item.spin || 0;
        context.fillStyle = PALETTE.rollingPin;
        context.beginPath();
        context.roundRect(item.x, item.y, item.width, item.height, item.height / 2);
        context.fill();
        // Handles
        context.fillStyle = PALETTE.rollingPinEnd;
        context.fillRect(item.x - 10, item.y, 10, item.height);
        context.fillRect(item.x + item.width, item.y, 10, item.height);
        // Wood grain lines
        context.strokeStyle = PALETTE.rollingPinEnd;
        context.lineWidth = 1;
        for (let g = 0; g < 4; g++) {
          const gy = item.y + item.height * (g + 1) / 5;
          context.beginPath();
          context.moveTo(item.x, gy);
          context.lineTo(item.x + item.width, gy);
          context.stroke();
        }
        break;
      }
      case OBSTACLE_KINDS.PUMPKIN: {
        // Round pumpkin
        const cx = item.x + item.width / 2;
        const cy = item.y + item.height / 2;
        const r = item.width / 2;
        // Body segments
        for (let seg = 0; seg < 5; seg++) {
          const angle = (seg / 5) * Math.PI * 2;
          const segX = cx + Math.cos(angle) * r * 0.3;
          context.fillStyle = PALETTE.pumpkin;
          context.beginPath();
          context.ellipse(segX, cy, r * 0.4, r * 0.9, angle, 0, Math.PI * 2);
          context.fill();
        }
        // Stem
        context.fillStyle = PALETTE.pumpkinStem;
        context.beginPath();
        context.moveTo(cx - 3, item.y);
        context.lineTo(cx + 5, item.y - 12);
        context.lineTo(cx + 8, item.y - 8);
        context.lineTo(cx, item.y);
        context.closePath();
        context.fill();
        break;
      }
    }
  }

  /** Draw a collectible. */
  function drawCollectible(item, time) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    const float = Math.sin(time * 3 + item.x * 0.01) * 4;
    const spin = item.spin || 0;

    const defs = [COLLECTIBLE.CORN, COLLECTIBLE.APPLE, COLLECTIBLE.PUMPKIN_PIE];
    const def = defs[item.type];

    // Glow
    const glow = context.createRadialGradient(cx, cy + float, 0, cx, cy + float, Math.max(item.width, item.height));
    glow.addColorStop(0, def.glow + '80');
    glow.addColorStop(1, 'transparent');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(cx, cy + float, Math.max(item.width, item.height) * 0.8, 0, Math.PI * 2);
    context.fill();

    switch (item.type) {
      case 0: // Corn
        // Cob
        context.fillStyle = PALETTE.corn;
        context.beginPath();
        context.roundRect(item.x + 2, item.y + float + 2, item.width - 4, item.height - 4, 6);
        context.fill();
        // Kernels
        context.fillStyle = '#e8b83c';
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 3; col++) {
            context.beginPath();
            context.arc(item.x + 8 + col * 7, item.y + float + 8 + row * 6, 2.5, 0, Math.PI * 2);
            context.fill();
          }
        }
        // Husk
        context.fillStyle = PALETTE.cornHusk;
        context.beginPath();
        context.moveTo(item.x, item.y + float);
        context.lineTo(item.x - 8, item.y + float + item.height / 2);
        context.lineTo(item.x, item.y + float + item.height);
        context.closePath();
        context.fill();
        context.beginPath();
        context.moveTo(item.x + item.width, item.y + float);
        context.lineTo(item.x + item.width + 8, item.y + float + item.height / 2);
        context.lineTo(item.x + item.width, item.y + float + item.height);
        context.closePath();
        context.fill();
        break;
      case 1: // Apple
        context.fillStyle = PALETTE.apple;
        context.beginPath();
        context.ellipse(cx, cy + float, item.width / 2, item.height / 2 * 1.1, 0, 0, Math.PI * 2);
        context.fill();
        // Highlight
        context.fillStyle = 'rgba(255,255,255,0.3)';
        context.beginPath();
        context.ellipse(cx - 4, cy + float - 4, 6, 8, -0.5, 0, Math.PI * 2);
        context.fill();
        // Stem
        context.strokeStyle = '#4a3a2a';
        context.lineWidth = 3;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(cx, item.y + float);
        context.lineTo(cx + 2, item.y + float - 10);
        context.stroke();
        // Leaf
        context.fillStyle = PALETTE.appleLeaf;
        context.beginPath();
        context.ellipse(cx + 6, item.y + float - 6, 6, 3, 0.5, 0, Math.PI * 2);
        context.fill();
        break;
      case 2: // Pumpkin Pie
        context.fillStyle = PALETTE.pieCrust;
        context.beginPath();
        context.moveTo(item.x, item.y + float + item.height);
        context.lineTo(item.x + 4, item.y + float);
        context.lineTo(item.x + item.width - 4, item.y + float);
        context.lineTo(item.x + item.width, item.y + float + item.height);
        context.closePath();
        context.fill();
        // Filling
        context.fillStyle = PALETTE.pumpkinPie;
        context.beginPath();
        context.moveTo(item.x + 6, item.y + float + item.height - 2);
        context.lineTo(item.x + 8, item.y + float + 4);
        context.lineTo(item.x + item.width - 8, item.y + float + 4);
        context.lineTo(item.x + item.width - 6, item.y + float + item.height - 2);
        context.closePath();
        context.fill();
        // Whipped cream
        context.fillStyle = 'rgba(255,255,255,0.9)';
        context.beginPath();
        context.ellipse(cx, item.y + float + 6, 10, 6, 0, 0, Math.PI * 2);
        context.fill();
        break;
    }
  }

  /** Draw the background for current zone. */
  function drawBackground(zone, time) {
    const z = ZONES[Math.min(zone, MAX_ZONE)];
    // Sky gradient
    const skyGrad = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    skyGrad.addColorStop(0, PALETTE.sky[z.name]);
    skyGrad.addColorStop(1, PALETTE.ground[z.name]);
    context.fillStyle = skyGrad;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);

    // Ground
    context.fillStyle = PALETTE.ground[z.name];
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);

    // Ground texture lines
    context.strokeStyle = PALETTE.accent[z.name];
    context.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const gy = FIELD.groundY + 10 + i * 20;
      context.beginPath();
      context.moveTo(0, gy);
      context.lineTo(FIELD.width, gy);
      context.stroke();
    }

    // Zone-specific decorations
    if (z.name === 'farmyard') {
      // Fence posts
      context.fillStyle = '#4a3a2a';
      for (let x = -50; x < FIELD.width + 50; x += 60) {
        context.fillRect(x + (time * 20) % 60, FIELD.groundY - 40, 8, 40);
      }
      // Hay bales
      context.fillStyle = '#d2a84a';
      for (let h = 0; h < 3; h++) {
        const hx = (h * 400 + time * 10) % (FIELD.width + 200) - 100;
        context.fillRect(hx, FIELD.groundY - 30, 50, 30);
        context.strokeStyle = '#b88a3a';
        context.strokeRect(hx, FIELD.groundY - 30, 50, 30);
      }
    } else if (z.name === 'barn') {
      // Barn beams
      context.strokeStyle = '#4a3a2a';
      context.lineWidth = 4;
      for (let b = 0; b < 4; b++) {
        const bx = (b * 300 + time * 15) % (FIELD.width + 100) - 50;
        context.beginPath();
        context.moveTo(bx, FIELD.groundY);
        context.lineTo(bx - 30, 100);
        context.stroke();
      }
      // Hanging lanterns
      for (let l = 0; l < 3; l++) {
        const lx = (l * 400 + time * 8) % (FIELD.width + 100) - 50;
        const ly = 150 + Math.sin(time * 2 + l) * 10;
        context.fillStyle = 'rgba(255,200,100,0.8)';
        context.beginPath();
        context.arc(lx, ly, 12, 0, Math.PI * 2);
        context.fill();
      }
    } else if (z.name === 'kitchen') {
      // Kitchen counters
      context.fillStyle = '#3a3a4a';
      context.fillRect(0, FIELD.groundY - 80, FIELD.width, 80);
      // Hanging pots
      for (let p = 0; p < 4; p++) {
        const px = (p * 300 + time * 12) % (FIELD.width + 100) - 50;
        context.fillStyle = '#5a4a3a';
        context.beginPath();
        context.arc(px, FIELD.groundY - 100, 18, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = '#7a6a5a';
        context.stroke();
      }
    } else if (z.name === 'escape') {
      // Open field with freedom birds
      for (let b = 0; b < 6; b++) {
        const bx = (b * 200 + time * 60) % (FIELD.width + 200) - 100;
        const by = 100 + (b * 73) % 200 + Math.sin(time * 3 + b) * 20;
        context.strokeStyle = PALETTE.text;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(bx, by);
        context.lineTo(bx + 15, by - 8);
        context.lineTo(bx + 30, by);
        context.stroke();
      }
    }
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 16, 30, PALETTE.text, 'left');
    text(distLabel(Math.floor(state.distance)), FIELD.width / 2, 16, 30, PALETTE.text, 'center');
    text(zoneLabel(ZONES[Math.min(state.zone, MAX_ZONE)].name.toUpperCase()), FIELD.width - 24, 16, 24, PALETTE.gold, 'right');

    // Lives as turkey heads
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    for (let life = 0; life < LIVES; life += 1) {
      const lx = firstLife + life * (LIFE_SIZE + LIFE_GAP);
      const ly = 20;
      if (life < state.lives) {
        context.fillStyle = PALETTE.player;
        context.beginPath();
        context.ellipse(lx + LIFE_SIZE / 2, ly + LIFE_SIZE / 2, LIFE_SIZE * 0.4, LIFE_SIZE * 0.5, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.wattle;
        context.beginPath();
        context.ellipse(lx + LIFE_SIZE * 0.7, ly + LIFE_SIZE * 0.5, 3, 5, 0, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = PALETTE.ground.farmyard;
        context.beginPath();
        context.ellipse(lx + LIFE_SIZE / 2, ly + LIFE_SIZE / 2, LIFE_SIZE * 0.4, LIFE_SIZE * 0.5, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawPanel(title, lines, prompt, accentColor = PALETTE.gold) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    // Panel background
    const grad = context.createLinearGradient(x, y, x, y + height);
    grad.addColorStop(0, PALETTE.panel);
    grad.addColorStop(1, '#1a1e28');
    context.fillStyle = grad;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    // Accent top bar
    context.fillStyle = accentColor;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, 6, 16);
    context.fill();
    // Title
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 70, 48, PALETTE.text, 'center');
    // Lines
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 24, PALETTE.muted, 'center');
    }
    // Prompt
    text(prompt, FIELD.width / 2, y + height - 44, 28, accentColor, 'center');
  }

  const TITLE_LINES = [
    'Escape the farm before you become dinner!',
    'Run →  Jump ↑  Pause P',
    '',
  ];
  const PAUSED_LINES = ['The farmer waits... but not for long.'];
  const OVER_LINES = ['', ''];
  const WIN_LINES = [
    'You made it to freedom!',
    'The farmer is left behind in the dust.',
    '',
  ];

  /** Paint one frame: background, world, then HUD or a panel for the current screen. */
  function draw(state, screen, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawBackground(state.zone, time);
    drawHud(state);

    // Draw items (obstacles and collectibles)
    const items = state.items;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      if (item.kind === KIND_OBSTACLE) drawObstacle(item, time);
      else if (item.kind === KIND_COLLECTIBLE) drawCollectible(item, time);
    }

    // Draw farmer (behind turkey when far, in front when close)
    if (state.farmer.x > state.player.x - 100) drawFarmer(state.farmer, time);

    // Draw turkey
    drawTurkey(state.player, time);

    // Draw farmer (in front when very close)
    if (state.farmer.x <= state.player.x - 100) drawFarmer(state.farmer, time);

    // Screens
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[2] = bestLabel(best);
      drawPanel('Turkey Escape', TITLE_LINES, 'Press Space or click to start', PALETTE.gold);
      return;
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume', PALETTE.gold);
      return;
    }
    if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalScoreLabel(state.score);
      OVER_LINES[1] = finalBestLabel(best);
      drawPanel('Caught for Dinner', OVER_LINES, 'Press Space or click to run again', PALETTE.red);
      return;
    }
    if (screen === SCREEN_WIN) {
      drawPanel('Escaped!', WIN_LINES, 'Press Space or click to play again', PALETTE.green);
      return;
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}