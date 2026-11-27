// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the random pattern. ?shot=start|play|end|win (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN, ZONES, MAX_ZONE } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_JUMP, EVENT_HIT, EVENT_COLLECT, EVENT_ZONE_CHANGE, EVENT_ESCAPE, EVENT_OVER } from './world.js';
import { ACTION_JUMP, ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { SFX } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let gameTime = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    gameTime = 0;
    screen = SCREEN_PLAY;
    SFX.prime();
    SFX.ambience('farmyard');
    announce('Running! Escape the farmer!');
  }

  function endGame() {
    screen = SCREEN_OVER;
    SFX.stopAmbience();
    SFX.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Caught! Score ${world.state.score}. Distance ${Math.floor(world.state.distance)}m. Best ${best}.`);
  }

  function winGame() {
    screen = SCREEN_WIN;
    SFX.stopAmbience();
    SFX.victory();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Escaped! Score ${world.state.score}. Distance ${Math.floor(world.state.distance)}m. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      SFX.stopAmbience();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      const zoneName = ZONES[Math.min(world.state.zone, MAX_ZONE)].name;
      SFX.ambience(zoneName);
      announce('Running!');
    }
  }

  function handleEvents(events) {
    if (events & EVENT_JUMP) SFX.jump();
    if (events & EVENT_HIT) {
      SFX.hit();
      if (world.state.lives === 1) announce('Hit! Last life!');
      else announce(`Hit! ${world.state.lives} lives left.`);
    }
    if (events & EVENT_COLLECT) SFX.collect(world.state.score % 25);
    if (events & EVENT_ZONE_CHANGE) {
      SFX.zoneChange();
      const zoneName = ZONES[Math.min(world.state.zone, MAX_ZONE)].name;
      SFX.setAmbienceZone(zoneName);
      announce(`Entering ${zoneName}!`);
    }
    if (events & EVENT_ESCAPE) winGame();
    else if (events & EVENT_OVER) endGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, 0, false);
      return;
    }
    const jump = input.takeJump();
    const direction = input.direction();
    const events = world.step(STEP, direction, jump);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    gameTime += dt;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, gameTime);
  }

  // Leaving the tab pauses a running game rather than letting obstacles pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      SFX.stopAmbience();
      announce('Paused.');
    }
  });

  announce('Turkey Escape. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();