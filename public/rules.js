const terrainTypes = {
  p: Object.freeze({id: 'plains', name: '草原', defense: 0}),
  f: Object.freeze({id: 'forest', name: '森', defense: 1}),
  m: Object.freeze({id: 'mountain', name: '山', defense: 2}),
  r: Object.freeze({id: 'river', name: '川', defense: 0, cost: Infinity}),
  b: Object.freeze({id: 'bridge', name: '橋', defense: 0}),
  s: Object.freeze({id: 'marsh', name: '湿地', defense: 1, cost: 2}),
  o: Object.freeze({id: 'sea', name: '外海', defense: 0, water: true}),
  h: Object.freeze({id: 'shoal', name: '浅瀬', defense: 0, water: true, cost: 2}),
  d: Object.freeze({id: 'road', name: '道路', defense: 0}),
  // Rough ground: foot soldiers cross it freely, vehicles at double cost.
  k: Object.freeze({id: 'hill', name: '丘陵', defense: 1, rough: true}),
  a: Object.freeze({id: 'beach', name: '砂浜', defense: 0}),
  u: Object.freeze({id: 'ruins', name: '廃墟', defense: 2, rough: true}),
  // Snowfields slow every land unit; jungle shelters troops but bogs vehicles down; reefs block ships.
  n: Object.freeze({id: 'snow', name: '雪原', defense: 0, cost: 2}),
  j: Object.freeze({id: 'jungle', name: '密林', defense: 2, cost: 2, rough: true, vehicleCost: 3}),
  e: Object.freeze({id: 'reef', name: '岩礁', defense: 0, water: true, cost: Infinity}),
};
const mainTerrain = [
  'pfmffrfmfpfppf',
  'ppfppbffppppmp',
  'fppsrrpfmppffp',
  'mfpsrpssppmppp',
  'pppsrppfpppfsp',
  'fpspbppfmppfpp',
  'ppfsrsppfpppff',
  'fppprsfpppfppp',
  'fpmpbpspfmpspp',
  'ppffrppfppfppm',
];
const mainHeadquarters = Object.freeze({
  friendly: Object.freeze({x: 0, y: 6}),
  enemy: Object.freeze({x: 13, y: 7}),
});
const startingFunds = 4500;
const cityIncome = 1000;
const facilityRecovery = 2;
// Field hospitals patch up land units faster.
const hospitalRecovery = 3;
// Units inside a fortress get this much cover, whatever the ground under it.
const fortressCover = 3;
// Capturing takes 10 points; each attempt removes as many points as the infantry has HP.
const capturePoints = 10;
const infantry = Object.freeze({id: 'infantry', name: '歩兵', movement: 2, minRange: 1, maxRange: 1, cost: 1000});
const scout = Object.freeze({id: 'scout', name: '偵察車', movement: 4, minRange: 1, maxRange: 1, cost: 2500});
const support = Object.freeze({id: 'support', name: '支援車', movement: 1, minRange: 2, maxRange: 3, cost: 3000});
const tank = Object.freeze({id: 'tank', name: '戦車', movement: 3, minRange: 1, maxRange: 1, cost: 4000, attackBonus: 1});
const productionTypes = [infantry, scout, support, tank];
const fieldScenario = typeof module === 'undefined' ? coastalScenario : require('./coastal-scenario.js');
const mapGenerator = typeof module === 'undefined' ? self.MapGenerator : require('./map-generator.js');
// A new match on a generated map starts without units, so each side gets more funds.
const generatedStartingFunds = 10000;
// Facility repairs cost a tenth of the unit's price for every HP restored.
const repairCostPerHP = (type, facility) => Math.ceil(type.cost / (facility?.kind === 'depot' ? 20 : 10));
// Income per owned facility on the coastal maps (headquarters adds a flat 1000).
const siteIncome = Object.freeze({city: 1000, oilfield: 2000, platform: 2000, depot: 500, fortress: 500});
// Foot soldiers (infantry and anti-tank troops) can capture facilities and climb mountains.
// Terrain cover removes at most half of a hit, so weak units can still dislodge troops on ruins or mountains.
const coveredHit = (full, cover, armor = 0) => {
  const base = Math.max(1, full - armor);
  return Math.max(1, base - Math.min(cover, Math.floor(base / 2)));
};
// Armor classes, 0 (soft) to 3 (heavy): how hard a unit is to hurt and how well its weapons punch through.
// Each class a target is harder than the weapon cuts the hit down; a matchup bonus of +2 or more
// (the unit's specialty, such as anti-tank troops against vehicles) ignores the gap.
const plating = Object.freeze({
  infantry: 0, antitank: 0, mortar: 0,
  scout: 1, support: 1, artillery: 1, rocket: 1, samlauncher: 1, antiair: 1, drone: 1, helicopter: 1, patrol: 1,
  apc: 1, transportheli: 1, tank: 2, striker: 2, destroyer: 2, submarine: 2, landingcraft: 2,
  heavytank: 3, fighter: 3, bomber: 3, cruiser: 3, battleship: 3,
});
const caliber = Object.freeze({
  infantry: 0, scout: 0, patrol: 0,
  mortar: 1, support: 1, antiair: 1, drone: 1, destroyer: 1,
  tank: 2, artillery: 2, helicopter: 2, striker: 2, cruiser: 2,
  antitank: 3, heavytank: 3, rocket: 3, samlauncher: 3, fighter: 3, bomber: 3, submarine: 3, battleship: 3,
});
const platingFactor = [1, .7, .4, .2];
const matchupBonus = (attackerType, defenderType) =>
  attackerType.bonus?.[defenderType.id] ?? attackerType.bonus?.[defenderType.domain] ?? 0;
// Expected damage of a coastal hit before the random swing; `shielded` says plating cut it down.
const expectedHit = (attackerType, defenderType, cover, ratio) => {
  const bonus = matchupBonus(attackerType, defenderType);
  const full = Math.max(1, attackerType.firepower + bonus);
  const gap = bonus >= 2 ? 0 : Math.max(0, (plating[defenderType.id] ?? 0) - (caliber[attackerType.id] ?? 0));
  // Rounded to drop float noise (5 × 0.7 must stay 3.5, not 3.4999…).
  const expected = Math.round(coveredHit(full, cover, defenderType.armor) * platingFactor[gap] * ratio * 1e6) / 1e6;
  return {full, shielded: gap > 0, expected};
};
// Every real hit swings up to this share above or below its expected damage (never below 1).
// When the gap in strength is wide (expected damage under 1, from low HP, a poor matchup, cover or
// armor), the hit lands for 1 only with that probability and otherwise deals nothing.
const damageSwing = .2;
// Against a specialty target (any positive matchup bonus), a hit that lands can turn critical.
const criticalChance = .25;
const criticalHit = damage => Math.max(damage + 1, Math.round(damage * 1.5));
const rollDamage = (expected, random) => {
  if (expected < 1) return (random ? random() >= 1 - expected : expected >= .5) ? 1 : 0;
  return Math.max(1, Math.round(expected * (random ? 1 - damageSwing + 2 * damageSwing * random() : 1)));
};
const damageRange = (expected, critical) => {
  const [low, high] = expected < 1 ? [0, 1]
    : [Math.max(1, Math.round(expected * (1 - damageSwing))), Math.round(expected * (1 + damageSwing))];
  return [low, critical ? criticalHit(high) : high];
};
const canCapture = type => type.id === infantry.id || Boolean(type.captures);
// CPU strength. Easy plays looser (its move scores get a small fixed jitter and it ignores
// most danger) and earns less; hard weighs danger more and earns more. Normal is unchanged.
const difficulties = Object.freeze({
  easy: Object.freeze({income: .5, jitter: 5, caution: .25}),
  normal: Object.freeze({income: 1, jitter: 0, caution: 1}),
  hard: Object.freeze({income: 1.25, jitter: 0, caution: 1.3}),
});
function jitter(...parts) {
  let h = 2166136261;
  for (const part of String(parts.join('|'))) h = Math.imul(h ^ part.charCodeAt(0), 16777619);
  return ((h >>> 0) / 4294967296) * 2 - 1;
}
const land = 'land';
const air = 'air';
const sea = 'sea';
const transportType = (id, name, domain, movement, cost, capacity, vehicles, trait) => ({
  id, name, domain, movement, cost, minRange: 0, maxRange: 0, firepower: 0,
  targets: Object.freeze([]), transport: Object.freeze({capacity, vehicles}), trait,
});
const coastalTypes = new Map([
  {...infantry, movement: 3, firepower: 3, targets: [land, sea], foot: true, captures: true, trait: '施設を占領できる。安価で山も越えられる'},
  {id: 'antitank', name: '対戦車兵', movement: 3, minRange: 1, maxRange: 1, cost: 2500, firepower: 3, targets: [land, sea], foot: true, captures: true,
    bonus: {tank: 2, heavytank: 2, scout: 2, antiair: 2, support: 2, artillery: 2, rocket: 2, samlauncher: 2}, trait: '施設を占領できる。車両に強いが足は遅い'},
  {...scout, movement: 6, cost: 2000, firepower: 3, targets: [land], bonus: {support: 2, artillery: 2, rocket: 2}, trait: '移動力が高く、砲撃車両に強い。山は通れない'},
  {...support, movement: 4, cost: 3500, firepower: 4, targets: [land, sea], stationary: true, trait: '射程2〜3。移動したターンは攻撃できない'},
  {...tank, movement: 4, firepower: 5, targets: [land, sea], trait: '装甲車両に強い。山は通れない', bonus: {scout: 1, support: 1, antiair: 1}},
  {id: 'heavytank', name: '重戦車', movement: 3, minRange: 1, maxRange: 1, cost: 8000, firepower: 7, armor: 1, targets: [land, sea],
    bonus: {scout: 1, support: 1, antiair: 1, tank: 1}, trait: '装甲が厚く受けるダメージ-1。足は遅く山は通れない'},
  {id: 'artillery', name: '自走砲', movement: 4, minRange: 2, maxRange: 4, cost: 4500, firepower: 5, targets: [land, sea], stationary: true, trait: '射程2〜4。移動したターンは攻撃できない'},
  {id: 'rocket', name: 'ロケット砲', movement: 4, minRange: 3, maxRange: 6, cost: 6500, firepower: 6, targets: [land, sea], stationary: true, trait: '射程3〜6。接近されると攻撃できない'},
  {id: 'mortar', name: '迫撃砲兵', movement: 3, minRange: 2, maxRange: 3, cost: 3000, firepower: 3, targets: [land, sea], foot: true, stationary: true,
    bonus: {infantry: 2, antitank: 2, mortar: 2}, trait: '歩兵系に強い砲撃歩兵で、山も越えられる。射程2〜3。移動したターンは攻撃できず、占領はできない'},
  {id: 'samlauncher', name: '対空ミサイル車', movement: 4, minRange: 3, maxRange: 5, cost: 7000, firepower: 4, targets: [air], bonus: {air: 3}, stationary: true,
    trait: '射程3〜5の対空ミサイル。航空部隊専用で威力が高く、移動したターンは攻撃できない'},
  {id: 'antiair', name: '対空車', movement: 4, minRange: 1, maxRange: 2, cost: 4500, firepower: 3, targets: [land, air], bonus: {air: 3}, trait: '航空部隊への攻撃力が高い'},
  transportType('apc', '輸送装甲車', land, 6, 2500, 1, false, '歩兵系1部隊を道路や平地で輸送する。攻撃不可'),
  {id: 'drone', name: '無人攻撃機', domain: air, movement: 6, minRange: 1, maxRange: 1, cost: 3000, firepower: 3, targets: [land, sea],
    bonus: {infantry: 1, antitank: 1}, trait: '安価な航空部隊。歩兵に強い'},
  {id: 'helicopter', name: '攻撃ヘリ', domain: air, movement: 5, minRange: 1, maxRange: 1, cost: 5500, firepower: 4, targets: [land, sea, air], bonus: {air: -2, tank: 1}, trait: '地形を越える。戦車に強く、空戦は苦手'},
  transportType('transportheli', '輸送ヘリ', air, 7, 5000, 1, false, '歩兵系1部隊を山や海を越えて輸送する。攻撃不可'),
  {id: 'fighter', name: '戦闘機', domain: air, movement: 7, minRange: 1, maxRange: 2, cost: 7500, firepower: 6, targets: [air], trait: '航空部隊専用。広い範囲を迎撃できる'},
  {id: 'striker', name: '攻撃機', domain: air, movement: 7, minRange: 1, maxRange: 1, cost: 7000, firepower: 5, targets: [land, sea],
    bonus: {tank: 1, heavytank: 1, artillery: 1, rocket: 1, samlauncher: 1}, trait: '足の速い対地攻撃機。車両に強く、空戦はできない'},
  {id: 'bomber', name: '爆撃機', domain: air, movement: 6, minRange: 1, maxRange: 1, cost: 9500, firepower: 7, targets: [land, sea], trait: '地上・艦船に大ダメージ。空戦はできない'},
  {id: 'patrol', name: '哨戒艇', domain: sea, movement: 6, minRange: 1, maxRange: 1, cost: 4000, firepower: 3, targets: [land, sea], bonus: {sea: 1}, antisub: true, trait: '洋上油田を占領できる小型艦。潜水艦も攻撃できる'},
  transportType('landingcraft', '輸送艦', sea, 5, 5500, 2, true, '歩兵系2部隊、または地上車両1部隊を海から上陸させる。攻撃不可'),
  {id: 'destroyer', name: '駆逐艦', domain: sea, movement: 5, minRange: 1, maxRange: 2, cost: 6500, firepower: 4, targets: [land, sea, air], bonus: {air: 1, patrol: 1, submarine: 2}, antisub: true, trait: '射程1〜2。航空部隊も攻撃でき、潜水艦に強い'},
  {id: 'submarine', name: '潜水艦', domain: sea, movement: 5, minRange: 1, maxRange: 1, cost: 8000, firepower: 6, targets: [sea], submerged: true, antisub: true,
    bonus: {battleship: 2}, trait: '艦船だけを魚雷で攻撃。哨戒艇・駆逐艦・巡洋艦・潜水艦にしか攻撃されない'},
  {id: 'cruiser', name: '巡洋艦', domain: sea, movement: 5, minRange: 1, maxRange: 3, cost: 9000, firepower: 5, targets: [land, sea, air],
    bonus: {air: 2}, antisub: true, trait: '射程1〜3。航空部隊に強く、潜水艦も攻撃できる'},
  {id: 'battleship', name: '戦艦', domain: sea, movement: 5, minRange: 2, maxRange: 5, cost: 10500, firepower: 7, targets: [land, sea], stationary: true, trait: '射程2〜5の艦砲。移動したターンは攻撃できない'},
].map(type => [type.id, Object.freeze({domain: land, ...type})]));
const facilityNames = {headquarters: '本拠地', city: '都市', factory: '工場', airfield: '飛行場', port: '港', oilfield: '油田',
  platform: '洋上油田', depot: '補給所', fortress: '要塞', hospital: '野戦病院'};
const fleetLimit = 24;
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const deployed = unit => Boolean(unit?.hp && !unit.carrier);

function cargoSpace(type, passengerType) {
  if (!type.transport || passengerType.domain !== land || passengerType.transport) return 0;
  if (passengerType.foot) return 1;
  return type.transport.vehicles ? 2 : 0;
}

function distanceBetween(from, to) {
  return Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
}

function inRange(unit, from, to) {
  const distance = distanceBetween(from, to);
  return distance >= unit.minRange && distance <= unit.maxRange;
}

function canTarget(attacker, defender) {
  return (!attacker.targets || attacker.targets.includes(defender.domain ?? land))
    && (!defender.submerged || Boolean(attacker.antisub));
}

function deploy(type, x, y, hp, number = 1, readyTurn = 1) {
  const name = number === 1 ? type.name : `${type.name} ${number}`;
  return {type, name, x, y, hp, readyTurn, moved: false, attacked: false};
}

function integerBetween(value, minimum, maximum) {
  return Number.isSafeInteger(value) && value >= minimum && value <= maximum;
}

function validEntries(entries, validate) {
  return Array.isArray(entries) && entries.every(entry => entry && validate(entry));
}

function routeSteps(destination) {
  const steps = [];
  for (let step = destination; step?.previous; step = step.previous) steps.push({x: step.x, y: step.y});
  return steps.reverse();
}

class BattleMap {
  turn = 1;
  selected = false;
  #staged = null;
  #islandTiles = new Map();
  enemyTurn = null;
  enemyActions = [];
  capturedBy = null;
  surrendered = false;
  enemyProductions = [];
  friendlyCapture = null;
  facilityHealing = [];

  // Starts a new match. The coastal theatre gets a freshly generated map every time.
  static newMatch(scenario = fieldScenario.id, seed, {difficulty = 'normal'} = {}) {
    if (scenario !== fieldScenario.id) return new BattleMap(scenario, {difficulty});
    return new BattleMap(scenario, {map: mapGenerator.generateMap(seed), difficulty});
  }

  static get difficulties() { return Object.keys(difficulties); }

  /** A fresh copy of this match: same map and CPU strength, back to turn 1. */
  restarted() {
    const map = this.scenario?.map;
    return new BattleMap(this.scenario?.id ?? 'legacy', {map, difficulty: this.difficulty});
  }

  /** The player gives up; the match ends as a defeat. */
  surrender() {
    if (this.result || this.enemyTurn) return false;
    this.cancelMove();
    this.selected = false;
    this.surrendered = true;
    return true;
  }

  constructor(scenario = 'legacy', {map, difficulty = 'normal'} = {}) {
    this.difficulty = Object.hasOwn(difficulties, difficulty) ? difficulty : 'normal';
    this.scenario = scenario !== fieldScenario.id ? null : map ? generatedScenario(map) : fieldScenario;
    if (this.scenario) {
      for (const side of ['friendly', 'enemy']) {
        this[side + 'Units'] = this.scenario.units[side].map(([id, x, y]) => deploy(coastalTypes.get(id), x, y, this.maxHP));
      }
      const funds = this.scenario.map ? generatedStartingFunds : 8000;
      this.funds = {friendly: funds, enemy: funds};
      this.sites = this.scenario.sites.map(site => ({...site, production: null, capture: null}));
      for (const [owner, position] of Object.entries(this.headquarters)) {
        this.sites.push({...position, owner, kind: 'headquarters', production: null, capture: null});
      }
      this.cities = this.sites.filter(site => site.kind === 'city');
      this.factories = this.sites.filter(site => site.kind === 'factory');
      this.activeUnit = this.friendlyUnits[0] ?? this.#standby();
      return;
    }
    this.friendlyUnits = [deploy(scout, 1, 6, this.maxHP), deploy(infantry, 3, 1, this.maxHP), deploy(support, 2, 1, this.maxHP)];
    this.enemyUnits = [deploy(infantry, 7, 1, this.maxHP), deploy(scout, 7, 5, this.maxHP), deploy(support, 7, 2, this.maxHP)];
    this.funds = {friendly: startingFunds, enemy: startingFunds};
    this.factories = [
      {x: 1, y: 5, owner: 'friendly', production: null}, {x: 8, y: 4, owner: 'enemy', production: null},
    ];
    this.cities = [
      {x: 2, y: 3, owner: 'friendly'}, {x: 7, y: 4, owner: 'enemy'},
      {x: 4, y: 1, owner: 'neutral'}, {x: 5, y: 5, owner: 'neutral'},
    ];
    this.activeUnit = this.friendlyUnits[0];
    for (const factory of this.factories) factory.kind = 'factory';
    for (const city of this.cities) city.kind = 'city';
    this.sites = [...this.factories, ...this.cities];
  }

  crossingSnapshot() {
    // A move that is still waiting for confirmation is saved as not yet made.
    const staged = this.#staged;
    const saveUnits = units => units.map(unit => {
      const {type, hp, readyTurn, attacked} = unit;
      const {x, y, moved} = unit === staged?.unit ? {...staged, moved: false} : unit;
      const entry = {type: type.id, x, y, hp, readyTurn, moved, attacked};
      if (unit.carrier) entry.carriedBy = units.indexOf(unit.carrier);
      return entry;
    });
    const phase = this.enemyTurn;
    const snapshot = {
      turn: this.turn, selected: this.selected || Boolean(staged), capturedBy: this.capturedBy,
      activeUnit: this.friendlyUnits.indexOf(this.activeUnit),
      friendlyUnits: saveUnits(this.friendlyUnits), enemyUnits: saveUnits(this.enemyUnits),
      funds: {...this.funds}, difficulty: this.difficulty,
      factories: this.factories.map(({owner, production}) => ({owner, production})),
      cityOwners: this.cities.map(city => city.owner),
      // A planned action is recalculated on resume until it has been resolved.
      nextEnemy: phase ? phase.nextIndex - Number(Boolean(phase.action)) : null,
      enemyActions: this.enemyActions.map(({friendly, ...action}) => ({...action, friendly: friendly ?? null})),
      enemyProductions: this.enemyProductions.slice(),
      friendlyCapture: this.friendlyCapture, facilityHealing: this.facilityHealing.slice(),
    };
    if (this.surrendered) snapshot.surrendered = true;
    if (this.scenario) {
      snapshot.scenario = this.scenario.id;
      if (this.scenario.map) snapshot.map = this.scenario.map;
      snapshot.sites = this.sites.map(({owner, production, capture}) => ({owner, production, capture: capture ?? null}));
    }
    return snapshot;
  }

  static fromCrossingSnapshot(saved) {
    if (!saved || !integerBetween(saved.turn, 1, Number.MAX_SAFE_INTEGER - 1)) return null;
    if (saved.scenario !== undefined && saved.scenario !== fieldScenario.id) return null;
    if (saved.map !== undefined && (saved.scenario !== fieldScenario.id || !validSavedMap(saved.map))) return null;
    if (saved.difficulty !== undefined && !Object.hasOwn(difficulties, saved.difficulty)) return null;
    if (saved.surrendered !== undefined && saved.surrendered !== true) return null;
    const game = new BattleMap(saved.scenario, {map: saved.map, difficulty: saved.difficulty});
    const {turn, selected, capturedBy, activeUnit, nextEnemy, funds, factories, cityOwners,
      enemyActions, enemyProductions, friendlyCapture, facilityHealing} = saved;
    const validPosition = position => position && integerBetween(position.x, 0, game.width - 1)
      && integerBetween(position.y, 0, game.height - 1);
    const isSide = side => side === 'friendly' || side === 'enemy';
    const restoreUnits = units => {
      if (!validEntries(units, unit => validPosition(unit) && integerBetween(unit.hp, 0, game.maxHP)
        && integerBetween(unit.readyTurn, 1, turn + 1) && typeof unit.moved === 'boolean'
        && typeof unit.attacked === 'boolean')) return null;
      const counts = new Map();
      const roster = [];
      for (const unit of units) {
        const type = game.unitTypes.find(type => type.id === unit.type);
        if (!type || (unit.hp && !Number.isFinite(game.movementCost(type, unit.x, unit.y)))) return null;
        const number = (counts.get(type) ?? 0) + 1;
        counts.set(type, number);
        roster.push({...deploy(type, unit.x, unit.y, unit.hp, number, unit.readyTurn), moved: unit.moved, attacked: unit.attacked});
      }
      const usedSpace = new Map();
      for (const [index, {carriedBy}] of units.entries()) {
        if (carriedBy === undefined) continue;
        if (!integerBetween(carriedBy, 0, roster.length - 1) || carriedBy === index
          || units[carriedBy].carriedBy !== undefined) return null;
        const passenger = roster[index];
        const carrier = roster[carriedBy];
        const space = cargoSpace(carrier.type, passenger.type);
        const total = (usedSpace.get(carrier) ?? 0) + space;
        if (!space || !passenger.hp || !carrier.hp || passenger.readyTurn > turn || carrier.readyTurn > turn
          || total > carrier.type.transport.capacity) return null;
        usedSpace.set(carrier, total);
        passenger.carrier = carrier;
      }
      return roster;
    };
    const friendlyUnits = restoreUnits(saved.friendlyUnits);
    const enemyUnits = restoreUnits(saved.enemyUnits);
    // Generated maps start without units, so an empty roster (and no active unit) is valid there.
    const emptyStart = Boolean(game.scenario?.map);
    if (!friendlyUnits || !enemyUnits || (!emptyStart && !enemyUnits.length)
      || !(integerBetween(activeUnit, 0, friendlyUnits.length - 1) || (emptyStart && !friendlyUnits.length && activeUnit === -1))
      || friendlyUnits[activeUnit]?.carrier || (nextEnemy !== null && !integerBetween(nextEnemy, 0, enemyUnits.length))
      || (capturedBy !== null && !isSide(capturedBy)) || typeof selected !== 'boolean'
      || !funds || !integerBetween(funds.friendly, 0, Number.MAX_SAFE_INTEGER)
      || !integerBetween(funds.enemy, 0, Number.MAX_SAFE_INTEGER)) return null;
    const liveSpots = [...friendlyUnits, ...enemyUnits].filter(deployed).map(unit => `${unit.x},${unit.y}`);
    if (new Set(liveSpots).size !== liveSpots.length) return null;

    const names = new Set([...friendlyUnits, ...enemyUnits].map(unit => unit.name));
    const isFacility = facility => Object.hasOwn(facilityNames, facility);
    const validProduction = entry => entry && names.has(entry.unit) && integerBetween(entry.turn, 1, turn)
      && game.unitTypes.some(type => type.cost === entry.cost);
    if (!validEntries(factories, site => (isSide(site.owner) || (game.scenario && site.owner === 'neutral'))
      && (site.production === null || validProduction(site.production)))
      || factories.length !== game.factories.length
      || !validEntries(cityOwners, owner => isSide(owner) || owner === 'neutral') || cityOwners.length !== game.cities.length
      || !validEntries(enemyActions, entry => names.has(entry.enemy) && (!entry.friendly || names.has(entry.friendly))
        && validPosition(entry.from) && validPosition(entry.to)
        && (entry.facility === undefined || isFacility(entry.facility))
        && (entry.transport === undefined || (['board', 'unload'].includes(entry.transport?.kind)
          && names.has(entry.transport.unit)))
        && [entry.captured, entry.cityCaptured, entry.factoryCaptured].every(flag => typeof flag === 'boolean'))
      || !validEntries(enemyProductions, entry => validProduction(entry) && game.productionSiteAt(entry.x, entry.y))
      || (friendlyCapture !== null && !(validPosition(friendlyCapture) && names.has(friendlyCapture.unit)
        && isFacility(friendlyCapture.facility) && integerBetween(friendlyCapture.turn, 1, turn)
        && (friendlyCapture.points === undefined || integerBetween(friendlyCapture.points, 0, capturePoints - 1))))
      || !validEntries(facilityHealing, entry => isSide(entry.side) && names.has(entry.unit)
        && isFacility(entry.facility) && integerBetween(entry.amount, 1, hospitalRecovery)
        && (entry.cost === undefined || integerBetween(entry.cost, 0, Number.MAX_SAFE_INTEGER)))) return null;

    if (game.scenario) {
      const validCapture = capture => capture === undefined || capture === null
        || (isSide(capture.side) && names.has(capture.unit) && integerBetween(capture.points, 1, capturePoints - 1));
      if (!validEntries(saved.sites, (site) => (isSide(site.owner) || site.owner === 'neutral')
        && (site.production === null || validProduction(site.production)) && validCapture(site.capture))
        || saved.sites.length !== game.sites.length) return null;
      for (const [index, site] of game.sites.entries()) {
        const savedSite = saved.sites[index];
        if (site.kind === 'headquarters' && site.owner !== savedSite.owner) return null;
        const {owner, production, capture = null} = savedSite;
        Object.assign(site, {owner, production, capture: capture && {...capture}});
      }
    }
    Object.assign(game, {turn, selected, capturedBy, friendlyUnits, enemyUnits, activeUnit: friendlyUnits[activeUnit] ?? game.activeUnit,
      funds: {friendly: funds.friendly, enemy: funds.enemy}, enemyActions, enemyProductions, friendlyCapture, facilityHealing});
    if (!game.scenario) game.factories.forEach((site, index) => {
      const {owner, production} = factories[index];
      Object.assign(site, {owner, production});
    });
    if (!game.scenario) game.cities.forEach((city, index) => { city.owner = cityOwners[index]; });
    if (nextEnemy !== null) game.enemyTurn = {nextIndex: 0, action: null};
    game.surrendered = saved.surrendered === true;
    return game;
  }

  get name() { return this.scenario?.name ?? 'はじまりの草原'; }
  get headquarters() { return this.scenario?.headquarters ?? mainHeadquarters; }
  get terrain() { return this.scenario?.terrain ?? mainTerrain; }
  get width() { return this.terrain[0].length; }
  get height() { return this.terrain.length; }
  get unitTypes() { return this.scenario ? [...coastalTypes.values()] : productionTypes; }
  get x() { return this.activeUnit.x; }
  set x(x) { this.activeUnit.x = x; }
  get y() { return this.activeUnit.y; }
  set y(y) { this.activeUnit.y = y; }
  get moved() { return this.activeUnit.moved; }
  get attacked() { return this.activeUnit.attacked; }
  get playerHP() { return this.activeUnit.hp; }
  set playerHP(hp) { this.activeUnit.hp = hp; }
  get playerUnit() { return this.activeUnit.type; }
  get enemy() {
    const unit = this.enemyUnits.find(deployed);
    return unit ? {x: unit.x, y: unit.y} : null;
  }

  get maxHP() {
    return 10;
  }

  get result() {
    if (this.surrendered) return 'defeat';
    if (this.capturedBy === 'friendly') return 'victory';
    if (this.capturedBy === 'enemy') return 'defeat';
    // A side that has not fielded any unit yet (generated maps start empty) is not wiped out.
    if (this.friendlyUnits.length && this.friendlyUnits.every(unit => unit.hp === 0)) return 'defeat';
    if (this.enemyUnits.length && this.enemyUnits.every(unit => unit.hp === 0)) return 'victory';
    return null;
  }

  headquartersAt(x, y) {
    for (const [side, position] of Object.entries(this.headquarters)) {
      if (x === position.x && y === position.y) return side;
    }
    return null;
  }

  factoryAt(x, y) {
    return this.factories.find(factory => factory.x === x && factory.y === y);
  }

  cityAt(x, y) {
    return this.cities.find(city => city.x === x && city.y === y);
  }

  facilityAt(x, y) {
    return this.sites.find(site => site.x === x && site.y === y);
  }

  get productionSites() {
    return this.sites.filter(site => this.domainAtSite(site));
  }

  productionSiteAt(x, y) {
    const site = this.facilityAt(x, y);
    return this.domainAtSite(site) ? site : undefined;
  }

  domainAtSite(site) {
    if (!site) return null;
    if (site.kind === 'factory' || site.kind === 'headquarters') return land;
    if (site.kind === 'airfield') return air;
    if (site.kind === 'port') return sea;
    if (this.scenario && site.kind === 'city'
      && Object.values(this.headquarters).some(base => distanceBetween(site, base) <= 3)) return land;
    return null;
  }

  productionChoices(site) {
    const domain = this.domainAtSite(site);
    return domain ? this.unitTypes.filter(type => (type.domain ?? land) === domain) : [];
  }

  facilityIncome(site) {
    return this.scenario ? siteIncome[site.kind] ?? 0 : site.kind === 'city' ? cityIncome : 0;
  }

  get baseIncome() {
    return this.scenario ? 1000 : 0;
  }

  incomeFor(side) {
    if (!Object.hasOwn(this.funds, side)) return 0;
    const income = this.scenario
      ? this.sites.reduce((sum, site) => sum + (site.owner === side ? this.facilityIncome(site) : 0), this.baseIncome)
      : this.cities.filter(city => city.owner === side).length * cityIncome;
    if (side !== 'enemy') return income;
    return Math.round(income * difficulties[this.difficulty].income / 100) * 100;
  }

  productionCost(typeId) {
    return this.unitTypes.find(type => type.id === typeId)?.cost;
  }

  productionStatus(factory) {
    if (this.result || !this.sites.includes(factory) || !this.domainAtSite(factory) || factory.owner !== 'friendly') return 'unavailable';
    if (this.enemyTurn) return 'waiting';
    const status = this.#factoryStatus(factory);
    if (status !== 'ready') return status;
    if (this.scenario && this.friendlyUnits.filter(unit => unit.hp > 0).length >= fleetLimit) return 'limit';
    if (!this.productionChoices(factory).some(type => type.cost <= this.funds.friendly)) return 'insufficient';
    return status;
  }

  #factoryStatus(factory) {
    if (factory.production?.turn === this.turn) return 'used';
    const {x, y} = factory;
    return this.friendlyAt(x, y) || this.enemyAt(x, y) ? 'occupied' : 'ready';
  }

  produce(typeId, factory) {
    const type = this.productionChoices(factory).find(type => type.id === typeId);
    // A staged move must be confirmed or cancelled first, so its origin tile cannot be built on.
    if (!type || this.#staged || this.productionStatus(factory) !== 'ready') return null;
    return this.#deployReinforcement(factory, type);
  }

  // Stands in for the active unit before the player has fielded any unit. It is not on the
  // roster, has no HP and cannot act; the first produced unit replaces it.
  #standby() {
    const {x, y} = this.headquarters.friendly;
    return {type: this.unitTypes[0], name: '', x, y, hp: 0, readyTurn: 1, moved: true, attacked: true, standby: true};
  }

  #deployReinforcement(factory, type) {
    const {x, y, owner: side} = factory;
    if (type.cost > this.funds[side]) return null;
    const units = side === 'friendly' ? this.friendlyUnits : this.enemyUnits;
    const number = units.filter(unit => unit.type.id === type.id).length + 1;
    const unit = deploy(type, x, y, this.maxHP, number, this.turn + 1);
    units.push(unit);
    if (side === 'friendly' && this.activeUnit?.standby) this.activeUnit = unit;
    this.funds[side] -= type.cost;
    factory.production = {unit: unit.name, turn: this.turn, cost: type.cost};
    return unit;
  }

  canCaptureSite(type, site, side = 'friendly') {
    return Boolean(site && site.owner !== side && (site.kind === 'platform' ? type.id === 'patrol' : canCapture(type)));
  }

  // Returns the capture in progress while an eligible unit still occupies the site.
  captureProgress(site) {
    const capture = site?.capture;
    if (!capture) return null;
    const units = capture.side === 'friendly' ? this.friendlyUnits : this.enemyUnits;
    const holder = units.find(unit => unit.name === capture.unit && deployed(unit) && unit.x === site.x && unit.y === site.y);
    return holder && this.canCaptureSite(holder.type, site, capture.side) ? capture : null;
  }

  #clearStaleCaptures() {
    for (const site of this.sites) {
      if (site.capture && !this.captureProgress(site)) site.capture = null;
    }
  }

  #advanceCapture(unit, side) {
    this.#clearStaleCaptures();
    const site = this.facilityAt(unit.x, unit.y);
    if (!deployed(unit) || !this.canCaptureSite(unit.type, site, side)) return null;
    const points = this.#remainingCapture(unit, site, side);
    if (points > 0) {
      site.capture = {side, unit: unit.name, points};
      return {site, points, completed: false};
    }
    site.capture = null;
    if (site.kind === 'headquarters') this.capturedBy = side;
    else site.owner = side;
    return {site, points: 0, completed: true};
  }

  #remainingCapture(unit, site, side) {
    const progress = this.captureProgress(site);
    const current = progress?.side === side && progress.unit === unit.name ? progress.points : capturePoints;
    return Math.max(0, current - unit.hp);
  }

  get canCaptureHere() {
    return this.#canCaptureWith(this.activeUnit);
  }

  #canCaptureWith(unit) {
    if (!this.scenario || this.enemyTurn || this.result || !deployed(unit)
      || unit.readyTurn > this.turn || unit.moved || unit.attacked) return false;
    const site = this.facilityAt(unit.x, unit.y);
    return this.canCaptureSite(unit.type, site);
  }

  captureHere() {
    if (!this.canCaptureHere) return null;
    const unit = this.activeUnit;
    unit.moved = true;
    this.selected = false;
    const step = this.#advanceCapture(unit, 'friendly');
    this.friendlyCapture = {facility: step.site.kind, unit: unit.name, x: unit.x, y: unit.y, turn: this.turn, points: step.points};
    return step;
  }

  #captureHeadquarters(unit, side) {
    const owner = this.headquartersAt(unit.x, unit.y);
    if (!owner || owner === side || !canCapture(unit.type)) return false;
    this.capturedBy = side;
    return true;
  }

  #captureFacility(unit, side) {
    if (!canCapture(unit.type)) return null;
    const site = this.facilityAt(unit.x, unit.y);
    if (!site || site.kind === 'headquarters' || site.owner === side) return null;
    site.owner = side;
    return site.kind;
  }

  enemyAt(x, y) {
    return this.enemyUnits.find(unit => deployed(unit) && unit.x === x && unit.y === y);
  }

  friendlyAt(x, y) {
    return this.friendlyUnits.find(unit => deployed(unit) && unit.x === x && unit.y === y);
  }

  cargoOf(carrier) {
    if (!carrier?.type.transport) return [];
    const units = this.friendlyUnits.includes(carrier) ? this.friendlyUnits : this.enemyUnits;
    return units.filter(unit => unit.hp > 0 && unit.carrier === carrier);
  }

  #hasCargoSpace(carrier, passenger) {
    const space = cargoSpace(carrier.type, passenger.type);
    if (!space) return false;
    const carried = this.cargoOf(carrier).reduce((total, unit) => total + cargoSpace(carrier.type, unit.type), 0);
    return space + carried <= carrier.type.transport.capacity;
  }

  #landingTiles(carrier, passenger, from = carrier, occupied = this.#occupiedExcept(carrier)) {
    return directions.map(([dx, dy]) => ({x: from.x + dx, y: from.y + dy}))
      .filter(({x, y}) => x >= 0 && y >= 0 && x < this.width && y < this.height
        && Number.isFinite(this.movementCost(passenger.type, x, y))
        && !occupied.some(unit => unit.x === x && unit.y === y));
  }

  #boardingRoutes(passenger, roster, carriers = roster) {
    const options = new Map();
    if (!deployed(passenger) || passenger.type.domain !== land || passenger.type.transport
      || passenger.moved || passenger.attacked || passenger.readyTurn > this.turn) return options;
    const budget = passenger.type.movement;
    const candidates = carriers.filter(carrier => deployed(carrier) && !carrier.attacked && carrier.readyTurn <= this.turn
      && distanceBetween(passenger, carrier) <= budget && this.#hasCargoSpace(carrier, passenger));
    if (!candidates.length) return options;
    const allies = new Set(roster);
    const foes = this.#occupiedExcept(passenger).filter(unit => !allies.has(unit));
    const routes = this.#routes(passenger, foes, budget - 1, budget);
    for (const carrier of candidates) {
      // The transfer takes at least one point. From shore, a unit can transfer directly to a carrier over water.
      const terrain = this.movementCost(passenger.type, carrier.x, carrier.y);
      const entry = Number.isFinite(terrain) ? terrain : 1;
      let approach;
      for (const [dx, dy] of directions) {
        const route = routes.get(`${carrier.x + dx},${carrier.y + dy}`);
        if (route && route.cost + entry <= budget && route.cost < (approach?.cost ?? Infinity)) approach = route;
      }
      if (approach) options.set(carrier, {cost: approach.cost + entry, path: routeSteps(approach)});
    }
    return options;
  }

  boardingRoutes(passenger) {
    if (this.result || this.enemyTurn || this.#staged || !this.friendlyUnits.includes(passenger)) return new Map();
    return this.#boardingRoutes(passenger, this.friendlyUnits);
  }

  boardingOptions(passenger) {
    return [...this.boardingRoutes(passenger).keys()];
  }

  #mayUnload(carrier) {
    return !this.result && !this.enemyTurn && this.friendlyUnits.includes(carrier)
      && deployed(carrier) && Boolean(carrier.type.transport) && !carrier.attacked && carrier.readyTurn <= this.turn;
  }

  #hasLandingTile(carrier) {
    const cargo = this.cargoOf(carrier);
    if (!cargo.length) return false;
    const occupied = this.#occupiedExcept(carrier);
    return cargo.some(passenger => this.#landingTiles(carrier, passenger, carrier, occupied).length > 0);
  }

  canUnload(carrier) {
    return !this.#staged && this.#mayUnload(carrier) && this.#hasLandingTile(carrier);
  }

  canUnloadAfterMove() {
    const carrier = this.#staged?.unit;
    return Boolean(carrier && this.#mayUnload(carrier) && this.#hasLandingTile(carrier));
  }

  unloadingTargets(carrier, passenger) {
    if (this.#staged || !this.#mayUnload(carrier) || !this.cargoOf(carrier).includes(passenger)) return [];
    return this.#landingTiles(carrier, passenger);
  }

  #board(passenger, carrier) {
    Object.assign(passenger, {carrier, moved: true, attacked: true});
    this.#clearStaleCaptures();
  }

  boardUnit(passenger, carrier) {
    if (!this.boardingRoutes(passenger).has(carrier)) return false;
    this.#board(passenger, carrier);
    this.activeUnit = carrier;
    this.selected = this.canMove;
    return true;
  }

  #unload(carrier, passenger, x, y) {
    delete passenger.carrier;
    Object.assign(passenger, {x, y, moved: true, attacked: true});
    Object.assign(carrier, {moved: true, attacked: true});
  }

  unloadUnit(carrier, passenger, x, y) {
    if (!this.unloadingTargets(carrier, passenger).some(tile => tile.x === x && tile.y === y)) return false;
    this.#unload(carrier, passenger, x, y);
    this.activeUnit = carrier;
    this.selected = false;
    return true;
  }

  terrainAt(x, y) {
    return terrainTypes[this.terrain[y]?.[x] ?? 'p'];
  }

  // Defence a land unit gets on this tile: the terrain's, or a fortress's walls.
  coverAt(x, y) {
    if (this.scenario && this.facilityAt(x, y)?.kind === 'fortress') return Math.max(fortressCover, this.terrainAt(x, y).defense);
    return this.terrainAt(x, y).defense;
  }

  movementCost(type, x, y) {
    const terrain = this.terrainAt(x, y);
    if (!this.scenario) return terrain.cost ?? 1;
    if (type.domain === air) return 1;
    const port = this.facilityAt(x, y)?.kind === 'port';
    if (type.domain === sea) return port || terrain.water ? terrain.cost ?? 1 : Infinity;
    if (terrain.water && !port || (terrain.id === 'mountain' && !type.foot)) return Infinity;
    if ((terrain.id === 'forest' || terrain.rough) && !type.foot) return terrain.vehicleCost ?? 2;
    return terrain.cost ?? 1;
  }

  #canStrike(unit, target, position = unit, moved = unit.moved, counter = false) {
    const {type} = unit;
    if (!canTarget(type, target.type)) return false;
    if (type.stationary && (counter || moved)) return false;
    return inRange(type, position, target);
  }

  get canAttack() {
    return this.canUnitAttack(this.activeUnit);
  }

  canUnitAttack(unit, enemy) {
    return !this.enemyTurn && !this.result && deployed(unit) && unit.readyTurn <= this.turn && !unit.attacked && (enemy
      ? this.enemyUnits.includes(enemy) && deployed(enemy) && this.#canStrike(unit, enemy)
      : this.enemyUnits.some(target => deployed(target) && this.#canStrike(unit, target)));
  }

  previewAttack(enemy) {
    if (!enemy || !this.canUnitAttack(this.activeUnit, enemy)) return [];
    const preview = this.#exchange('player', {...this.activeUnit}, {...enemy}, null);
    const [first, reply] = preview;
    if (!reply && first.range[0] < enemy.hp && this.#canStrike(enemy, this.activeUnit, enemy, false, true)) {
      first.counterIfSurvives = true;
    }
    return preview;
  }

  get canMove() {
    return !this.enemyTurn && !this.result && deployed(this.activeUnit) && this.activeUnit.readyTurn <= this.turn && !this.moved && !this.attacked;
  }

  canMoveTo(x, y) {
    return Number.isInteger(x) && Number.isInteger(y) && this.movementTargets().has(`${x},${y}`);
  }

  movementTargets() {
    return this.selected && this.canMove ? this.#moveRoutes(this.activeUnit) : new Map();
  }

  availableOrder(unit) {
    if (this.result || this.enemyTurn || this.#staged || !this.friendlyUnits.includes(unit)
      || !deployed(unit) || unit.readyTurn > this.turn || unit.attacked) return null;
    if (this.#canCaptureWith(unit)) return 'capture';
    if (this.canUnitAttack(unit)) return 'attack';
    if (unit.type.transport && this.canUnload(unit)) return 'unload';
    if (!unit.moved && !unit.type.transport && this.boardingRoutes(unit).size) return 'board';
    return !unit.moved && this.#moveRoutes(unit).size ? 'move' : null;
  }

  #moveRoutes(unit) {
    const others = this.#occupiedExcept(unit);
    const enemies = others.filter(unit => this.enemyUnits.includes(unit));
    const allies = others.filter(unit => !this.enemyUnits.includes(unit));
    // Friendly units can pass through allied squares but cannot stop on them.
    const routes = this.#routes(unit, enemies, unit.type.movement, unit.type.movement, allies);
    routes.delete(`${unit.x},${unit.y}`);
    return routes;
  }

  #occupiedExcept(actor) {
    return [...this.friendlyUnits, ...this.enemyUnits].filter(unit => deployed(unit) && unit !== actor);
  }

  #routes(from, blocked, budget, stepLimit = budget, passable = []) {
    const start = {x: from.x, y: from.y, cost: 0, previous: null};
    const occupied = new Set(blocked.map(({x, y}) => `${x},${y}`));
    const crossable = passable.map(({x, y}) => `${x},${y}`);
    const routes = new Map([[`${from.x},${from.y}`, start]]);
    const queue = [start];
    for (const route of queue) {
      if (routes.get(`${route.x},${route.y}`) !== route) continue;
      for (const [dx, dy] of directions) {
        const x = route.x + dx;
        const y = route.y + dy;
        if (x < 0 || y < 0 || x >= this.width || y >= this.height) continue;
        const key = `${x},${y}`;
        if (from.type.domain !== air && occupied.has(key)) continue;
        const stepCost = this.movementCost(from.type, x, y);
        const cost = route.cost + stepCost;
        if (stepCost === Infinity || stepCost > stepLimit || cost > budget || cost >= (routes.get(key)?.cost ?? Infinity)) continue;
        const next = {x, y, cost, previous: route};
        routes.set(key, next);
        queue.push(next);
      }
    }
    for (const key of [...occupied, ...crossable]) routes.delete(key);
    return routes;
  }

  /** The move made with stageMove that still waits for confirmMove or cancelMove. */
  get stagedMove() {
    const staged = this.#staged;
    return staged ? {unit: staged.unit, from: {x: staged.x, y: staged.y}, cost: staged.cost, path: staged.path} : null;
  }

  /** Moves the active unit without taking the tile yet, so the move can still be cancelled. */
  stageMove(x, y) {
    if (this.#staged || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    const route = this.movementTargets().get(`${x},${y}`);
    if (!route) return false;
    const unit = this.activeUnit;
    const path = Object.freeze(routeSteps(route).map(step => Object.freeze(step)));
    this.#staged = {unit, x: unit.x, y: unit.y, cost: route.cost, path};
    unit.x = x;
    unit.y = y;
    unit.moved = true;
    this.selected = false;
    return true;
  }

  /** Returns a staged unit to where it started, still selected and free to move. */
  cancelMove() {
    const staged = this.#staged;
    if (!staged) return false;
    this.#staged = null;
    Object.assign(staged.unit, {x: staged.x, y: staged.y, moved: false});
    this.activeUnit = staged.unit;
    this.selected = this.canMove;
    return true;
  }

  /** Completes a staged move, including any capture on the destination. */
  confirmMove() {
    const staged = this.#staged;
    if (!staged) return false;
    this.#staged = null;
    const unit = staged.unit;
    const {x, y} = unit;
    if (this.scenario) {
      const step = this.#advanceCapture(unit, 'friendly');
      if (step) this.friendlyCapture = {facility: step.site.kind, unit: unit.name, x, y, turn: this.turn, points: step.points};
      return true;
    }
    this.#captureHeadquarters(unit, 'friendly');
    const facility = this.#captureFacility(unit, 'friendly');
    if (facility) this.friendlyCapture = {facility, unit: unit.name, x, y, turn: this.turn};
    return true;
  }

  choose(x, y) {
    if (this.result || this.enemyTurn) return;
    const staged = this.#staged;
    if (staged) {
      // Only an attack from the staged tile completes the move from here.
      const target = this.enemyAt(x, y);
      if (!target || !this.canUnitAttack(staged.unit, target)) return;
      this.confirmMove();
      if (this.result) return;
    }
    const enemy = this.enemyAt(x, y);
    if (enemy && this.canUnitAttack(this.activeUnit, enemy)) {
      this.activeUnit.attacked = true;
      this.selected = false;
      const strikes = this.#exchange('player', this.activeUnit, enemy, this.random);
      this.#restoreActiveUnit();
      return strikes;
    }
    const friendly = this.friendlyAt(x, y);
    if (friendly) {
      const same = friendly === this.activeUnit;
      this.activeUnit = friendly;
      this.selected = this.canMove && !(same && this.selected);
    } else if (this.stageMove(x, y)) {
      this.confirmMove();
    }
  }

  endTurn() {
    if (!this.beginEnemyTurn()) return;
    const strikes = [];
    for (let action; (action = this.prepareEnemyAction());) {
      strikes.push(...this.resolveEnemyAction(action));
    }
    this.finishEnemyTurn();
    return strikes.length ? strikes : undefined;
  }

  #startNextTurn() {
    for (const unit of [...this.friendlyUnits, ...this.enemyUnits]) {
      unit.moved = false;
      unit.attacked = false;
    }
    if (this.result) return;
    this.turn += 1;
    this.facilityHealing = [];
    for (const side of ['friendly', 'enemy']) {
      this.funds[side] += this.incomeFor(side);
      for (const {unit, facility, amount, cost} of this.#recoveryPlan(side, this.funds[side])) {
        if (!amount) continue;
        unit.hp += amount;
        this.funds[side] -= cost;
        this.facilityHealing.push({side, unit: unit.name, amount, facility: facility.kind, cost});
      }
    }
  }

  friendlyRecoveryPreview() {
    if (this.result || this.enemyTurn) return [];
    let captured = null;
    if (this.#staged) {
      const {unit} = this.#staged;
      if (!this.scenario && canCapture(unit.type) && this.headquartersAt(unit.x, unit.y) === 'enemy') return [];
      const site = this.facilityAt(unit.x, unit.y);
      if (this.canCaptureSite(unit.type, site) && (!this.scenario || this.#remainingCapture(unit, site, 'friendly') === 0)) {
        if (site.kind === 'headquarters') return [];
        captured = site;
      }
    }
    const nextFunds = this.funds.friendly + this.incomeFor('friendly') + (captured ? this.facilityIncome(captured) : 0);
    return [...this.#recoveryPlan('friendly', nextFunds, captured)];
  }

  *#recoveryPlan(side, funds, captured = null) {
    const units = side === 'friendly' ? this.friendlyUnits : this.enemyUnits;
    for (const unit of units) {
      if (!deployed(unit) || unit.hp >= this.maxHP) continue;
      const facility = this.facilityAt(unit.x, unit.y);
      const projected = facility === captured ? {...facility, owner: side} : facility;
      if (!this.#canRecover(unit, side, projected)) continue;
      // Use the same roster order and shared budget for the preview and actual repairs.
      const amount = this.#affordableRecovery(unit, side, funds, facility);
      const cost = amount * repairCostPerHP(unit.type, facility);
      funds -= cost;
      yield {unit, facility, amount, cost};
    }
  }

  #affordableRecovery(unit, side, funds = this.funds[side], site = this.facilityAt(unit.x, unit.y)) {
    const rate = this.facilityRecovery(site, unit.type);
    const wanted = Math.min(rate, this.maxHP - unit.hp);
    return Math.max(0, Math.min(wanted, Math.floor(funds / repairCostPerHP(unit.type, site))));
  }

  repairCost(unit, amount) {
    return amount * repairCostPerHP(unit.type, this.facilityAt(unit.x, unit.y));
  }

  facilityRecovery(site, type) {
    if (!site || site.kind === 'oilfield' || site.kind === 'platform') return 0;
    // Supply depots repair every kind of unit, at half price.
    if (site.kind === 'depot') return facilityRecovery;
    if (type.domain === air && site.kind !== 'airfield') return 0;
    if (type.domain === sea && site.kind !== 'port') return 0;
    return site.kind === 'hospital' ? hospitalRecovery : facilityRecovery;
  }

  #canRecover(unit, side, site) {
    return site?.owner === side && this.facilityRecovery(site, unit.type) > 0;
  }

  beginEnemyTurn() {
    if (this.enemyTurn || this.result) return false;
    this.confirmMove();
    if (this.result) return false;
    this.selected = false;
    this.enemyActions = [];
    this.enemyProductions = [];
    this.enemyTurn = {nextIndex: 0, action: null};
    return true;
  }

  prepareEnemyAction() {
    const phase = this.enemyTurn;
    if (!phase || this.result) return null;
    if (phase.action) return phase.action;
    const index = this.#nextEnemyIndex(phase.nextIndex);
    if (index < 0) return null;
    phase.action = this.planEnemyAction(this.enemyUnits[this.#enemyOrder()[index]]);
    phase.nextIndex = index + 1;
    return phase.action;
  }

  // Combat units cover the approach before transports move. Capturers then act on the cleared
  // board. Order depends on the unit type, so it stays stable when a turn is resumed.
  #enemyOrder() {
    const order = [];
    this.enemyUnits.forEach((unit, index) => { if (unit.readyTurn <= this.turn) order.push(index); });
    if (!this.scenario) return this.enemyUnits.map((_, index) => index);
    const priority = ({type}) => canCapture(type) ? 2 : type.transport ? 1 : 0;
    return order.sort((a, b) => priority(this.enemyUnits[a]) - priority(this.enemyUnits[b]));
  }

  #nextEnemyIndex(after) {
    // Units already recorded this turn never act again, even if a save from an older build
    // counted its position in roster order.
    const acted = new Set(this.enemyActions.map(action => action.enemy));
    return this.#enemyOrder().findIndex((unitIndex, index) => {
      const unit = this.enemyUnits[unitIndex];
      return index >= after && deployed(unit) && !unit.attacked && unit.readyTurn <= this.turn && !acted.has(unit.name);
    });
  }

  resolveEnemyAction(action) {
    const phase = this.enemyTurn;
    if (!action || phase?.action !== action) return [];
    phase.action = null;
    const {enemy, friendly, from, to, transport} = action;
    const boarding = transport?.kind === 'board'
      && this.#boardingRoutes(enemy, this.enemyUnits, [transport.carrier]).has(transport.carrier);
    if (transport?.kind === 'board' && !boarding) return [];
    if (!boarding) Object.assign(enemy, to);
    let captured = false;
    let facility;
    let step = null;
    let transportRecord;
    if (boarding) {
      this.#board(enemy, transport.carrier);
      transportRecord = {kind: 'board', unit: transport.carrier.name};
    } else if (transport?.kind === 'unload' && this.cargoOf(enemy).includes(transport.passenger)
      && this.#landingTiles(enemy, transport.passenger).some(tile => distanceBetween(tile, transport.landing) === 0)) {
      this.#unload(enemy, transport.passenger, transport.landing.x, transport.landing.y);
      transportRecord = {kind: 'unload', unit: transport.passenger.name};
    } else if (this.scenario) {
      step = this.#advanceCapture(enemy, 'enemy');
      captured = Boolean(step?.completed && step.site.kind === 'headquarters');
      facility = step?.completed && !captured ? step.site.kind : null;
    } else {
      captured = this.#captureHeadquarters(enemy, 'enemy');
      facility = this.#captureFacility(enemy, 'enemy');
    }
    const strikes = !captured && friendly ? this.#exchange('enemy', friendly, enemy, this.random) : [];
    this.#restoreActiveUnit();
    this.#clearStaleCaptures();
    const record = {enemy: enemy.name, friendly: friendly?.name, from, to, captured,
      cityCaptured: facility === 'city', factoryCaptured: facility === 'factory'};
    if (this.scenario && facility) record.facility = facility;
    if (transportRecord) record.transport = transportRecord;
    if (step && !step.completed) Object.assign(record, {capturing: step.site.kind, points: step.points});
    this.enemyActions.push(record);
    return strikes;
  }

  finishEnemyTurn() {
    if (!this.enemyTurn || this.prepareEnemyAction()) return;
    for (let order; (order = this.planEnemyProduction());) this.produceEnemyUnit(order);
    this.enemyTurn = null;
    this.#startNextTurn();
  }

  planEnemyProduction() {
    const phase = this.enemyTurn;
    if (!phase || this.result || phase.action || this.#nextEnemyIndex(phase.nextIndex) >= 0) return null;
    if (this.scenario) return this.#planCoastalProduction();
    const factory = this.factories.find(site => site.owner === 'enemy' && this.#factoryStatus(site) === 'ready');
    if (!factory) return null;
    const counts = new Map(productionTypes.map(({id}) => [id, 0]));
    for (const unit of this.enemyUnits) {
      if (unit.hp > 0) counts.set(unit.type.id, counts.get(unit.type.id) + 1);
    }
    const type = productionTypes.reduce((fewest, next) => counts.get(next.id) < counts.get(fewest.id) ? next : fewest);
    return this.funds.enemy >= type.cost ? {factory, type} : null;
  }

  #planCoastalProduction() {
    const units = this.enemyUnits.filter(unit => unit.hp);
    if (units.length >= fleetLimit) return null;
    // Before the player has fielded anything, plan against the player's headquarters.
    const living = this.friendlyUnits.filter(deployed);
    const foes = living.length ? living : [{...this.headquarters.friendly, type: {domain: land}}];
    const fronts = this.#islandFronts(living);
    const numbers = id => units.filter(unit => unit.type.id === id).length;
    const opposing = domain => foes.filter(unit => unit.type.domain === domain).length;
    const expedition = this.#loadedExpedition();
    const navalConvoy = expedition.filter(unit => unit.type.domain === sea);
    const warships = units.filter(unit => unit.type.domain === sea && !unit.type.transport);
    const escorts = warships.filter(unit => ['destroyer', 'cruiser'].includes(unit.type.id));
    const navalThreats = living.filter(unit => navalConvoy.some(ship => this.#threatens(unit, ship, ship.type)));
    const airThreats = living.filter(unit => expedition.some(carrier => this.#threatens(unit, carrier, carrier.type)));
    const spareCapturer = units.some(unit => canCapture(unit.type)
      && (unit.carrier || !fronts.some(front => front.tiles.has(`${unit.x},${unit.y}`))));
    const landingCraft = coastalTypes.get('landingcraft');
    const openCoasts = mapGenerator.landCrossings(this.scenario.map).length === 2;
    const earlySeaLift = openCoasts && this.turn <= 4 && !numbers(landingCraft.id) && this.sites.some(site =>
      site.kind === 'port' && site.owner === 'enemy' && !site.island
      && this.#transportGoals(landingCraft, site, fronts).some(goal => goal.kind === 'port' && distanceBetween(site, goal) <= 16)
      && units.some(unit => deployed(unit) && canCapture(unit.type) && distanceBetween(unit, site) <= 13));
    const islandCoverage = new Map(fronts.map(front => [front, {
      [sea]: warships.filter(unit => distanceBetween(unit, front.port) <= unit.type.movement + unit.type.maxRange
        && front.threats.some(foe => this.#threatens(unit, foe, foe.type))).length,
      [air]: units.filter(unit => unit.type.domain === air && !unit.type.transport
        && distanceBetween(unit, front.port) <= unit.type.movement + unit.type.maxRange
        && front.threats.some(foe => this.#threatens(unit, foe, foe.type))).length,
    }]));
    const coastDistance = new Map(foes.map(foe => [foe, this.#distanceToSea(foe)]));
    const offshore = numbers('patrol') ? [] : this.sites.filter(site => site.kind === 'platform' && site.owner !== 'enemy');
    const savings = this.funds.enemy + this.incomeFor('enemy');
    let best = null;
    let bestScore = -Infinity;
    let reserveScore = -Infinity;
    for (const factory of this.productionSites) {
      if (factory.owner !== 'enemy' || this.#factoryStatus(factory) !== 'ready') continue;
      for (const type of this.productionChoices(factory)) {
        if (type.transport) {
          if (numbers(type.id) || (earlySeaLift && type.domain === air)) continue;
          const pickupDistance = type.movement + (type.domain === sea ? (openCoasts ? 8 : 5) : 3);
          const passengers = units.filter(unit => deployed(unit) && canCapture(unit.type) && cargoSpace(type, unit.type)
            && distanceBetween(unit, factory) <= pickupDistance);
          const goal = this.#transportGoals(type, factory, fronts)[0];
          if (!passengers.length || !goal || (!goal.island && distanceBetween(factory, goal) <= 8)) continue;
          const score = (goal.island ? 32 : 21) + (type.domain === sea && goal.kind === 'port' ? 2 : 0)
            - distanceBetween(factory, goal) / type.movement + (earlySeaLift && type.domain === sea ? 8 : 0);
          if (type.cost > this.funds.enemy) {
            if (earlySeaLift && type.domain === sea && type.cost <= savings) reserveScore = Math.max(reserveScore, score);
            continue;
          }
          if (score > bestScore) {
            bestScore = score;
            const front = fronts.find(front => front.port === goal);
            best = {factory, type, islandOrder: front && {kind: front.kind, port: front.port}};
          }
          continue;
        }
        const reachable = foes.filter(foe => canTarget(type, foe.type)
          && (type.domain !== sea || coastDistance.get(foe) <= type.maxRange));
        const claims = type.id === 'patrol' ? offshore : [];
        // Keep a route to victory by capture even when the remaining foes cannot be attacked.
        const captureFallback = !reachable.length && !claims.length && !spareCapturer && canCapture(type);
        if (!reachable.length && !claims.length && !captureFallback) continue;
        const navalEscort = !escorts.length && ['destroyer', 'cruiser'].includes(type.id)
          && navalThreats.some(foe => reachable.includes(foe));
        const airCover = type.domain === air && !numbers(type.id) && airThreats.some(foe => reachable.includes(foe));
        const islandOrders = fronts.flatMap(front => {
          const distance = distanceBetween(factory, front.port);
          let boost = 0;
          if (type.id === 'infantry' && !spareCapturer && (front.needsTroops || front.kind === 'retake')
            && distance <= 15) boost = 11 - distance / 3;
          if ((type.domain === sea || type.domain === air) && distance <= type.movement * 3 + type.maxRange
            && islandCoverage.get(front)[type.domain] < (front.threats.length > 1 ? 2 : 1)
            && front.threats.some(foe => reachable.includes(foe))) {
            boost = 18 - distance / (type.movement + type.maxRange) + (factory === front.port ? 10 : 0);
          }
          return boost ? [{kind: front.kind, port: front.port, boost}] : [];
        });
        const islandOrder = islandOrders.sort((a, b) => b.boost - a.boost)[0];
        let score = type.firepower * 2 - type.cost / 2000 - 5 * numbers(type.id);
        if (type.id === 'infantry' && numbers(type.id) < 2) score += 12;
        // Keep enough capturers to hold sites, and don't fill the fleet with ships the player can't see.
        if (canCapture(type) && units.filter(unit => canCapture(unit.type)).length < 4) score += 6;
        if (type.domain === sea && !navalEscort && !claims.length && !islandOrder
          && warships.length >= Math.max(1, opposing(sea) + 1)) continue;
        if (['antiair', 'samlauncher', 'fighter', 'destroyer', 'cruiser'].includes(type.id)) score += Math.min(8, opposing(air) * 3);
        if (type.id === 'fighter' && opposing(air) === 1) score -= 4;
        // Air-only interceptors are wasted beyond one per aircraft the player fields.
        if (type.targets.every(domain => domain === air)
          && units.filter(unit => !unit.type.transport && unit.type.targets.every(domain => domain === air)).length >= opposing(air)) continue;
        if (type.domain === sea && opposing(sea)) score += 3;
        if (claims.length) score += 17;
        if (navalEscort) score += 13;
        if (airCover) score += 5;
        score += islandOrder?.boost ?? 0;
        const goals = captureFallback ? [this.headquarters.friendly] : [...reachable, ...claims];
        const nearest = Math.min(...goals.map(goal => distanceBetween(factory, goal)));
        score -= nearest / (type.movement + type.maxRange);
        if (type.cost > this.funds.enemy) {
          if (units.length >= 8 && type.cost >= 6500 && type.cost <= savings) reserveScore = Math.max(reserveScore, score);
          continue;
        }
        if (score <= bestScore) continue;
        bestScore = score;
        best = {factory, type, islandOrder};
      }
    }
    return reserveScore > bestScore + 2 ? null : best;
  }

  #distanceToSea(position) {
    const {x, y} = position;
    const maxRange = coastalTypes.get('battleship').maxRange;
    for (let radius = 0; radius <= maxRange; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const row = y + dy;
        if (row < 0 || row >= this.height) continue;
        const dx = radius - Math.abs(dy);
        for (const column of [x - dx, x + dx]) {
          if (column < 0 || column >= this.width) continue;
          if (Number.isFinite(this.movementCost(coastalTypes.get('patrol'), column, row))) return radius;
        }
      }
    }
    return Infinity;
  }

  produceEnemyUnit({factory, type}) {
    const next = this.planEnemyProduction();
    if (!next || next.factory !== factory || next.type !== type) return null;
    const unit = this.#deployReinforcement(factory, type);
    this.enemyProductions.push({x: factory.x, y: factory.y, ...factory.production});
    return unit;
  }

  #restoreActiveUnit() {
    if (!deployed(this.activeUnit)) {
      this.activeUnit = this.friendlyUnits.find(deployed) ?? this.activeUnit;
    }
  }

  // `random` rolls the damage swing for real fights; previews and CPU plans pass null for the expected outcome.
  #exchange(attacker, friendly, enemy, random) {
    const strikes = [this.#strike(attacker, friendly, enemy, random)];
    const defender = attacker === 'player' ? 'enemy' : 'player';
    const counterUnit = defender === 'player' ? friendly : enemy;
    const counterTarget = defender === 'player' ? enemy : friendly;
    if (friendly.hp > 0 && enemy.hp > 0 && this.#canStrike(counterUnit, counterTarget, counterUnit, false, true)) {
      strikes.push(this.#strike(defender, friendly, enemy, random));
    }
    if (random) {
      for (const carrier of [friendly, enemy]) {
        if (carrier.hp) continue;
        const cargo = this.cargoOf(carrier);
        for (const passenger of cargo) {
          delete passenger.carrier;
          passenger.hp = 0;
        }
        if (cargo.length) strikes.at(-1).lostCargo = cargo.map(unit => unit.name);
      }
    }
    return strikes;
  }

  #strike(attacker, friendly, enemy, random) {
    const playerAttacks = attacker === 'player';
    const attackingUnit = playerAttacks ? friendly : enemy;
    const defender = playerAttacks ? enemy : friendly;
    const terrain = this.terrainAt(defender.x, defender.y);
    const baseStrength = attackingUnit.hp >= 8 ? 3 : attackingUnit.hp >= 4 ? 2 : 1;
    const {type} = attackingUnit;
    const cover = defender.type.domain && defender.type.domain !== land ? 0 : this.coverAt(defender.x, defender.y);
    let strength;
    let expected;
    let shielded = false;
    let special = false;
    if (this.scenario) {
      // Damage scales with the attacker's remaining strength (HP) after matchup, cover and armor are applied,
      // so a squad at half strength deals about half the damage.
      const ratio = attackingUnit.hp / this.maxHP;
      let full;
      ({full, shielded, expected} = expectedHit(type, defender.type, cover, ratio));
      special = matchupBonus(type, defender.type) > 0;
      strength = Math.max(1, Math.round(full * ratio));
    } else {
      strength = baseStrength + (type.attackBonus ?? 0);
      // Cover at least as strong as the attack leaves only a slim chance of getting through.
      expected = Math.max(.5, strength - cover);
    }
    const planned = rollDamage(expected, null);
    let rolled = rollDamage(expected, random);
    const critical = Boolean(random && special && rolled > 0 && random() < criticalChance);
    if (critical) rolled = criticalHit(rolled);
    const damage = Math.min(rolled, defender.hp);
    const [low, high] = damageRange(expected, special);
    defender.hp -= damage;
    const fortified = this.scenario && cover > terrain.defense && this.facilityAt(defender.x, defender.y)?.kind === 'fortress';
    return {attacker, damage, terrain: fortified ? facilityNames.fortress : terrain.name, mitigation: Math.max(0, strength - planned),
      ...(this.scenario && (defender.type.armor || shielded) ? {armored: true, covered: cover > 0} : {}),
      ...(critical ? {critical} : {}),
      ...(random ? {} : {range: [Math.min(low, defender.hp + damage), Math.min(high, defender.hp + damage)], ...(special ? {canCritical: true} : {})}),
      playerHP: friendly.hp, enemyHP: enemy.hp};
  }

  #captureRoute(sites, routes, movement) {
    let destination = null;
    for (const site of sites) {
      if (site.owner === 'enemy') continue;
      const path = routes.get(`${site.x},${site.y}`);
      if (path && path.cost > 0 && path.cost <= movement && path.cost < (destination?.cost ?? Infinity)) destination = path;
    }
    return destination;
  }

  #loadedExpedition() {
    return this.enemyUnits.filter(unit => deployed(unit) && unit.type.domain !== land && unit.type.transport
      && this.cargoOf(unit).length > 0);
  }

  #threatens(unit, position, type) {
    if (!unit.type.targets.includes(type.domain) || (type.submerged && !unit.type.antisub)) return false;
    return inRange(unit.type, unit, position)
      || (!unit.type.stationary && distanceBetween(unit, position) <= unit.type.maxRange + unit.type.movement);
  }

  #islandFronts(foes = this.friendlyUnits.filter(deployed)) {
    const fronts = [];
    for (const port of this.sites) {
      if (!port.island || port.kind !== 'port' || port.owner === 'neutral') continue;
      if (!this.#islandTiles.has(port)) {
        const infantry = coastalTypes.get('infantry');
        const island = this.#routes({...port, type: infantry}, [], Infinity);
        this.#islandTiles.set(port, new Set(island.keys()));
      }
      const tiles = this.#islandTiles.get(port);
      const onIsland = unit => tiles.has(`${unit.x},${unit.y}`);
      const threats = foes.filter(unit => {
        if (unit.type.domain === land && !onIsland(unit)) return inRange(unit.type, unit, port);
        if (unit.type.transport) return distanceBetween(unit, port) <= unit.type.movement + 2 && this.cargoOf(unit).length;
        return onIsland(unit) || this.#threatens(unit, port, coastalTypes.get('infantry'))
          || this.#threatens(unit, port, coastalTypes.get('destroyer'));
      });
      const defenders = this.enemyUnits.filter(unit => deployed(unit) && unit.type.domain === land
        && !unit.type.transport && onIsland(unit)).sort((a, b) => distanceBetween(a, port) - distanceBetween(b, port));
      const kind = port.owner === 'enemy' ? 'defend' : 'retake';
      const needed = threats.length ? 2 : 1;
      fronts.push({port, tiles, threats, kind, guards: kind === 'defend' ? defenders.slice(0, needed) : [],
        needsTroops: kind === 'defend' && defenders.length < needed});
    }
    return fronts;
  }

  #islandFrontFor(unit, fronts) {
    const {type} = unit;
    const local = type.domain === land && fronts.find(front => front.tiles.has(`${unit.x},${unit.y}`));
    if (local) return local;
    if (canCapture(type)) return null;
    const range = type.movement * (type.domain === land ? 1 : 2) + type.maxRange + 2;
    let best = null;
    let score = -Infinity;
    for (const front of fronts) {
      if (front.kind === 'defend' && !front.threats.length) continue;
      const distance = distanceBetween(unit, front.port);
      if (distance > range) continue;
      const value = (front.kind === 'retake' ? 6 : 4) + Math.min(4, front.threats.length) - distance;
      if (value > score) {
        best = front;
        score = value;
      }
    }
    return best;
  }

  #escortFor(unit) {
    const {type} = unit;
    if (canCapture(type) || type.transport) return null;
    let escort = null;
    let nearest = type.movement * (type.domain === land ? 1 : 2) + type.maxRange;
    for (const carrier of this.#loadedExpedition()) {
      if (type.domain === sea && carrier.type.domain !== sea) continue;
      const distance = distanceBetween(unit, carrier);
      if (distance > nearest) continue;
      nearest = distance;
      escort = carrier;
    }
    return escort;
  }

  #planCoastalAction(enemy, living, front) {
    const from = {x: enemy.x, y: enemy.y};
    const {type} = enemy;
    const others = this.#occupiedExcept(enemy);
    const allies = others.filter(unit => this.enemyUnits.includes(unit));
    const routes = this.#routes(enemy, others.filter(unit => !allies.includes(unit)), Infinity, type.movement, allies);
    const home = this.headquarters.friendly;
    const homeRoute = routes.get(`${home.x},${home.y}`);
    const currentSite = this.facilityAt(from.x, from.y);
    const holding = this.captureProgress(currentSite);
    const garrison = front?.guards.includes(enemy);
    const islandTargets = new Set(front?.threats);
    const invasion = front?.threats.some(unit => unit.type.domain === land && front.tiles.has(`${unit.x},${unit.y}`));
    const nearPort = position => {
      if (!front) return 0;
      const distance = distanceBetween(position, front.port);
      if (type.domain !== land) return Math.max(0, 6 - 2 * Math.abs(distance - Math.max(2, type.maxRange - 1)));
      if (!front.tiles.has(`${position.x},${position.y}`)) return 0;
      if (front.kind === 'retake') return Math.max(0, 8 - distance * 2);
      if (!garrison) return 0;
      if (!distance) return invasion ? 11 : -5;
      return Math.max(0, 8 - distance * 2) + (distance <= 2 ? this.coverAt(position.x, position.y) : 0);
    };
    // Taking the player's headquarters wins, so it comes before finishing any other capture.
    if (canCapture(type) && homeRoute?.cost <= type.movement) {
      return {enemy, from, to: {...home}, path: routeSteps(homeRoute), friendly: null};
    }
    if (holding?.side === 'enemy' && holding.unit === enemy.name) {
      // Stay on the site to continue an unfinished capture.
      return {enemy, from, to: {...from}, path: [], friendly: null,
        ...(front && front.port === currentSite
          ? {islandOrder: {kind: front.kind, port: front.port}} : {})};
    }
    const capturable = position => {
      const site = this.facilityAt(position.x, position.y);
      if (!this.canCaptureSite(type, site, 'enemy')) return 0;
      if (site.island && site.kind === 'port') return 16;
      return site.kind === 'headquarters' ? 24 : site.kind === 'platform' ? 18 : site.kind === 'city' ? 13 : 10;
    };
    const objectives = living.filter(unit => type.targets.includes(unit.type.domain));
    const escort = this.#escortFor(enemy);
    const threats = new Set(escort ? objectives.filter(unit => this.#threatens(unit, escort, escort.type)) : []);
    // Leave room beside the transport for loading, and hold firing positions a little farther out.
    const escortPosition = position => escort && type.domain !== land
      ? Math.max(0, 7 - 2 * Math.abs(distanceBetween(position, escort) - 3)) : 0;
    let approach = null;
    let bestGoal = -Infinity;
    for (const route of routes.values()) {
      const capture = capturable(route);
      let firing = 0;
      for (const target of objectives) {
        if (!this.#canStrike(enemy, target, route, false)) continue;
        firing = Math.max(firing, islandTargets.has(target) ? 19 : threats.has(target) ? 16 : 11);
        if (firing === 19 || (!threats.size && !islandTargets.size)) break;
      }
      const value = Math.max(capture, firing, escortPosition(route), nearPort(route));
      if (!value) continue;
      const priority = value - route.cost;
      if (priority <= bestGoal) continue;
      approach = route;
      bestGoal = priority;
    }
    // A badly hurt unit heads for the nearest own site that can repair it (field hospitals first).
    if (enemy.hp <= 3 && !canCapture(type)) {
      let haven = null;
      for (const site of this.sites) {
        const route = routes.get(`${site.x},${site.y}`);
        if (!route || !this.#canRecover(enemy, 'enemy', site) || this.friendlyAt(site.x, site.y)) continue;
        const cost = route.cost - (site.kind === 'hospital' ? type.movement : 0);
        if (cost <= type.movement * 3 && cost < (haven?.weight ?? Infinity)) haven = {route, weight: cost};
      }
      if (haven) approach = haven.route;
    }
    while (approach && (approach.cost > type.movement || !routes.has(`${approach.x},${approach.y}`))) {
      approach = approach.previous;
    }
    const danger = (route, destroyed) => living.reduce((risk, target) => {
      if (target === destroyed || !canTarget(target.type, type)) return risk;
      const distance = distanceBetween(route, target);
      const cover = type.domain === land ? this.coverAt(route.x, route.y) : 0;
      if (inRange(target.type, target, route)) return risk + coveredHit(target.type.firepower, cover) * .33;
      if (!target.type.stationary && distance <= target.type.maxRange + target.type.movement) return risk + .3;
      return risk;
    }, 0);
    let bestScore = -Infinity;
    let choice;
    for (const route of routes.values()) {
      if (route.cost > type.movement) continue;
      const site = this.facilityAt(route.x, route.y);
      const capture = capturable(route);
      const moved = route.cost > 0;
      const recover = this.#canRecover(enemy, 'enemy', site)
        ? this.#affordableRecovery(enemy, 'enemy', this.funds.enemy + this.incomeFor('enemy'), site) : 0;
      const holdingProduction = site?.owner === 'enemy' && this.domainAtSite(site);
      const blocksLanding = type.domain !== land && site?.island && site.kind === 'port' && site.owner !== 'enemy';
      const positionValue = nearPort(route);
      const settle = garrison && !islandTargets.size && !moved && positionValue > 0 ? 4.5 : 0;
      const baseScore = capture + recover * 1.55 - (holdingProduction ? 2 : 0) - (blocksLanding ? 12 : 0) - route.cost * .12
        + (moved && route === approach ? 4.5 : 0) + escortPosition(route) * .5 + positionValue * .85 + settle;
      const targets = objectives.filter(target => this.#canStrike(enemy, target, route, moved));
      const risk = danger(route, null);
      for (const target of [null, ...targets]) {
        const strikes = target ? this.#exchange('enemy', {...target}, {...enemy, x: route.x, y: route.y}, null) : [];
        const [hit, reply] = strikes;
        const killed = hit?.playerHP === 0;
        const lost = reply?.enemyHP === 0;
        const combat = hit ? hit.damage * 2.1 + (killed ? 11 : 0) - (reply?.damage ?? 0) * 1.6 - (lost ? 12 : 0) : 0;
        const protection = hit && threats.has(target) ? Math.min(6, hit.damage + Number(killed) * 2) : 0;
        const portPressure = hit && islandTargets.has(target) ? Math.min(10, hit.damage * 1.4 + Number(killed) * 3) : 0;
        const {caution, jitter: spread} = difficulties[this.difficulty];
        const noise = spread ? spread * jitter(this.turn, enemy.name, route.x, route.y, target?.name ?? '') : 0;
        const score = baseScore + combat + protection + portPressure - (killed ? danger(route, target) : risk) * caution + noise;
        if (score <= bestScore) continue;
        bestScore = score;
        choice = {enemy, from, to: {x: route.x, y: route.y}, path: routeSteps(route), friendly: target};
        if (escort && (protection || (!target && !capture && (escortPosition(route) || (threats.size && route === approach))))) {
          choice.escort = escort.name;
        }
        if (front && (garrison || portPressure || positionValue > 0 || (!target && moved && route === approach))) {
          choice.islandOrder = {kind: front.kind, port: front.port};
        }
      }
    }
    return choice;
  }

  #transportGoals(type, origin, fronts) {
    const sites = type.domain === land ? this.cities.filter(site => !site.island) : this.sites.filter(site => site.island);
    const openFronts = type.domain === land ? [] : fronts ?? this.#islandFronts();
    const rank = site => distanceBetween(origin, site) - this.#landingPriority(site, type.domain, openFronts);
    const goals = sites.filter(site => site.owner !== 'enemy');
    for (const front of openFronts) {
      if (front.needsTroops) goals.push(front.port);
    }
    return goals.sort((a, b) => rank(a) - rank(b));
  }

  #landingPriority(site, domain, fronts) {
    if (!site.island) return 0;
    if (site.kind === 'port') {
      if (site.owner === 'enemy') {
        const front = fronts.find(front => front.port === site);
        return front?.threats.length ? (front.guards.length ? 22 : 27) : 12;
      }
      if (site.owner === 'friendly') return domain === sea ? 15 : 11;
      return domain === sea ? 8 : 3;
    }
    if (site.kind === 'city') return domain === air ? 7 : 4;
    return 1;
  }

  #alreadyOnIsland(passenger, goals) {
    return goals.some(site => site.island && distanceBetween(passenger, site) <= 6
      && this.#routes({...site, type: passenger.type}, [], 8).has(`${passenger.x},${passenger.y}`));
  }

  #landingRisk(type, position, foes) {
    const cover = type.domain === land ? this.coverAt(position.x, position.y) : 0;
    return foes.reduce((risk, unit) => {
      if (!this.#threatens(unit, position, type)) return risk;
      const {expected} = expectedHit(unit.type, type, cover, unit.hp / this.maxHP);
      return risk + expected * (inRange(unit.type, unit, position) ? 1 : .25);
    }, 0);
  }

  #deploymentRoutes(unit, budget, others = this.#occupiedExcept(unit)) {
    const allies = others.filter(other => this.enemyUnits.includes(other));
    const foes = others.filter(other => !allies.includes(other));
    return this.#routes(unit, foes, budget, unit.type.movement, allies);
  }

  #shorePickupRoute(passenger) {
    const ships = this.enemyUnits.filter(unit => deployed(unit) && unit.type.id === 'landingcraft'
      && unit.readyTurn <= this.turn && !unit.attacked && !this.cargoOf(unit).length
      && distanceBetween(passenger, unit) <= passenger.type.movement * 2 + 1
      && this.#transportGoals(unit.type, unit).length);
    if (!ships.length) return null;
    const routes = this.#deploymentRoutes(passenger, passenger.type.movement * 2);
    let best;
    for (const ship of ships) {
      for (const [dx, dy] of directions) {
        const route = routes.get(`${ship.x + dx},${ship.y + dy}`);
        if (route && route.cost < (best?.cost ?? Infinity)) best = route;
      }
    }
    while (best && (best.cost > passenger.type.movement || !routes.has(`${best.x},${best.y}`))) best = best.previous;
    return best?.cost ? best : null;
  }

  #planTransport(carrier) {
    const {type, x, y} = carrier;
    const from = {x, y};
    const others = this.#occupiedExcept(carrier);
    const allies = others.filter(unit => this.enemyUnits.includes(unit));
    const routes = this.#deploymentRoutes(carrier, Infinity, others);
    const fronts = type.domain === land ? [] : this.#islandFronts();
    const goals = this.#transportGoals(type, from, fronts);
    const action = (route, transport, goal) => ({
      enemy: carrier, from, to: {x: route.x, y: route.y}, path: routeSteps(route), friendly: null, transport,
      ...(goal?.island && goal.kind === 'port' && goal.owner !== 'neutral'
        ? {islandOrder: {kind: goal.owner === 'enemy' ? 'defend' : 'retake', port: goal}} : {}),
    });
    const getRoute = (x, y) => routes.get(`${x},${y}`);
    const localStop = route => {
      while (route && (route.cost > type.movement || !getRoute(route.x, route.y))) route = route.previous;
      return route ?? from;
    };
    const cargo = this.cargoOf(carrier);
    if (!cargo.length) {
      let pickup;
      if (goals.length) for (const passenger of allies) {
        if (!canCapture(passenger.type) || !cargoSpace(type, passenger.type) || passenger.attacked
          || this.#alreadyOnIsland(passenger, goals)
          || passenger.readyTurn > this.turn || (type.domain === land
            && distanceBetween(passenger, goals[0]) <= passenger.type.movement + 3)) continue;
        if (this.#boardingRoutes(passenger, this.enemyUnits, [carrier]).has(carrier)) return action(from);
        // For a ship, meet troops on a beach they can also reach; searching only beside their
        // current tile leaves the ship waiting offshore while infantry are still inland.
        const shores = type.domain === sea
          ? this.#deploymentRoutes(passenger, passenger.type.movement * 2).values()
          : [{x: passenger.x, y: passenger.y, cost: 0}];
        for (const shore of shores) {
          for (const [dx, dy] of directions) {
            const route = getRoute(shore.x + dx, shore.y + dy);
            if (!route) continue;
            const towardIsland = type.domain === sea ? distanceBetween(route, goals[0]) * 1.8 : 0;
            const score = route.cost + shore.cost * 1.35 + towardIsland;
            if (score < (pickup?.score ?? Infinity)) pickup = {route, score};
          }
        }
      }
      if (pickup) return action(localStop(pickup.route));
      // Clear the production tile when no passenger is in a position to meet the carrier.
      const bounds = goals.length && type.domain === sea;
      const fallback = this.domainAtSite(this.facilityAt(x, y) ?? {})
        && [...routes.values()].find(route => route.cost > 0 && route.cost <= (bounds ? 2 : 1)
          && !this.facilityAt(route.x, route.y) && (!bounds || directions.some(([dx, dy]) => {
            const x = route.x + dx, y = route.y + dy;
            return x >= 0 && y >= 0 && x < this.width && y < this.height && !this.terrainAt(x, y).water;
          })));
      return action(fallback || from);
    }

    let best;
    const foes = others.filter(unit => !allies.includes(unit));
    const {caution} = difficulties[this.difficulty];
    const riskAtStop = new Map();
    for (const passenger of cargo) {
      for (const goal of goals) {
        const priority = this.#landingPriority(goal, type.domain, fronts);
        const landRoutes = this.#routes({...goal, type: passenger.type}, [], 4);
        for (const landing of landRoutes.values()) {
          if (others.some(unit => distanceBetween(unit, landing) === 0)) continue;
          for (const [dx, dy] of directions) {
            const route = getRoute(landing.x + dx, landing.y + dy);
            if (!route) continue;
            const stop = localStop(route);
            if (!riskAtStop.has(stop)) riskAtStop.set(stop, this.#landingRisk(type, stop, foes));
            const danger = riskAtStop.get(stop) + (stop === route ? this.#landingRisk(passenger.type, landing, foes) * .6 : 0);
            const loadingDock = goal.owner === 'enemy' && goal.kind === 'port' && landing.cost === 0;
            const score = route.cost + landing.cost * 1.5 + danger * caution * 2 + (loadingDock ? 6 : 0)
              - priority;
            if (score < (best?.score ?? Infinity)) best = {route, stop, passenger, landing, score, goal};
          }
        }
      }
    }
    if (best) {
      const {stop, passenger, landing} = best;
      return action(stop, stop === best.route ? {kind: 'unload', passenger, landing} : undefined, best.goal);
    }
    // If objectives have been taken or a route is blocked, get the cargo back onto land.
    for (const passenger of cargo) {
      for (const route of routes.values()) {
        if (route.cost > type.movement) continue;
        const [landing] = this.#landingTiles(carrier, passenger, route, others);
        if (landing) return action(route, {kind: 'unload', passenger, landing});
      }
    }
    return action(from);
  }

  planEnemyAction(enemy) {
    if (this.scenario) {
      if (enemy.type.transport) return this.#planTransport(enemy);
      const living = this.friendlyUnits.filter(deployed);
      const fronts = this.#islandFronts(living);
      const front = this.#islandFrontFor(enemy, fronts);
      const action = this.#planCoastalAction(enemy, living, front);
      if (enemy.type.domain !== land || action.friendly
        || this.canCaptureSite(enemy.type, this.facilityAt(action.to.x, action.to.y), 'enemy')) return action;
      const guardPost = front?.guards.includes(enemy) ? front : null;
      if (guardPost?.threats.length) return action;
      let pickup;
      for (const [unit, route] of this.#boardingRoutes(enemy, this.enemyUnits)) {
        const goals = this.#transportGoals(unit.type, unit, fronts);
        const goal = goals[0];
        if (!goal || this.#alreadyOnIsland(enemy, goals)
          || (guardPost && (!goal.island || distanceBetween(guardPost.port, goal) > unit.type.movement + 2))
          || (!goal.island && distanceBetween(enemy, goal) <= enemy.type.movement + 3)) continue;
        const score = route.cost - (goal.island && unit.type.domain === sea ? 3 : 0);
        if (score < (pickup?.score ?? Infinity)) pickup = {carrier: unit, route, score};
      }
      if (pickup) {
        const {carrier, route: {path}} = pickup;
        return {enemy, from: action.from, to: path.at(-1) ?? action.from, path, friendly: null,
          transport: {kind: 'board', carrier}};
      }
      if (guardPost) return action;
      const shore = canCapture(enemy.type) && this.#shorePickupRoute(enemy);
      return shore ? {...action, to: {x: shore.x, y: shore.y}, path: routeSteps(shore)} : action;
    }
    const from = {x: enemy.x, y: enemy.y};
    const {type} = enemy;
    const living = this.friendlyUnits.filter(deployed);
    const routes = this.#routes(enemy, this.#occupiedExcept(enemy), Infinity, type.movement);
    const targetAt = position => living.find(unit => inRange(type, position, unit));
    const home = this.headquarters.friendly;
    if (canCapture(type)) {
      const route = routes.get(`${home.x},${home.y}`);
      if (route && route.cost <= type.movement) return {enemy, from, to: {...home}, path: routeSteps(route), friendly: null};
      const destination = this.#captureRoute(this.factories, routes, type.movement)
        ?? this.#captureRoute(this.cities, routes, type.movement);
      if (destination) {
        const to = {x: destination.x, y: destination.y};
        return {enemy, from, to, path: routeSteps(destination), friendly: targetAt(to) ?? null};
      }
    }
    let goal = null;
    for (const route of routes.values()) {
      if (route.cost < (goal?.cost ?? Infinity) && targetAt(route)) goal = route;
    }
    if (!goal && this.factoryAt(from.x, from.y)?.owner === 'enemy') {
      // Clear the factory for another unit when the route to combat is blocked.
      let bestDistance = Infinity;
      for (const route of routes.values()) {
        if (!route.cost || route.cost > type.movement) continue;
        const distance = Math.min(...living.map(unit => distanceBetween(route, unit)));
        if (distance < bestDistance) {
          bestDistance = distance;
          goal = route;
        }
      }
    }
    while (goal && goal.cost > type.movement) goal = goal.previous;
    const to = goal ? {x: goal.x, y: goal.y} : from;
    return {enemy, from, to, path: routeSteps(goal), friendly: targetAt(to) ?? null};
  }
}

// Source of the damage swing in real fights (tests swap in fixed dice to pin outcomes).
BattleMap.prototype.random = () => Math.random();

// Damage one full-strength hit would deal (the same formula as a real strike), or null when
// the attacker cannot target that kind of unit at all.
BattleMap.prototype.damageEstimate = function (attackerType, defenderType, {hp = 10, cover = 0} = {}) {
  if (!canTarget(attackerType, defenderType)) return null;
  const shield = defenderType.domain && defenderType.domain !== land ? 0 : cover;
  if (this.scenario) {
    return rollDamage(expectedHit(attackerType, defenderType, shield, hp / this.maxHP).expected, null);
  }
  const strength = (hp >= 8 ? 3 : hp >= 4 ? 2 : 1) + (attackerType.attackBonus ?? 0);
  return rollDamage(Math.max(.5, strength - shield), null);
};

// Where a unit could move and strike on its next action, ignoring whether it has acted.
BattleMap.prototype.unitReach = function (unit) {
  const own = this.enemyUnits.includes(unit) ? this.enemyUnits : this.friendlyUnits;
  const others = [...this.friendlyUnits, ...this.enemyUnits].filter(other => deployed(other) && other !== unit);
  const foes = others.filter(other => !own.includes(other));
  const allies = others.filter(other => own.includes(other));
  const move = new Map();
  const attack = new Set();
  if (!deployed(unit)) return {move, attack};
  const {type} = unit;
  const width = this.width, height = this.height;
  const start = {x: unit.x, y: unit.y, cost: 0};
  const queue = [start];
  const best = new Map([[`${unit.x},${unit.y}`, 0]]);
  const blocked = new Set(foes.map(({x, y}) => `${x},${y}`));
  for (const at of queue) {
    for (const [dx, dy] of directions) {
      const x = at.x + dx, y = at.y + dy, key = `${x},${y}`;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      if (type.domain !== air && blocked.has(key)) continue;
      const step = this.movementCost(type, x, y);
      const cost = at.cost + step;
      if (!Number.isFinite(step) || cost > type.movement || cost >= (best.get(key) ?? Infinity)) continue;
      best.set(key, cost);
      queue.push({x, y, cost});
    }
  }
  const stops = [];
  for (const [key, cost] of best) {
    const [x, y] = key.split(',').map(Number);
    const taken = blocked.has(key) || allies.some(ally => ally.x === x && ally.y === y);
    if (cost > 0 && !taken) move.set(key, cost);
    if (cost === 0 || !taken) stops.push({x, y});
  }
  const origins = type.transport ? [] : type.stationary ? [{x: unit.x, y: unit.y}] : stops;
  for (const from of origins) {
    for (let dy = -type.maxRange; dy <= type.maxRange; dy++) {
      for (let dx = -type.maxRange; dx <= type.maxRange; dx++) {
        const distance = Math.abs(dx) + Math.abs(dy);
        const x = from.x + dx, y = from.y + dy;
        if (distance < type.minRange || distance > type.maxRange || x < 0 || y < 0 || x >= width || y >= height) continue;
        attack.add(`${x},${y}`);
      }
    }
  }
  for (const foe of foes) {
    if (!canTarget(type, foe.type)) attack.delete(`${foe.x},${foe.y}`);
  }
  return {move, attack};
};

function validSavedMap(map) {
  const ids = new Set(Object.keys(terrainTypes));
  const position = (spot, map) => spot && integerBetween(spot.x, 0, map.width - 1) && integerBetween(spot.y, 0, map.height - 1);
  return Boolean(map && integerBetween(map.width, 4, 48) && integerBetween(map.height, 4, 40)
    && Number.isSafeInteger(map.seed) && Array.isArray(map.terrain) && map.terrain.length === map.height
    && map.terrain.every(row => typeof row === 'string' && row.length === map.width && [...row].every(id => ids.has(id)))
    && map.headquarters && position(map.headquarters.friendly, map) && position(map.headquarters.enemy, map)
    && validEntries(map.sites, site => Object.hasOwn(facilityNames, site.kind) && site.kind !== 'headquarters'
      && ['friendly', 'enemy', 'neutral'].includes(site.owner) && position(site, map))
    && mapGenerator.validateGeneratedMap(map));
}

// A scenario object (like coastal-scenario.js) for a generated map.
function generatedScenario(map) {
  const copy = {
    version: map.version, seed: map.seed, width: map.width, height: map.height, terrain: map.terrain.slice(),
    headquarters: {friendly: {...map.headquarters.friendly}, enemy: {...map.headquarters.enemy}},
    sites: map.sites.map(({kind, x, y, owner, island}) => island ? {kind, x, y, owner, island} : {kind, x, y, owner}),
  };
  return {
    id: fieldScenario.id, name: fieldScenario.name, map: copy, terrain: copy.terrain,
    headquarters: copy.headquarters, sites: copy.sites, units: {friendly: [], enemy: []},
  };
}

if (typeof module !== 'undefined') module.exports = BattleMap;
