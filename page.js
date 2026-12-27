// Plays the clips, and moves the papers in time with them. Without this file the page still reads
// well, the play buttons are plain links to the clips, and the papers are plain colours.

import { CLIPS } from './clips.js';
import { LitmusPaper } from './papers/litmus.js';
import { DrumlinPaper } from './papers/drumlin.js';
import { SoundingsPaper } from './papers/soundings.js';
import { BaizePaper } from './papers/baize.js';
import { RoostPaper } from './papers/roost.js';

const KINDS = { litmus: LitmusPaper, drumlin: DrumlinPaper, soundings: SoundingsPaper, baize: BaizePaper, roost: RoostPaper };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const said = document.getElementById('said');

// The clips ------------------------------------------------------------------

const audio = new Audio();
audio.preload = 'none';
const buttons = [];
let current = null;                      // the clip in the player, playing or paused

for (const link of document.querySelectorAll('a[data-clip]')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = link.className;
  button.dataset.clip = link.dataset.clip;
  button.innerHTML = '<span><span class="quiet">Play </span></span>';
  button.firstChild.append(link.textContent);
  button.addEventListener('click', () => toggle(link.dataset.clip, link.href));
  link.replaceWith(button);
  buttons.push(button);
}

function toggle(name, address) {
  if (current === name && !audio.paused) { audio.pause(); return; }
  if (current !== name || audio.error) {
    current = name;
    audio.src = address;
  }
  said.textContent = '';
  audio.play().catch((error) => {
    if (error.name === 'AbortError') return;       // another clip was chosen first
    said.textContent = 'That clip didn’t load. Check your connection and try again.';
    show();
  });
  show();
}

function show() {
  const playing = !audio.paused && !audio.error;
  for (const button of buttons) {
    const mine = button.dataset.clip === current;
    button.toggleAttribute('data-playing', mine && playing);
    button.querySelector('.quiet').textContent = mine && playing ? 'Pause ' : 'Play ';
    button.style.setProperty('--through', mine && audio.duration ? (audio.currentTime / audio.duration).toFixed(4) : 0);
  }
}
// "playing" comes once there is sound, which on a slow connection is well after "play".
for (const event of ['play', 'playing', 'pause', 'seeked', 'error']) audio.addEventListener(event, () => { show(); wake(); });
audio.addEventListener('timeupdate', show);
audio.addEventListener('ended', () => { audio.currentTime = 0; show(); });

// The papers -----------------------------------------------------------------

const papers = [...document.querySelectorAll('canvas[data-paper]')].map((canvas) => ({ canvas, kind: canvas.dataset.paper, seen: false, paper: null, size: '' }));

function fit(entry) {
  const { width, height } = entry.canvas.parentElement.getBoundingClientRect();
  const size = `${Math.round(width)} ${Math.round(height)} ${devicePixelRatio}`;
  if (!width || size === entry.size) return;
  entry.size = size;
  entry.paper ??= new KINDS[entry.kind](entry.canvas);
  entry.paper.resize(Math.round(width), Math.round(height), devicePixelRatio);
}

const near = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const entry = papers.find((p) => p.canvas.parentElement === target);
    entry.seen = isIntersecting;
    if (isIntersecting) fit(entry);
  }
  wake();
}, { rootMargin: '300px 0px' });
const sized = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const entry = papers.find((p) => p.canvas.parentElement === target);
    if (entry.seen) fit(entry);
  }
});
for (const { canvas } of papers) { near.observe(canvas.parentElement); sized.observe(canvas.parentElement); }

// The audio's own clock moves in steps in some browsers, so it is smoothed in between.
let frame = 0, last = 0, heard = 0, position = 0;
function wake() { if (!frame && !still.matches) { last = 0; frame = requestAnimationFrame(move); } }

function move(time) {
  const dt = last ? Math.min(0.1, (time - last) / 1000) : 0;
  last = time;

  const playing = current && !audio.paused && audio.readyState > 2, clip = playing ? CLIPS[current] : null;
  if (playing) {
    if (audio.currentTime !== heard || !dt) { heard = audio.currentTime; if (Math.abs(heard - position) > 0.08 || !dt) position = heard; else position += dt + (heard - position) * 0.1; }
    else position += dt;
  }

  let busy = playing;
  for (const { seen, paper, kind } of papers) {
    if (!seen || !paper) continue;
    if (clip?.[kind]) paper.play(clip[kind], position, dt);
    else if (paper.rest(dt)) busy = true;
  }
  if (playing) show();
  frame = busy && !still.matches ? requestAnimationFrame(move) : 0;
}
still.addEventListener('change', wake);

// Copying the folder's path --------------------------------------------------

if (navigator.clipboard)
  for (const path of document.querySelectorAll('.path')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Copy';
    button.addEventListener('click', async () => {
      await navigator.clipboard.writeText(path.querySelector('code').textContent);
      button.textContent = said.textContent = 'Copied';
      setTimeout(() => { button.textContent = 'Copy'; }, 2000);
    });
    path.append(button);
  }
