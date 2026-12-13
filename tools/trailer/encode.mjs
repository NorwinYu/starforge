/**
 * Cuts the captured shots together into the film: build/trailer/starforge-trailer.mp4.
 *
 * Every shot must hold exactly the frames the storyboard asks for; they are laid out in order, the encoder
 * (tools/trailer/encode.m, macOS only) is built if it is missing or out of date, the picture is encoded with the
 * score, and the finished file is read back to say what is in it.
 *
 *   node tools/trailer/encode.mjs            the film
 *   node tools/trailer/encode.mjs --check    and the checks: decoded pictures of the film are compared with the
 *                                            frames they were made from, and its sound with the score
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FPS, HEIGHT, SHOTS, STARTS, TOTAL_FRAMES, TOTAL_SECONDS, WIDTH } from './storyboard.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const build = join(root, 'build/trailer');
const frames = join(build, 'frames');
const sequence = join(build, 'sequence');
const stills = join(build, 'stills');
const score = join(build, 'score.wav');
const source = join(root, 'tools/trailer/encode.m');
const tool = join(build, 'encode');
const film = join(build, 'starforge-trailer.mp4');
/** Bits a second for the picture: 1080p30 at 16 Mbit/s keeps the fine grain of snow and stars, and holds a film of this length to a size that still travels. */
const BITRATE = 16000000;
/** How far a decoded picture may be from the frame it was made from, in levels of 255, before it is not that frame. */
const TOLERANCE = 5;
/** How far the mean of a colour may have moved, in levels of 255: red and blue changing places shows up here at once. */
const BIAS = 2;
const wantCheck = process.argv.includes('--check');

const name = (i) => String(i).padStart(4, '0') + '.jpg';
const run = (argv) => execFileSync(tool, argv, { encoding: 'utf8' });

/** How far the picture of the film at a time is from a captured frame: the mean difference, and the mean of each colour's. */
function compare(time, frame) {
  const found = /difference ([0-9.]+) \/ 255, bias ([+-]?[0-9.]+) ([+-]?[0-9.]+) ([+-]?[0-9.]+)/.exec(run(['--compare', film, time, frame]));
  const bias = found ? [Number(found[2]), Number(found[3]), Number(found[4])] : [99, 99, 99];
  return { difference: Number(found?.[1] ?? 99), bias };
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

/* Every frame the storyboard asks for, and nothing else. */
for (const shot of SHOTS) {
  const dir = join(frames, shot.id);
  if (!existsSync(dir)) fail(`the shot ${shot.id} has not been captured: node tools/trailer/capture.mjs ${shot.id}`);
  let missing = 0;
  for (let i = 0; i < shot.frames; i++) if (!existsSync(join(dir, name(i)))) missing++;
  const have = readdirSync(dir).filter((n) => n.endsWith('.jpg')).length;
  if (missing > 0 || have !== shot.frames) {
    fail(`the shot ${shot.id} has ${have} frames and is missing ${missing}, the storyboard asks for ${shot.frames}: node tools/trailer/capture.mjs ${shot.id}`);
  }
}
if (!existsSync(score)) fail('there is no score: node tools/trailer/audio.mjs');

/* One numbered sequence in the order of the storyboard: the encoder reads a directory in name order. */
rmSync(sequence, { recursive: true, force: true });
mkdirSync(sequence, { recursive: true });
let at = 0;
for (const shot of SHOTS) {
  for (let i = 0; i < shot.frames; i++) {
    const from = join(frames, shot.id, name(i));
    const to = join(sequence, String(at++).padStart(6, '0') + '.jpg');
    try {
      linkSync(from, to);
    } catch {
      copyFileSync(from, to);
    }
  }
}

if (!existsSync(tool) || statSync(tool).mtimeMs < statSync(source).mtimeMs) {
  console.log('building the encoder');
  execFileSync('clang', ['-fobjc-arc', '-O2', '-framework', 'AVFoundation', '-framework', 'CoreGraphics', '-framework', 'ImageIO', '-framework', 'CoreMedia', '-framework', 'CoreVideo', '-framework', 'AudioToolbox', source, '-o', tool], { stdio: 'inherit' });
}

console.log(`encoding ${TOTAL_FRAMES} frames, ${TOTAL_SECONDS} s`);
execFileSync(tool, ['--frames', sequence, '--out', film, '--fps', String(FPS), '--width', String(WIDTH), '--height', String(HEIGHT), '--audio', score, '--bitrate', String(BITRATE)], { stdio: 'inherit' });
rmSync(sequence, { recursive: true, force: true });

/* What the file really holds. */
const probe = run(['--probe', film]);
const seconds = Number(/duration ([0-9.]+) s/.exec(probe)?.[1] ?? 0);
const picture = /^track vide /m.test(probe);
const sound = /^track soun /m.test(probe);
console.log(probe.trim());
console.log(`${film}: ${(statSync(film).size / 1e6).toFixed(1)} MB`);
if (!picture || !sound || Math.abs(seconds - TOTAL_SECONDS) > 0.05) fail('the film is not what the storyboard asks for');

if (wantCheck) {
  /* Two frames of every shot, and the first and the last of the film. */
  const samples = [];
  for (const [k, shot] of SHOTS.entries()) {
    for (const part of [0.25, 0.75]) samples.push({ shot: shot.id, i: Math.floor(shot.frames * part), n: shot.frames, at: STARTS[k].frame });
  }
  const last = SHOTS[SHOTS.length - 1];
  samples.push({ shot: SHOTS[0].id, i: 0, n: SHOTS[0].frames, at: 0 });
  samples.push({ shot: last.id, i: last.frames - 1, n: last.frames, at: STARTS[STARTS.length - 1].frame });
  rmSync(stills, { recursive: true, force: true });
  mkdirSync(stills, { recursive: true });
  let worst = 0;
  for (const s of samples) {
    const time = ((s.at + s.i) / FPS).toFixed(6);
    run(['--still', film, time, join(stills, `${s.shot}-${String(s.i).padStart(4, '0')}.png`)]);
    const { difference, bias } = compare(time, join(frames, s.shot, name(s.i)));
    worst = Math.max(worst, difference);
    let line = `${s.shot} frame ${s.i} at ${Number(time).toFixed(2)} s: ${difference.toFixed(2)} / 255 from the captured frame`;
    if (difference > TOLERANCE) fail(`${line}: the film is not the capture`);
    if (Math.max(...bias.map(Math.abs)) > BIAS) fail(`${s.shot} frame ${s.i}: the colours have moved by ${bias.join(' ')}`);
    /* The frame after it has to be further away, or the film is a frame out of step. */
    if (s.i + 1 < s.n) {
      const after = compare(time, join(frames, s.shot, name(s.i + 1))).difference;
      line += `, the next frame ${after.toFixed(2)}`;
      if (after < difference - 0.05) fail(`${s.shot} frame ${s.i}: the film is a frame out of step with the capture`);
    }
    console.log(line);
  }
  console.log(`the picture is the capture: the widest difference is ${worst.toFixed(2)} / 255`);

  /* And the sound is the score, on the same clock as the picture. */
  const found = /sound offset (-?[0-9.]+) ms, match ([0-9.]+)/.exec(run(['--sync', film, score]));
  const offset = Number(found?.[1] ?? 99);
  const alike = Number(found?.[2] ?? 0);
  console.log(`the sound is ${offset.toFixed(2)} ms from the score, match ${alike.toFixed(3)}`);
  if (Math.abs(offset) > 2 || alike < 0.95) fail('the sound of the film is not the score');
}
