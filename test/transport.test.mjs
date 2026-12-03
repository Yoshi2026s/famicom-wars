import assert from 'node:assert/strict';
import {test} from 'node:test';
import BattleMap from '../public/rules.js';

const savedUnit = (type, x, y, props) => ({type, x, y, hp: 10, readyTurn: 1, moved: false, attacked: false, ...props});
const roundTrip = game => BattleMap.fromCrossingSnapshot(JSON.parse(JSON.stringify(game.crossingSnapshot())));

function coastalUnits(friendlyUnits, enemyUnits, props) {
  const snapshot = new BattleMap('coastal').crossingSnapshot();
  const game = BattleMap.fromCrossingSnapshot({...snapshot, friendlyUnits, enemyUnits: enemyUnits ?? snapshot.enemyUnits, ...props});
  assert.ok(game);
  return game;
}

test('装甲車に隣接搭乗し、乗員は盤面・射程・占領・修理から外れる', () => {
  let game = coastalUnits([savedUnit('apc', 5, 8), savedUnit('infantry', 4, 8, {hp: 6})]);
  let [carrier, passenger] = game.friendlyUnits;
  const city = game.facilityAt(passenger.x, passenger.y);
  assert.ok(!game.boardUnit(passenger, game.enemyUnits[0]));
  assert.ok(game.boardUnit(passenger, carrier));
  assert.deepEqual(game.cargoOf(carrier), [passenger]);
  assert.equal(game.friendlyAt(city.x, city.y), undefined);
  assert.equal(game.unitReach(passenger).move.size, 0);
  assert.equal(game.unitReach(carrier).attack.size, 0);
  assert.equal(game.canUnitAttack(passenger), false);
  assert.equal(game.activeUnit, carrier);
  game.endTurn();
  assert.equal(passenger.hp, 6);

  game.choose(carrier.x, carrier.y);
  assert.ok(game.stageMove(6, 8));
  assert.deepEqual(game.unloadingTargets(carrier, passenger), []);
  assert.ok(!game.unloadUnit(carrier, passenger, 6, 7));
  const restored = roundTrip(game);
  assert.deepEqual([restored.activeUnit.x, restored.activeUnit.y], [5, 8]);
  assert.equal(restored.friendlyUnits[1].carrier, restored.activeUnit);
  assert.ok(game.confirmMove());
  game = roundTrip(game);
  [carrier, passenger] = game.friendlyUnits;
  assert.deepEqual([carrier.x, carrier.y, passenger.x, passenger.y], [6, 8, 4, 8]);
  assert.ok(game.unloadUnit(carrier, passenger, 6, 7));
  assert.equal(game.friendlyAt(6, 7), passenger);
  assert.equal(game.canUnitAttack(passenger), false);
  assert.equal(carrier.attacked, true);
  assert.equal(passenger.attacked, true);
  assert.deepEqual(game.cargoOf(carrier), []);
  assert.ok(!Object.hasOwn(game.crossingSnapshot().friendlyUnits[1], 'carriedBy'));
});

test('輸送艦は歩兵系2部隊か車両1部隊、港でも水上や占有マスには降ろせない', () => {
  const game = coastalUnits([savedUnit('landingcraft', 4, 2), savedUnit('infantry', 3, 2),
    savedUnit('mortar', 5, 2), savedUnit('tank', 4, 3)]);
  const [ship, infantry, mortar, tank] = game.friendlyUnits;
  assert.ok(game.boardUnit(infantry, ship));
  assert.ok(!game.boardUnit(tank, ship));
  assert.ok(game.boardUnit(mortar, ship));
  assert.deepEqual(game.unloadingTargets(ship, infantry), [{x: 5, y: 2}, {x: 3, y: 2}]);
  assert.ok(!game.unloadUnit(ship, infantry, 4, 1));
  assert.ok(!game.unloadUnit(ship, infantry, 4, 3));
  assert.ok(game.unloadUnit(ship, infantry, 3, 2));
  assert.ok(!game.unloadUnit(ship, mortar, 5, 2));

  const vehicleGame = coastalUnits([savedUnit('landingcraft', 4, 2), savedUnit('tank', 4, 3), savedUnit('infantry', 5, 2)]);
  const [vehicleShip, vehicle, foot] = vehicleGame.friendlyUnits;
  assert.ok(vehicleGame.boardUnit(vehicle, vehicleShip));
  assert.ok(!vehicleGame.boardUnit(foot, vehicleShip));
  assert.equal(roundTrip(vehicleGame).friendlyUnits[1].carrier.type.id, 'landingcraft');
});

test('輸送ヘリは海上を越えるが、降車は地上のみで搭乗直後の占領は発生しない', () => {
  const game = coastalUnits([savedUnit('transportheli', 6, 2), savedUnit('antitank', 5, 2), savedUnit('scout', 4, 2)]);
  const [helicopter, passenger, scout] = game.friendlyUnits;
  assert.ok(!game.boardUnit(scout, helicopter));
  assert.ok(game.boardUnit(passenger, helicopter));
  game.choose(helicopter.x, helicopter.y);
  assert.ok(game.stageMove(10, 5));
  assert.ok(game.confirmMove());
  const neutralPort = game.facilityAt(10, 6);
  assert.ok(game.unloadUnit(helicopter, passenger, neutralPort.x, neutralPort.y));
  assert.equal(neutralPort.owner, 'neutral');
  game.choose(neutralPort.x, neutralPort.y);
  assert.equal(game.captureHere(), null);
  game.endTurn();
  game.choose(neutralPort.x, neutralPort.y);
  assert.ok(game.captureHere()?.completed);
  assert.equal(neutralPort.owner, 'friendly');
});

test('輸送艦の撃破は乗員を失うが攻撃予測で実際の乗員は変わらない', () => {
  const game = coastalUnits([savedUnit('heavytank', 4, 3)], [
    savedUnit('landingcraft', 4, 2, {hp: 1}), savedUnit('infantry', 3, 2, {carriedBy: 0}),
    savedUnit('mortar', 5, 2, {carriedBy: 0}), savedUnit('scout', 21, 9),
  ]);
  const [carrier, infantry, mortar] = game.enemyUnits;
  assert.ok(game.previewAttack(carrier).length);
  assert.equal(carrier.hp, 1);
  assert.deepEqual(game.cargoOf(carrier), [infantry, mortar]);
  assert.equal(game.canUnitAttack(game.activeUnit, infantry), false);
  game.random = () => .5;
  const [hit] = game.choose(carrier.x, carrier.y);
  assert.deepEqual(hit.lostCargo, [infantry.name, mortar.name]);
  assert.deepEqual(game.enemyUnits.map(unit => unit.hp), [0, 0, 0, 10]);
  assert.ok(!Object.hasOwn(infantry, 'carrier'));
  assert.ok(roundTrip(game));
});

test('搭載保存では使用済み座標が重複していても復元でき、不正な参照・過積載を拒否する', () => {
  const game = coastalUnits([savedUnit('landingcraft', 4, 2), savedUnit('infantry', 3, 2, {carriedBy: 0}),
    savedUnit('mortar', 5, 2, {carriedBy: 0}), savedUnit('tank', 3, 2)]);
  assert.equal(roundTrip(game).friendlyAt(3, 2).type.id, 'tank');
  for (const mutate of [
    saved => { saved.friendlyUnits[1].carriedBy = 1; },
    saved => { saved.friendlyUnits[0].carriedBy = 1; },
    saved => { saved.friendlyUnits[1].carriedBy = 50; },
    saved => { saved.friendlyUnits[1].carriedBy = 3; },
    saved => { saved.friendlyUnits[0].hp = 0; },
    saved => { saved.friendlyUnits[1].hp = 0; },
    saved => { saved.friendlyUnits[3].carriedBy = 0; },
    saved => { saved.activeUnit = 1; },
  ]) {
    const snapshot = game.crossingSnapshot();
    mutate(snapshot);
    assert.equal(BattleMap.fromCrossingSnapshot(snapshot), null, mutate.toString());
  }
});

test('CPUは輸送艦で離島に上陸し、降車直前の中断・再開でも同じ結果になる', () => {
  const game = BattleMap.newMatch('coastal', 1);
  game.random = () => .5;
  let boarded = false;
  let landed = false;
  while (game.turn <= 11 && !landed) {
    assert.ok(game.beginEnemyTurn());
    for (let action; (action = game.prepareEnemyAction());) {
      const {enemy, transport} = action;
      if (transport?.kind === 'board' && transport.carrier.type.id === 'landingcraft') boarded = true;
      if (transport?.kind === 'unload' && enemy.type.id === 'landingcraft') {
        assert.ok(boarded);
        const restored = roundTrip(game);
        restored.random = game.random;
        const next = restored.prepareEnemyAction();
        assert.deepEqual(next, action);
        assert.ok(game.cities.some(site => site.island
          && Math.abs(site.x - transport.landing.x) + Math.abs(site.y - transport.landing.y) <= 3));
        restored.resolveEnemyAction(next);
        game.resolveEnemyAction(action);
        assert.deepEqual(restored.crossingSnapshot(), game.crossingSnapshot());
        assert.equal(game.enemyAt(transport.landing.x, transport.landing.y), transport.passenger);
        assert.equal(game.cargoOf(enemy).length, 0);
        landed = true;
        break;
      }
      game.resolveEnemyAction(action);
    }
    if (!landed) game.finishEnemyTurn();
  }
  assert.ok(landed, '11手番以内に輸送艦から降車できる');
});
