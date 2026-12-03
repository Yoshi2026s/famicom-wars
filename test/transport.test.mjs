import assert from 'node:assert/strict';
import {test} from 'node:test';
import BattleMap from '../public/rules.js';
import coastalV7 from './fixtures/coastal-v7-seed-1.json' with {type: 'json'};

const savedUnit = (type, x, y, props) => ({type, x, y, hp: 10, readyTurn: 1, moved: false, attacked: false, ...props});
const roundTrip = game => BattleMap.fromCrossingSnapshot(JSON.parse(JSON.stringify(game.crossingSnapshot())));
const previousIslands = () => new BattleMap('coastal', {map: coastalV7});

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
  assert.equal(game.canUnloadAfterMove(), true);
  assert.equal(game.canUnload(carrier), false);
  assert.deepEqual(game.unloadingTargets(carrier, passenger), []);
  assert.ok(!game.unloadUnit(carrier, passenger, 6, 7));
  const restored = roundTrip(game);
  assert.deepEqual([restored.activeUnit.x, restored.activeUnit.y], [5, 8]);
  assert.equal(restored.friendlyUnits[1].carrier, restored.activeUnit);
  assert.ok(game.confirmMove());
  assert.equal(game.canUnloadAfterMove(), false);
  game = roundTrip(game);
  [carrier, passenger] = game.friendlyUnits;
  assert.deepEqual([carrier.x, carrier.y, passenger.x, passenger.y], [6, 8, 4, 8]);
  assert.ok(game.canUnload(carrier));
  assert.ok(game.unloadUnit(carrier, passenger, 6, 7));
  assert.equal(game.friendlyAt(6, 7), passenger);
  assert.equal(game.canUnitAttack(passenger), false);
  assert.equal(carrier.attacked, true);
  assert.equal(passenger.attacked, true);
  assert.equal(game.canUnload(carrier), false);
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

test('上陸先に空きがあるときだけ、移動済みの輸送艦に降車の選択肢が残る', () => {
  const game = coastalUnits([savedUnit('landingcraft', 4, 1, {moved: true}),
    savedUnit('infantry', 5, 2, {carriedBy: 0}), savedUnit('tank', 4, 2)]);
  const [ship, infantry, blocker] = game.friendlyUnits;
  assert.equal(game.canUnload(ship), false);
  assert.deepEqual(game.unloadingTargets(ship, infantry), []);
  blocker.x = 3;
  assert.ok(game.canUnload(ship));
  assert.deepEqual(game.unloadingTargets(ship, infantry), [{x: 4, y: 2}]);
  assert.ok(game.beginEnemyTurn());
  assert.equal(game.canUnload(ship), false);
});

test('搭乗経路は移動力と占有を守り、経路上の施設を占領せず1回で搭乗する', () => {
  const game = coastalUnits([savedUnit('infantry', 7, 7), savedUnit('apc', 10, 7),
    savedUnit('scout', 8, 7), savedUnit('apc', 11, 7)]);
  const [passenger, carrier, ally, distant] = game.friendlyUnits;
  const before = game.crossingSnapshot();
  assert.deepEqual(game.boardingRoutes(passenger).get(carrier), {cost: 3, path: [{x: 8, y: 7}, {x: 9, y: 7}]});
  assert.deepEqual(game.crossingSnapshot(), before);
  assert.ok(!game.boardingRoutes(passenger).has(distant));
  const blocker = coastalUnits([savedUnit('infantry', 7, 7), savedUnit('apc', 10, 7)], [savedUnit('scout', 8, 7)]);
  assert.deepEqual(blocker.boardingOptions(blocker.activeUnit), []);
  assert.ok(game.boardUnit(passenger, carrier));
  assert.equal(game.friendlyAt(8, 7), ally);
  assert.equal(game.friendlyAt(9, 7), undefined);
  assert.equal(roundTrip(game).friendlyUnits[0].carrier.type.id, 'apc');

  const coast = coastalUnits([savedUnit('infantry', 10, 7), savedUnit('transportheli', 10, 5)]);
  const [infantry, heli] = coast.friendlyUnits;
  assert.deepEqual(coast.boardingRoutes(infantry).get(heli).path, [{x: 10, y: 6}]);
  assert.ok(coast.boardUnit(infantry, heli));
  assert.equal(coast.facilityAt(10, 6).owner, 'neutral');
});

test('地上車両は港まで走って海上の輸送艦に乗れ、陸上部隊は水域を歩いてヘリに向かえない', () => {
  const game = coastalUnits([savedUnit('tank', 4, 3), savedUnit('landingcraft', 4, 1)]);
  const [tank, ship] = game.friendlyUnits;
  assert.deepEqual(game.boardingRoutes(tank).get(ship), {cost: 2, path: [{x: 4, y: 2}]});
  assert.ok(game.boardUnit(tank, ship));

  const helicopterGame = coastalUnits([savedUnit('infantry', 4, 2), savedUnit('transportheli', 4, 0)]);
  assert.deepEqual(helicopterGame.boardingOptions(helicopterGame.activeUnit), []);
});

test('装甲車・ヘリ・輸送艦は搭乗直後に選択され、歩兵を載せたまま移動・再開できる', () => {
  const routes = [
    ['apc', [5, 8], [4, 8], [6, 8]],
    ['transportheli', [6, 2], [5, 2], [10, 5]],
    ['landingcraft', [4, 2], [3, 2], [4, 0]],
  ];
  for (const [type, start, from, destination] of routes) {
    const game = coastalUnits([savedUnit(type, ...start), savedUnit('infantry', ...from)]);
    const [carrier, passenger] = game.friendlyUnits;
    assert.ok(game.boardUnit(passenger, carrier));
    assert.equal(game.activeUnit, carrier);
    assert.ok(game.canMoveTo(...destination));
    assert.ok(game.stageMove(...destination));
    assert.equal(game.canUnloadAfterMove(), type !== 'landingcraft');
    assert.ok(game.cancelMove());
    assert.equal(game.canUnloadAfterMove(), false);
    assert.ok(game.canMoveTo(...destination));
    assert.equal(passenger.carrier, carrier);
    const resumed = roundTrip(game);
    assert.ok(resumed.stageMove(...destination));
    assert.ok(resumed.confirmMove());
    const arrived = roundTrip(resumed);
    assert.deepEqual([arrived.x, arrived.y], destination);
    assert.deepEqual(arrived.cargoOf(arrived.activeUnit), [arrived.friendlyUnits[1]]);
    assert.equal(arrived.canMove, false);
    if (type === 'landingcraft') assert.equal(arrived.canUnload(arrived.activeUnit), false, '上陸先のない海上にも移動できる');
  }
});

test('移動済みの輸送部隊に搭乗しても、次のターンから乗員を載せたまま移動できる', () => {
  const game = coastalUnits([savedUnit('apc', 5, 8, {moved: true}), savedUnit('infantry', 4, 8)]);
  const [carrier, passenger] = game.friendlyUnits;
  assert.ok(game.boardUnit(passenger, carrier));
  assert.equal(game.canMove, false);
  assert.equal(game.selected, false);
  assert.ok(game.canUnload(carrier));
  game.endTurn();
  game.choose(carrier.x, carrier.y);
  assert.ok(game.stageMove(6, 8));
  assert.equal(passenger.carrier, carrier);
});

test('輸送ヘリは海上を越えるが、降車は地上のみで搭乗直後の占領は発生しない', () => {
  const game = coastalUnits([savedUnit('transportheli', 6, 2), savedUnit('antitank', 5, 2), savedUnit('scout', 4, 2)]);
  const [helicopter, passenger, scout] = game.friendlyUnits;
  assert.ok(!game.boardUnit(scout, helicopter));
  assert.ok(game.boardUnit(passenger, helicopter));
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
  for (const seed of [2, 4, 8]) {
    const game = BattleMap.newMatch('coastal', seed);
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
          const cargo = game.cargoOf(enemy);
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
          assert.deepEqual(game.cargoOf(enemy), cargo.filter(unit => unit !== transport.passenger));
          landed = true;
          break;
        }
        game.resolveEnemyAction(action);
      }
      if (!landed) game.finishEnemyTurn();
    }
    assert.ok(landed, `11手番以内に輸送艦から降車できる（seed ${seed}）`);
  }
});

test('CPU歩兵と車両は同じ手番に移動して搭乗し、予告からの再開でも重複しない', () => {
  const coastal = new BattleMap('coastal').crossingSnapshot();
  coastal.enemyUnits = [savedUnit('apc', 21, 7), savedUnit('infantry', 23, 7)];
  const islands = previousIslands().crossingSnapshot();
  islands.enemyUnits = [savedUnit('landingcraft', 32, 25), savedUnit('tank', 30, 24)];
  for (const snapshot of [coastal, islands]) {
    const game = BattleMap.fromCrossingSnapshot(snapshot);
    assert.ok(game.beginEnemyTurn());
    let action = game.prepareEnemyAction();
    if (action.enemy.type.transport) {
      assert.deepEqual(action.path, []);
      game.resolveEnemyAction(action);
      action = game.prepareEnemyAction();
    }
    assert.equal(action.transport.kind, 'board');
    assert.ok(action.path.length);
    const resumed = roundTrip(game);
    const next = resumed.prepareEnemyAction();
    assert.deepEqual(next, action);
    game.resolveEnemyAction(action);
    resumed.resolveEnemyAction(next);
    assert.deepEqual(resumed.crossingSnapshot(), game.crossingSnapshot());
    assert.deepEqual(game.cargoOf(action.transport.carrier), [action.enemy]);
    const nextCarrier = resumed.prepareEnemyAction();
    if (nextCarrier) {
      assert.equal(nextCarrier.enemy.name, action.transport.carrier.name);
      resumed.resolveEnemyAction(nextCarrier);
    }
    assert.equal(resumed.prepareEnemyAction(), null);
  }
});

test('艦艇と航空機が輸送艦より先に行動し、航路を脅かす部隊を攻撃する', () => {
  const snapshot = previousIslands().crossingSnapshot();
  snapshot.friendlyUnits = [savedUnit('submarine', 22, 29), savedUnit('helicopter', 24, 27), savedUnit('fighter', 29, 26)];
  snapshot.activeUnit = 0;
  snapshot.enemyUnits = [savedUnit('landingcraft', 24, 29), savedUnit('infantry', 31, 24, {carriedBy: 0}),
    savedUnit('destroyer', 25, 29), savedUnit('fighter', 24, 26)];
  const game = BattleMap.fromCrossingSnapshot(snapshot);
  game.random = () => .5;
  assert.ok(game.beginEnemyTurn());
  const naval = game.prepareEnemyAction();
  assert.deepEqual([naval.enemy.type.id, naval.friendly.type.id, naval.escort], ['destroyer', 'submarine', '輸送艦']);
  assert.ok(game.resolveEnemyAction(naval).length);
  const air = game.prepareEnemyAction();
  assert.deepEqual([air.enemy.type.id, air.friendly.type.id, air.escort], ['fighter', 'helicopter', '輸送艦']);
  const resumed = roundTrip(game);
  resumed.random = game.random;
  assert.deepEqual(resumed.prepareEnemyAction(), air);
  assert.ok(game.resolveEnemyAction(air).length);
  assert.ok(resumed.resolveEnemyAction(resumed.prepareEnemyAction()).length);
  assert.equal(game.prepareEnemyAction().enemy.type.id, 'landingcraft');
  assert.deepEqual(resumed.crossingSnapshot(), game.crossingSnapshot());
});

test('危険な岸に着けず、同じ離島へ別の浜から上陸する', () => {
  const snapshot = previousIslands().crossingSnapshot();
  snapshot.enemyUnits = [savedUnit('landingcraft', 24, 29), savedUnit('infantry', 31, 24, {carriedBy: 0})];
  const clear = BattleMap.fromCrossingSnapshot(snapshot);
  const approach = clear.planEnemyAction(clear.enemyUnits[0]);
  const port = clear.sites.find(site => site.island && site.kind === 'port' && site.x > clear.width / 2);
  assert.deepEqual([approach.transport.landing.x, approach.transport.landing.y], [port.x, port.y]);
  snapshot.friendlyUnits = [savedUnit('cruiser', 22, 29)];
  snapshot.activeUnit = 0;
  const covered = BattleMap.fromCrossingSnapshot(snapshot);
  assert.ok(covered.beginEnemyTurn());
  const diverted = covered.prepareEnemyAction();
  const fromCruiser = ({x, y}) => Math.abs(x - 22) + Math.abs(y - 29);
  assert.ok(fromCruiser(approach.to) <= 3 && fromCruiser(diverted.to) > 3);
  const beach = diverted.transport.landing;
  assert.ok(beach.x > covered.width / 2);
  assert.deepEqual(diverted, roundTrip(covered).prepareEnemyAction());
  covered.resolveEnemyAction(diverted);
  assert.equal(covered.enemyAt(beach.x, beach.y).type.id, 'infantry');
});

test('敵航空機が輸送艦を脅かすと哨戒艇がいても対空護衛を建造する', () => {
  const snapshot = previousIslands().crossingSnapshot();
  snapshot.friendlyUnits = [savedUnit('helicopter', 24, 27)];
  snapshot.activeUnit = 0;
  snapshot.enemyUnits = [savedUnit('landingcraft', 24, 29), savedUnit('infantry', 31, 24, {carriedBy: 0}),
    savedUnit('patrol', 26, 29), savedUnit('infantry', 30, 24), savedUnit('scout', 32, 23)];
  snapshot.funds.enemy = 6500;
  snapshot.nextEnemy = 0;
  snapshot.enemyActions = ['輸送艦', '歩兵', '哨戒艇', '歩兵 2', '偵察車'].map((enemy, index) => {
    const {x, y} = snapshot.enemyUnits[index];
    return {enemy, from: {x, y}, to: {x, y}, captured: false, cityCaptured: false, factoryCaptured: false};
  });
  const game = BattleMap.fromCrossingSnapshot(snapshot);
  const order = game.planEnemyProduction();
  assert.equal(order.type.id, 'destroyer');
  assert.equal(game.produceEnemyUnit(order).readyTurn, game.turn + 1);
  assert.equal(game.funds.enemy, 0);
});

function islandPortSnapshot(eastOwner, westOwner = 'neutral') {
  const game = previousIslands();
  const snapshot = game.crossingSnapshot();
  game.sites.forEach((site, index) => {
    if (site.island) snapshot.sites[index].owner = site.x > game.width / 2 ? eastOwner : westOwner;
  });
  snapshot.activeUnit = 0;
  return snapshot;
}

test('CPUは別の離島を奪うより敵兵が迫る自軍港への増援を優先し、港を空けて上陸する', () => {
  const snapshot = islandPortSnapshot('enemy', 'friendly');
  snapshot.friendlyUnits = [savedUnit('infantry', 24, 28), savedUnit('helicopter', 23, 27)];
  snapshot.enemyUnits = [savedUnit('landingcraft', 25, 29), savedUnit('infantry', 31, 24, {carriedBy: 0})];
  const game = BattleMap.fromCrossingSnapshot(snapshot);
  assert.ok(game.beginEnemyTurn());
  const action = game.prepareEnemyAction();
  const port = game.facilityAt(23, 28);
  assert.deepEqual(action.islandOrder, {kind: 'defend', port});
  assert.equal(action.transport.kind, 'unload');
  const {x, y} = action.transport.landing;
  assert.ok(x > game.width / 2 && Math.abs(x - port.x) + Math.abs(y - port.y) <= 3);
  assert.notEqual(game.facilityAt(x, y), port);
  assert.deepEqual(roundTrip(game).prepareEnemyAction(), action);
  game.resolveEnemyAction(action);
  assert.equal(game.enemyAt(x, y), action.transport.passenger);
  assert.equal(game.enemyAt(port.x, port.y), undefined);
  assert.equal(game.friendlyAt(port.x, port.y), undefined);
});

test('艦砲と航空援護に続いて上陸し、歩兵が敵軍の占領した離島港を奪還する', () => {
  const snapshot = islandPortSnapshot('friendly');
  const {x, y} = coastalV7.headquarters.friendly;
  snapshot.friendlyUnits = [savedUnit('infantry', x, y), savedUnit('infantry', 23, 28, {hp: 2}), savedUnit('helicopter', 24, 27)];
  snapshot.enemyUnits = [savedUnit('landingcraft', 24, 29), savedUnit('infantry', 31, 24, {carriedBy: 0}),
    savedUnit('destroyer', 25, 29), savedUnit('fighter', 24, 26)];
  const game = BattleMap.fromCrossingSnapshot(snapshot);
  const port = game.facilityAt(23, 28);
  game.random = () => .5;
  assert.ok(game.beginEnemyTurn());
  for (const [type, target] of [['destroyer', 'infantry'], ['fighter', 'helicopter'], ['landingcraft', undefined]]) {
    const action = game.prepareEnemyAction();
    assert.deepEqual([action.enemy.type.id, action.friendly?.type.id], [type, target]);
    assert.deepEqual(action.islandOrder, {kind: 'retake', port});
    if (type === 'landingcraft') assert.equal(action.transport.kind, 'unload');
    game.resolveEnemyAction(action);
  }
  game.finishEnemyTurn();
  assert.equal(port.owner, 'friendly');
  for (let i = 0; i < 2; i++) {
    assert.ok(game.beginEnemyTurn());
    for (let action; (action = game.prepareEnemyAction());) {
      if (action.enemy.type.id === 'infantry' && action.to.x === port.x && action.to.y === port.y) {
        assert.deepEqual(action.islandOrder, {kind: 'retake', port});
        assert.deepEqual(roundTrip(game).prepareEnemyAction(), action);
      }
      game.resolveEnemyAction(action);
    }
    if (i === 0) {
      assert.equal(game.enemyActions.find(entry => entry.facility === 'port')?.enemy, '歩兵');
      assert.equal(port.owner, 'enemy');
    }
    game.finishEnemyTurn();
  }
  assert.equal(game.enemyAt(port.x, port.y), undefined);
  assert.ok(game.enemyUnits.some(unit => unit.name === '歩兵' && !unit.carrier && unit.hp
    && Math.abs(unit.x - port.x) + Math.abs(unit.y - port.y) <= 2));
});

test('航空部隊に脅かされている自軍の離島港から対空艦を増援する', () => {
  const snapshot = islandPortSnapshot('enemy');
  snapshot.friendlyUnits = [savedUnit('helicopter', 24, 27)];
  snapshot.enemyUnits = [savedUnit('patrol', 26, 29), savedUnit('infantry', 30, 24), savedUnit('infantry', 32, 23)];
  snapshot.funds.enemy = 6500;
  snapshot.nextEnemy = 0;
  snapshot.enemyActions = ['哨戒艇', '歩兵', '歩兵 2'].map((enemy, index) => {
    const {x, y} = snapshot.enemyUnits[index];
    return {enemy, from: {x, y}, to: {x, y}, captured: false, cityCaptured: false, factoryCaptured: false};
  });
  const game = BattleMap.fromCrossingSnapshot(snapshot);
  const port = game.facilityAt(23, 28);
  const order = game.planEnemyProduction();
  assert.equal(order.factory, port);
  assert.equal(order.type.id, 'destroyer');
  assert.equal(order.islandOrder.kind, 'defend');
  assert.equal(game.produceEnemyUnit(order).readyTurn, game.turn + 1);
  assert.equal(game.funds.enemy, 0);
});
