// The game's rules and state, with no drawing and no browser in it: the player's turkey,
// the chasing farmer, the pool of obstacles and collectibles, spawning, collisions,
// score, distance, lives and zone progression. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.

import { FIELD, STEP, PLAYER, FARMER, LIVES, POOL_SIZE, OBSTACLE_KINDS, OBSTACLE, COLLECTIBLE, ZONES, MAX_ZONE } from './config.js';

export const KIND_PLAYER = 0;
export const KIND_FARMER = 1;
export const KIND_OBSTACLE = 2;
export const KIND_COLLECTIBLE = 3;

export const EVENT_JUMP = 1;
export const EVENT_HIT = 2;
export const EVENT_COLLECT = 4;
export const EVENT_ZONE_CHANGE = 8;
export const EVENT_FARMER_SWING = 16;
export const EVENT_FARMER_CATCH = 32;
export const EVENT_ESCAPE = 64;
export const EVENT_OVER = 128;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function pickFromMix(random, mix) {
  const r = random();
  let sum = 0;
  for (let i = 0; i < mix.length; i++) {
    sum += mix[i];
    if (r < sum) return i;
  }
  return mix.length - 1;
}

export function createWorld(random) {
  const player = {
    x: 120,
    y: FIELD.groundY - PLAYER.height,
    width: PLAYER.width,
    height: PLAYER.height,
    vy: 0,
    grounded: true,
    invulnerable: 0,
    runFrame: 0,
    runTimer: 0,
    facing: 1,
  };

  const farmer = {
    x: -200,
    y: FIELD.groundY - FARMER.height,
    width: FARMER.width,
    height: FARMER.height,
    swingTimer: 0,
    swingCooldown: 0,
    speed: FARMER.baseSpeed,
  };

  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({ active: false, kind: KIND_OBSTACLE, type: 0, x: 0, y: 0, width: 0, height: 0, speed: 0, spin: 0 });
  }

  const state = {
    player,
    farmer,
    items,
    score: 0,
    distance: 0,
    lives: LIVES,
    zone: 0,
    zoneTimer: 0,
    zoneElapsed: 0,
    spawnTimer: 0,
    collectibleTimer: 0,
    speed: 1,
    escaped: false,
    gameOver: false,
  };

  function reset() {
    player.x = 120;
    player.y = FIELD.groundY - PLAYER.height;
    player.vy = 0;
    player.grounded = true;
    player.invulnerable = 0;
    player.runFrame = 0;
    player.runTimer = 0;
    player.facing = 1;

    farmer.x = -200;
    farmer.y = FIELD.groundY - FARMER.height;
    farmer.swingTimer = 0;
    farmer.swingCooldown = 0;
    farmer.speed = FARMER.baseSpeed;

    for (const item of items) item.active = false;

    state.score = 0;
    state.distance = 0;
    state.lives = LIVES;
    state.zone = 0;
    state.zoneTimer = 0;
    state.zoneElapsed = 0;
    state.spawnTimer = ZONES[0].duration * 0.1;
    state.collectibleTimer = 1.5;
    state.speed = 1;
    state.escaped = false;
    state.gameOver = false;
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) if (!items[index].active) return items[index];
    return null;
  }

  function spawnObstacle() {
    const zoneDef = ZONES[Math.min(state.zone, MAX_ZONE)];
    const type = pickFromMix(random, zoneDef.obstacleMix);
    const def = OBSTACLE[type];
    const item = freeItem();
    if (item === null) return;

    item.active = true;
    item.kind = KIND_OBSTACLE;
    item.type = type;
    item.width = def.width;
    item.height = def.height;
    item.spin = 0;

    if (def.fixed) {
      // Oven sits on ground
      item.x = FIELD.width + random() * 400;
      item.y = FIELD.groundY - def.height;
      item.speed = 0;
    } else {
      // Flying/thrown obstacles
      item.x = FIELD.width + random() * 200;
      const baseY = FIELD.groundY - def.height - random() * 120;
      item.y = Math.max(100, baseY);
      item.speed = -(def.speed + def.speedJitter * random()) * state.speed;
    }
  }

  function spawnCollectible() {
    const types = [COLLECTIBLE.CORN, COLLECTIBLE.APPLE, COLLECTIBLE.PUMPKIN_PIE];
    const weights = [0.6, 0.3, 0.1];
    const r = random();
    let sum = 0;
    let typeIdx = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += weights[i];
      if (r < sum) { typeIdx = i; break; }
    }
    const def = types[typeIdx];
    const item = freeItem();
    if (item === null) return;

    item.active = true;
    item.kind = KIND_COLLECTIBLE;
    item.type = typeIdx;
    item.width = def.width;
    item.height = def.height;
    item.x = FIELD.width + random() * 300;
    item.y = FIELD.groundY - def.height - 60 - random() * 180;
    item.speed = 0;
    item.spin = 0;
  }

  function updateFarmer(dt) {
    const targetX = player.x - FARMER.catchDistance;
    const dx = targetX - farmer.x;
    farmer.speed = Math.min(FARMER.maxSpeed, FARMER.baseSpeed + state.distance * 0.02 + state.zone * 15);

    if (farmer.swingCooldown > 0) farmer.swingCooldown -= dt;
    if (farmer.swingTimer > 0) farmer.swingTimer -= dt;

    // Farmer runs toward player
    if (dx > 20) {
      farmer.x += Math.min(farmer.speed * dt, dx);
    } else if (dx < -20) {
      farmer.x += Math.max(-farmer.speed * dt, dx);
    }

    // Swing attack when close
    if (farmer.swingCooldown <= 0 && Math.abs(dx) < 120 && farmer.swingTimer <= 0) {
      farmer.swingTimer = FARMER.swingDuration;
      farmer.swingCooldown = FARMER.swingCooldown;
    }
  }

  /** One fixed step. `direction` is -1, 0 or 1 (left, still, right). `jump` is whether jump was pressed. */
  function step(dt, direction, jump) {
    let events = 0;
    const zoneDef = ZONES[Math.min(state.zone, MAX_ZONE)];

    // Zone progression
    state.zoneElapsed += dt;
    state.zoneTimer += dt;
    if (state.zone < MAX_ZONE && state.zoneElapsed >= zoneDef.duration) {
      state.zone += 1;
      state.zoneElapsed = 0;
      events |= EVENT_ZONE_CHANGE;
    }
    if (state.zone === MAX_ZONE && state.zoneElapsed >= zoneDef.duration) {
      state.escaped = true;
      events |= EVENT_ESCAPE;
    }

    // Player movement
    player.x = Math.min(FIELD.width - 100, Math.max(20, player.x + direction * PLAYER.speed * dt));
    if (direction !== 0) player.facing = direction;

    // Running animation
    if (direction !== 0 && player.grounded) {
      player.runTimer += dt;
      if (player.runTimer >= PLAYER.runFrameTime) {
        player.runTimer -= PLAYER.runFrameTime;
        player.runFrame = (player.runFrame + 1) % PLAYER.runFrames;
      }
    } else {
      player.runFrame = 0;
      player.runTimer = 0;
    }

    // Jump
    if (jump && player.grounded) {
      player.vy = PLAYER.jumpVelocity;
      player.grounded = false;
      events |= EVENT_JUMP;
    }

    // Gravity
    player.vy += PLAYER.gravity * dt;
    player.y += player.vy * dt;
    if (player.y >= FIELD.groundY - PLAYER.height) {
      player.y = FIELD.groundY - PLAYER.height;
      player.vy = 0;
      player.grounded = true;
    }

    // Invulnerability
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    // Farmer update
    updateFarmer(dt);

    // Spawn obstacles
    state.spawnTimer -= dt;
    const spawnRate = Math.max(0.35, 0.8 - state.zone * 0.1 - state.distance * 0.001);
    if (state.spawnTimer <= 0) {
      spawnObstacle();
      state.spawnTimer += spawnRate / state.speed;
    }

    // Spawn collectibles
    state.collectibleTimer -= dt;
    if (state.collectibleTimer <= 0) {
      spawnCollectible();
      state.collectibleTimer += 2.0 + random() * 1.5;
    }

    // Update items and check collisions
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;

      if (item.kind === KIND_OBSTACLE) {
        const def = OBSTACLE[item.type];
        if (def.fixed) {
          // Fixed obstacles (ovens) - player runs into them
          // They don't move, but world scrolls effectively
        } else {
          item.x += item.speed * dt;
          if (def.spin) item.spin += dt * 8;
        }

        // Deactivate when off screen left
        if (item.x + item.width < -50) {
          item.active = false;
          if (!def.fixed && !def.lethal) state.score += def.points; // dodge bonus
          continue;
        }

        // Collision with player
        if (player.invulnerable === 0 && overlaps(item, player)) {
          if (def.lethal) {
            item.active = false;
            state.lives -= 1;
            player.invulnerable = PLAYER.invulnerable;
            events |= EVENT_HIT;
            if (state.lives === 0) {
              state.gameOver = true;
              events |= EVENT_OVER;
            }
          } else if (def.bouncy) {
            // Pumpkin bounces player back
            player.vy = PLAYER.jumpVelocity * 0.7;
            player.grounded = false;
            player.x = Math.max(20, player.x - 60);
          }
        }
      } else if (item.kind === KIND_COLLECTIBLE) {
        // Collectibles don't move horizontally (world scrolls)
        item.spin += dt * 4;

        // Deactivate when off screen left
        if (item.x + item.width < -50) {
          item.active = false;
          continue;
        }

        // Collision with player
        if (overlaps(item, player)) {
          const defs = [COLLECTIBLE.CORN, COLLECTIBLE.APPLE, COLLECTIBLE.PUMPKIN_PIE];
          const def = defs[item.type];
          item.active = false;
          state.score += def.points;
          events |= EVENT_COLLECT;
        }
      }
    }

    // Farmer swing hit
    if (farmer.swingTimer > 0 && farmer.swingTimer > FARMER.swingDuration * 0.3) {
      // Active swing window
      const swingBox = {
        x: farmer.x + farmer.width * 0.6,
        y: farmer.y + farmer.height * 0.2,
        width: FARMER.swingReach,
        height: farmer.height * 0.6,
      };
      if (player.invulnerable === 0 && overlaps(swingBox, player)) {
        state.lives -= 1;
        player.invulnerable = PLAYER.invulnerable;
        events |= EVENT_HIT | EVENT_FARMER_SWING;
        if (state.lives === 0) {
          state.gameOver = true;
          events |= EVENT_OVER;
        }
      }
    }

    // Farmer catches player (touching from behind)
    if (player.invulnerable === 0 && farmer.x + farmer.width > player.x && farmer.x < player.x + player.width &&
        farmer.y < player.y + player.height && farmer.y + farmer.height > player.y) {
      state.lives -= 1;
      player.invulnerable = PLAYER.invulnerable;
      events |= EVENT_HIT | EVENT_FARMER_CATCH;
      if (state.lives === 0) {
        state.gameOver = true;
        events |= EVENT_OVER;
      }
    }

    // Distance increases with time and speed
    state.distance += dt * 100 * state.speed;
    state.speed = Math.min(3.0, 1 + state.distance * 0.00005 + state.zone * 0.15);

    return events;
  }

  reset();
  return { state, reset, step };
}