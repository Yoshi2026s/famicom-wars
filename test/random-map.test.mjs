import assert from 'node:assert/strict';
import {test} from 'node:test';
import BattleMap from '../public/rules.js';
import './fixed-dice.mjs';
import generator from '../public/map-generator.js';

const {generateMap, validateGeneratedMap} = generator;
const roundTrip = state => BattleMap.fromCrossingSnapshot(JSON.parse(JSON.stringify(state)));
const key = ({x, y}) => `${x},${y}`;
const adjacent = ({x, y}) => [{x: x + 1, y}, {x: x - 1, y}, {x, y: y + 1}, {x, y: y - 1}];

test('ランダムマップは同じ種なら同じ形になり、左右対称で両軍の施設がそろう', () => {
  const layouts = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const map = generateMap(seed);
    assert.deepEqual(generateMap(seed), map);
    assert.equal(validateGeneratedMap(map), true);
    assert.deepEqual([map.width, map.height, map.version], [44, 30, 7]);
    for (const row of map.terrain) assert.equal([...row].reverse().join(''), row);
    const {friendly, enemy} = map.headquarters;
    assert.deepEqual([enemy.x, enemy.y], [map.width - 1 - friendly.x, friendly.y]);
    const count = (owner, kind) => map.sites.filter(site => site.owner === owner && site.kind === kind).length;
    for (const kind of ['factory', 'city', 'airfield', 'port', 'oilfield', 'depot', 'fortress', 'hospital']) assert.equal(count('friendly', kind), count('enemy', kind), kind);
    assert.ok(count('friendly', 'factory') >= 1);
    layouts.add(map.terrain.join(''));
  }
  assert.ok(layouts.size >= 55, '種ごとに違う地形になる');
});

test('新しい対戦は毎回別のマップで、両軍とも部隊なしで始まり初手から生産できる', () => {
  const first = BattleMap.newMatch('coastal', 101);
  const second = BattleMap.newMatch('coastal', 202);
  assert.notDeepEqual(first.terrain, second.terrain);
  const game = first;
  assert.deepEqual([game.friendlyUnits.length, game.enemyUnits.length], [0, 0]);
  assert.deepEqual(game.funds, {friendly: 10000, enemy: 10000});
  assert.equal(game.result, null);
  assert.equal(game.canMove, false);
  assert.equal(game.canAttack, false);
  assert.deepEqual([game.activeUnit.x, game.activeUnit.y], [game.headquarters.friendly.x, game.headquarters.friendly.y]);

  const home = game.facilityAt(game.headquarters.friendly.x, game.headquarters.friendly.y);
  assert.equal(game.productionStatus(home), 'ready');
  const infantry = game.produce('infantry', home);
  assert.equal(game.activeUnit, infantry);
  const factory = game.sites.find(site => site.kind === 'factory' && site.owner === 'friendly');
  assert.equal(game.produce('tank', factory)?.type.id, 'tank');

  game.endTurn();
  assert.equal(game.turn, 2);
  assert.ok(game.enemyUnits.length >= 1, 'CPUも最初のターンに生産する');
  assert.ok(game.enemyUnits.every(unit => unit.readyTurn === 2));
  assert.equal(game.result, null);
});

test('中央の陸路と沿岸の争点があり、双方の港から哨戒艇が洋上油田に届く', () => {
  const distance = (from, to) => Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
  const coasts = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const game = BattleMap.newMatch('coastal', seed);
    const platforms = game.sites.filter(site => site.kind === 'platform');
    const port = game.sites.find(site => site.kind === 'port' && site.owner === 'friendly');
    const patrol = game.unitTypes.find(type => type.id === 'patrol');
    assert.equal(platforms.length, 2);
    assert.equal(game.sites.filter(site => site.kind === 'port' && !site.island && site.owner === 'neutral').length, 2);
    assert.ok(platforms.every(site => site.owner === 'neutral' && game.terrainAt(site.x, site.y).id === 'sea'));
    assert.equal(platforms[0].y, platforms[1].y);
    assert.equal(platforms[0].x + platforms[1].x, game.width - 1);
    coasts.add(platforms[0].y);
    for (const site of game.sites.filter(site => site.kind !== 'platform')) {
      assert.equal(game.terrainAt(site.x, site.y).id, 'road', site.kind);
    }
    const city = game.sites.find(site => site.kind === 'city' && site.owner === 'neutral' && site.x < game.width / 2);
    const forward = game.sites.find(site => site.kind === 'port' && !site.island && site.owner === 'neutral' && site.x < game.width / 2);
    assert.ok(distance(city, forward) <= 4);
    assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
      Number.isFinite(game.movementCost(patrol, city.x + dx, city.y + dy))), '沿岸の中立都市を海から狙える');
    for (const side of ['friendly', 'enemy']) {
      const homePort = side === 'friendly' ? port : game.facilityAt(game.width - 1 - port.x, port.y);
      assert.equal(homePort.owner, side);
      const target = platforms.find(site => side === 'friendly' ? site.x < game.width / 2 : site.x >= game.width / 2);
      const key = `${target.x},${target.y}`;
      const unit = {type: patrol, x: homePort.x, y: homePort.y, hp: 10, readyTurn: 1};
      const firstMoves = game.unitReach(unit).move;
      assert.ok(firstMoves.has(key) || [...firstMoves.keys()].some(position => {
        const [x, y] = position.split(',').map(Number);
        return game.unitReach({...unit, x, y}).move.has(key);
      }), `${side}の初期港から哨戒艇の移動2回以内（seed ${seed}）`);
    }
  }
  assert.equal(coasts.size, 2);
});

test('離島は本土から歩けず、両軍の港から離島の港・都市・補給所へ渡れる', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const game = BattleMap.newMatch('coastal', seed);
    const reach = (type, start) => {
      const reached = new Map([[key(start), start]]);
      for (const position of reached.values()) {
        for (const next of adjacent(position)) {
          if (next.x >= 0 && next.x < game.width && next.y >= 0 && next.y < game.height
            && !reached.has(key(next)) && Number.isFinite(game.movementCost(type, next.x, next.y))) reached.set(key(next), next);
        }
      }
      return reached;
    };
    const infantry = game.unitTypes.find(type => type.id === 'infantry');
    const landingCraft = game.unitTypes.find(type => type.id === 'landingcraft');
    const sites = game.sites.filter(site => site.island);
    assert.equal(sites.length, 6);
    for (const side of ['friendly', 'enemy']) {
      const homePort = game.sites.find(site => site.kind === 'port' && site.owner === side);
      const bySea = reach(landingCraft, homePort);
      const mainland = reach(infantry, game.headquarters[side]);
      const island = sites.filter(site => (site.x < game.width / 2) === (side === 'friendly'));
      assert.deepEqual(island.map(site => site.kind).sort(), ['city', 'depot', 'port']);
      const onIsland = reach(infantry, island[0]);
      assert.ok(island.every(site => onIsland.has(key(site)) && !mainland.has(key(site)) && site.owner === 'neutral'));
      assert.ok(bySea.has(key(island.find(site => site.kind === 'port'))));
      assert.ok([...onIsland.values()].some(land => adjacent(land).some(water =>
        bySea.has(key(water)) && game.terrainAt(water.x, water.y).water)), `${side}の港から上陸可能（seed ${seed}）`);
    }
  }
});

test('離島マップの保存は島の施設と海からの到達性を要求する', () => {
  const map = generateMap(25);
  const noIslandPorts = {...map, sites: map.sites.filter(site => !site.island || site.kind !== 'port')};
  assert.equal(validateGeneratedMap(noIslandPorts), false);
  const former = new BattleMap('coastal', {map: {...noIslandPorts, version: 6}}).crossingSnapshot();
  assert.deepEqual(roundTrip(former).crossingSnapshot(), former);
  const missingIsland = {...map, sites: map.sites.filter(site => !site.island || site.kind !== 'city')};
  assert.equal(validateGeneratedMap(missingIsland), false);
  const mislabeled = {...map, sites: map.sites.map(site => site.island ? {...site, island: false} : site)};
  assert.equal(validateGeneratedMap(mislabeled), false);

  const site = map.sites.find(site => site.island);
  const island = new Map([[key(site), site]]);
  const coast = new Set();
  for (const tile of island.values()) {
    for (const next of adjacent(tile)) {
      const id = map.terrain[next.y]?.[next.x];
      if (id === 'o' || id === 'h') coast.add(key(next));
      else if (id && !island.has(key(next)) && !['e', 'r'].includes(id)) island.set(key(next), next);
    }
  }
  const terrain = map.terrain.map((row, y) => [...row].map((id, x) => coast.has(key({x, y})) ? 'e' : id).join(''));
  assert.equal(validateGeneratedMap({...map, terrain}), false);
});

test('哨戒艇は洋上油田の占領を続けられ、保存と再開後も占領・収入に反映される', () => {
  const game = BattleMap.newMatch('coastal', 31);
  const port = game.sites.find(site => site.kind === 'port' && site.owner === 'friendly');
  const forward = game.sites.find(site => site.kind === 'port' && !site.island && site.owner === 'neutral');
  const platform = game.sites.find(site => site.kind === 'platform');
  const boat = game.produce('patrol', port);
  const type = id => game.unitTypes.find(unit => unit.id === id);
  assert.equal(game.canCaptureSite(boat.type, platform), true);
  assert.equal(game.canCaptureSite(boat.type, forward), false);
  assert.equal(game.canCaptureSite(type('infantry'), forward), true);
  for (const id of ['infantry', 'fighter', 'destroyer']) assert.equal(game.canCaptureSite(type(id), platform), false);
  game.endTurn();
  Object.assign(boat, {x: platform.x - 1, y: platform.y, hp: 6});
  game.choose(boat.x, boat.y);
  assert.equal(game.stageMove(platform.x, platform.y), true);
  assert.equal(platform.owner, 'neutral');
  assert.equal(game.confirmMove(), true);
  assert.equal(game.captureProgress(platform).points, 4);
  const restored = roundTrip(game.crossingSnapshot());
  const restoredSite = restored.facilityAt(platform.x, platform.y);
  assert.equal(restored.captureProgress(restoredSite).points, 4);

  for (const enemy of restored.enemyUnits) enemy.readyTurn = 99;
  restored.endTurn();
  const income = restored.incomeFor('friendly');
  assert.equal(restored.captureHere().completed, true);
  assert.equal(restoredSite.owner, 'friendly');
  assert.equal(restored.productionSiteAt(platform.x, platform.y), undefined);
  assert.equal(restored.facilityRecovery(restoredSite, boat.type), 0);
  assert.equal(restored.incomeFor('friendly'), income + 2000);
});

test('陸上の相手しかいないときもCPUは哨戒艇を生産し、洋上油田に向かう', () => {
  const game = BattleMap.newMatch('coastal', 84);
  const playerBase = game.facilityAt(game.headquarters.friendly.x, game.headquarters.friendly.y);
  game.produce('infantry', playerBase);
  game.endTurn();
  assert.ok(game.enemyUnits.some(unit => unit.type.id === 'patrol'));
  for (let turn = 0; turn < 4; turn++) game.endTurn();
  assert.ok(game.sites.some(site => site.kind === 'platform' && site.owner === 'enemy'));
});

test('部隊を出していない側は全滅扱いにならず、CPUは相手が部隊なしでも生産する', () => {
  const game = BattleMap.newMatch('coastal', 7);
  game.endTurn();
  assert.equal(game.result, null);
  assert.equal(game.friendlyUnits.length, 0);
  assert.ok(game.enemyUnits.length >= 1);
  for (const unit of game.enemyUnits) unit.hp = 0;
  assert.equal(game.result, 'victory');
});

test('ランダムマップの対戦は部隊なしの状態でも保存から同じマップで再開でき、壊れた地図は受け付けない', () => {
  const game = BattleMap.newMatch('coastal', 4242);
  const empty = game.crossingSnapshot();
  assert.equal(empty.activeUnit, -1);
  assert.equal(empty.map.sites.filter(site => site.island).length, 6);
  const resumed = roundTrip(empty);
  assert.ok(resumed);
  assert.deepEqual(resumed.terrain, game.terrain);
  assert.deepEqual(resumed.crossingSnapshot(), empty);

  game.produce('infantry', game.facilityAt(game.headquarters.friendly.x, game.headquarters.friendly.y));
  game.endTurn();
  const saved = game.crossingSnapshot();
  const loaded = roundTrip(saved);
  assert.deepEqual(loaded.crossingSnapshot(), saved);
  assert.deepEqual(loaded.sites.map(({kind, x, y}) => [kind, x, y]), game.sites.map(({kind, x, y}) => [kind, x, y]));

  const broken = JSON.parse(JSON.stringify(saved));
  broken.map.terrain[0] = 'x'.repeat(broken.map.width);
  assert.equal(roundTrip(broken), null);
  const unfair = JSON.parse(JSON.stringify(saved));
  unfair.map.sites = unfair.map.sites.filter(site => !(site.owner === 'enemy' && site.kind === 'factory'));
  assert.equal(roundTrip(unfair), null);
});

test('施設での回復は兵種価格の1割×回復HPを払い、足りなければ払える分だけ回復する', () => {
  const game = BattleMap.newMatch('coastal', 99);
  const home = game.facilityAt(game.headquarters.friendly.x, game.headquarters.friendly.y);
  const tank = game.produce('tank', home);
  game.endTurn();
  tank.hp = 5;
  // Income arrives first; leave exactly enough for one HP of tank repair (400).
  game.funds.friendly = 400 - game.incomeFor('friendly');
  for (const enemy of game.enemyUnits) enemy.readyTurn = game.turn + 2;
  game.funds.enemy = 0;
  game.endTurn();
  assert.equal(tank.hp, 6);
  assert.equal(game.funds.friendly, 0);
  assert.deepEqual(game.facilityHealing.filter(({side}) => side === 'friendly'),
    [{side: 'friendly', unit: '戦車', amount: 1, facility: 'headquarters', cost: 400}]);

  game.funds.friendly = 50000;
  game.endTurn();
  assert.equal(tank.hp, 8);
  assert.equal(game.funds.friendly, 50000 + game.incomeFor('friendly') - 800);
});
