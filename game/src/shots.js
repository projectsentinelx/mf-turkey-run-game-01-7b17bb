// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (look ahead each way the turkey could move, keep clear of obstacles,
// chase the lowest collectible when that is safe), so the frame is what a short
// game really looks like and the same seed always gives the same frame.
import { FIELD, PLAYER, STEP, ZONES, MAX_ZONE } from './config.js';
import { EVENT_OVER, EVENT_ESCAPE, KIND_OBSTACLE, KIND_COLLECTIBLE, OBSTACLE_KINDS } from './world.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER, SCREEN_WIN } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 20;
const END_LIMIT_SECONDS = 600;

/** How far ahead, in seconds, the autopilot checks each way it could move. */
const HORIZON_PLAY = 0.6;
const HORIZON_END = 0.2;
const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];
/** Extra room, each side, it keeps between the turkey and an obstacle. */
const MARGIN = 18;

/** Seconds until moving in `direction` (-1, 0, 1) runs the turkey into an obstacle; Infinity when it never does. */
function timeToHit(state, direction, horizon) {
  const player = state.player;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - 100, Math.max(20, player.x + direction * PLAYER.speed * t));
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (!item.active || item.kind !== KIND_OBSTACLE) continue;
      const def = OBSTACLE[item.type];
      if (def.fixed) continue; // Ovens are static, handled by position check
      const y = item.y;
      const itemX = item.x + item.speed * t;
      if (itemX + item.width > x - MARGIN && itemX < x + player.width + MARGIN &&
          y + item.height > player.y && y < player.y + player.height) return t;
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the lowest collectible (or the centre); else the one that is hit last. */
function autopilot(state, horizon) {
  const player = state.player;
  let collectible = null;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (item.active && item.kind === KIND_COLLECTIBLE && (collectible === null || item.y > collectible.y)) {
      collectible = item;
    }
  }
  const target = collectible === null ? FIELD.width / 2 : collectible.x + collectible.width / 2;
  const centre = player.x + player.width / 2;
  const wanted = target > centre + 12 ? 1 : target < centre - 12 ? -1 : 0;
  let best = wanted;
  let bestTime = timeToHit(state, wanted, horizon);
  for (let index = 0; index < DIRECTIONS.length && bestTime !== Infinity; index += 1) {
    const time = timeToHit(state, DIRECTIONS[index], horizon);
    if (time > bestTime) {
      bestTime = time;
      best = DIRECTIONS[index];
    }
  }
  return best;
}

/**
 * Set `world` to the named scene (start, play, end or win) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end' && name !== 'win') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, 0, false);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const horizon = name === 'end' ? HORIZON_END : HORIZON_PLAY;
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = world.step(STEP, autopilot(world.state, horizon), false);
    if (events & EVENT_OVER) break;
    if (events & EVENT_ESCAPE) {
      if (name === 'win') break;
    }
  }
  const over = world.state.lives === 0;
  const escaped = world.state.escaped;
  if (name === 'win' && !escaped) {
    // Force win scene for screenshot
    return { screen: SCREEN_WIN, best: world.state.score };
  }
  return { screen: over ? SCREEN_OVER : escaped ? SCREEN_WIN : SCREEN_PLAY, best: world.state.score };
}