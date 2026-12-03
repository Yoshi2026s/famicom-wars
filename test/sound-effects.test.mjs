import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import BattleMap from '../public/rules.js';
import unitEffects from '../public/unit-combat-effects.js';

const script = readFileSync(new URL('../public/combat-audio.js', import.meta.url), 'utf8');
const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const units = new BattleMap('coastal').unitTypes;

function load() {
  const window = {addEventListener() {}};
  const document = {hidden: false, querySelectorAll: () => [], addEventListener() {}, getElementById: () => null};
  const localStorage = {getItem: () => null, setItem() {}};
  return new Function('window', 'document', 'localStorage', script + '\nreturn combatAudio;')(window, document, localStorage);
}

function check(samples, kind) {
  assert.ok(samples.length > 0, `${kind} が無音`);
  let peak = 0;
  for (const value of samples) {
    assert.ok(Number.isFinite(value), `${kind} に不正な値`);
    peak = Math.max(peak, Math.abs(value));
  }
  assert.ok(peak > .2 && peak <= 1, `${kind} の音量 ${peak}`);
  return peak;
}

test('輸送3種の搭乗・降車音はそれぞれ異なり、音割れしない', () => {
  const audio = load();
  const clips = [];
  for (const id of ['apc', 'transportheli', 'landingcraft']) {
    for (const order of ['board', 'unload']) {
      const cue = `transport-${id}-${order}`;
      const clip = audio.synthesize(cue, 22050);
      check(clip, cue);
      assert.ok(clips.every(other => !Buffer.from(other.buffer).equals(Buffer.from(clip.buffer))), cue);
      clips.push(clip);
    }
  }
});

test('全24兵種の被弾・撃破音と攻撃できる21兵種の発射音が割れずに鳴る', () => {
  const audio = load();
  assert.equal(units.length, 24);
  assert.equal(units.filter(unit => !unit.transport).length, 21);
  for (const {id: unit, transport} of units) {
    const shot = audio.synthesize(`shot-${unit}`, 22050, 1);
    if (transport) assert.equal(shot.length, 0);
    else check(shot, `shot-${unit}`);
    for (const domain of ['land', 'sea', 'air']) {
      check(audio.synthesize(`impact-${unit}:${domain}`, 22050), `impact-${unit}:${domain}`);
      check(audio.synthesize(`defeat-${unit}:${domain}`, 22050), `defeat-${unit}:${domain}`);
    }
  }
  // Accents laid over hits: critical, armor bouncing the round off, and a kill.
  for (const accent of ['accent-critical', 'accent-blocked', 'accent-kill', 'accent-counter', 'accent-breakthrough']) {
    check(audio.synthesize(accent, 22050), accent);
  }
  // Weapons differ: a fighter's missile is not the scout's machine gun, and a bomber is not a tank.
  assert.notDeepEqual(audio.synthesize('shot-fighter', 22050), audio.synthesize('shot-scout', 22050));
  assert.notDeepEqual(audio.synthesize('shot-bomber', 22050), audio.synthesize('shot-tank', 22050));
  // Repeated shots use several variations.
  assert.notDeepEqual(audio.synthesize('shot-tank', 22050, 0), audio.synthesize('shot-tank', 22050, 1));
});

test('全兵種が専用の発射間隔・閃光・被弾・撃破の組み合わせを持つ', () => {
  assert.deepEqual(Object.keys(unitEffects.choreography).sort(), units.map(unit => unit.id).sort());
  const attacks = new Set();
  const bodies = new Set();
  for (const unit of units) {
    const {cadence, round, muzzle, color, hit, loss, size} = unitEffects.profile(unit.id);
    if (unit.transport) assert.equal(cadence.length, 0, unit.id);
    else {
      assert.ok(cadence.length > 0 && cadence.length <= 6, unit.id);
      assert.ok(cadence.every((time, index) => time >= 0 && (!index || time > cadence[index - 1])), unit.id);
      attacks.add(JSON.stringify([cadence, round, muzzle, color]));
    }
    bodies.add(JSON.stringify([hit, loss, size]));
  }
  assert.deepEqual([attacks.size, bodies.size], [21, 24]);
});

test('全兵種の被弾・撃破で、対応する破片が実際に生成される', () => {
  const source = readFileSync(new URL('../public/unit-combat-effects.js', import.meta.url), 'utf8');
  const document = {
    createDocumentFragment: () => ({pieces: [], append(piece) { this.pieces.push(piece); }}),
    createElement: () => ({dataset: {}, style: {}}),
  };
  const effects = new Function('document', source + '\nreturn UnitCombatEffects;')(document);
  const layer = {replaceChildren(fragment) { this.pieces = fragment.pieces; }};
  for (const {id} of units) {
    const spec = effects.profile(id);
    for (const [fatal, damage, count] of [[false, 3, 8], [true, 10, 16]]) {
      effects.impact(layer, spec, {fatal, deflected: false, damage, direction: 1});
      assert.equal(layer.pieces.length, count, id);
      assert.ok(layer.pieces.every(piece => piece.dataset.shape && !piece.style.cssText.includes('NaN')), id);
    }
  }
});

test('小型スピーカーを想定した帯域で、陸海空の着弾とレア演出の立ち上がりが埋もれない', () => {
  const audio = load();
  const rate = 22050;
  const attackFrames = Math.round(rate * .22);
  const lower = 1 - Math.exp(-2 * Math.PI * 360 / rate);
  const upper = 1 - Math.exp(-2 * Math.PI * 2500 / rate);
  const cues = [
    ['shot-tank', .055], ['shot-submarine', .075], ['shot-fighter', .075],
    ['impact-infantry:land', .05], ['impact-tank:land', .05],
    ['impact-battleship:sea', .065], ['impact-fighter:air', .065],
    ['accent-critical', .11], ['accent-blocked', .085], ['accent-breakthrough', .09],
  ];
  for (const [cue, minimum] of cues) {
    const samples = audio.synthesize(cue, rate);
    let low = 0;
    let high = 0;
    let energy = 0;
    for (const sample of samples.subarray(0, attackFrames)) {
      low += (sample - low) * lower;
      high += (sample - high) * upper;
      energy += (high - low) ** 2;
    }
    const rms = Math.sqrt(energy / attackFrames);
    assert.ok(rms >= minimum, `${cue} の中域が小さい (${rms})`);
    assert.equal(Math.abs(samples.at(-1)), 0);
  }
});

test('音声を先読みする各タイマーで1つだけ合成し、繰り返し依頼と高サンプルレートでも負荷を抑える', () => {
  const callbacks = [];
  const rates = [];
  const listeners = new Map();
  class AudioContext {
    state = 'running';
    sampleRate = 96000;
    createBuffer(channels, length, rate) {
      rates.push(rate);
      return {getChannelData: () => new Float32Array(length)};
    }
  }
  const window = {AudioContext, addEventListener() {}};
  const document = {hidden: false, querySelectorAll: () => [], getElementById: () => null,
    addEventListener: (type, fn) => listeners.set(type, fn)};
  const audio = new Function('window', 'document', 'localStorage', 'setTimeout', script + '\nreturn combatAudio;')(
    window, document, {getItem: () => null}, fn => callbacks.push(fn));
  listeners.get('click')({isTrusted: true, target: {}});
  audio.prepare(['shot-drone', 'shot-support']);
  audio.prepare(['shot-drone', 'shot-support']);
  for (let i = 0; i < 6; i++) {
    assert.equal(callbacks.length, 1);
    callbacks.shift()();
    assert.equal(rates.length, i + 1);
  }
  assert.deepEqual(rates, Array(6).fill(32000));
  assert.equal(callbacks.length, 0);
  audio.prepare(['shot-drone']);
  assert.equal(callbacks.length, 0);
});

test('マップ・メニュー・占領・生産・手番の効果音がすべて作れ、ゲームの場面から呼ばれる', () => {
  const audio = load();
  const cues = ['select', 'inspect', 'confirm', 'cancel', 'error', 'open', 'close', 'produce', 'heal', 'capture-step',
    'capture-friendly', 'capture-enemy', 'turn-friendly', 'turn-enemy', 'start', 'move-foot', 'move-vehicle', 'move-air', 'move-sea'];
  const peaks = Object.fromEntries(cues.map(kind => [kind, check(audio.synthesize(kind, 22050), kind)]));
  // Taps stay quieter than battle explosions.
  assert.ok(peaks.select < check(audio.synthesize('defeat-tank:land', 22050), 'defeat'));
  assert.equal(audio.synthesize('unknown-cue', 22050).length, 0);
  for (const kind of ['select', 'inspect', 'confirm', 'cancel', 'error', 'open', 'produce', 'heal', 'capture-step', 'start']) {
    assert.match(game, new RegExp(`combatAudio\\.cue\\('${kind}'`), `${kind} がゲームから呼ばれていない`);
  }
  assert.match(game, /combatAudio\.cue\(`capture-\$\{side\}`\)/);
  assert.match(game, /combatAudio\.playMove\(unit\.type\)/);
  assert.match(game, /combatAudio\.playMove\(enemy\.type\)/);
});
