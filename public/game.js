const scenarioPreference = 'sumaho-wars:scenario';
const coastalSaveKey = 'sumaho-wars:coastal-save';

function openScenario(id) {
  const save = createCrossingSave(() => window.localStorage, id === 'coastal' ? coastalSaveKey : crossingSaveKey);
  const restored = save.load(state => {
    const map = BattleMap.fromCrossingSnapshot(state);
    return map && (map.scenario?.id ?? 'legacy') === id ? map : null;
  });
  return {save, restored};
}

function initialScenario() {
  try {
    const storage = window.localStorage;
    if (storage.getItem(crossingSaveKey) && (storage.getItem(scenarioPreference) === 'legacy'
      || (!storage.getItem(coastalSaveKey) && storage.getItem(scenarioPreference) !== 'coastal'))) return 'legacy';
  } catch {
    // A new match is still playable without storage.
  }
  return 'coastal';
}

let currentScenario = initialScenario();
let {save: crossingSave, restored: game} = openScenario(currentScenario);
if (!game && currentScenario === 'legacy') {
  currentScenario = 'coastal';
  ({save: crossingSave, restored: game} = openScenario(currentScenario));
}
// The CPU strength chosen for the last new match, used again for the next one.
const levelPreference = 'sumaho-wars:difficulty';
function preferredLevel() {
  try {
    const level = window.localStorage.getItem(levelPreference);
    return BattleMap.difficulties.includes(level) ? level : 'normal';
  } catch {
    return 'normal';
  }
}
game ??= BattleMap.newMatch(currentScenario, undefined, {difficulty: preferredLevel()});
const board = document.getElementById('board');
const mapSurround = document.getElementById('map-surround');
const fieldSpeech = createMapDialogue(document.getElementById('map-speech'), mapSurround);
const mapScrollNote = document.getElementById('map-scroll-note');
const roster = document.getElementById('friendly-roster');
const enemyRoster = document.getElementById('enemy-roster');
const cells = [];
const reducedMapMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
// Time per tile while a unit moves (ms). Kept short so moves feel snappy.
const mapUnitMotion = {
  infantry: {row: 0, step: 120},
  scout: {row: 1, step: 85},
  support: {row: 2, step: 115},
  tank: {row: 3, step: 140},
};
const rosterEntries = [];
const enemyRosterEntries = [];
const ordersActions = document.getElementById('orders-actions');
const endTurn = document.getElementById('end');
const endLabel = document.getElementById('end-label');
const turnIndicator = document.getElementById('turn-indicator');
const turnNumber = document.getElementById('turn');
const turnSide = document.getElementById('turn-side');
const turnChange = document.getElementById('turn-change');
const turnChangeNumber = document.getElementById('turn-change-number');
const turnChangeSide = document.getElementById('turn-change-side');
const actionDialog = document.getElementById('action-dialog');
const actionTitle = document.getElementById('action-title');
const actionSummary = document.getElementById('action-summary');
const actionDetail = document.getElementById('action-detail');
const actionUnitInfo = document.getElementById('action-unit-info');
const actionConfirm = document.getElementById('action-confirm');
const transportControls = document.getElementById('transport-controls');
const transportStatus = document.getElementById('transport-status');
const transportBoard = document.getElementById('transport-board');
const transportUnload = document.getElementById('transport-unload');
const transportMove = document.getElementById('transport-move');
const transportPassengers = document.getElementById('transport-passengers');
const transportCancel = document.getElementById('transport-cancel');
const productionControls = document.getElementById('production-controls');
const productionLaunch = document.getElementById('production-launch');
const productionDialog = document.getElementById('production-dialog');
const canOpenProductionDialog = typeof productionDialog.showModal === 'function';
const compactControls = window.matchMedia('(max-width: 720px)');
const productionCatalog = document.querySelector('.production-choices');
const guide = document.getElementById('guide');
const guideSaveError = document.getElementById('guide-save-error');
const productionStatus = document.getElementById('production-status');
const productionReadyCount = document.getElementById('production-ready-count');
const productionLaunchCount = document.getElementById('production-launch-count');
const productionReceipt = document.getElementById('production-receipt');
const factoryLegend = document.getElementById('factory-legend');
const factoryPicker = document.getElementById('factory-picker');
const productionSite = document.getElementById('production-site');
const productionSiteSelect = document.getElementById('production-site-select');
const productionTraits = document.getElementById('production-traits');
const factoryEntries = [];
let selectedFactory;
let productionOrigin;
let pendingAction;
let unloadingOrder = null;
let boardingDismissedFor = null;
let turnChangeTimer;
const cityOverview = document.getElementById('city-overview');
const cityEntries = [];
const currency = new Intl.NumberFormat('ja-JP');
const ownerNames = {friendly: '味方', enemy: '敵', neutral: '中立'};
const unitActions = {
  ready: {label: '移動可能'}, spent: {label: '行動済み', marker: '済'},
  attack: {label: '攻撃可能', marker: '攻可'}, deployed: {label: '次のターンから', marker: '次'},
  unload: {label: '乗員を降ろせる', marker: '降可'}, capture: {label: '占領可能'},
  board: {label: '搭乗可能'}, blocked: {label: '行動先なし'}, waiting: {label: '待機中'},
  carried: {label: '輸送中'},
  acting: {label: '行動中', marker: '動'}, moving: {label: '移動中', marker: '動'},
  staged: {label: '確定待ち', marker: '仮'}, defeated: {label: '撃破'}, ended: {label: '対戦終了'},
};
const main = document.querySelector('main');
const saveStatus = document.getElementById('crossing-save-status');
const replay = document.getElementById('replay');
const fieldTools = document.getElementById('field-tools');
const fieldNextUnit = document.getElementById('field-next-unit');
const fieldNextCount = document.getElementById('field-next-count');
const enemyPreview = document.getElementById('enemy-preview');
const enemyFastButton = document.getElementById('enemy-fast');
const enemyPreviewTitle = document.getElementById('enemy-preview-title');
const enemyPreviewDetail = document.getElementById('enemy-preview-detail');
const enemyPreviewChoices = document.getElementById('enemy-preview-choices');
const fieldStatus = document.getElementById('field-status');
let detailUnit = null;
let shownDetail = null;
const unitDetail = document.getElementById('unit-detail');
const unitDetailBody = unitDetail.querySelector('.unit-detail-body');
const detailSidebar = document.querySelector('.sidebar');
const moveConfirm = document.getElementById('move-confirm');
const moveConfirmBody = document.getElementById('move-confirm-body');
const titleScreen = document.getElementById('title-screen');
const titleResume = document.getElementById('title-resume');
const titleResumeDetail = document.getElementById('title-resume-detail');
const titleNew = document.getElementById('title-new');
const gameMenu = document.getElementById('game-menu');
const suspendError = document.getElementById('suspend-error');
const menuSurrender = document.getElementById('menu-surrender');
const menuConfirm = document.getElementById('menu-confirm');
const menuConfirmTitle = document.getElementById('menu-confirm-title');
const menuConfirmText = document.getElementById('menu-confirm-text');
const menuConfirmRecovery = document.getElementById('menu-confirm-recovery');
const menuConfirmOk = document.getElementById('menu-confirm-ok');
const menuConfirmReview = document.getElementById('menu-confirm-review');
const menuConfirmProduction = document.getElementById('menu-confirm-production');
const menuConfirmProductionCount = document.getElementById('menu-confirm-production-count');
const moveConfirmRoute = document.getElementById('move-confirm-route');
const moveConfirmCost = document.getElementById('move-confirm-cost');
const moveConfirmOverview = document.getElementById('move-confirm-overview');
const moveConfirmHint = document.getElementById('move-confirm-hint');
const moveConfirmRecovery = document.getElementById('move-confirm-recovery');
const moveCommit = document.getElementById('move-commit');
const moveCancel = document.getElementById('move-cancel');
const detailOpeners = [document.getElementById('field-detail'), document.getElementById('panel-detail')];
const domainNames = {land: '地上部隊', air: '航空部隊', sea: '艦船'};
const targetNames = {land: '地上', sea: '艦船', air: '航空'};
const newMatchDialog = document.getElementById('new-match-dialog');
const newMatchError = document.getElementById('new-match-error');
const newMatchChoices = newMatchDialog.querySelectorAll('[data-level]');
let newMatchSave;
const levelNames = {easy: 'やさしい', normal: 'ふつう', hard: 'つよい'};
const fieldUnit = document.getElementById('field-unit');
const mapTileInfo = document.getElementById('map-tile-info');
const tileDetails = document.getElementById('tile-details');
const tileDetailsTitle = document.getElementById('tile-details-title');
const tileDetailsPosition = document.getElementById('tile-details-position');
const tileDetailsStats = document.getElementById('tile-details-stats');
const actionTileInfo = document.getElementById('action-tile-info');
const productionTileInfo = document.getElementById('production-tile-info');
const moveTileInfo = document.getElementById('move-tile-info');
const unitTileInfo = document.getElementById('unit-tile-info');
const fieldFunds = document.getElementById('field-funds');
const fieldRoster = document.getElementById('field-roster-dialog');
const fieldRosterNote = document.getElementById('field-roster-note');
const fieldOverview = document.getElementById('field-overview-dialog');
const overviewGrid = document.getElementById('overview-grid');
const overviewLocation = document.getElementById('overview-location');
const overviewWindow = document.createElement('span');
overviewWindow.className = 'overview-window';
overviewWindow.setAttribute('aria-hidden', 'true');
const fieldButtons = [...fieldTools.querySelectorAll('button[aria-controls]')];
const fieldDialogs = fieldButtons.map(button => document.getElementById(button.getAttribute('aria-controls')));
const fieldSections = [
  ['map-sound-controls', 'menu-settings'],
  ['friendly-roster', 'field-roster-content'],
  ['orders-notes', 'field-intel-content'],
  ['map-intel', 'field-intel-content'],
  ['map-keys', 'field-intel-content'],
  ['unit-panel', 'field-intel-content'],
  ['replay', 'orders-actions'],
].map(([id, targetId]) => {
  const content = document.getElementById(id);
  const placeholder = document.createComment(id);
  content.before(placeholder);
  return {content, placeholder, target: document.getElementById(targetId)};
});
let mobileField = false;
let inspectedCell = null;
let displayedTile = null;
let movingFriendly = null;
let movingEnemy = null;
let markedFriendlyTiles = [];
let strideSprite;
let markedEnemyTiles = [];
let enemyPositionInView = null;
let playerScrollTop = null;
let fastEnemyTurn = false;
let overviewCursor = null;

function clearMapDetails({keepTransport = false} = {}) {
  if (!keepTransport) resetTransportSelection();
  detailUnit = null;
  inspectedCell = null;
}

function sayOnMap(event, {unit, position = unit, side = 'friendly', speaker, ambient = false} = {}) {
  if (document.hidden || portraitMode.blocked || titleScreen.open || game.result) return;
  const name = speaker ?? (unit ? (side === 'enemy' ? '敵' : '味方') + unit.name : '作戦司令部');
  fieldSpeech.show(event, name, side, position && tileAt(position), ambient);
}

function acknowledgeUnit(unit) {
  if (!game.selected || game.activeUnit !== unit || !game.canMove) return;
  const domain = unit.type.domain;
  const foot = ['infantry', 'antitank', 'mortar'].includes(unit.type.id);
  const event = domain === 'air' ? 'selectAir' : domain === 'sea' ? 'selectSea' : foot ? 'selectFoot' : 'selectVehicle';
  sayOnMap(event, {unit});
}

function renderSaveStatus() {
  saveStatus.hidden = false;
  const messages = {
    ready: '自動保存', saved: '自動保存済み', restored: '続きから再開',
    unreadable: '保存データを読み込めません。', unavailable: '進行を保存できません。',
    'changed-elsewhere': '別のタブで進行が更新されました。開き直してください。',
  };
  const text = messages[crossingSave.status];
  if (saveStatus.textContent !== text) saveStatus.textContent = text;
  saveStatus.toggleAttribute('data-error', !['ready', 'saved', 'restored'].includes(crossingSave.status));
}

function saveProgress() {
  const saved = crossingSave.write(game.crossingSnapshot());
  renderSaveStatus();
  return saved;
}

// Places are described by facility or terrain instead of grid coordinates.
function placeName(x, y) {
  const base = game.headquartersAt(x, y);
  if (base) return `${ownerNames[base]}の本拠地`;
  const facility = game.facilityAt(x, y);
  if (facility?.island && facility.kind === 'port') return `${siteLabel(facility)}（${ownerNames[facility.owner]}）`;
  if (facility) return `${ownerNames[facility.owner]}の${facilityNames[facility.kind]}`;
  return game.terrainAt(x, y).name;
}

function detailRows(list, rows) {
  list.replaceChildren(...rows.flatMap(([label, value]) => {
    const term = document.createElement('dt');
    term.textContent = label;
    const detail = document.createElement('dd');
    detail.textContent = value;
    return [term, detail];
  }));
}

function renderTileDetails() {
  let cell = inspectedCell;
  let container = mapTileInfo;
  if (actionDialog.open) container = actionTileInfo;
  else if (productionDialog.open && productionOrigin?.cell) container = productionTileInfo;
  else if (!moveConfirm.hidden && game.stagedMove) {
    container = moveTileInfo;
    const {x, y} = game.stagedMove.unit;
    cell = cellAt(x, y);
  }
  else if (!unitDetail.hidden && cell && detailUnit?.x === cell.x && detailUnit.y === cell.y) container = unitTileInfo;
  mapTileInfo.hidden = !cell || container !== mapTileInfo;
  tileDetails.hidden = !cell;
  if (!cell) {
    displayedTile = null;
    return;
  }
  if (tileDetails.parentElement !== container) container.prepend(tileDetails);

  const {x, y, facility} = cell;
  const terrain = game.terrainAt(x, y);
  const roles = [['歩兵系', 'infantry'], ['車両', 'scout'], ['航空', 'helicopter'], ['艦船', 'patrol']];
  const unitTypes = game.unitTypes;
  const moveCosts = (game.scenario ? roles : roles.slice(0, 1)).map(([label, id]) => {
    const cost = game.movementCost(unitTypes.find(type => type.id === id), x, y);
    return `${game.scenario ? label + ' ' : ''}${Number.isFinite(cost) ? cost : '通行不可'}`;
  });
  const cover = game.coverAt(x, y);
  const rows = [];
  if (facility) rows.push(['地形', terrain.name]);
  rows.push(['地上防御', `+${cover}${cover > terrain.defense ? '（要塞）' : ''}`], ['移動力消費', moveCosts.join(' ／ ')]);
  if (facility) {
    const base = facility.kind === 'headquarters';
    const income = base ? game.baseIncome : game.facilityIncome(facility);
    const domain = game.domainAtSite(facility);
    const recovery = [['地上', 'infantry'], ['航空', 'helicopter'], ['艦船', 'patrol']].flatMap(([label, id]) => {
      const type = unitTypes.find(unit => unit.id === id);
      const hp = type ? game.facilityRecovery(facility, type) : 0;
      return hp ? [`${label} +${hp} HP`] : [];
    });
    const progress = game.captureProgress(facility);
    if (income) rows.push([base ? '基本収入' : 'ターン収入', `${currency.format(income)}（基準額）`]);
    if (domain) {
      const status = {ready: '生産可能', occupied: '部隊あり', used: '生産済み', insufficient: '資金不足', limit: '出撃上限'};
      const state = facility.owner === 'friendly' ? status[game.productionStatus(facility)] : '所有時';
      rows.push(['生産', domainNames[domain] + (state ? `（${state}）` : '')]);
    }
    if (recovery.length) rows.push(['毎ターン回復', `${recovery.join(' ／ ')}（${facility.kind === 'depot' ? '費用半額' : '要資金'}）`]);
    if (progress) rows.push(['占領状況', `${ownerNames[progress.side]}が占領中 · 残り${progress.points}/${game.maxHP}`]);
    if (facility.kind === 'headquarters') rows.push(['占領', '敵の本拠地を占領すると勝利']);
    if (facility.kind === 'platform') rows.push(['占領', '哨戒艇で占領できる']);
    if (!income && !domain && !recovery.length) rows.push(['施設効果', '収入・生産・回復なし']);
  }
  const friendly = game.friendlyAt(x, y);
  const unit = friendly ?? game.enemyAt(x, y);
  if (unit) rows.push(['配置部隊', `${friendly ? '味方' : '敵'}${unit.name} · HP ${unit.hp}/${game.maxHP}`]);
  const title = placeName(x, y);
  if (tileDetailsTitle.textContent !== title) tileDetailsTitle.textContent = title;
  tileDetailsPosition.textContent = `${x + 1}列・${y + 1}行`;
  detailRows(tileDetailsStats, rows);
  if (displayedTile !== cell) tileDetails.scrollTop = 0;
  displayedTile = cell;
}

function capturePointsFor(site, unit) {
  const progress = game.captureProgress(site);
  return progress?.side === 'friendly' && progress.unit === unit.name ? progress.points : game.maxHP;
}

function stagedCaptureWins() {
  const unit = game.stagedMove?.unit;
  if (!unit || game.headquartersAt(unit.x, unit.y) !== 'enemy') return false;
  if (!game.scenario) return capturesSites(unit.type);
  const site = game.facilityAt(unit.x, unit.y);
  return game.canCaptureSite(unit.type, site) && capturePointsFor(site, unit) <= unit.hp;
}

// Describes the next capture step on a site (10 points; each step removes the unit's HP).
function captureForecast(site, unit) {
  const name = site.kind === 'headquarters' ? '敵本拠地' : facilityNames[site.kind];
  if (!game.scenario) return site.kind === 'headquarters' ? '敵本拠地を占領すると勝利' : `${name}を占領`;
  const current = capturePointsFor(site, unit);
  const after = Math.max(0, current - unit.hp);
  if (after > 0) return `${name}の占領 残り${current}→${after}（あと${Math.ceil(after / unit.hp)}回）`;
  return site.kind === 'headquarters' ? '敵本拠地を占領して勝利' : `${name}を占領`;
}

const celebration = document.getElementById('celebration');
let celebrationTimer;
let celebratedResult = null;

// Big on-map effects for completed captures and the final result. They never block input:
// a capture banner fades by itself, and a result can be dismissed with a tap.
function celebrate(kind, title, sub, duration) {
  if (celebrationTimer) portraitMode.cancel(celebrationTimer);
  celebration.hidden = false;
  celebration.dataset.kind = kind;
  celebration.querySelector('.celebration-title').textContent = title;
  celebration.querySelector('.celebration-sub').textContent = sub;
  celebration.classList.remove('is-playing');
  void celebration.offsetWidth;
  celebration.classList.add('is-playing');
  celebrationTimer = portraitMode.schedule(endCelebration, reducedMapMotion.matches ? Math.min(duration, 1400) : duration);
}

function endCelebration() {
  if (celebrationTimer) portraitMode.cancel(celebrationTimer);
  celebrationTimer = undefined;
  celebration.hidden = true;
  celebration.classList.remove('is-playing');
}
celebration.addEventListener('click', endCelebration);

const captureBenefit = {city: '収入が増えます', oilfield: '収入が大きく増えます', platform: '収入が大きく増えます', depot: '全部隊を半額で回復できます',
  fortress: '収入が増え、中の地上部隊が防御3になります', hospital: '地上部隊が毎ターン最大3回復します'};
function celebrateCapture(step, side) {
  if (!step?.site) return;
  flashMapTile(step.site, step.completed ? 'secured' : 'capture', step.completed ? '占領' : `残り${step.points}`, side);
  if (!step.completed) {
    combatAudio.cue('capture-step');
    if (side === 'friendly') sayOnMap('capture', {unit: game.activeUnit, position: step.site});
    return;
  }
  if (step.site.kind === 'headquarters' || game.result) {
    celebrateResult();
    return;
  }
  const name = facilityNames[step.site.kind];
  if (side === 'friendly') sayOnMap('secured', {unit: game.activeUnit, position: step.site});
  combatAudio.cue(`capture-${side}`);
  if (combatAudio.enabled) music.duck(1300);
  celebrate(side === 'friendly' ? 'capture' : 'lost', side === 'friendly' ? `${name}占領！` : `${name}を奪われた`,
    side === 'friendly' ? captureBenefit[step.site.kind] ?? '生産・補給に使えます' : '取り返しましょう', 1700);
}

function celebrateResult() {
  if (!game.result || celebratedResult === game.result) return;
  celebratedResult = game.result;
  const win = game.result === 'victory';
  const reason = game.surrendered ? '降伏した' : game.capturedBy ? (win ? '敵本拠地を占領' : '本拠地を占領された') : (win ? '敵部隊を全滅' : '味方部隊が全滅');
  celebrate(win ? 'victory' : 'defeat', win ? '勝利' : '敗北', reason, 4200);
}

function siteLabel(site) {
  const name = facilityNames[site.kind];
  if (site.island && site.kind === 'port') return `${site.x < game.width / 2 ? '西' : '東'}の離島港`;
  if (site.kind === 'headquarters') return name;
  // Number only the player's own sites of the same kind, so the production picker reads 都市1, 都市2...
  const peers = game.sites.filter(other => other.kind === site.kind && other.owner === site.owner)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  return peers.length > 1 ? `${name}${peers.indexOf(site) + 1}` : name;
}

function friendlyTile() {
  return tileAt(game.activeUnit);
}

function tileAt({x, y}) {
  return cells[y * game.width + x].button;
}

// Realistic unit art from unit-art.js when the browser can draw it, otherwise the pixel sprites.
function unitImage(type, enemy = false, facing) {
  if (window.UnitArt) return window.UnitArt.icon(type.id, enemy ? 'enemy' : 'friendly', facing);
  if (enemy && type.id !== 'support') return `./assets/enemy-${type.id}.png?v=unit-combat`;
  const sprite = !enemy && type.id === 'support' ? 'friendly-support' : type.id;
  return `./assets/${sprite}.png?v=unit-combat`;
}

// Frame-animated map sprites exist only for the pixel art.
function unitMotion(id) {
  return window.UnitArt ? null : mapUnitMotion[id];
}
if (window.UnitArt) document.documentElement.classList.add('unit-art');

function showImage(image, source) {
  if (image.getAttribute('src') !== source) image.src = source;
}

function waitingForEnemy() {
  return Boolean(game.enemyTurn);
}

// A staged move only accepts its own confirm/cancel buttons and attacks from the new tile.
function inputBlocked(allowStaged = false) {
  return (!allowStaged && Boolean(game.stagedMove)) || portraitMode.blocked || combatScreen.active || waitingForEnemy() || Boolean(movingFriendly || game.result);
}

function extendRoster(container, entries, units, interactive) {
  for (const unit of units.slice(entries.length)) {
    const card = document.createElement(interactive ? 'button' : 'div');
    const name = document.createElement('strong');
    name.textContent = (interactive ? '' : '敵') + unit.name;
    const hp = document.createElement('span');
    const state = document.createElement('span');
    card.append(name, hp, state);
    if (interactive) {
      card.type = 'button';
      card.addEventListener('click', () => selectFriendlyUnit(unit, {focusBoard: true}));
    }
    entries.push({unit, card, hp, state});
    container.append(card);
  }
}

function selectFriendlyUnit(unit, {focusBoard = false} = {}) {
  if (inputBlocked() || !unit.hp || unit.carrier) return;
  unloadingOrder = null;
  boardingDismissedFor = null;
  inspectedCell = null;
  detailUnit = unit;
  combatAudio.cue('select');
  if (game.activeUnit !== unit || !game.selected) game.choose(unit.x, unit.y);
  saveProgress();
  const tile = friendlyTile();
  setBoardTabStop(tile);
  if (fieldRoster.open) fieldRoster.close();
  if (focusBoard) tile.focus({preventScroll: true});
  render();
  revealTile(tile, mobileField);
  acknowledgeUnit(unit);
}

function actionableUnits() {
  return game.friendlyUnits.filter(unit => game.availableOrder(unit));
}

function nextFriendlyUnit(ready = actionableUnits()) {
  const units = game.friendlyUnits;
  const current = units.indexOf(game.activeUnit);
  const other = units.slice(current + 1).concat(units.slice(0, current)).find(unit => ready.includes(unit));
  return other ?? (ready.includes(game.activeUnit) ? game.activeUnit : null);
}

function friendlyAction(unit, order = game.availableOrder(unit)) {
  if (!unit.hp) return 'defeated';
  if (unit.carrier) return 'carried';
  if (movingFriendly?.unit === unit) return 'moving';
  if (game.result) return 'ended';
  if (game.stagedMove?.unit === unit) return 'staged';
  if (unit.readyTurn > game.turn) return 'deployed';
  if (unit.attacked) return 'spent';
  if (game.enemyTurn || game.stagedMove || movingFriendly) return 'waiting';
  if (order) return order === 'move' ? 'ready' : order;
  return unit.moved ? 'spent' : 'blocked';
}

function renderTurn(waiting) {
  const round = String(game.turn).padStart(2, '0');
  const side = game.result && !movingFriendly ? 'ended' : waiting ? 'enemy' : 'friendly';
  const label = {friendly: '味方の手番', enemy: '敵の手番', ended: '対戦終了'}[side];
  turnIndicator.dataset.side = side;
  if (turnNumber.textContent !== round) turnNumber.textContent = round;
  if (turnSide.textContent !== label) turnSide.textContent = label;
  endLabel.textContent = waiting ? '敵が行動中' : 'ターン終了';
}

function announceTurn(side, onComplete) {
  portraitMode.cancel(turnChangeTimer);
  turnChange.dataset.side = side;
  turnChangeNumber.textContent = `ターン ${String(game.turn).padStart(2, '0')}`;
  turnChangeSide.textContent = turnSide.textContent;
  turnChange.hidden = false;
  if (side === 'enemy') sayOnMap('enemyTurn');
  combatAudio.playTurn(side);
  turnChangeTimer = portraitMode.schedule(() => {
    turnChange.hidden = true;
    turnChangeTimer = undefined;
    onComplete?.();
  }, 700);
}

const productionStateLabels = {ready: '生産可能', used: '生産済み', occupied: '部隊あり',
  insufficient: '資金不足', limit: '出撃上限', waiting: '敵の手番', unavailable: '利用不可'};

function renderProductionReceipt(owned) {
  let text = '';
  if (!game.result && !game.enemyTurn && !game.stagedMove && !movingFriendly) {
    const purchases = new Map(owned.filter(site => site.production?.turn === game.turn)
      .map(site => [site.production.unit, site]));
    const unit = game.friendlyUnits.findLast(unit => purchases.has(unit.name));
    const site = purchases.get(unit?.name);
    if (site) text = `${siteLabel(site)}で${unit.name}を生産（−${currency.format(site.production.cost)}）。次のターンから行動できます。`;
  }
  if (productionReceipt.textContent !== text) productionReceipt.textContent = text;
  setHidden(productionReceipt, !text);
}

function renderProduction() {
  const owned = game.productionSites.filter(factory => factory.owner === 'friendly');
  const statusBySite = new Map(owned.map(site => [site, game.productionStatus(site)]));
  const ready = owned.filter(site => statusBySite.get(site) === 'ready');
  const unavailable = owned.filter(site => statusBySite.get(site) !== 'ready');
  if (!statusBySite.has(selectedFactory)) selectedFactory = ready[0] ?? owned[0];
  const showCount = !game.result && !game.enemyTurn && !game.stagedMove && !movingFriendly;
  const readyLabel = `生産可能 ${ready.length}施設`;
  for (const count of [productionReadyCount, productionLaunchCount]) {
    if (count.textContent !== readyLabel) count.textContent = readyLabel;
    setHidden(count, !showCount);
  }
  productionLaunch.setAttribute('aria-label', showCount ? `ユニット生産。生産可能な施設は${ready.length}か所` : 'ユニット生産');
  const mapFactory = productionOrigin?.cell;
  const chooseSite = owned.length > 1 && !mapFactory;
  const inDialog = productionControls.parentElement === productionDialog;
  factoryPicker.hidden = !chooseSite || inDialog;
  productionSite.hidden = !chooseSite || !inDialog;
  if (!productionSite.hidden) {
    const groups = [[productionStateLabels.ready, ready], ['現在は生産できない施設', unavailable]];
    productionSiteSelect.replaceChildren(...groups.filter(([, sites]) => sites.length).map(([label, sites]) => {
      const group = document.createElement('optgroup');
      group.label = label;
      group.append(...sites.map(site => {
        const state = statusBySite.get(site);
        const name = siteLabel(site) + (state === 'ready' ? '' : `（${productionStateLabels[state]}）`);
        return new Option(name, `${site.x},${site.y}`, false, site === selectedFactory);
      }));
      return group;
    }));
  }
  for (const {factory, icon, owner, button} of factoryEntries) {
    icon.dataset.factory = factory.kind === 'factory' ? factory.owner : '';
    icon.dataset.facilityOwner = factory.owner;
    owner.textContent = `${ownerNames[factory.owner]}${facilityNames[factory.kind]}`;
    button.hidden = factory.owner !== 'friendly';
    if (!button.hidden) {
      const state = statusBySite.get(factory);
      const name = siteLabel(factory);
      button.textContent = name;
      button.dataset.state = state;
      if (state === 'ready') button.removeAttribute('aria-label');
      else button.setAttribute('aria-label', `${name}（${productionStateLabels[state]}）`);
    }
    button.setAttribute('aria-pressed', String(factory === selectedFactory));
  }
  if (!factoryPicker.hidden) {
    const buttons = new Map(factoryEntries.map(({factory, button}) => [factory, button]));
    const ordered = [...ready, ...unavailable].map(site => buttons.get(site));
    const visible = [...factoryPicker.children].filter(button => !button.hidden);
    if (ordered.some((button, index) => button !== visible[index])) factoryPicker.append(...ordered);
  }
  document.getElementById('production-title-kind').textContent = selectedFactory ? siteLabel(selectedFactory) : 'ユニット生産';
  const status = statusBySite.get(selectedFactory) ?? 'unavailable';
  const purchase = selectedFactory?.production;
  const labels = {
    ready: '1ターンに1部隊を生産できます。',
    occupied: '部隊がいます。マスが空くと生産できます。',
    used: purchase ? `${purchase.unit}を生産しました（−${currency.format(purchase.cost)}）。次のターンから操作できます。` : '',
    waiting: '敵のターンです。',
    unavailable: game.result ? '対戦終了' : '生産できる味方施設がありません。',
    insufficient: '生産に必要な資金が足りません。',
    limit: `出撃できる上限（${fleetLimit}部隊）に達しました。`,
  };
  const note = game.stagedMove ? '生産するには、先に移動を確定またはキャンセルしてください。' : labels[status];
  if (productionStatus.textContent !== note) productionStatus.textContent = note;
  document.getElementById('production-funds').textContent = currency.format(game.funds.friendly);
  const choices = game.productionChoices(selectedFactory);
  const available = new Set(choices.map(type => type.id));
  const buyingLocked = inputBlocked();
  productionTraits.hidden = !choices.some(type => type.trait);
  for (const button of productionCatalog.children) {
    button.hidden = !available.has(button.dataset.produce);
    if (button.hidden) continue;
    const shortfall = game.productionCost(button.dataset.produce) - game.funds.friendly;
    const canBuy = status === 'ready' && shortfall <= 0 && !buyingLocked;
    const shortage = button.querySelector('.production-shortage');
    const showShortage = shortfall > 0 && (status === 'ready' || status === 'insufficient');
    setHidden(shortage, !showShortage);
    if (showShortage) {
      const text = `あと${currency.format(shortfall)}`;
      if (shortage.textContent !== text) shortage.textContent = text;
    }
    button.setAttribute('aria-disabled', String(!canBuy));
  }
  renderProductionReceipt(owned);
}

productionSiteSelect.addEventListener('change', () => {
  if (portraitMode.blocked) return;
  const [x, y] = productionSiteSelect.value.split(',').map(Number);
  selectedFactory = game.productionSiteAt(x, y);
  renderProduction();
});

function showProductionTraits(show) {
  productionTraits.setAttribute('aria-pressed', String(show));
  productionControls.classList.toggle('show-production-traits', show);
  if (!show) productionControls.scrollTop = 0;
}
productionTraits.addEventListener('click', () => showProductionTraits(productionTraits.getAttribute('aria-pressed') !== 'true'));

function produceUnit(type, site) {
  const unit = inputBlocked() ? null : game.produce(type.id, site);
  if (!unit) {
    combatAudio.cue('error');
    render();
    return;
  }
  combatAudio.cue('produce');
  // From the picker, move on to the next site that can still produce this turn.
  if (!productionOrigin?.cell) {
    const owned = game.productionSites.filter(other => other.owner === 'friendly');
    const start = owned.indexOf(site);
    const next = [...owned.slice(start + 1), ...owned.slice(0, start)].find(other => game.productionStatus(other) === 'ready');
    if (next) selectedFactory = next;
  }
  saveProgress();
  if (productionDialog.open) {
    productionOrigin = undefined;
    productionDialog.close();
    positionProductionControls();
  }
  clearMapDetails();
  render();
  const tile = tileAt(unit);
  setBoardTabStop(tile);
  tile.focus({preventScroll: true});
  revealTile(tile);
  if (!mobileField) tile.scrollIntoView({block: 'nearest', inline: 'nearest'});
  flashMapTile(unit, 'deploy', '生産');
  sayOnMap('deploy', {unit});
}

function buildFactories() {
  selectedFactory = undefined;
  factoryEntries.length = 0;
  factoryLegend.replaceChildren();
  factoryPicker.replaceChildren();
  productionCatalog.replaceChildren();
  for (const type of game.unitTypes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.produce = type.id;
    button.setAttribute('aria-haspopup', 'dialog');
    const detail = document.createElement('small');
    const price = document.createElement('span');
    price.className = 'production-price';
    price.textContent = currency.format(type.cost);
    detail.append(price, `移動${type.movement} ${type.transport ? '非武装' : `射程${rangeLabel(type)}`}`);
    const trait = document.createElement('span');
    trait.className = 'production-trait';
    trait.textContent = type.trait ?? '';
    const heading = document.createElement('span');
    heading.className = 'production-unit';
    const thumbnail = new Image();
    thumbnail.alt = '';
    thumbnail.decoding = 'async';
    thumbnail.loading = 'lazy';
    if (window.UnitArt) thumbnail.src = unitImage(type);
    else thumbnail.hidden = true;
    heading.append(thumbnail, type.name);
    const shortage = document.createElement('span');
    shortage.className = 'production-shortage';
    shortage.hidden = true;
    button.append(heading, detail, shortage, trait);
    button.addEventListener('click', event => {
      if (inputBlocked() || repeatedTap(event, productionOrigin?.event)) return;
      if (button.getAttribute('aria-disabled') === 'true') {
        combatAudio.cue('error');
        return;
      }
      const site = selectedFactory;
      const cost = game.productionCost(type.id);
      const fundsAfter = game.funds.friendly - cost;
      const note = `${siteLabel(site)}で${type.name}を生産します。費用 ${currency.format(cost)} ／ 生産後の資金 ${currency.format(fundsAfter)}`;
      combatAudio.cue('open');
      confirmMenu(button, 'ユニットを生産しますか？', note, '生産する', () => produceUnit(type, site), false);
    });
    productionCatalog.append(button);
  }
  for (const factory of game.productionSites) {
    const legend = document.createElement('span');
    const icon = document.createElement('i');
    icon.className = 'factory-key';
    icon.dataset.facilityKind = factory.kind;
    icon.setAttribute('aria-hidden', 'true');
    const owner = document.createElement('span');
    legend.append(icon, owner);
    if (factory.kind !== 'headquarters' && factory.kind !== 'city') factoryLegend.append(legend);
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => {
      if (portraitMode.blocked) return;
      selectedFactory = factory;
      renderProduction();
    });
    factoryPicker.append(button);
    factoryEntries.push({factory, icon, owner, button});
  }
}

function renderEconomy() {
  for (const side of Object.keys(game.funds)) {
    document.getElementById(`${side}-funds`).textContent = currency.format(game.funds[side]);
    const income = document.getElementById(`${side}-income`);
    setHidden(income.parentElement, Boolean(game.result));
    income.textContent = currency.format(game.incomeFor(side));
  }
  for (const {city, label} of cityEntries) {
    const owner = ownerNames[city.owner];
    label.dataset.city = city.owner;
    label.textContent = owner;
  }
  const healing = document.getElementById('facility-healing');
  const restored = game.facilityHealing.map(({side, unit, amount, facility, cost}) => {
    const site = facilityNames[facility];
    return `${ownerNames[side]}${unit}（${site}） +${amount} HP${cost ? `（${currency.format(cost)}）` : ''}`;
  });
  const report = !game.enemyTurn && !game.result && restored.length ? `回復　${restored.join('、')}` : '';
  if (healing.textContent !== report) healing.textContent = report;
}

function rangeLabel({minRange, maxRange}) {
  return minRange === maxRange ? maxRange : `${minRange}〜${maxRange}`;
}

function transportLimits(type) {
  const {capacity, vehicles} = type.transport;
  return vehicles ? `歩兵系${capacity}部隊または地上車両1部隊` : `歩兵系${capacity}部隊`;
}

function transportCount(unit) {
  return `搭載 ${game.cargoOf(unit).length}部隊`;
}

function transportManifest(unit, cargo = game.cargoOf(unit)) {
  const {capacity} = unit.type.transport;
  const used = cargo.reduce((total, passenger) => total + (passenger.type.foot ? 1 : 2), 0);
  return `積載 ${used}/${capacity}`;
}

function resetTransportSelection() {
  unloadingOrder = null;
  boardingDismissedFor = game.activeUnit;
}

function availableCarriers() {
  if (unloadingOrder || inputBlocked() || !game.selected) return [];
  return game.boardingOptions(game.activeUnit);
}

function renderTransport(carriers) {
  const unit = game.activeUnit;
  const isCarrier = Boolean(unit.hp && unit.type.transport);
  const choosingCarrier = carriers.length > 0 && boardingDismissedFor !== unit;
  const order = unloadingOrder;
  const cargo = isCarrier ? game.cargoOf(unit) : [];
  const show = !inputBlocked() && (isCarrier || carriers.length > 0);
  setHidden(transportControls, !show);
  if (!show) return;
  const canUnload = game.canUnload(unit);
  const carrierStatus = !cargo.length || canUnload ? '非武装'
    : unit.attacked ? 'このターンは行動済み'
    : unit.readyTurn > game.turn ? '次のターンから行動可能' : '着地点がありません';
  setHidden(transportBoard, !carriers.length || choosingCarrier);
  setHidden(transportMove, !cargo.length || !game.canMove || (game.selected && !order));
  setHidden(transportUnload, !cargo.length || Boolean(order));
  transportUnload.disabled = !canUnload;
  setHidden(transportPassengers, !order?.choosePassenger);
  setHidden(transportCancel, !order && !choosingCarrier);
  const label = order ? (order.passenger
    ? `${order.passenger.name}を降ろす「降」のマスを選択`
    : '降ろす部隊を選択') : isCarrier
    ? `${unit.name} · ${transportManifest(unit, cargo)} · ${carrierStatus}`
    : choosingCarrier ? '「乗」の印がある輸送部隊を選択' : unit.name;
  if (transportStatus.textContent !== label) transportStatus.textContent = label;
  if (order?.choosePassenger) {
    for (const [index, button] of [...transportPassengers.children].entries()) {
      button.setAttribute('aria-pressed', String(cargo[index] === order.passenger));
    }
  }
}

function cancelTransportSelection() {
  clearMapDetails();
  restoreBoardFocus();
}

function selectTransportMovement() {
  if (inputBlocked() || !game.canMove || !game.cargoOf(game.activeUnit).length) return false;
  clearMapDetails();
  if (!game.selected) {
    game.choose(game.x, game.y);
    saveProgress();
  }
  restoreBoardFocus();
  return true;
}

function focusTransportTarget(point) {
  const button = tileAt(point);
  setBoardTabStop(button);
  button.focus({preventScroll: true});
  revealTile(button);
}

transportCancel.addEventListener('click', cancelTransportSelection);
transportMove.addEventListener('click', selectTransportMovement);
transportBoard.addEventListener('click', () => {
  const carriers = availableCarriers();
  if (!carriers.length) return;
  boardingDismissedFor = null;
  render();
  focusTransportTarget(carriers[0]);
});
transportUnload.addEventListener('click', () => {
  if (inputBlocked()) return;
  const carrier = game.activeUnit;
  const landings = game.cargoOf(carrier).map(passenger => ({
    passenger,
    target: game.unloadingTargets(carrier, passenger)[0],
  }));
  const eligible = landings.filter(({target}) => target);
  if (!eligible.length) return;
  const choosePassenger = eligible.length > 1;
  unloadingOrder = {carrier, passenger: null, choosePassenger};
  inspectedCell = null;
  detailUnit = null;
  if (!choosePassenger) {
    const [{passenger, target}] = eligible;
    unloadingOrder.passenger = passenger;
    transportPassengers.replaceChildren();
    render();
    focusTransportTarget(target);
    return;
  }
  const passengers = landings.map(({passenger, target}) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = passenger.name;
    button.disabled = !target;
    button.addEventListener('click', () => {
      if (inputBlocked() || unloadingOrder?.carrier !== carrier) return;
      const [target] = game.unloadingTargets(carrier, passenger);
      if (!target) return;
      unloadingOrder.passenger = passenger;
      render();
      focusTransportTarget(target);
    });
    return button;
  });
  transportPassengers.replaceChildren(...passengers);
  render();
  passengers.find(button => !button.disabled).focus({preventScroll: true});
});

function boardUnits(units, moving) {
  const positions = new Map();
  for (const unit of units) {
    if (unit.hp && !unit.carrier && unit !== moving?.unit) positions.set(unit.y * game.width + unit.x, unit);
  }
  if (moving) positions.set(moving.position.y * game.width + moving.position.x, moving.unit);
  return positions;
}

function render() {
  const waiting = waitingForEnemy();
  const result = movingFriendly ? null : game.result;
  const ordersLocked = waiting || Boolean(movingFriendly);
  const winningMove = stagedCaptureWins();
  const canAttack = !winningMove && game.canAttack;
  const available = new Map(game.friendlyUnits.map(unit => [unit, ordersLocked ? null : game.availableOrder(unit)]));
  const ready = game.friendlyUnits.filter(unit => available.get(unit));
  const canUnloadHere = game.moved && game.canUnload(game.activeUnit);
  const spent = !game.canMove && !canAttack && !canUnloadHere;
  const lost = game.result === 'defeat';
  const shownUnit = movingFriendly?.unit ?? game.activeUnit;
  const friendlyName = '味方' + shownUnit.name;
  if (unloadingOrder && (inputBlocked() || unloadingOrder.carrier !== game.activeUnit)) unloadingOrder = null;
  const carriers = availableCarriers();
  const boardingTargets = new Set(boardingDismissedFor !== game.activeUnit ? carriers : []);
  const unloadingTargets = unloadingOrder?.passenger
    ? new Set(game.unloadingTargets(unloadingOrder.carrier, unloadingOrder.passenger).map(({x, y}) => `${x},${y}`)) : null;
  const movementTargets = waiting || unloadingOrder ? new Map() : game.movementTargets();
  const enemyBase = game.headquarters.enemy;
  const captureReady = capturesSites(game.playerUnit) && movementTargets.has(`${enemyBase.x},${enemyBase.y}`);
  const actingEnemy = game.enemyTurn?.action?.enemy;
  const actedEnemies = new Set(waiting ? game.enemyActions.map(action => action.enemy) : []);
  const enemyAction = unit => {
    if (!unit.hp) return 'defeated';
    if (unit.carrier) return 'carried';
    if (waiting && unit.readyTurn > game.turn) return 'deployed';
    if (unit === actingEnemy) return 'acting';
    return actedEnemies.has(unit.name) ? 'spent' : '';
  };
  if (detailUnit && (!detailUnit.hp || detailUnit.carrier || waiting || game.result
    || ![...game.friendlyUnits, ...game.enemyUnits].includes(detailUnit))) detailUnit = null;
  const detailReach = detailUnit && !movingFriendly && !game.stagedMove ? game.unitReach(detailUnit) : null;
  const facilityCapture = game.friendlyCapture;
  const announcedCapture = facilityCapture?.turn === game.turn && facilityCapture.unit === game.activeUnit.name && !game.attacked;
  extendRoster(roster, rosterEntries, game.friendlyUnits, true);
  extendRoster(enemyRoster, enemyRosterEntries, game.enemyUnits, false);
  renderProduction();
  renderEconomy();
  renderTransport(carriers);
  const rosterNote = !game.friendlyUnits.length ? '味方部隊はまだいません。「ユニット生産」から部隊を出せます。'
    : game.stagedMove ? '移動を確定またはキャンセルすると、別の部隊を選べます。' : '';
  if (fieldRosterNote.textContent !== rosterNote) fieldRosterNote.textContent = rosterNote;
  setHidden(fieldRosterNote, !rosterNote);
  for (const {unit, card, hp, state} of rosterEntries) {
    const action = friendlyAction(unit, available.get(unit));
    const label = unitActions[action].label;
    hp.textContent = `HP ${unit.hp}/${game.maxHP}`;
    const {x, y} = movingFriendly?.unit === unit ? movingFriendly.position : unit;
    const spot = mobileField && unit.hp && !unit.carrier ? placeName(x, y) : '';
    const load = unit.carrier?.name ?? (unit.hp && unit.type.transport ? transportCount(unit) : '');
    state.textContent = [spot, label, load].filter(Boolean).join(' · ');
    card.dataset.action = action;
    card.disabled = !unit.hp || Boolean(unit.carrier || game.result || game.stagedMove);
    card.classList.toggle('defeated', !unit.hp);
    card.setAttribute('aria-disabled', String(ordersLocked || card.disabled));
    card.setAttribute('aria-pressed', String(unit === game.activeUnit));
  }
  for (const {unit, card, hp, state} of enemyRosterEntries) {
    const action = enemyAction(unit);
    hp.textContent = `HP ${unit.hp}/${game.maxHP}`;
    const {x, y} = movingEnemy?.unit === unit ? movingEnemy.position : unit;
    const spot = unit.hp && !unit.carrier ? placeName(x, y) : '';
    const load = unit.carrier?.name ?? (unit.hp && unit.type.transport ? transportCount(unit) : '');
    state.textContent = [spot, unitActions[action]?.label, load].filter(Boolean).join(' · ');
    card.dataset.action = action;
    card.classList.toggle('enemy-acting', unit === actingEnemy);
    card.classList.toggle('defeated', !unit.hp);
  }
  const friendlyAt = boardUnits(game.friendlyUnits, movingFriendly);
  const enemyAt = boardUnits(game.enemyUnits, movingEnemy);
  for (const cell of cells) {
    const {index, x, y, button, image, idleSprite, hpBadge, actionBadge, productionBadge, transportBadge, cargoBadge,
      base, factory, city, facility, terrain, cover} = cell;
    const captured = Boolean(base && game.capturedBy && base !== game.capturedBy);
    if (city && button.dataset.city !== city.owner) button.dataset.city = city.owner;
    if (facility?.kind === 'factory' && button.dataset.factory !== facility.owner) button.dataset.factory = facility.owner;
    if (facility && button.dataset.facilityOwner !== facility.owner) button.dataset.facilityOwner = facility.owner;
    const friendly = friendlyAt.get(index);
    const occupied = Boolean(friendly);
    const active = friendly === game.activeUnit;
    const enemy = enemyAt.get(index);
    const action = friendly ? friendlyAction(friendly, available.get(friendly)) : enemy ? enemyAction(enemy) : '';
    const actionInfo = unitActions[action];
    const target = !ordersLocked && !winningMove && !unloadingOrder && enemy && game.canUnitAttack(game.activeUnit, enemy);
    const key = `${x},${y}`;
    const reachable = movementTargets.has(key);
    const nextMove = Boolean(detailReach?.move.has(key));
    const captureHere = active && game.selected && !ordersLocked && !unloadingOrder && game.canCaptureHere;
    const captureTarget = captureHere || (reachable && (game.canCaptureSite(game.playerUnit, facility)
      || (!game.scenario && base === 'enemy' && capturesSites(game.playerUnit))));
    const progress = game.scenario && facility ? game.captureProgress(facility) : null;
    button.classList.toggle('capturing', Boolean(progress));
    if (progress) {
      if (button.dataset.captureSide !== progress.side) button.dataset.captureSide = progress.side;
      const fraction = String((game.maxHP - progress.points) / game.maxHP);
      if (button.style.getPropertyValue('--capture-done') !== fraction) button.style.setProperty('--capture-done', fraction);
    } else if (button.hasAttribute('data-capture-side')) {
      delete button.dataset.captureSide;
      button.style.removeProperty('--capture-done');
    }
    const productionReady = !ordersLocked && !game.stagedMove && !unloadingOrder && !reachable
      && factory && canOpenProductionDialog && game.productionStatus(factory) === 'ready';
    setHidden(productionBadge, !productionReady);
    button.classList.toggle('action-pending', pendingAction?.cell === cell);
    const transportOrder = unloadingTargets?.has(key) ? '降' : boardingTargets.has(friendly) ? '乗' : '';
    setHidden(transportBadge, !transportOrder);
    if (transportOrder) {
      if (transportBadge.textContent !== transportOrder) transportBadge.textContent = transportOrder;
      if (button.dataset.transportOrder !== transportOrder) button.dataset.transportOrder = transportOrder;
    } else if (button.hasAttribute('data-transport-order')) delete button.dataset.transportOrder;
    if (productionReady || target || captureHere || transportOrder) button.setAttribute('aria-haspopup', 'dialog');
    else button.removeAttribute('aria-haspopup');
    button.classList.toggle('occupied', occupied);
    button.classList.toggle('enemy', Boolean(enemy));
    button.classList.toggle('enemy-acting', Boolean(enemy && enemy === actingEnemy));
    button.classList.toggle('target', Boolean(target));
    button.classList.toggle('active-unit', active);
    button.classList.toggle('selected', !waiting && active && game.selected);
    button.classList.toggle('reachable', reachable);
    button.classList.toggle('capture-target', captureTarget);
    button.classList.toggle('captured-base', captured);
    button.classList.toggle('spent', action === 'spent' || action === 'deployed');
    const unit = enemy ?? friendly;
    const cargo = unit?.type.transport ? game.cargoOf(unit).length : 0;
    setHidden(cargoBadge, !cargo);
    if (cargo && cargoBadge.textContent !== `搭${cargo}`) cargoBadge.textContent = `搭${cargo}`;
    const info = [`${x + 1}列・${y + 1}行`, occupied ? '味方' + friendly.name : enemy ? '敵' + enemy.name : '',
      base ? `${base === 'friendly' ? '味方' : '敵'}の本拠地` : '', captured ? '占領済み' : '',
      facility && !base ? `${ownerNames[facility.owner]}の${facilityNames[facility.kind]}` : '',
      terrain.name, cover ? `防御${cover}` : '',
      reachable ? `消費移動力${movementTargets.get(key).cost}` : '',
      progress ? `${progress.side === 'friendly' ? '味方' : '敵'}が占領中 残り${progress.points}/${game.maxHP}` : '',
      productionReady ? '生産可能' : '', target ? '攻撃可能' : '', captureTarget ? '占領可能' : reachable ? '移動可能' : '',
      nextMove ? `表示中の${detailUnit.name}が次回移動できるマス` : '',
      transportOrder === '乗' ? '搭乗できる輸送部隊' : transportOrder === '降' ? '降車可能' : '',
      unit?.type.transport ? `搭載 ${cargo}部隊` : '',
      unit ? `HP ${unit.hp}` : '', actionInfo?.label,
      !waiting && active && game.selected ? '選択中' : ''].filter(Boolean);
    const label = info.join('、');
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    button.classList.toggle('inspected', cell === inspectedCell && !waiting);
    const showingUnit = Boolean(detailReach && detailUnit.x === x && detailUnit.y === y);
    if (showingUnit || (cell === inspectedCell && !waiting)) {
      button.setAttribute('aria-details', showingUnit ? 'unit-detail' : 'tile-details');
    } else if (button.hasAttribute('aria-details')) button.removeAttribute('aria-details');
    button.classList.toggle('detail-move', nextMove);
    button.classList.toggle('detail-attack', Boolean(detailReach?.attack.has(key)));
    const motion = unit && unitMotion(unit.type.id);
    setHidden(image, !unit);
    setHidden(idleSprite, !motion);
    button.toggleAttribute('data-static-unit', Boolean(unit && !motion));
    if (unit) {
      showImage(image, unitImage(unit.type, Boolean(enemy)));
      const domain = unit.type.domain ?? 'land';
      if (button.dataset.unitDomain !== domain) button.dataset.unitDomain = domain;
      const {id} = unit.type;
      if (motion && idleSprite.dataset.unit !== id) {
        idleSprite.dataset.unit = id;
        idleSprite.style.setProperty('--atlas-row', motion.row);
      }
    }
    setHidden(hpBadge, !unit || (!mobileField && unit.hp === game.maxHP));
    if (!hpBadge.hidden && hpBadge.textContent !== String(unit.hp)) {
      const ratio = unit.hp / game.maxHP;
      hpBadge.textContent = unit.hp;
      hpBadge.style.setProperty('--health', `${ratio * 100}%`);
      hpBadge.dataset.health = ratio <= .3 ? 'critical' : ratio <= .6 ? 'damaged' : 'ready';
    }
    setHidden(actionBadge, !actionInfo?.marker);
    if (!actionBadge.hidden) {
      actionBadge.dataset.action = action;
      actionBadge.textContent = actionInfo.marker;
    }
  }
  // Before the first unit is produced there is no unit to describe.
  const noUnit = Boolean(game.activeUnit.standby);
  const shownType = shownUnit.type;
  const {movement, attackBonus, trait, firepower} = shownType;
  document.getElementById('unit-name').textContent = noUnit ? '部隊なし' : shownUnit.name;
  document.getElementById('unit-movement').textContent = noUnit ? '—' : movement;
  const transport = shownType.transport;
  document.getElementById('unit-range').textContent = noUnit ? '—' : transport ? '非武装' : rangeLabel(shownType);
  setHidden(document.getElementById('unit-range-suffix'), noUnit || Boolean(transport));
  const traitLabel = document.getElementById('unit-trait');
  setHidden(traitLabel, noUnit || (!trait && !attackBonus));
  traitLabel.textContent = transport ? trait : trait ? `攻撃力 ${firepower} · ${trait}` : attackBonus ? `攻撃力 ＋${attackBonus}` : '';
  const portrait = document.getElementById('unit-portrait');
  setHidden(portrait, noUnit);
  portrait.parentElement.dataset.domain = noUnit ? 'empty' : shownType.domain ?? 'land';
  if (!noUnit) showImage(portrait, unitImage(shownType));
  const shownPosition = movingFriendly?.position ?? game.activeUnit;
  const position = placeName(shownPosition.x, shownPosition.y);
  document.getElementById('position').textContent = shownUnit.hp ? position : '—';
  document.getElementById('unit-terrain').textContent = shownUnit.hp ? game.terrainAt(shownPosition.x, shownPosition.y).name : '—';
  renderTurn(waiting);
  const state = document.getElementById('state');
  const message = document.getElementById('message');
  state.classList.toggle('spent', spent);
  state.classList.toggle('attack-ready', !ordersLocked && canAttack);
  endTurn.setAttribute('aria-disabled', String(ordersLocked));
  productionLaunch.setAttribute('aria-disabled', String(ordersLocked));
  document.getElementById('help').setAttribute('aria-disabled', String(ordersLocked));
  setHidden(ordersActions, Boolean(result) && !mobileField);
  document.documentElement.classList.toggle('orders-visible', !ordersActions.hidden);
  // The gentle idle motion rests while units move or the enemy acts, so it costs nothing then.
  document.documentElement.classList.toggle('map-busy', ordersLocked);
  setHidden(endTurn, Boolean(result));
  setHidden(productionLaunch, !canOpenProductionDialog || Boolean(result));
  setHidden(replay, !result);
  renderBattleStatus();
  renderUnitDetail(detailReach);
  renderMoveConfirm(waiting, winningMove);
  renderTileDetails();
  for (const opener of detailOpeners) setHidden(opener, noUnit || Boolean(result) || waiting);
  if (movingFriendly) {
    state.textContent = '移動中';
    message.textContent = `${friendlyName}が移動中です。`;
  } else if (result) {
    state.textContent = lost ? '敗北' : '勝利';
    if (game.surrendered) {
      message.textContent = '敗北。降伏しました。';
    } else if (game.capturedBy) {
      message.textContent = lost ? '敗北。敵部隊に味方の本拠地を占領されました。'
        : '勝利！ 味方部隊が敵の本拠地を占領しました。';
    } else {
      message.textContent = lost ? '敗北。味方部隊が全滅しました。' : '勝利！ 敵部隊をすべて撃破しました。';
    }
  } else if (waiting) {
    state.textContent = '敵のターン';
    message.textContent = actingEnemy ? `敵${actingEnemy.name}が行動します。` : '敵部隊が行動します。';
  } else if (noUnit) {
    state.textContent = '部隊なし';
    message.textContent = canOpenProductionDialog
      ? '部隊がまだいません。「生産」の印がある本拠地・工場などを選んで部隊を生産してください。'
      : '部隊がまだいません。「ユニット生産」で部隊を生産してください。';
  } else if (winningMove) {
    state.textContent = '占領で勝利';
    message.textContent = '「占領して勝利」を選ぶと対戦が終わります。';
  } else if (game.activeUnit.readyTurn > game.turn) {
    state.textContent = '生産直後';
    message.textContent = `${friendlyName}は次のターンから操作できます。`;
  } else if (captureReady) {
    state.textContent = '占領可能';
    message.textContent = game.scenario ? '「占領」の印がある敵本拠地に歩兵・対戦車兵を移動させると占領が進みます。占領しきると勝利です。'
      : '「占領」の印がある敵本拠地に歩兵を移動させると勝利します。';
  } else if (announcedCapture && facilityCapture.points > 0) {
    const site = facilityCapture.facility === 'headquarters' ? '敵本拠地' : facilityNames[facilityCapture.facility];
    state.textContent = game.canAttack ? '攻撃可能' : '占領中';
    message.textContent = `${site}を占領中です（残り${facilityCapture.points}/${game.maxHP}）。次のターンもこの部隊のマスを選んで「占領する」で続けられます。離れると最初からになります。`
      + (game.canAttack ? '印のある敵を攻撃できます。' : '');
  } else if (game.selected && game.canCaptureHere) {
    state.textContent = '占領可能';
    message.textContent = '部隊のいるマスを選ぶと、その場で占領を続けられます。印のあるマスへ移動もできます。';
  } else if (announcedCapture) {
    const site = facilityNames[facilityCapture.facility];
    const capturedSite = game.facilityAt(facilityCapture.x, facilityCapture.y);
    const production = game.productionSiteAt(facilityCapture.x, facilityCapture.y);
    const update = [capturedSite && game.facilityIncome(capturedSite) ? '次のターンから収入が入ります。' : '',
      production ? 'マスが空くと生産できます。' : ''].filter(Boolean).join('');
    state.textContent = game.canAttack ? '攻撃可能' : `${site}占領`;
    message.textContent = `${site}を占領しました。${update}`
      + (game.canAttack ? '印のある敵を攻撃できます。' : '');
  } else if (canAttack) {
    state.textContent = '攻撃可能';
    const targets = game.enemyUnits.filter(enemy => game.canUnitAttack(game.activeUnit, enemy));
    const target = targets.length === 1 ? `敵${targets[0].name}` : '印のある敵';
    message.textContent = `${target}を選ぶと攻撃の結果を確認できます。`
      + (game.selected ? ' 移動するには印のあるマスを選びます。' : '');
  } else if (canUnloadHere) {
    state.textContent = `${transportArrival[shownType.domain]}可能`;
    message.textContent = '「降ろす」から着地点を選べます。';
  } else if (spent) {
    state.textContent = '行動済み';
    const action = game.attacked ? '行動を終えました。' : `${position} に移動しました。`;
    const another = ready.some(unit => unit !== game.activeUnit);
    message.textContent = `${friendlyName}は${action}${another ? '別の味方を選べます。' : 'ターンを終了できます。'}`;
  } else if (!game.stagedMove && !available.get(game.activeUnit)) {
    state.textContent = '行動先なし';
    message.textContent = ready.length ? 'ほかの味方部隊を選べます。' : 'ターンを終了できます。';
  } else if (game.selected) {
    state.textContent = '選択中';
    message.textContent = transport ? '印のあるマスを選ぶと移動先を確認できます。'
      : '印のあるマスを選ぶと移動先を確認できます。敵が射程に入ると攻撃できます。';
  } else {
    state.textContent = '行動可能';
    message.textContent = `ターン ${game.turn}。動かす部隊を選んでください。`;
  }
  const inspection = inspectedCell && !waiting && !game.result ? `マス情報：${placeName(inspectedCell.x, inspectedCell.y)}` : '';
  if (inspection && !winningMove) message.textContent = inspection;
  if (mobileField) {
    let summary = noUnit ? '「ユニット生産」で最初の部隊を選べます' : `${shownUnit.name}（${position}） · HP ${shownUnit.hp} · ${state.textContent}`;
    if (waiting) summary = actingEnemy ? `敵${actingEnemy.name}が行動中` : state.textContent;
    if (game.result) summary = state.textContent;
    if (fieldUnit.textContent !== summary) fieldUnit.textContent = summary;
    fieldFunds.textContent = currency.format(game.funds.friendly);
    for (const button of fieldButtons) button.setAttribute('aria-disabled', String(ordersLocked));
    const showCount = !ordersLocked && !game.stagedMove && ready.length > 0;
    setHidden(fieldNextCount, !showCount);
    if (showCount) fieldNextCount.textContent = `残り${ready.length}`;
    fieldNextUnit.setAttribute('aria-label', showCount
      ? `次の行動可能な味方部隊。行動できる味方は${ready.length}部隊` : '次の行動可能な味方部隊');
    fieldNextUnit.setAttribute('aria-disabled', String(ordersLocked || Boolean(result) || !nextFriendlyUnit(ready)));
  }
}

function renderBattleStatus() {
  const report = document.getElementById('enemy-report');
  const lines = game.enemyActions.map(({enemy, friendly, from, to, captured, cityCaptured, factoryCaptured, facility, capturing, points, transport}) => {
    const moved = from.x !== to.x || from.y !== to.y;
    if (transport?.kind === 'board') return `敵${enemy}が${moved ? '移動して' : ''}${transport.unit}に搭乗`;
    if (transport?.kind === 'unload') {
      const transfer = moved ? `${placeName(to.x, to.y)}へ移動して` : '';
      return `敵${enemy}が${transfer}${transport.unit}を降ろした`;
    }
    const site = captured ? 'headquarters' : facility ?? (cityCaptured ? 'city' : factoryCaptured ? 'factory' : null);
    const capture = site ? `${facilityNames[site]}を占領`
      : capturing ? `${facilityNames[capturing]}を占領中（残り${points}）` : '';
    const actions = [moved && `${placeName(to.x, to.y)}へ移動`, capture,
      !captured && friendly && `味方${friendly}を攻撃`].filter(Boolean);
    return `敵${enemy}が${actions.join('、') || '待機'}`;
  });
  for (const {x, y, unit} of game.enemyProductions) {
    const site = game.facilityAt(x, y);
    const name = site?.island ? siteLabel(site) : facilityNames[site?.kind];
    lines.push(`敵は${name}で${unit}を生産`);
  }
  setHidden(report, lines.length === 0);
  const text = lines.join('\n');
  if (report.textContent !== text) report.textContent = text;
}

function showMap() {
  setFastEnemyTurn(reducedMapMotion.matches);
  resetTransportSelection();
  boardingDismissedFor = null;
  inspectedCell = null;
  fieldSpeech.clear();
  endCelebration();
  celebratedResult = game.result;
  if (turnChangeTimer) portraitMode.cancel(turnChangeTimer);
  turnChangeTimer = undefined;
  turnChange.hidden = true;
  pendingAction = undefined;
  detailUnit = null;
  highlightFriendlyRoute([]);
  productionOrigin = undefined;
  if (actionDialog.open) actionDialog.close();
  if (productionDialog.open) productionDialog.close();
  positionProductionControls();
  closeFieldDialogs();
  renderSaveStatus();
  setMobileFieldLayout();
  document.getElementById('mission-title').textContent = game.name;
  document.title = `スマホウォーズ｜${game.name}`;
  renderLevel();
  document.getElementById('coastal-legend').hidden = !game.scenario;
  document.getElementById('unload-legend').hidden = !game.scenario;
  document.querySelector('.crossing-objective').textContent = `${game.scenario ? '歩兵・対戦車兵' : '歩兵'}で敵本拠地を占領するか、敵部隊を全滅させると勝利です。`;
  music.setTurn(game.enemyTurn ? 'enemy' : 'friendly');
  music.setScene(game.result ?? 'map');
  buildFactories();
  cityEntries.length = 0;
  cityOverview.replaceChildren();
  for (const city of game.cities) {
    const label = document.createElement('span');
    cityEntries.push({city, label});
    cityOverview.append(label);
  }
  buildBoard();
  rosterEntries.length = 0;
  enemyRosterEntries.length = 0;
  roster.replaceChildren();
  enemyRoster.replaceChildren();
  setBoardTabStop(friendlyTile());
  render();
  // Read the layout in the next frame, once the board and its units are in place, so
  // building the board and laying it out are not one long task. It still runs before
  // the first paint, so the map does not visibly jump.
  const shownGame = game;
  requestAnimationFrame(() => {
    if (game !== shownGame) return;
    updateMapScrollNote();
    mapSurround.scrollLeft = 0;
    mapSurround.scrollTop = 0;
    revealTile(friendlyTile(), mobileField);
    if (game.enemyTurn && !titleScreen.open) runEnemyTurn(false);
  });
}

function revealTile(button, center = false) {
  const viewport = mapSurround.getBoundingClientRect();
  const tile = button.getBoundingClientRect();
  const visibleLeft = viewport.left;
  const visibleRight = viewport.left + mapSurround.clientWidth;
  const visibleTop = viewport.top;
  let bottom = viewport.top + mapSurround.clientHeight;
  if (center) mapSurround.scrollLeft += (tile.left + tile.right - visibleLeft - visibleRight) / 2;
  else if (tile.left < visibleLeft) mapSurround.scrollLeft += tile.left - visibleLeft - 12;
  else if (tile.right > visibleRight) mapSurround.scrollLeft += tile.right - visibleRight + 12;
  if (!mobileField && !moveConfirm.hidden) {
    const panel = moveConfirm.getBoundingClientRect();
    const aligned = button.getBoundingClientRect();
    if (aligned.right > panel.left && aligned.left < panel.right && panel.top > visibleTop) {
      bottom = Math.min(bottom, panel.top);
    }
  }
  if (center) {
    mapSurround.scrollTop += (tile.top + tile.bottom - visibleTop - bottom) / 2;
    return;
  }
  if (tile.top < visibleTop) mapSurround.scrollTop += tile.top - visibleTop - 8;
  else if (tile.bottom > bottom) mapSurround.scrollTop += tile.bottom - bottom + 8;
}

function updateMapScrollNote() {
  mapScrollNote.hidden = mapSurround.scrollWidth <= mapSurround.clientWidth && mapSurround.scrollHeight <= mapSurround.clientHeight;
}

function closeFieldDialogs({keepOverview = false} = {}) {
  for (const dialog of fieldDialogs) {
    if (dialog.open && (!keepOverview || dialog !== fieldOverview)) dialog.close();
  }
}

function setMobileFieldLayout() {
  const enabled = compactControls.matches && canOpenProductionDialog;
  if (portraitMode.blocked || mobileField === enabled) return false;
  closeFieldDialogs({keepOverview: true});
  mobileField = enabled;
  main.toggleAttribute('data-mobile-field', enabled);
  document.documentElement.classList.toggle('mobile-field', enabled);
  fieldStatus.hidden = !enabled;
  fieldTools.hidden = !enabled || !enemyPreview.hidden;
  document.getElementById('menu-settings').hidden = !enabled;
  for (const {content, placeholder, target} of fieldSections) {
    if (enabled) target.append(content);
    else placeholder.after(content);
  }
  return true;
}

function overviewMove() {
  return actionDialog.open ? null : game.stagedMove;
}

function overviewUnit() {
  return !overviewMove() && (actionDialog.open || !unitDetail.hidden) ? detailUnit : null;
}

function moveRouteSummary({unit, cost, path}) {
  return `消費移動力 ${cost} / ${unit.type.movement}（${path.length}マス）`;
}

function drawOverview() {
  overviewGrid.style.setProperty('--columns', game.width);
  overviewGrid.style.setProperty('--rows', game.height);
  const staged = overviewMove();
  const inspected = overviewUnit();
  const route = new Map();
  const routeLegend = document.getElementById('overview-staged-route');
  routeLegend.hidden = !staged;
  routeLegend.textContent = staged ? `仮移動の経路　${moveRouteSummary(staged)}` : '';
  if (staged) {
    route.set(staged.from.y * game.width + staged.from.x, 'start');
    staged.path.forEach(({x, y}, index) => route.set(y * game.width + x,
      index === staged.path.length - 1 ? 'destination' : 'step'));
  }
  const reach = inspected && game.unitReach(inspected);
  const legend = document.getElementById('overview-unit-range');
  legend.hidden = !inspected;
  document.getElementById('overview-range-note').hidden = !reach?.attack.size;
  if (inspected) {
    document.getElementById('overview-unit-name').textContent = inspected.name;
    document.getElementById('overview-unit-range-label').textContent = `次回移動 ${reach.move.size}マス`;
    const attackLegend = document.getElementById('overview-attack-legend');
    attackLegend.hidden = !reach.attack.size;
    if (reach.attack.size) attackLegend.lastElementChild.textContent = `射程の目安 ${reach.attack.size}マス`;
  }
  for (const label of fieldOverview.querySelectorAll('[data-overview-terrain]')) {
    label.hidden = !cells.some(cell => cell.terrain.id === label.dataset.overviewTerrain);
  }
  const unitJump = fieldOverview.querySelector('[data-jump="unit"]');
  unitJump.hidden = !inspected && Boolean(game.activeUnit.standby);
  unitJump.textContent = staged ? '移動先' : inspected ? 'この部隊' : '現在の部隊';
  fieldOverview.querySelector('[data-jump="route-start"]').hidden = !staged;
  const roads = MapGenerator.landCrossings(game.scenario?.map);
  const platforms = game.sites.filter(site => site.kind === 'platform');
  const splitCoasts = platforms.length === 2 && platforms[0].y !== platforms[1].y;
  const platformJump = fieldOverview.querySelector('[data-jump="platform"]');
  platformJump.hidden = !platforms.length;
  platformJump.textContent = splitCoasts ? '北の油田' : '洋上油田';
  platformJump.setAttribute('aria-label', splitCoasts ? '北の洋上油田' : '洋上油田');
  fieldOverview.querySelector('[data-jump="south-platform"]').hidden = !splitCoasts;
  for (const edge of ['north', 'south']) {
    fieldOverview.querySelector(`[data-jump="${edge}-road"]`).hidden = roads.length !== 2;
  }
  document.getElementById('overview-island-port-key').hidden = !game.sites.some(site => site.island && site.kind === 'port');
  for (const edge of ['west', 'east']) {
    fieldOverview.querySelector(`[data-jump="${edge}-island"]`).hidden = !islandCity(edge);
  }
  const spots = cells.map(({button, base, facility, x, y}) => {
    const spot = document.createElement('span');
    spot.className = 'overview-cell';
    spot.setAttribute('aria-hidden', 'true');
    spot.dataset.terrain = button.dataset.terrain;
    if (base) spot.dataset.base = base;
    if (facility) {
      spot.dataset.facility = facility.owner;
      spot.dataset.facilityKind = facility.kind;
      if (facility.island && facility.kind === 'port') spot.dataset.islandPort = '';
    }
    if (button.classList.contains('occupied')) spot.dataset.side = 'friendly';
    if (button.classList.contains('enemy')) spot.dataset.side = 'enemy';
    if (reach?.move.has(`${x},${y}`)) spot.dataset.nextMove = '';
    if (reach?.attack.has(`${x},${y}`)) spot.dataset.nextAttack = '';
    if (inspected?.x === x && inspected.y === y) spot.dataset.rangeOrigin = '';
    const onRoute = route.get(y * game.width + x);
    if (onRoute) spot.dataset.stagedRoute = onRoute;
    return spot;
  });
  overviewGrid.replaceChildren(...spots, overviewWindow);
  overviewCursor = null;
  overviewLocation.hidden = true;
}

function overviewCursorStart() {
  const unit = overviewUnit() ?? overviewMove()?.unit;
  if (unit) return unit;
  const {left, top, right, bottom} = overviewViewport();
  return {
    x: Math.min(game.width - 1, Math.floor((left + right) / 2 * game.width)),
    y: Math.min(game.height - 1, Math.floor((top + bottom) / 2 * game.height)),
  };
}

function moveOverviewCursor(dx, dy) {
  const origin = overviewCursor ?? overviewCursorStart();
  const x = Math.max(0, Math.min(game.width - 1, origin.x + dx));
  const y = Math.max(0, Math.min(game.height - 1, origin.y + dy));
  if (overviewCursor) overviewGrid.children[overviewCursor.y * game.width + overviewCursor.x].removeAttribute('data-cursor');
  overviewCursor = {x, y};
  overviewGrid.children[y * game.width + x].setAttribute('data-cursor', '');
  overviewLocation.hidden = false;
  overviewLocation.textContent = `${placeName(x, y)} · ${x + 1}列 ${y + 1}行`;
}

function overviewViewport() {
  const viewport = mapSurround.getBoundingClientRect();
  const map = board.getBoundingClientRect();
  const left = viewport.left + mapSurround.clientLeft - map.left;
  const top = viewport.top + mapSurround.clientTop - map.top;
  const fraction = (offset, size) => Math.max(0, Math.min(1, offset / (size || 1)));
  return {
    left: fraction(left, map.width), top: fraction(top, map.height),
    right: fraction(left + mapSurround.clientWidth, map.width), bottom: fraction(top + mapSurround.clientHeight, map.height),
  };
}

function updateOverviewWindow() {
  if (!fieldOverview.open || portraitMode.blocked) return;
  const {left, top, right, bottom} = overviewViewport();
  overviewWindow.style.left = `${left * 100}%`;
  overviewWindow.style.top = `${top * 100}%`;
  overviewWindow.style.width = `${(right - left) * 100}%`;
  overviewWindow.style.height = `${(bottom - top) * 100}%`;
}

function jumpToFieldLocation({x, y}) {
  if (!fieldOverview.open || portraitMode.blocked) return;
  overviewJumped = true;
  fieldOverview.close();
  const tile = cells[y * game.width + x].button;
  if (!actionDialog.open) tile.focus({preventScroll: true});
  revealTile(tile, true);
  flashMapTile({x, y}, 'locate');
}

// Only the previous and the new tab stop change, instead of rewriting every tile.
let boardTabStop = null;
function setBoardTabStop(button) {
  if (boardTabStop === button && button?.tabIndex === 0) return;
  if (!boardTabStop || !boardTabStop.isConnected) {
    for (const cell of cells) if (cell.button !== button && cell.button.tabIndex !== -1) cell.button.tabIndex = -1;
  } else {
    boardTabStop.tabIndex = -1;
  }
  if (button) button.tabIndex = 0;
  boardTabStop = button;
}

// Every tile shares one template and one set of board listeners, so building a map
// clones nodes instead of creating ~3,300 elements and ~940 listeners one by one.
const tileTemplate = (() => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tile';
  const image = document.createElement('img');
  image.alt = '';
  image.draggable = false;
  button.append(image);
  for (const name of ['map-idle', 'map-hp', 'unit-action', 'tile-production', 'tile-transport', 'tile-cargo', 'capture-meter', 'next-move-mark']) {
    const part = document.createElement('span');
    part.className = name;
    part.setAttribute('aria-hidden', 'true');
    if (name === 'tile-production') part.textContent = '生産';
    button.append(part);
  }
  return button;
})();
const cellOfButton = new WeakMap();
const boardCell = (target) => {
  const button = target instanceof Element ? target.closest('.tile') : null;
  return button && button.parentElement === board ? cellOfButton.get(button) : undefined;
};
board.addEventListener('focusin', (event) => {
  const cell = boardCell(event.target);
  if (cell) setBoardTabStop(cell.button);
});
board.addEventListener('click', (event) => {
  const cell = boardCell(event.target);
  if (!cell || inputBlocked(true)) return;
  const {x, y, factory} = cell;
  if (game.stagedMove) {
    const enemy = game.enemyAt(x, y);
    if (enemy && !stagedCaptureWins() && game.canUnitAttack(game.activeUnit, enemy)) {
      inspectedCell = cell;
      previewAction(cell, event);
    }
    return;
  }
  inspectedCell = cell;
  const friendly = game.friendlyAt(x, y);
  if (unloadingOrder) {
    const {carrier, passenger} = unloadingOrder;
    if (passenger && game.unloadingTargets(carrier, passenger).some(target => target.x === x && target.y === y)) {
      previewTransport('unload', cell, event, passenger, carrier);
      return;
    }
    if (friendly === carrier && selectTransportMovement()) return;
    if (!friendly || friendly === carrier) {
      render();
      return;
    }
    unloadingOrder = null;
  }
  if (friendly && boardingDismissedFor !== game.activeUnit && availableCarriers().includes(friendly)) {
    previewTransport('board', cell, event, game.activeUnit, friendly);
    return;
  }
  if (game.selected && game.friendlyAt(x, y) === game.activeUnit && previewCaptureHere(cell, event)) return;
  if (previewAction(cell, event)) return;
  if (factory && game.productionStatus(factory) === 'ready' && openProduction(event, cell)) return;
  if (!game.friendlyAt(x, y)) {
    // Tapping an enemy shows its details and where it can move and strike next.
    detailUnit = game.enemyAt(x, y) ?? null;
    combatAudio.cue('inspect');
    render();
    if (!mapTileInfo.hidden) revealTile(cell.button);
    if (detailUnit) sayOnMap('spotEnemy', {position: detailUnit, speaker: '偵察班'});
    return;
  }
  boardingDismissedFor = null;
  combatAudio.cue('select');
  game.choose(x, y);
  detailUnit = game.friendlyAt(x, y);
  saveProgress();
  render();
  if (!mapTileInfo.hidden) revealTile(cell.button);
  acknowledgeUnit(detailUnit);
});
board.addEventListener('keydown', (event) => {
  const cell = boardCell(event.target);
  if (!cell || portraitMode.blocked) return;
  const offsets = {ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1]};
  if (!Object.hasOwn(offsets, event.key)) return;
  event.preventDefault();
  const [dx, dy] = offsets[event.key];
  const nextX = Math.max(0, Math.min(game.width - 1, cell.x + dx));
  const nextY = Math.max(0, Math.min(game.height - 1, cell.y + dy));
  const next = cells[nextY * game.width + nextX].button;
  next.focus({preventScroll: true});
  revealTile(next);
  if (!mobileField) next.scrollIntoView({block: 'nearest', inline: 'nearest'});
});

function buildBoard() {
  cells.length = 0;
  const {width, height} = game;
  mapSurround.style.setProperty('--columns', width);
  mapSurround.style.setProperty('--rows', height);
  board.setAttribute('aria-label', `${width}列${height}行の作戦マップ`);
  document.getElementById('dimensions').textContent = `${width} × ${height}`;
  const tiles = document.createDocumentFragment();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) tiles.append(addTile(x, y));
  }
  board.replaceChildren(tiles);
  window.MapArt?.paintBoard(board, game);
}

function addTile(x, y) {
  const button = tileTemplate.cloneNode(true);
  const [image, idleSprite, hpBadge, actionBadge, productionBadge, transportBadge, cargoBadge] = button.children;
  const base = game.headquartersAt(x, y);
  const facility = game.facilityAt(x, y);
  const factory = game.productionSiteAt(x, y);
  const city = facility?.kind === 'city' ? facility : null;
  const terrain = game.terrainAt(x, y);
  button.dataset.terrain = terrain.id;
  if (terrain.id === 'river' || terrain.id === 'bridge') drawWater(button, x, y);
  if (base) button.dataset.base = base;
  if (facility) button.dataset.facilityKind = facility.kind;
  if (x === game.width - 1) button.classList.add('last-column');
  if (y === game.height - 1) button.classList.add('last-row');
  // Set on the leaves (not the tile) so tiles keep sharing their computed styles.
  const idleDelay = `${-(x * 371 + y * 587) % 1600}ms`;
  idleSprite.style.setProperty('--idle-delay', idleDelay);
  image.style.setProperty('--idle-delay', idleDelay);
  const cell = {index: cells.length, x, y, button, image, idleSprite, hpBadge, actionBadge, productionBadge, transportBadge, cargoBadge,
    base, factory, city, facility, terrain, cover: game.coverAt(x, y)};
  cellOfButton.set(button, cell);
  cells.push(cell);
  return button;
}

// Assigning the value an element already has still makes the browser restyle it, and render()
// touches every tile, so only write .hidden when it changes.
function setHidden(element, hidden) {
  if (element.hidden !== hidden) element.hidden = hidden;
}

function repeatedTap(event, opener) {
  return event.detail > 0 && opener?.detail > 0 && event.timeStamp - opener.timeStamp < 320
    && Math.hypot(event.clientX - opener.clientX, event.clientY - opener.clientY) < 24;
}

// A quick second tap on the same spot lands on whatever the first tap revealed there (a dialog's
// close button, the menu, a sound toggle, a map tile). Swallow it everywhere, before any handler.
let lastTap = null;
// A held activation key must not trigger a second button after a dialog or panel takes focus.
document.addEventListener('keydown', event => {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLButtonElement) {
    event.preventDefault();
  }
}, true);
document.addEventListener('click', event => {
  if (event.detail === 0) return;
  if (repeatedTap(event, lastTap)) {
    const previous = boardCell(lastTap.target);
    const current = boardCell(event.target);
    // Revealing a unit or its orders can shift the board between two intentional tile taps.
    if (!previous || !current || previous === current) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
  }
  lastTap = event;
}, true);

function drawWater(tile, x, y) {
  const directions = [[0,-1], [1,0], [0,1], [-1,0]];
  let bank = 0;
  for (const [index, [dx, dy]] of directions.entries()) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || nx >= game.width || ny < 0 || ny >= game.height) continue;
    const id = game.terrainAt(nx, ny).id;
    if (id === 'river' || id === 'bridge') bank |= 1 << index;
  }
  if (y === 0 && (bank & 4)) bank |= 1;
  if (y === game.height - 1 && (bank & 1)) bank |= 4;
  const surface = document.createElement('span');
  surface.className = 'water-surface';
  surface.setAttribute('aria-hidden', 'true');
  surface.style.setProperty('--shore-row', `${bank / 15 * 100}%`);
  tile.prepend(surface);
}

function drawMapRoute(previous, path, side) {
  for (const tile of previous) {
    tile.classList.remove(`${side}-route`, `${side}-destination`, 'enemy-spawned');
    tile.querySelector('.map-route')?.remove();
  }
  return path.map((point, index) => {
    const tile = tileAt(point);
    const marker = document.createElement('span');
    marker.className = 'map-route';
    marker.setAttribute('aria-hidden', 'true');
    const directions = [path[index - 1], path[index + 1]].filter(Boolean).map(neighbor =>
      neighbor.x > point.x ? 'east' : neighbor.x < point.x ? 'west' : neighbor.y > point.y ? 'south' : 'north');
    marker.dataset.links = directions.join(' ');
    tile.classList.add(`${side}-route`);
    if (index === path.length - 1) {
      tile.classList.add(`${side}-destination`);
      if (directions[0]) marker.dataset.entry = directions[0];
    }
    tile.prepend(marker);
    return tile;
  });
}

function highlightFriendlyRoute(path) {
  markedFriendlyTiles = drawMapRoute(markedFriendlyTiles, path, 'friendly');
}

// The moving sprite's tile is marked with a class (cheaper to restyle than :has()).
function clearStride() {
  strideSprite?.parentElement?.classList.remove('striding');
  strideSprite?.remove();
}

function showStride(unit, from, to, enemy, duration) {
  clearStride();
  const motion = unitMotion(unit.type.id);
  if ((motion && !board.classList.contains('map-march-ready')) || reducedMapMotion.matches
    || (from.x === to.x && from.y === to.y)) return;
  const tile = tileAt(to);
  const shell = document.createElement('span');
  const sprite = document.createElement(motion ? 'span' : 'img');
  shell.className = 'map-stride';
  shell.dataset.unit = unit.type.id;
  shell.dataset.domain = unit.type.domain ?? 'land';
  shell.setAttribute('aria-hidden', 'true');
  sprite.className = 'map-stride-sprite';
  if (motion) {
    const atlasRow = motion.row + (enemy ? 4 : 0);
    shell.style.setProperty('--atlas-row', `${atlasRow / 7 * 100}%`);
  } else {
    shell.setAttribute('data-static', '');
    sprite.src = unitImage(unit.type, enemy, 'right');
    sprite.alt = '';
  }
  shell.style.setProperty('--stride-x', `${(from.x - to.x) * 100}%`);
  shell.style.setProperty('--stride-y', `${(from.y - to.y) * 100}%`);
  shell.style.setProperty('--stride-duration', `${duration}ms`);
  shell.style.setProperty('--facing', from.x > to.x || (from.x === to.x && enemy) ? '-1' : '1');
  shell.append(sprite);
  tile.append(shell);
  tile.classList.add('striding');
  strideSprite = shell;
}

function flashMapTile(position, effect, text = '', side = 'friendly') {
  if (reducedMapMotion.matches) return;
  const marker = document.createElement('span');
  marker.className = 'map-feedback';
  marker.dataset.effect = effect;
  marker.dataset.side = side;
  marker.setAttribute('aria-hidden', 'true');
  if (text) {
    const label = document.createElement('b');
    label.textContent = text;
    marker.append(label);
  }
  tileAt(position).append(marker);
  portraitMode.schedule(() => marker.remove(), 940);
}

const transportArrival = {land: '降車', air: '降下', sea: '上陸'};

function showTransportTransfer(kind, carrier, passenger, approach, enemy = false) {
  const boarding = kind === 'board';
  const from = boarding ? approach : carrier;
  const to = boarding ? carrier : approach;
  const {domain} = carrier.type;
  const duration = reducedMapMotion.matches ? 0 : domain === 'land' ? 480 : 660;
  combatAudio.cue(`transport-${carrier.type.id}-${kind}`);
  if (!duration) return 0;
  const tile = tileAt(to);
  const effect = document.createElement('span');
  effect.className = 'transport-transfer';
  effect.dataset.domain = domain;
  effect.dataset.order = kind;
  effect.setAttribute('aria-hidden', 'true');
  effect.style.setProperty('--transfer-x', `${(from.x - to.x) * 100}%`);
  effect.style.setProperty('--transfer-y', `${(from.y - to.y) * 100}%`);
  effect.style.setProperty('--transfer-duration', `${duration}ms`);
  const wake = document.createElement('i');
  const sprite = new Image();
  sprite.src = unitImage(passenger.type, enemy, from.x > to.x ? 'left' : 'right');
  sprite.alt = '';
  const label = document.createElement('b');
  label.textContent = boarding ? '搭乗' : transportArrival[domain];
  effect.append(wake, sprite, label);
  tile.append(effect);
  portraitMode.schedule(() => effect.remove(), duration + 100);
  return duration;
}

function animateFriendlyMove(unit, from, path, onComplete) {
  const duration = mapUnitMotion[unit.type.id]?.step ?? 80;
  highlightFriendlyRoute([from, ...path]);
  function advance(index, previous) {
    const position = path[index];
    if (!position || reducedMapMotion.matches) {
      clearStride();
      movingFriendly = null;
      onComplete();
      return;
    }
    movingFriendly = {unit, position};
    render();
    revealTile(tileAt(position));
    showStride(unit, previous, position, false, duration);
    portraitMode.schedule(() => advance(index + 1, position), duration);
  }
  advance(0, from);
}

function showActionDialog() {
  actionDialog.showModal();
  renderTileDetails();
  actionDialog.querySelector('.action-body').scrollTop = 0;
}

function previewCaptureHere(cell, opener) {
  const unit = game.activeUnit;
  if (!game.canCaptureHere || unit.x !== cell.x || unit.y !== cell.y) return false;
  actionTitle.textContent = '占領を確認';
  actionSummary.textContent = `${unit.name}（HP ${unit.hp}）  ${placeName(cell.x, cell.y)}`;
  actionDetail.textContent = captureForecast(cell.facility, unit);
  actionConfirm.textContent = '占領する';
  detailUnit = unit;
  renderActionUnit(unit);
  pendingAction = {cell, unit, enemy: null, opener, captureHere: true};
  highlightFriendlyRoute([]);
  cell.button.classList.add('action-pending');
  combatAudio.cue('open');
  showActionDialog();
  return true;
}

function previewTransport(kind, cell, opener, passenger, carrier) {
  const boardUnit = kind === 'board';
  const route = boardUnit ? game.boardingRoutes(passenger).get(carrier) : null;
  if (boardUnit && !route) return;
  const moving = Boolean(route?.path.length);
  actionTitle.textContent = moving ? '移動と搭乗を確認' : boardUnit ? '搭乗を確認' : `${transportArrival[carrier.type.domain]}を確認`;
  actionSummary.textContent = boardUnit ? `${passenger.name} → ${carrier.name}`
    : `${passenger.name} → ${placeName(cell.x, cell.y)}`;
  actionDetail.textContent = moving ? `移動力を${route.cost}使って搭乗し、${passenger.name}の行動が終了します。`
    : boardUnit ? `搭乗すると${passenger.name}の行動が終了します。`
    : `${carrier.name}の行動が終了します。降りた部隊は次のターンから行動できます。`;
  actionConfirm.textContent = moving ? '移動して搭乗' : boardUnit ? '乗せる' : '降ろす';
  renderActionUnit(carrier);
  pendingAction = {cell, opener, transport: kind, passenger, carrier};
  if (moving) highlightFriendlyRoute([passenger, ...route.path, carrier]);
  actionDialog.setAttribute('data-transport', '');
  cell.button.classList.add('action-pending');
  combatAudio.cue('open');
  showActionDialog();
}

function commitTransport({transport, passenger, carrier, cell}) {
  const boardUnit = transport === 'board';
  const from = {x: passenger.x, y: passenger.y};
  const route = boardUnit ? game.boardingRoutes(passenger).get(carrier) : null;
  const completed = boardUnit
    ? route && game.activeUnit === passenger && game.boardUnit(passenger, carrier)
    : game.activeUnit === carrier && game.unloadUnit(carrier, passenger, cell.x, cell.y);
  pendingAction = undefined;
  cell.button.classList.remove('action-pending');
  actionDialog.close();
  clearMapDetails();
  if (completed) saveProgress();
  const finish = () => {
    highlightFriendlyRoute([]);
    render();
    focusTransportTarget(cell);
    if (completed) showTransportTransfer(transport, carrier, passenger,
      boardUnit ? route.path.at(-1) ?? from : cell);
  };
  if (completed && route?.path.length && !reducedMapMotion.matches) {
    combatAudio.playMove(passenger.type);
    animateFriendlyMove(passenger, from, route.path, finish);
  } else {
    finish();
  }
}

function previewAction(cell, opener) {
  const {x, y} = cell;
  const unit = game.activeUnit;
  const enemy = game.enemyAt(x, y);
  const strikes = game.previewAttack(enemy);
  let verb;
  if (strikes.length) {
    const [hit, counter] = strikes;
    detailUnit = enemy;
    renderActionUnit(enemy);
    verb = '攻撃';
    actionSummary.textContent = `${unit.name} → 敵${enemy.name}`;
    // Real hits swing a little, so show the HP the target could end on (high damage leaves the lower HP).
    const after = (hp, {range: [low, high]}) => low === high ? `${hp - low}` : `${hp - high}〜${hp - low}`;
    const reply = counter
      ? `${hit.range[1] >= enemy.hp ? '敵が生き残った場合の' : ''}反撃の目安　味方 HP ${unit.hp} → ${after(unit.hp, counter)}`
      : hit.counterIfSurvives ? '敵が生き残ると反撃あり' : '反撃なし';
    const critical = hit.canCritical ? '（特効：クリティカルあり）' : '';
    actionDetail.textContent = `戦力 ${Math.round(unit.hp / game.maxHP * 100)}% ／ 敵 HP ${enemy.hp} → ${after(enemy.hp, hit)}${critical} ／ ${reply}`;
  } else {
    // Moves happen first and wait on the board for 確定 or キャンセル.
    return stageFriendlyMove(cell);
  }
  actionTitle.textContent = `${verb}を確認`;
  actionConfirm.textContent = `${verb}する`;
  pendingAction = {cell, unit, enemy: strikes.length ? enemy : null, opener};
  cell.button.classList.add('action-pending');
  combatAudio.cue('open');
  showActionDialog();
  return true;
}

actionConfirm.addEventListener('click', (event) => {
  if (!pendingAction || inputBlocked(true) || repeatedTap(event, pendingAction.opener)) return;
  if (pendingAction.transport) {
    commitTransport(pendingAction);
    return;
  }
  const {cell, unit, enemy, captureHere} = pendingAction;
  const {x, y, factory} = cell;
  if (captureHere) {
    pendingAction = undefined;
    cell.button.classList.remove('action-pending');
    actionDialog.close();
    clearMapDetails();
    if (unit !== game.activeUnit || !game.canCaptureHere) {
      render();
      return;
    }
    const step = game.captureHere();
    if (step?.completed && factory) selectedFactory = factory;
    saveProgress();
    restoreBoardFocus();
    celebrateCapture(step, 'friendly');
    return;
  }
  const route = enemy ? null : game.movementTargets().get(`${x},${y}`);
  if (unit !== game.activeUnit || (enemy
    ? enemy !== game.enemyAt(x, y) || stagedCaptureWins() || !game.canUnitAttack(unit, enemy)
    : !route)) {
    actionDialog.close();
    return;
  }
  pendingAction = undefined;
  cell.button.classList.remove('action-pending');
  actionDialog.close();
  // Attacking from a staged tile completes that move first (including any capture there).
  const capture = game.stagedMove ? commitStagedMove() : null;
  const celebrate = () => {
    celebrateCapture(capture, 'friendly');
  };
  if (game.result) {
    restoreBoardFocus();
    celebrate();
    return;
  }
  presentAttack({attacker: 'player', enemy, resolve: () => game.choose(x, y), onReturn: () => {
    restoreBoardFocus();
    celebrate();
  }});
});

function stageFriendlyMove(cell) {
  if (!game.stageMove(cell.x, cell.y)) return false;
  const {unit, from, path} = game.stagedMove;
  combatAudio.playMove(unit.type);
  sayOnMap('move', {unit, position: cell});
  inspectedCell = cell;
  animateFriendlyMove(unit, from, path, () => {
    render();
    moveConfirmBody.scrollTop = 0;
    moveCommit.focus({preventScroll: true});
    requestAnimationFrame(() => {
      if (!moveConfirm.hidden) revealTile(tileAt(unit));
    });
  });
  return true;
}

function cellAt(x, y) {
  return cells[y * game.width + x];
}

/** Completes the staged move and reports any capture it made. */
function commitStagedMove() {
  const {unit} = game.stagedMove;
  const cell = cellAt(unit.x, unit.y);
  const factory = cell.factory;
  const capturedFactory = factory && factory.owner !== 'friendly';
  const previousCapture = game.friendlyCapture;
  game.confirmMove();
  highlightFriendlyRoute([]);
  clearMapDetails();
  if (capturedFactory && factory.owner === 'friendly') selectedFactory = factory;
  saveProgress();
  const captured = game.capturedBy === 'friendly' || game.friendlyCapture !== previousCapture;
  const site = cell.facility ?? (cell.base && {x: cell.x, y: cell.y, kind: 'headquarters'});
  return captured ? {site, points: game.friendlyCapture?.points ?? 0,
    completed: game.capturedBy === 'friendly' || !(game.friendlyCapture?.points > 0)} : null;
}

function renderMoveConfirm(waiting, winningMove) {
  const move = game.stagedMove;
  const staged = !waiting && !movingFriendly ? move : null;
  document.documentElement.classList.toggle('move-staged', Boolean(move));
  for (const cell of board.querySelectorAll('.tile.staged-origin')) cell.classList.remove('staged-origin');
  if (move) tileAt(move.from).classList.add('staged-origin');
  moveConfirm.hidden = !staged;
  mapSurround.style.paddingBottom = '';
  if (!staged) return;
  if (!mobileField) {
    // Let desktop scroll the last row past the floating confirmation bar.
    requestAnimationFrame(() => {
      if (moveConfirm.hidden || mobileField) return;
      const cover = mapSurround.getBoundingClientRect().bottom - moveConfirm.getBoundingClientRect().top;
      const base = parseFloat(getComputedStyle(mapSurround).paddingBottom) || 0;
      if (cover > 0) mapSurround.style.paddingBottom = `${base + cover + 8}px`;
    });
  }
  const {unit, from} = staged;
  const site = game.facilityAt(unit.x, unit.y);
  const capture = game.canCaptureSite(unit.type, site)
    ? captureForecast(site, unit)
    : !game.scenario && capturesSites(unit.type) && game.headquartersAt(unit.x, unit.y) === 'enemy' ? '敵本拠地を占領すると勝利' : '';
  moveConfirmRoute.textContent = `味方${unit.name}  ${placeName(from.x, from.y)} → ${placeName(unit.x, unit.y)}`;
  moveConfirmCost.textContent = moveRouteSummary(staged);
  let nextAction = '';
  if (unit.type.transport && game.cargoOf(unit).length) {
    nextAction = game.canUnloadAfterMove() ? `移動を確定すると、このマスから${transportArrival[unit.type.domain]}できます`
      : '乗員の着地点がありません';
  } else if (!winningMove && game.canAttack) nextAction = '「攻撃」の印がある敵を選ぶと、ここから攻撃できます';
  const hint = [capture, nextAction].filter(Boolean).join(' ／ ');
  moveConfirmHint.textContent = hint;
  moveConfirmHint.hidden = !hint;
  const repair = unit.hp < game.maxHP ? game.friendlyRecoveryPreview().find(entry => entry.unit === unit) : null;
  const recovery = repair ? (repair.amount
    ? `次のターンの回復見込み　${unit.hp} → ${unit.hp + repair.amount} HP（費用 ${currency.format(repair.cost)}）`
    : '次のターンの回復見込み　資金不足') : '';
  moveConfirmRecovery.textContent = recovery;
  moveConfirmRecovery.hidden = !recovery;
  moveCommit.textContent = winningMove ? '占領して勝利' : capture ? '占領して確定' : '移動を確定';
}

moveCommit.addEventListener('click', () => {
  if (!game.stagedMove || inputBlocked(true) || actionDialog.open) return;
  const capture = commitStagedMove();
  if (!capture) {
    combatAudio.cue('confirm');
    sayOnMap('moveReady', {unit: game.activeUnit});
  }
  restoreBoardFocus();
  celebrateCapture(capture, 'friendly');
});

function cancelStagedMove() {
  if (!game.stagedMove || inputBlocked(true) || actionDialog.open) return;
  highlightFriendlyRoute([]);
  combatAudio.cue('cancel');
  game.cancelMove();
  clearMapDetails();
  restoreBoardFocus();
  sayOnMap('moveCancel', {unit: game.activeUnit});
}
moveCancel.addEventListener('click', cancelStagedMove);
function closeTileDetails() {
  if (!inspectedCell) return;
  const {button} = inspectedCell;
  inspectedCell = null;
  render();
  setBoardTabStop(button);
  button.focus({preventScroll: true});
  revealTile(button);
}
document.getElementById('tile-details-close').addEventListener('click', closeTileDetails);
document.addEventListener('keydown', (event) => {
  // Escape inside an open dialog (menu, guide, field panels) only closes that dialog.
  if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
  if (unloadingOrder || (boardingDismissedFor !== game.activeUnit && availableCarriers().length)) {
    event.preventDefault();
    cancelTransportSelection();
  } else if (game.stagedMove) cancelStagedMove();
  else if (!unitDetail.hidden) closeUnitDetail();
  else closeTileDetails();
});

actionDialog.addEventListener('close', () => {
  if (actionDialog.open) return;
  actionDialog.removeAttribute('data-transport');
  if (!pendingAction) {
    renderTileDetails();
    return;
  }
  const {button} = pendingAction.cell;
  if (pendingAction.transport === 'board') highlightFriendlyRoute([]);
  clearMapDetails({keepTransport: Boolean(pendingAction.transport)});
  pendingAction = undefined;
  button.classList.remove('action-pending');
  render();
  button.focus({preventScroll: true});
});

// Ending the turn hands control to the enemy, so it is confirmed first.
endTurn.addEventListener('click', (event) => {
  if (event.detail > 1 || inputBlocked()) return;
  const ready = actionableUnits().length;
  const productionReady = game.productionSites.filter(site => game.productionStatus(site) === 'ready').length;
  const note = !game.friendlyUnits.length ? '味方部隊をまだ生産していません。生産せずに敵の手番へ進みます。'
    : ready ? `まだ行動できる部隊が${ready}部隊あります。終了すると敵の手番になります。` : '終了すると敵の手番になります。';
  const repairs = game.friendlyRecoveryPreview();
  const funded = repairs.filter(entry => entry.amount > 0);
  const hp = funded.reduce((total, entry) => total + entry.amount, 0);
  const cost = funded.reduce((total, entry) => total + entry.cost, 0);
  const unfunded = repairs.length - funded.length;
  const shortage = unfunded ? `。ほか${unfunded}部隊は資金不足で回復できません。` : '';
  const recovery = funded.length ? `次のターンの回復見込み　${funded.length}部隊・合計 +${hp} HP（費用 ${currency.format(cost)}）${shortage}`
    : repairs.length ? '次のターンの回復見込み　資金不足' : '';
  combatAudio.cue('open');
  confirmMenu(endTurn, 'ターンを終了しますか？', note, 'ターン終了', finishTurn, false, {reviewAvailable: ready > 0, productionReady, recovery});
});
function finishTurn() {
  if (inputBlocked() || !game.beginEnemyTurn()) return;
  setFastEnemyTurn(reducedMapMotion.matches);
  clearMapDetails();
  playerScrollTop = window.scrollY;
  saveProgress();
  music.setTurn('enemy');
  render();
  announceTurn('enemy', runEnemyTurn);
}

function openEnemyMenu(menu, title, choices) {
  enemyPreview.hidden = false;
  fieldTools.hidden = true;
  enemyPreview.dataset.menu = menu;
  enemyPreviewTitle.textContent = title;
  enemyPreviewChoices.replaceChildren(...choices.map(({id, label, cost}) => {
    const item = document.createElement('li');
    item.dataset.choice = id;
    item.textContent = label;
    if (cost !== undefined) {
      const price = document.createElement('small');
      price.textContent = currency.format(cost);
      item.append(price);
    }
    return item;
  }));
}

function setFastEnemyTurn(enabled) {
  fastEnemyTurn = enabled;
  enemyFastButton.setAttribute('aria-pressed', String(enabled));
}

enemyFastButton.addEventListener('click', () => {
  if (portraitMode.blocked || combatScreen.active || !waitingForEnemy() || enemyPreview.hidden) return;
  setFastEnemyTurn(!fastEnemyTurn);
});

function showEnemyChoice(stage, selected, detail) {
  enemyPreview.dataset.stage = stage;
  enemyPreviewDetail.textContent = detail;
  for (const item of enemyPreviewChoices.children) {
    if (item.dataset.choice === selected) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  }
}

function highlightEnemyRoute(path) {
  markedEnemyTiles = drawMapRoute(markedEnemyTiles, path, 'enemy');
}

function followEnemy(position) {
  enemyPositionInView = position;
  const tile = tileAt(position);
  revealTile(tile);
  if (!mobileField) tile.scrollIntoView({block: 'nearest', inline: 'nearest'});
}

function announceEnemyCapture(action, position) {
  if (!action) return;
  const completed = Boolean(action.captured || action.cityCaptured || action.factoryCaptured || action.facility);
  if (completed) sayOnMap('enemyCapture', {position, speaker: '味方監視班'});
  if (game.scenario && (completed || action.capturing)) {
    celebrateCapture({site: game.facilityAt(position.x, position.y), points: action.points ?? 0, completed}, 'enemy');
  } else if (completed) {
    flashMapTile(position, 'secured', '占領', 'enemy');
    combatAudio.cue('capture-enemy');
  }
}

function islandOrderLabel(order) {
  return order ? `${siteLabel(order.port)}を${order.kind === 'defend' ? '防衛' : '奪還'}` : '';
}

function playEnemyAction(action, restoreFocus) {
  const {enemy, from, to, path, friendly, transport, escort, islandOrder} = action;
  const site = game.facilityAt(to.x, to.y);
  const capture = !transport && (game.canCaptureSite(enemy.type, site, 'enemy')
    || (!game.scenario && game.headquartersAt(to.x, to.y) === 'friendly' && capturesSites(enemy.type)));
  const commands = [];
  if (path.length) commands.push({id: 'move', label: '移動'});
  if (capture) commands.push({id: 'capture', label: '占領'});
  if (friendly) commands.push({id: 'attack', label: '攻撃'});
  if (transport) commands.push({id: transport.kind, label: transport.kind === 'board' ? '搭乗' : transportArrival[enemy.type.domain]});
  if (!commands.length) commands.push({id: 'wait', label: '待機'});
  const origin = placeName(from.x, from.y);
  const destination = placeName(to.x, to.y);
  const heading = islandOrderLabel(islandOrder) || `${origin}${path.length ? ` → ${destination}` : ''}`;
  openEnemyMenu('action', `敵${enemy.name}　${heading}`, commands);
  const commandDetail = {move: `${destination} へ移動`, capture: `${destination} を占領`,
    attack: friendly ? `味方${friendly.name}を攻撃` : '', wait: 'その場で待機',
    board: transport?.kind === 'board' ? `${transport.carrier.name}に搭乗` : '',
    unload: transport?.kind === 'unload' ? `${transport.passenger.name}を降ろす` : ''};
  if (escort) {
    commandDetail.move = `${escort}を護衛`;
    commandDetail.wait = `${escort}の近くで警戒`;
    if (friendly) commandDetail.attack = `${escort}を護衛、味方${friendly.name}を攻撃`;
  }
  const fast = Boolean(game.scenario);
  const steps = commands.flatMap(({id}) => id === 'move'
    ? [{id, position: from, delay: fast ? 70 : 200}, ...path.map(position => ({
      id, position, delay: fast ? 60 : mapUnitMotion[enemy.type.id].step,
    }))]
    : [{id, position: to, delay: fast ? 100 : 260}]);
  highlightEnemyRoute(fastEnemyTurn ? [] : [from, ...path]);

  function advance(index, previous = from) {
    const step = steps[index];
    if (step && fastEnemyTurn) {
      clearStride();
      highlightEnemyRoute([]);
      const {id} = commands.at(-1);
      showEnemyChoice(id, id, commandDetail[id]);
      portraitMode.schedule(() => advance(steps.length, to), 32);
      return;
    }
    if (index === 1 && step?.id === 'move') combatAudio.playMove(enemy.type);
    if (step) {
      movingEnemy = {unit: enemy, position: step.position};
      showEnemyChoice(step.id, step.id, commandDetail[step.id]);
      render();
      followEnemy(step.id === 'unload' ? transport.landing : step.position);
      if (index === 0 && path.length) sayOnMap('enemyAdvance', {unit: enemy, side: 'enemy', ambient: true});
      showStride(enemy, previous, step.position, true, step.delay);
      portraitMode.schedule(() => advance(index + 1, step.position), step.delay);
      return;
    }
    clearStride();
    movingEnemy = null;
    highlightEnemyRoute([]);
    if (friendly) {
      presentAttack({attacker: 'enemy', enemy, friendly, enemyPosition: to,
        resolve: () => game.resolveEnemyAction(action), onReturn: focus => {
          announceEnemyCapture(game.enemyActions.at(-1), to);
          runEnemyTurn(focus);
        }});
      return;
    }
    game.resolveEnemyAction(action);
    saveProgress();
    const record = game.enemyActions.at(-1);
    if (fastEnemyTurn) {
      render();
      portraitMode.schedule(() => runEnemyTurn(restoreFocus), 0);
      return;
    }
    if (record.transport) {
      const boarding = transport.kind === 'board';
      render();
      const duration = showTransportTransfer(transport.kind, boarding ? transport.carrier : enemy,
        boarding ? enemy : transport.passenger, boarding ? to : transport.landing, true);
      if (duration) {
        portraitMode.schedule(() => runEnemyTurn(restoreFocus), duration);
        return;
      }
    } else announceEnemyCapture(record, to);
    runEnemyTurn(restoreFocus);
  }
  advance(0);
}

function playEnemyProduction(order, restoreFocus) {
  const {factory, type, islandOrder} = order;
  const name = factory.island ? siteLabel(factory) : facilityNames[factory.kind];
  openEnemyMenu('production', `敵の${name}`, [{id: type.id, label: type.name, cost: type.cost}]);
  showEnemyChoice('factory', null, islandOrderLabel(islandOrder) || `資金 ${currency.format(game.funds.enemy)}`);
  highlightEnemyRoute(fastEnemyTurn ? [] : [factory]);
  render();
  if (!fastEnemyTurn) followEnemy(factory);
  portraitMode.schedule(() => {
    showEnemyChoice('selection', type.id, `${type.name}を選択　−${currency.format(type.cost)}`);
    portraitMode.schedule(() => {
      const unit = game.produceEnemyUnit(order);
      if (!unit) {
        runEnemyTurn(restoreFocus);
        return;
      }
      saveProgress();
      showEnemyChoice('deploy', type.id, `${unit.name}が出撃`);
      render();
      if (!fastEnemyTurn) {
        tileAt(factory).classList.add('enemy-spawned');
        combatAudio.cue('produce', .4);
        flashMapTile(factory, 'deploy', '出撃', 'enemy');
        sayOnMap('enemyDeploy', {unit, side: 'enemy'});
      }
      portraitMode.schedule(() => runEnemyTurn(restoreFocus), fastEnemyTurn ? 0 : 320);
    }, fastEnemyTurn ? 0 : 240);
  }, fastEnemyTurn ? 0 : 170);
}

function runEnemyTurn(restoreFocus = true) {
  const action = game.prepareEnemyAction();
  if (action) {
    playEnemyAction(action, restoreFocus);
    return;
  }
  const order = game.planEnemyProduction();
  if (order) {
    playEnemyProduction(order, restoreFocus);
    return;
  }
  game.finishEnemyTurn();
  saveProgress();
  if (!game.result) music.setTurn('friendly');
  const usedFastButton = document.activeElement === enemyFastButton;
  enemyPreview.hidden = true;
  fieldTools.hidden = !mobileField;
  highlightEnemyRoute([]);
  enemyPositionInView = null;
  if (playerScrollTop !== null) window.scrollTo(0, playerScrollTop);
  playerScrollTop = null;
  restoreBoardFocus(restoreFocus || usedFastButton);
  if (game.capturedBy) celebrateResult();
  if (!game.result) announceTurn('friendly', () => {
    if (game.facilityHealing.length) combatAudio.cue('heal');
    let supported;
    for (const {side, unit, amount} of game.facilityHealing) {
      const units = side === 'friendly' ? game.friendlyUnits : game.enemyUnits;
      const healed = units.find(candidate => candidate.name === unit);
      if (healed) {
        flashMapTile(healed, 'heal', `+${amount} HP`, side);
        if (side === 'friendly') supported ??= healed;
      }
    }
    sayOnMap(supported ? 'heal' : 'friendlyTurn', {unit: supported});
  });
}

function presentAttack({attacker, friendly = game.activeUnit, enemy, enemyPosition = enemy, resolve, onReturn = restoreBoardFocus}) {
  fieldSpeech.clear();
  combatScreen.open({
    map: game, attacker, friendly, enemy, enemyPosition,
    resolve: () => {
      const strikes = resolve();
      saveProgress();
      return strikes;
    },
    onReturn: restoreFocus => {
      clearMapDetails();
      if (attacker === 'player') sayOnMap('battleReturn', {position: friendly});
      onReturn(restoreFocus);
    },
  });
}

function restoreBoardFocus(restoreFocus = true) {
  const tile = friendlyTile();
  setBoardTabStop(tile);
  render();
  if (game.capturedBy) music.setScene(game.result);
  if (!restoreFocus || document.getElementById('guide').open) return;
  if (!game.result) revealTile(tile);
  const control = game.result ? replay : tile;
  control.focus({preventScroll: !game.capturedBy});
}

const desktopOverview = document.getElementById('desktop-overview');
const mobileOverview = fieldButtons[fieldDialogs.indexOf(fieldOverview)];
let overviewOpener;
let overviewJumped;
function showOverview(event) {
  if (portraitMode.blocked || waitingForEnemy() || movingFriendly || combatScreen.active || fieldOverview.open) return;
  drawOverview();
  overviewJumped = false;
  overviewOpener = event.currentTarget;
  overviewOpener.focus({preventScroll: true});
  fieldOverview.showModal();
  updateOverviewWindow();
}

fieldOverview.addEventListener('close', () => {
  if (fieldOverview.open) return;
  const previous = overviewOpener;
  overviewOpener = undefined;
  const current = mobileField ? mobileOverview : desktopOverview;
  if (!overviewJumped && previous !== current && (previous === mobileOverview || previous === desktopOverview)) {
    current.focus({preventScroll: true});
  }
});
desktopOverview.addEventListener('click', showOverview);
moveConfirmOverview.addEventListener('click', showOverview);
document.getElementById('unit-detail-range').addEventListener('click', showOverview);
document.getElementById('action-unit-range').addEventListener('click', showOverview);
for (const [index, button] of fieldButtons.entries()) {
  const dialog = fieldDialogs[index];
  button.addEventListener('click', event => {
    if (!mobileField || portraitMode.blocked || waitingForEnemy() || movingFriendly || combatScreen.active || dialog.open) return;
    if (dialog === fieldOverview) showOverview(event);
    else {
      button.focus({preventScroll: true});
      dialog.showModal();
    }
  });
}
fieldNextUnit.addEventListener('click', () => {
  if (!mobileField || inputBlocked()) return;
  const unit = nextFriendlyUnit();
  if (unit) selectFriendlyUnit(unit);
});
overviewGrid.addEventListener('focus', () => {
  if (fieldOverview.open && overviewGrid.matches(':focus-visible') && !overviewCursor) moveOverviewCursor(0, 0);
});
overviewGrid.addEventListener('keydown', event => {
  const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
  if (!Object.hasOwn(directions, event.key) || portraitMode.blocked) return;
  event.preventDefault();
  moveOverviewCursor(...directions[event.key]);
});
overviewGrid.addEventListener('click', event => {
  if (!event.detail) {
    jumpToFieldLocation(overviewCursor ?? overviewCursorStart());
    return;
  }
  if (event.target.classList.contains('overview-cell')) {
    const index = Array.prototype.indexOf.call(overviewGrid.children, event.target);
    jumpToFieldLocation({x: index % game.width, y: Math.floor(index / game.width)});
    return;
  }
  const rect = overviewGrid.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left - overviewGrid.clientLeft) / overviewGrid.clientWidth * game.width);
  const y = Math.floor((event.clientY - rect.top - overviewGrid.clientTop) / overviewGrid.clientHeight * game.height);
  jumpToFieldLocation({x: Math.max(0, Math.min(game.width - 1, x)), y: Math.max(0, Math.min(game.height - 1, y))});
});
function islandCity(edge) {
  return game.sites.find(site => site.island && site.kind === 'city' && (site.x < game.width / 2) === (edge === 'west'));
}

for (const button of fieldOverview.querySelectorAll('[data-jump]')) {
  button.addEventListener('click', () => {
    const destination = button.dataset.jump;
    const staged = overviewMove();
    const unit = staged?.unit ?? overviewUnit() ?? game.activeUnit;
    if (destination === 'route-start') {
      if (staged) jumpToFieldLocation(staged.from);
      return;
    }
    if (destination.endsWith('-road')) {
      const roads = MapGenerator.landCrossings(game.scenario?.map);
      const target = destination === 'north-road' ? roads[0] : roads[1];
      if (target) jumpToFieldLocation(target);
      return;
    }
    if (destination === 'platform' || destination === 'south-platform') {
      const sites = game.sites.filter(site => site.kind === 'platform').sort((a, b) => a.y - b.y);
      const south = sites.at(-1);
      const splitCoasts = sites[0]?.y !== south?.y;
      const target = splitCoasts ? (destination === 'south-platform' ? south : sites[0])
        : sites.find(site => site.owner !== 'friendly') ?? sites[0];
      if (target) jumpToFieldLocation(target);
      return;
    }
    if (destination.endsWith('-island')) {
      const edge = destination.split('-')[0];
      const harbor = unit.type.domain === 'sea' && game.sites.find(site => site.island && site.kind === 'port'
        && (site.x < game.width / 2) === (edge === 'west'));
      const target = harbor || islandCity(edge);
      if (target) jumpToFieldLocation(target);
      return;
    }
    jumpToFieldLocation(destination === 'unit' ? unit : game.headquarters[destination]);
  });
}
mapSurround.addEventListener('scroll', updateOverviewWindow, {passive: true});
productionLaunch.addEventListener('click', event => {
  // A double tap on the move bar's キャンセル must not open production underneath it.
  if (event.detail > 1) return;
  if (!productionLaunch.hidden && compactControls.matches) openProduction(event);
});

function openProduction(event, cell) {
  if (!canOpenProductionDialog || inputBlocked() || productionDialog.open) return false;
  if (event.currentTarget === productionLaunch) productionLaunch.focus({preventScroll: true});
  if (unloadingOrder || (boardingDismissedFor !== game.activeUnit && availableCarriers().length)) {
    resetTransportSelection();
    render();
  }
  if (cell) selectedFactory = cell.factory;
  else if (game.productionStatus(selectedFactory) !== 'ready') {
    const domain = selectedFactory && game.domainAtSite(selectedFactory);
    const ready = game.productionSites.filter(site => game.productionStatus(site) === 'ready');
    selectedFactory = ready.find(site => game.domainAtSite(site) === domain) ?? ready[0] ?? selectedFactory;
  }
  productionOrigin = {event, cell};
  positionProductionControls(true);
  showProductionTraits(false);
  renderProduction();
  combatAudio.cue('open');
  productionDialog.showModal();
  renderTileDetails();
  productionControls.scrollTop = 0;
  return true;
}

productionDialog.addEventListener('close', () => {
  if (productionDialog.open || !productionOrigin) return;
  const {cell} = productionOrigin;
  productionOrigin = undefined;
  positionProductionControls();
  clearMapDetails();
  render();
  if (cell && !actionDialog.open && !portraitMode.blocked) cell.button.focus({preventScroll: true});
});

function positionProductionControls(opening = false) {
  const inDialog = productionControls.parentElement === productionDialog;
  const useDialog = compactControls.matches || productionDialog.open || opening;
  if (!canOpenProductionDialog || portraitMode.blocked || useDialog === inDialog) return;
  if (useDialog) {
    const hadFocus = productionControls.contains(document.activeElement);
    productionDialog.prepend(productionControls);
    if (!opening && hadFocus && !ordersActions.hidden) productionLaunch.focus({preventScroll: true});
  } else {
    const hadFocus = productionDialog.contains(document.activeElement) || document.activeElement === productionLaunch;
    ordersActions.before(productionControls);
    if (hadFocus && !ordersActions.hidden) endTurn.focus({preventScroll: true});
  }
}
document.getElementById('help').addEventListener('click', event => {
  if (portraitMode.blocked || game.enemyTurn || movingFriendly) return;
  document.getElementById('play-coastal').hidden = Boolean(game.scenario);
  document.getElementById('play-legacy').hidden = !game.scenario || !openScenario('legacy').restored;
  guideSaveError.hidden = true;
  event.currentTarget.focus({preventScroll: true});
  guide.showModal();
  guide.scrollTop = 0;
});

function reportScenarioSwitchError(message) {
  const status = guide.open ? guideSaveError : saveStatus;
  status.textContent = message;
  status.hidden = false;
  status.setAttribute('data-error', '');
}

function switchScenario(id, event) {
  if (portraitMode.blocked || game.enemyTurn || movingFriendly || combatScreen.active) return;
  if (!saveProgress()) {
    reportScenarioSwitchError(saveStatus.textContent);
    return;
  }
  const {save, restored} = openScenario(id);
  guideSaveError.hidden = true;
  if (!restored && id === 'legacy') {
    reportScenarioSwitchError('「はじまりの草原」の保存を読み込めません。');
    return;
  }
  if (save.status === 'unreadable') {
    openNewMatch(event);
    return;
  }
  const nextGame = restored ?? BattleMap.newMatch(id, undefined, {difficulty: preferredLevel()});
  if (!restored && !save.write(nextGame.crossingSnapshot())) {
    reportScenarioSwitchError(save.status === 'changed-elsewhere'
      ? '別のタブで切替先の進行が更新されました。もう一度マップを選んでください。'
      : '切替先の進行を保存できません。時間をおいてもう一度お試しください。');
    return;
  }
  crossingSave = save;
  game = nextGame;
  currentScenario = id;
  try {
    window.localStorage.setItem(scenarioPreference, id);
  } catch {
    // The selected map is still available for this visit.
  }
  guide.close();
  showMap();
  friendlyTile().focus({preventScroll: true});
  sayOnMap(restored ? 'resume' : 'start');
}

document.getElementById('play-coastal').addEventListener('click', event => switchScenario('coastal', event));
document.getElementById('play-legacy').addEventListener('click', event => switchScenario('legacy', event));
replay.addEventListener('click', event => {
  if (portraitMode.blocked || combatScreen.active || game.enemyTurn || !game.result) return;
  openNewMatch(event);
});
function resizeGame() {
  const focused = document.activeElement;
  positionProductionControls();
  if (setMobileFieldLayout()) {
    render();
    if (mobileField) {
      if (!enemyPositionInView) revealTile(friendlyTile(), true);
    } else if (!fieldOverview.open && (fieldTools.contains(focused) || fieldDialogs.some(dialog => dialog.contains(focused)))) {
      document.getElementById('mission-title').focus({preventScroll: true});
    }
  }
  if (enemyPositionInView && !portraitMode.blocked && !combatScreen.active) followEnemy(enemyPositionInView);
  if (movingFriendly && !portraitMode.blocked) revealTile(tileAt(movingFriendly.position));
  updateMapScrollNote();
  updateOverviewWindow();
}
window.addEventListener('resize', resizeGame);
compactControls.addEventListener('change', resizeGame);
portraitMode.onChange(resizeGame);
window.matchMedia('(orientation: landscape)').addEventListener('change', () => {
  if (!unloadingOrder && !pendingAction?.transport && transportCancel.hidden) return;
  if (pendingAction?.transport && actionDialog.open) actionDialog.close();
  resetTransportSelection();
  render();
});
showMap();
for (const atlas of ['map-idle', 'map-march']) {
  const image = new Image();
  image.src = `./assets/${atlas}.png?v=map-unit-motion`;
  image.decode().then(() => board.classList.add(atlas + '-ready')).catch(() => {
    // Keep the static sprite if the animation could not load.
  });
}
document.addEventListener('visibilitychange', () => {
  board.toggleAttribute('data-map-hidden', document.hidden);
  if (document.hidden) fieldSpeech.clear();
});
portraitMode.onChange(() => {
  if (portraitMode.blocked) fieldSpeech.clear();
});
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(updateMapScrollNote).observe(mapSurround);
}

// ---- Unit details: stats, traits, matchups and the next move/strike range on the board ----

// Infantry and anti-tank troops (rules.js canCapture).
function capturesSites(type) {
  return type.id === 'infantry' || Boolean(type.captures);
}

function movementNote(type) {
  if (type.domain === 'air') return '地形と部隊を越えて移動';
  if (type.domain === 'sea') return game.scenario ? '海と港だけを移動。浅瀬は2、岩礁は不可' : '海と港だけを移動';
  if (!game.scenario) return '川は橋だけ、湿地は2';
  if (type.foot) return '山・丘陵・廃墟も通れる。雪原・湿地・密林は2。外海・浅瀬・岩礁は不可';
  return '山は通れない。森・丘陵・廃墟・雪原・湿地は2、密林は3。外海・浅瀬・岩礁は不可';
}

function matchupChips(entries) {
  const list = document.createElement('ul');
  list.className = 'matchup-chips';
  for (const {name, value} of entries) {
    const item = document.createElement('li');
    item.textContent = value === undefined ? name : `${name} ${value}`;
    list.append(item);
  }
  return list;
}

function unitAttacks(unit) {
  return game.unitTypes.map(other => ({name: other.name, value: game.damageEstimate(unit.type, other, {hp: unit.hp})}));
}

function topMatchups(entries) {
  return entries.filter(entry => entry.value !== null).sort((a, b) => b.value - a.value).slice(0, 4);
}

function renderActionUnit(unit) {
  const {type} = unit;
  if (type.transport) {
    actionUnitInfo.textContent = `HP ${unit.hp}/${game.maxHP} · ${transportCount(unit)} · ${transportManifest(unit)} · 非武装`;
    return;
  }
  const targets = topMatchups(unitAttacks(unit)).slice(0, 2).map(({name}) => name).join('・');
  actionUnitInfo.textContent = `HP ${unit.hp}/${game.maxHP} · 移動力 ${type.movement} · 射程 ${rangeLabel(type)}`
    + ` ／ 得意な相手 ${targets || 'なし'}`;
}

function renderUnitDetail(reach) {
  const dock = mobileField ? mapTileInfo.parentElement : detailSidebar;
  const relocated = unitDetail.parentElement !== dock;
  if (relocated) {
    if (mobileField) mapTileInfo.after(unitDetail);
    else detailSidebar.prepend(unitDetail);
  }
  unitDetail.hidden = !reach;
  if (!reach) {
    shownDetail = null;
    return;
  }
  if (shownDetail !== detailUnit || relocated) {
    shownDetail = detailUnit;
    unitDetailBody.scrollTop = 0;
    const unit = detailUnit;
    requestAnimationFrame(() => {
      if (detailUnit === unit && !unitDetail.hidden) revealTile(tileAt(unit), mobileField);
    });
  }
  const unit = detailUnit;
  const enemy = game.enemyUnits.includes(unit);
  const {type} = unit;
  const title = document.getElementById('unit-detail-title');
  const name = `${enemy ? '敵' : '味方'}${unit.name}`;
  if (title.textContent !== name) title.textContent = name;
  document.getElementById('unit-detail-hp').textContent = `HP ${unit.hp}/${game.maxHP}`;
  document.getElementById('unit-detail-speed').textContent = `移動力 ${type.movement}`;
  document.getElementById('unit-detail-range-label').textContent = type.transport ? '非武装' : `射程 ${rangeLabel(type)}`;
  document.getElementById('detail-move-count').textContent = reach.move.size;
  document.getElementById('detail-attack-count').textContent = reach.attack.size;
  const terrain = game.terrainAt(unit.x, unit.y);
  const cover = type.domain && type.domain !== 'land' ? 0 : game.coverAt(unit.x, unit.y);
  const attackStyle = type.stationary ? '間接攻撃。移動したターンは攻撃できない'
    : type.minRange > 1 ? '間接攻撃。移動したターンも攻撃できる' : '直接攻撃';
  const targets = type.targets?.map(domain => domain === 'sea'
    ? `艦船（潜水艦を${type.antisub ? '含む' : '除く'}）` : targetNames[domain]).join('・') ?? '地上';
  const rows = [
    ['種別', `${domainNames[type.domain ?? 'land']}${type.cost ? ` · ${currency.format(type.cost)}` : ''}`],
    ['移動', `${type.movement}（${movementNote(type)}）`],
    ['射程', type.transport ? '非武装' : `${rangeLabel(type)}（${attackStyle}）`],
    ['反撃', type.transport || type.stationary ? 'できない' : 'できる（射程内の相手のみ）'],
    ['占領', type.id === 'patrol' ? '洋上油田のみ' : capturesSites(type) ? 'できる' : 'できない'],
    ['攻撃対象', type.transport ? 'なし' : targets],
    ['現在地', `${[...new Set([placeName(unit.x, unit.y), terrain.name])].join(' · ')}${cover ? `（防御+${cover}）` : ''}`],
  ];
  if (!enemy) rows.push(['状態', unitActions[friendlyAction(unit)]?.label ?? '']);
  if (type.transport) {
    const cargo = game.cargoOf(unit);
    rows.push(['輸送能力', transportLimits(type)], ['積荷', cargo.length ? cargo.map(passenger => passenger.name).join('・') : '空き']);
  }
  if (type.firepower) rows.push(['攻撃力', String(type.firepower)]);
  if (type.trait) rows.push(['特性', type.trait]);
  const stats = document.getElementById('unit-detail-stats');
  detailRows(stats, rows);
  // Matchups against every enemy kind: damage dealt at the unit's HP, damage taken from a full-strength foe.
  const foes = game.unitTypes;
  const dealt = unitAttacks(unit);
  const strongest = topMatchups(dealt);
  const taken = foes.map(other => ({name: other.name, value: game.damageEstimate(other, type, {cover})}));
  const section = (title, entries, note) => {
    const block = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = title;
    block.append(heading);
    if (note) {
      const small = document.createElement('small');
      small.textContent = note;
      heading.append(small);
    }
    block.append(entries.length ? matchupChips(entries) : Object.assign(document.createElement('p'), {textContent: 'なし'}));
    return block;
  };
  const unreachable = dealt.filter(entry => entry.value === null).map(({name}) => ({name}));
  const safe = taken.filter(entry => entry.value === null).map(({name}) => ({name}));
  const favorites = document.getElementById('unit-detail-favorites');
  if (strongest.length) favorites.replaceChildren(matchupChips(strongest));
  else favorites.textContent = 'なし';
  document.getElementById('unit-detail-matchups').replaceChildren(
    section('苦手な相手', topMatchups(taken), '受けるダメージの目安（相手HP10・今の地形）'),
    section('攻撃できない相手', unreachable),
    section('攻撃してこない相手', safe),
  );
}

for (const opener of detailOpeners) {
  opener.addEventListener('click', () => {
    if (inputBlocked() || game.activeUnit.standby) return;
    detailUnit = detailUnit === game.activeUnit ? null : game.activeUnit;
    render();
    if (detailUnit) document.getElementById('unit-detail-title').focus({preventScroll: true});
  });
}
function closeUnitDetail() {
  const tile = detailUnit && tileAt(detailUnit);
  detailUnit = null;
  render();
  if (!tile) return;
  setBoardTabStop(tile);
  tile.focus({preventScroll: true});
  revealTile(tile);
}
document.getElementById('unit-detail-close').addEventListener('click', closeUnitDetail);
unitDetail.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  closeUnitDetail();
});

// ---- New match with a chosen CPU strength ----
function renderLevel() {
  document.getElementById('level-label').textContent = levelNames[game.difficulty] ?? 'ふつう';
  document.getElementById('level-open').setAttribute('aria-label', `CPUの強さ ${levelNames[game.difficulty] ?? 'ふつう'}。新しい対戦を始める`);
}
// From the title screen a saved enemy turn is not running yet, so a new match can replace it.
const matchBusy = () => portraitMode.blocked || combatScreen.active
  || (!titleScreen.open && (game.enemyTurn || movingFriendly));
function openNewMatch(event) {
  if (matchBusy() || newMatchDialog.open) return;
  ({save: newMatchSave} = openScenario('coastal'));
  newMatchError.hidden = true;
  const replacesMatch = savedMatchExists('coastal') || (!titleScreen.open && currentScenario === 'coastal');
  const unreadableNote = newMatchSave.status === 'unreadable' ? '「湾岸の攻防」の保存を読み込めません。' : '';
  document.getElementById('new-match-note').textContent = unreadableNote + 'CPUの強さを選ぶと、新しいマップで対戦を始めます。'
    + (replacesMatch ? '「湾岸の攻防」の進行は上書きされます。' : '');
  for (const choice of newMatchChoices) {
    choice.disabled = false;
    choice.setAttribute('aria-pressed', String(choice.dataset.level === game.difficulty));
  }
  event?.currentTarget.focus({preventScroll: true});
  newMatchDialog.showModal();
}
document.getElementById('level-open').addEventListener('click', openNewMatch);
for (const choice of newMatchChoices) {
  choice.addEventListener('click', () => {
    if (!newMatchDialog.open || matchBusy() || newMatchSave.status === 'changed-elsewhere') return;
    const level = choice.dataset.level;
    const candidate = BattleMap.newMatch('coastal', undefined, {difficulty: level});
    newMatchSave.discardUnreadable();
    const saved = newMatchSave.write(candidate.crossingSnapshot());
    const conflict = newMatchSave.status === 'changed-elsewhere';
    if (!saved && (conflict || newMatchSave.hasSave)) {
      newMatchError.textContent = conflict
        ? '別のタブで進行が更新されました。新しく始める場合は、この確認を閉じて開き直してください。'
        : '今の保存を更新できません。時間をおいてもう一度お試しください。';
      newMatchError.hidden = false;
      if (conflict) {
        for (const option of newMatchChoices) option.disabled = true;
        document.getElementById('new-match-cancel').focus({preventScroll: true});
      }
      return;
    }
    currentScenario = 'coastal';
    crossingSave = newMatchSave;
    game = candidate;
    newMatchDialog.close();
    if (titleScreen.open) titleScreen.close();
    if (gameMenu.open) gameMenu.close();
    if (guide.open) guide.close();
    try {
      window.localStorage.setItem(levelPreference, level);
      window.localStorage.setItem(scenarioPreference, 'coastal');
    } catch {
      // The strength still applies to this match.
    }
    combatAudio.cue('start');
    showMap();
    friendlyTile().focus({preventScroll: true});
    sayOnMap('start');
  });
}

// Title screen: shown on every visit, on top of the restored (or new) match.
function savedMatchExists(scenario = currentScenario) {
  try {
    return Boolean(window.localStorage.getItem(scenario === 'coastal' ? coastalSaveKey : crossingSaveKey));
  } catch {
    return false;
  }
}
function resumableMatch() {
  const other = currentScenario === 'coastal' ? 'legacy' : 'coastal';
  for (const scenario of [currentScenario, other]) {
    const {save, restored} = openScenario(scenario);
    if (restored && !restored.result) return {scenario, save, match: restored};
  }
  return null;
}

function renderTitleResume(candidate) {
  titleResume.disabled = !candidate;
  titleResume.classList.toggle('primary', Boolean(candidate));
  titleNew.classList.toggle('primary', !candidate);
  const match = candidate?.match;
  titleResumeDetail.textContent = match
    ? `${match.name}${!match.scenario?.map ? '（以前の固定マップ）' : ''}・ターン${match.turn}・CPU ${levelNames[match.difficulty] ?? 'ふつう'}`
    : '中断した対戦はありません';
}

function showTitle() {
  resetTransportSelection();
  fieldSpeech.clear();
  inspectedCell = null;
  renderTileDetails();
  for (const dialog of [gameMenu, menuConfirm, guide, newMatchDialog]) if (dialog.open) dialog.close();
  const candidate = resumableMatch();
  renderTitleResume(candidate);
  titleScreen.showModal();
  music.setScene('title');
  (candidate ? titleResume : titleNew).focus({preventScroll: true});
}
window.addEventListener('storage', event => {
  if (!titleScreen.open) {
    if (crossingSave.noticeChange(event)) renderSaveStatus();
    return;
  }
  if (![null, coastalSaveKey, crossingSaveKey].includes(event.key)) return;
  const hadFocus = document.activeElement === titleResume;
  const candidate = resumableMatch();
  renderTitleResume(candidate);
  if (!candidate && hadFocus) titleNew.focus({preventScroll: true});
});
titleScreen.addEventListener('close', () => music.setScene(game.result ?? 'map'));
titleScreen.addEventListener('cancel', event => event.preventDefault());
titleResume.addEventListener('click', () => {
  if (!titleScreen.open) return;
  const candidate = resumableMatch();
  if (!candidate) {
    renderTitleResume(null);
    titleNew.focus({preventScroll: true});
    return;
  }
  ({scenario: currentScenario, save: crossingSave, match: game} = candidate);
  try { window.localStorage.setItem(scenarioPreference, currentScenario); } catch { /* not stored */ }
  combatAudio.cue('start');
  showMap();
  titleScreen.close();
  friendlyTile().focus({preventScroll: true});
  sayOnMap('resume');
});
titleNew.addEventListener('click', openNewMatch);
document.getElementById('title-help').addEventListener('click', event => {
  // Map switching stays in the in-game guide; from the title it only explains the rules.
  document.getElementById('play-coastal').hidden = true;
  document.getElementById('play-legacy').hidden = true;
  guideSaveError.hidden = true;
  event.currentTarget.focus({preventScroll: true});
  guide.showModal();
  guide.scrollTop = 0;
});

// In-game menu: suspend to the title, restart, or surrender (the last two are confirmed first).
let menuConfirmAction = null;
// Unlike orders, the menu stays available after a result and during a staged move.
const menuBlocked = () => portraitMode.blocked || combatScreen.active || waitingForEnemy() || Boolean(movingFriendly);
document.getElementById('menu-open').addEventListener('click', event => {
  if (menuBlocked() || titleScreen.open) return;
  if (!transportCancel.hidden) {
    resetTransportSelection();
    render();
  }
  menuSurrender.disabled = Boolean(game.result);
  suspendError.hidden = true;
  combatAudio.cue('open');
  event.currentTarget.focus({preventScroll: true});
  gameMenu.showModal();
});
function confirmMenu(opener, title, text, label, action, danger = true, {reviewAvailable = false, productionReady = 0, recovery = ''} = {}) {
  menuConfirmTitle.textContent = title;
  menuConfirmText.textContent = text;
  menuConfirmRecovery.textContent = recovery;
  menuConfirmRecovery.hidden = !recovery;
  menuConfirmOk.textContent = label;
  menuConfirmOk.classList.toggle('danger', danger);
  menuConfirmReview.hidden = !reviewAvailable;
  menuConfirmProduction.hidden = !productionReady || !canOpenProductionDialog;
  menuConfirmProductionCount.textContent = productionReady ? `${productionReady}施設` : '';
  menuConfirmAction = action;
  // Touching a button in Safari may leave focus on its dialog. Give Escape a precise return target.
  opener.focus({preventScroll: true});
  menuConfirm.showModal();
}
document.getElementById('menu-confirm-cancel').addEventListener('click', () => menuConfirm.close());
menuConfirmReview.addEventListener('click', () => {
  if (!menuConfirm.open || menuConfirmReview.hidden || inputBlocked()) return;
  const unit = nextFriendlyUnit();
  if (!unit) return;
  menuConfirmAction = null;
  menuConfirm.close();
  selectFriendlyUnit(unit);
  friendlyTile().focus({preventScroll: true});
});
menuConfirmProduction.addEventListener('click', event => {
  if (!menuConfirm.open || menuConfirmProduction.hidden || inputBlocked()) return;
  menuConfirmAction = null;
  menuConfirm.close();
  clearMapDetails();
  endTurn.focus({preventScroll: true});
  openProduction(event);
});
menuConfirm.addEventListener('close', () => {
  if (menuConfirm.open) return;
  const cancelled = Boolean(menuConfirmAction);
  menuConfirmAction = null;
  if (cancelled) {
    clearMapDetails();
    render();
  }
});
menuConfirmOk.addEventListener('click', (event) => {
  const action = menuConfirmAction;
  if (event.detail > 1 || !action) return;
  menuConfirmAction = null;
  menuConfirm.close();
  if (menuBlocked()) return;
  clearMapDetails();
  if (gameMenu.open) gameMenu.close();
  action();
});
document.getElementById('menu-suspend').addEventListener('click', () => {
  if (menuBlocked()) return;
  // A staged move's snapshot already describes its origin. Keep it on screen until the write succeeds.
  if (!saveProgress()) {
    suspendError.textContent = saveStatus.textContent;
    suspendError.hidden = false;
    return;
  }
  game.cancelMove();
  highlightFriendlyRoute([]);
  gameMenu.close();
  render();
  showTitle();
});
document.getElementById('menu-restart').addEventListener('click', event => confirmMenu(
  event.currentTarget,
  '最初からやり直しますか？',
  '同じマップ・同じCPUの強さで、ターン1から始めます。今の対戦の進行は失われます。',
  '最初からやり直す',
  () => {
    const candidate = game.restarted();
    const saved = crossingSave.write(candidate.crossingSnapshot());
    if (!saved && (crossingSave.hasSave || crossingSave.status === 'changed-elsewhere')) {
      renderSaveStatus();
      document.getElementById('menu-open').focus({preventScroll: true});
      return;
    }
    game = candidate;
    showMap();
    friendlyTile().focus({preventScroll: true});
    sayOnMap('start');
  },
));
menuSurrender.addEventListener('click', () => {
  if (menuSurrender.disabled) return;
  confirmMenu(menuSurrender, '降伏しますか？', 'この対戦は敗北で終わります。降伏は取り消せません。', '降伏する', () => {
    if (!game.surrender()) return;
    saveProgress();
    music.setScene(game.result);
    restoreBoardFocus();
    celebrateResult();
  });
});

// Runs after the board is set up, so the title sits on top of the restored match.
showTitle();
portraitMode.initialize();
document.getElementById('game-load-status').hidden = true;
