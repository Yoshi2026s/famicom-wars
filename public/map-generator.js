// Generates a new random battlefield for every new match. The west half is generated
// and rotated onto the east half, so both armies always get the same terrain, the same
// facilities and the same distances. A layout is accepted only when every route the
// game needs exists (see validateGeneratedMap); otherwise the next seed is tried.
(() => {
  const width = 44;
  const height = 30;
  const half = width / 2;
  const navalVersion = 5;
  const islandVersion = 6;
  const islandPortVersion = 7;
  const diagonalVersion = 8;

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Smooth value noise on a coarse lattice, sampled per tile.
  function noiseField(random, cell) {
    const cols = Math.ceil(half / cell) + 2;
    const rows = Math.ceil(height / cell) + 2;
    const lattice = Array.from({length: rows}, () => Array.from({length: cols}, random));
    const smooth = t => t * t * (3 - 2 * t);
    return (x, y) => {
      const gx = x / cell, gy = y / cell;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const tx = smooth(gx - x0), ty = smooth(gy - y0);
      const a = lattice[y0][x0] + (lattice[y0][x0 + 1] - lattice[y0][x0]) * tx;
      const b = lattice[y0 + 1][x0] + (lattice[y0 + 1][x0 + 1] - lattice[y0 + 1][x0]) * tx;
      return a + (b - a) * ty;
    };
  }

  const steps = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const inside = (x, y) => x >= 0 && y >= 0 && x < half && y < height;
  const isWater = id => id === 'o' || id === 'h';
  const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

  function shortestPath(grid, from, to, passable) {
    const key = ({x, y}) => `${x},${y}`;
    const previous = new Map([[key(from), null]]);
    const queue = [from];
    for (const at of queue) {
      if (at.x === to.x && at.y === to.y) break;
      for (const [dx, dy] of steps) {
        const next = {x: at.x + dx, y: at.y + dy};
        if (!inside(next.x, next.y) || previous.has(key(next)) || !passable(grid[next.y][next.x], next)) continue;
        previous.set(key(next), at);
        queue.push(next);
      }
    }
    if (!previous.has(key(to))) return null;
    const path = [];
    for (let at = to; at; at = previous.get(key(at))) path.push(at);
    return path.reverse();
  }

  function placeIsland(grid, sites, north, variant) {
    const shoreY = depth => north ? depth : height - 1 - depth;
    const x = half - 3;
    const city = {x, y: shoreY(1)};
    const depot = {x, y: shoreY(2)};
    const port = {x: x + 1, y: shoreY(1)};
    const tiles = [
      {...city, id: 'd'}, {...depot, id: 'd'}, {...port, id: 'd'},
      {x: x - 2, y: shoreY(1), id: 'a'},
      {x: x - 1, y: shoreY(1), id: 'a'},
      {x: x + 1, y: shoreY(2), id: 'a'},
      {x: x - 1, y: shoreY(variant ? 2 : 3), id: variant ? 'f' : 'p'},
      {x, y: shoreY(3), id: variant ? 'f' : 'p'},
    ];
    for (const tile of tiles) grid[tile.y][tile.x] = tile.id;
    // Preserve an open channel around the island even where a reef bank formed first.
    for (const tile of tiles) {
      for (const [dx, dy] of steps) {
        const coastX = tile.x + dx, coastY = tile.y + dy;
        if (inside(coastX, coastY) && grid[coastY][coastX] === 'e') grid[coastY][coastX] = 'o';
      }
    }
    sites.push(
      {...city, kind: 'city', owner: 'neutral', island: true},
      {...depot, kind: 'depot', owner: 'neutral', island: true},
      {...port, kind: 'port', owner: 'neutral', island: true},
    );
  }

  function mainland(random) {
    const coast = noiseField(random, 3);
    return Array.from({length: height}, (_, y) => Array.from({length: half}, (_, x) => {
      // Leave room to sail around the west and east ends as well as along both coasts.
      const edge = 2 + Math.round(coast(0, y) * 2);
      const north = Math.round(3 + coast(x, 3) * 3 + x / half);
      const south = Math.round(25 - coast(x, 25) * 3 - x / half);
      return x >= edge && y >= north && y <= south ? 'p' : 'o';
    }));
  }

  function cutRiver(grid, random, sites) {
    if (random() >= .7) return;
    const isLand = (x, y) => ['d', 'p'].includes(grid[y]?.[x]);
    const free = (x, y) => isLand(x, y) && !sites.some(site => site.x === x && site.y === y);
    const sources = [];
    for (let x = 8; x <= 13; x++) {
      const y = grid.findIndex((_, y) => isLand(x, y));
      if (free(x, y)) sources.push({x, y});
    }
    if (!sources.length) return;
    let {x, y} = sources[Math.floor(random() * sources.length)];
    for (let stepsLeft = 7 + Math.floor(random() * 5); stepsLeft > 0 && free(x, y); stepsLeft--) {
      grid[y][x] = grid[y][x] === 'd' ? 'b' : 'r';
      const across = x + (random() < .5 ? -1 : 1);
      if (random() < .3 && across >= 7 && across <= 14 && free(across, y)) x = across;
      else y++;
    }
  }

  function decorateLand(grid, random, sites, hq, fortress) {
    const cover = noiseField(random, 2.2);
    const ridge = noiseField(random, 2.6);
    const climate = noiseField(random, 2.4);
    const rubble = noiseField(random, 1.6);
    const shore = ({x, y}) => steps.some(([dx, dy]) => isWater(grid[y + dy]?.[x + dx]));
    // Preserve a clear approach for direct attacks and open terrain around the base.
    const clearing = steps.map(([dx, dy]) => ({x: fortress.x + dx, y: fortress.y + dy}))
      .find(({x, y}) => grid[y]?.[x] === 'p');
    if (!clearing) return false;
    const open = grid.flatMap((row, y) => row.flatMap((id, x) => id === 'p' && distance({x, y}, hq) > 1
      && distance({x, y}, clearing) > 0 ? [{x, y}] : []));
    const paint = (id, limit, score, filter = () => true) => {
      for (const {x, y} of open.filter(spot => grid[spot.y][spot.x] === 'p' && filter(spot) && score(spot) > 0)
        .sort((a, b) => score(b) - score(a)).slice(0, Math.round(open.length * limit))) {
        grid[y][x] = id;
      }
    };
    paint('m', .11, ({x, y}) => ridge(x, y) - .57,
      spot => !shore(spot) && sites.every(site => distance(site, spot) > 1));
    paint('n', .08, ({x, y}) => climate(x, y), spot => spot.y <= 9 && !shore(spot));
    paint('j', .08, ({x, y}) => cover(x, y), ({y}) => y >= height - 10);
    paint('f', .19, ({x, y}) => cover(x, y) - .48);
    paint('k', .10, ({x, y}) => ridge(x, y) - .46, spot => !shore(spot));
    paint('u', .03, ({x, y}) => rubble(x, y) - .45, ({x}) => x >= 9);
    paint('s', .04, ({x, y}) => .65 - cover(x, y), shore);
    paint('a', .09, ({x, y}) => cover(x, y), shore);
    return true;
  }

  function attempt(seed) {
    const random = rng(seed);
    const pick = list => list[Math.floor(random() * list.length)];
    const flip = random() < .5;
    const grid = mainland(random);
    const north = pick([8, 9, 10]);
    const south = height - 1 - north;
    const land = grid.flatMap((row, y) => row.flatMap((id, x) => id === 'p' ? [{x, y}] : []));
    const shore = ({x, y}) => steps.some(([dx, dy]) => isWater(grid[y + dy]?.[x + dx]));
    const hq = pick(land.filter(({x, y}) => x >= 4 && x <= 6 && y >= 6 && y <= 8 && !shore({x, y})));
    if (!hq) return null;
    const platform = {kind: 'platform', owner: 'neutral', x: pick([12, 13, 14]), y: 1};
    const sites = [];
    const pathLand = (a, b) => shortestPath(grid, a, b, id => id === 'p' || id === 'd');
    const roads = waypoints => {
      const tiles = [];
      for (let i = 1; i < waypoints.length; i++) {
        const lane = pathLand(waypoints[i - 1], waypoints[i]);
        if (!lane) return null;
        tiles.push(...lane);
      }
      for (const {x, y} of tiles) grid[y][x] = 'd';
      return tiles;
    };
    const upper = roads([hq, {x: 10, y: north + 1}, {x: 17, y: north + pick([-1, 0, 1])}, {x: half - 1, y: north}]);
    const lower = roads([hq, {x: 7, y: 15}, {x: 11, y: south - 1},
      {x: 17, y: south - pick([0, 1, 2])}, {x: half - 1, y: south}]);
    if (!upper || !lower) return null;
    const nearRoad = (spot, lane, gap) => lane.some(tile => distance(spot, tile) <= gap);
    const place = (kind, owner, filter, lane) => {
      const spot = pick(land.filter(spot => distance(hq, spot) >= 2 && filter(spot)
        && sites.every(other => distance(spot, other) >= 2)));
      if (!spot) return null;
      const junction = lane.reduce((best, next) => distance(spot, next) < distance(spot, best) ? next : best);
      if (!roads([junction, spot])) return null;
      const site = {...spot, kind, owner};
      sites.push(site);
      return site;
    };

    const homePort = place('port', 'friendly', spot => spot.y <= 7 && spot.x >= 8 && spot.x <= 12 && shore(spot), upper);
    const forwardPort = place('port', 'neutral', spot => spot.y >= 22 && spot.x >= 13 && spot.x <= 18 && shore(spot), lower);
    if (!homePort || !forwardPort) return null;
    const oilLane = shortestPath(grid, homePort, platform, isWater);
    if (!oilLane || oilLane.length > 12) return null;
    const nearHome = spot => distance(spot, hq) <= 3;
    if (!place('factory', 'friendly', nearHome, upper)
      || !place('city', 'friendly', nearHome, upper)
      || !place('city', 'friendly', spot => spot.x <= 10 && distance(spot, hq) >= 4 && distance(spot, hq) <= 7, lower)
      || !place('airfield', 'friendly', spot => spot.x <= 11 && spot.y > hq.y && distance(spot, hq) <= 7, lower)) return null;

    // Both roads lead to a production site and a defensive position across the front.
    const fortress = place('fortress', 'neutral', spot => spot.x >= 14 && spot.x <= 19 && nearRoad(spot, upper, 1), upper);
    if (!fortress
      || !place('factory', 'neutral', spot => spot.x >= 14 && spot.x <= 19 && nearRoad(spot, lower, 1), lower)
      || !place('depot', 'neutral', spot => spot.x >= 9 && spot.x <= 13 && spot.y <= 12 && nearRoad(spot, upper, 3), upper)
      || !place('hospital', 'neutral', spot => spot.x >= 9 && spot.x <= 13 && spot.y >= 18 && nearRoad(spot, lower, 3), lower)
      || !place('oilfield', 'neutral', spot => spot.x >= 15 && spot.x <= 19 && spot.y >= north + 2 && spot.y <= 13, upper)
      || !place('city', 'neutral', spot => spot.x >= 13 && spot.y >= 21 && shore(spot) && distance(spot, forwardPort) <= 4, lower)
      || !place('airfield', 'neutral', spot => spot.x >= 12 && spot.x <= 17 && spot.y >= 16 && spot.y <= 19, lower)) return null;

    // Shallows and reefs shape alternative approaches around the straight outer sea lanes.
    const seaNoise = noiseField(random, 2);
    const protectedWater = new Set(oilLane.map(({x, y}) => y * half + x));
    for (let y = 1; y < height - 1; y++) for (let x = 2; x < half; x++) {
      if (grid[y][x] !== 'o' || protectedWater.has(y * half + x)) continue;
      const nearMainland = steps.some(([dx, dy]) => ['p', 'd'].includes(grid[y + dy]?.[x + dx]));
      if (nearMainland && random() < .55) grid[y][x] = 'h';
      else if (!nearMainland && seaNoise(x, y) > .73) grid[y][x] = 'e';
    }
    cutRiver(grid, rng(seed ^ 0x9e3779b9), sites);
    if (!decorateLand(grid, random, sites, hq, fortress)) return null;
    placeIsland(grid, sites, true, random() < .5);

    const west = (flip ? grid.slice().reverse() : grid).map(row => row.join(''));
    const terrain = west.map((row, y) => row + [...west[height - 1 - y]].reverse().join(''));
    const rotate = ({x, y}) => ({x: width - 1 - x, y: height - 1 - y});
    const orient = ({x, y}) => ({x, y: flip ? height - 1 - y : y});
    return {
      version: diagonalVersion, seed, width, height, terrain,
      headquarters: {friendly: orient(hq), enemy: rotate(orient(hq))},
      sites: [...sites, platform].flatMap(site => {
        const westSite = {...site, ...orient(site)};
        return [westSite, {...westSite, ...rotate(westSite), owner: site.owner === 'friendly' ? 'enemy' : site.owner}];
      }),
    };
  }
  // Movement rules used to check a layout (a subset of rules.js for the generated maps).
  const blockedFor = {
    infantry: id => id === 'o' || id === 'h' || id === 'r' || id === 'e',
    tank: id => id === 'o' || id === 'h' || id === 'r' || id === 'm' || id === 'e',
    ship: id => !(id === 'o' || id === 'h'),
    road: id => id !== 'd' && id !== 'b',
  };
  function reach(map, from, mover, crossing) {
    const index = (x, y) => y * map.width + x;
    const portAt = mover === 'ship'
      ? new Set(map.sites.filter(site => site.kind === 'port').map(({x, y}) => index(x, y)))
      : null;
    const seen = new Uint8Array(map.width * map.height);
    seen[index(from.x, from.y)] = 1;
    const queue = [from];
    for (const {x, y} of queue) {
      for (const [dx, dy] of steps) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
        if (crossing !== undefined && y !== crossing && (x < map.width / 2) !== (nx < map.width / 2)) continue;
        const key = index(nx, ny);
        if (seen[key] || (blockedFor[mover](map.terrain[ny][nx]) && !portAt?.has(key))) continue;
        seen[key] = 1;
        queue.push({x: nx, y: ny});
      }
    }
    const includes = ({x, y}) => x >= 0 && x < map.width && y >= 0 && y < map.height && seen[index(x, y)] === 1;
    return {includes, tiles: queue};
  }

  function landCrossings(map) {
    if (map?.version !== diagonalVersion) return [];
    const east = map.width / 2;
    return map.terrain.flatMap((row, y) => blockedFor.road(row[east - 1]) || blockedFor.road(row[east]) ? [] : [{x: east - 1, y}]);
  }

  function validateGeneratedMap(map, requireVehicleAccess = false) {
    if (!map || map.terrain.length !== map.height || map.terrain.some(row => row.length !== map.width)) return false;
    const {friendly, enemy} = map.headquarters;
    const onFoot = reach(map, friendly, 'infantry').includes;
    const byTank = reach(map, friendly, 'tank').includes;
    if (!onFoot(enemy) || !byTank(enemy)) return false;
    const platforms = map.sites.filter(site => site.kind === 'platform');
    const ports = map.sites.filter(site => site.kind === 'port');
    const diagonal = map.version === diagonalVersion;
    const hasPortsOnIslands = diagonal || map.version === islandPortVersion;
    const hasIslands = hasPortsOnIslands || map.version === islandVersion;
    if (diagonal) {
      const crossings = landCrossings(map);
      if (friendly.x > 6 || friendly.x + enemy.x !== map.width - 1 || friendly.y + enemy.y !== map.height - 1
        || Math.abs(friendly.y - enemy.y) < 12 || crossings.length !== 2
        || crossings[1].y - crossings[0].y < 9
        || !crossings.every(({y}) => reach(map, friendly, 'road', y).includes(enemy))
        || Math.abs(platforms[0]?.y - platforms[1]?.y) !== map.height - 3) return false;
    }
    if (map.sites.some(site => site.island !== undefined && (!hasIslands || site.island !== true))) return false;
    const islands = map.sites.filter(site => site.island);
    const islandKinds = hasPortsOnIslands ? ['city', 'depot', 'port'] : ['city', 'depot'];
    for (const site of map.sites) {
      const id = map.terrain[site.y][site.x];
      if (site.kind === 'platform') {
        if (id !== 'o' || site.owner !== 'neutral') return false;
        continue;
      }
      if (id !== 'p' && id !== 'd') return false;
      if (islands.includes(site)) {
        if (onFoot(site) || site.owner !== 'neutral' || !islandKinds.includes(site.kind)) return false;
      } else if (!onFoot(site) || (requireVehicleAccess && !byTank(site))) return false;
    }
    if (platforms.length && !ports.length) return false;
    const bySea = ports.length ? reach(map, ports[0], 'ship').includes : () => false;
    if (!ports.every(bySea) || !platforms.every(bySea)) return false;
    if ((map.version === navalVersion || hasIslands)
      && (platforms.length !== 2 || ports.filter(site => site.owner === 'neutral' && !site.island).length !== 2)) return false;
    if (hasIslands) {
      if (islands.length !== 2 * islandKinds.length || !islandKinds.every(kind =>
        islands.some(site => site.kind === kind && site.x < map.width / 2))) return false;
      for (const site of islands) {
        if (!islands.some(other => other.kind === site.kind && other.y === (diagonal ? map.height - 1 - site.y : site.y) && other.x === map.width - 1 - site.x)) return false;
        const {tiles} = reach(map, site, 'infantry');
        if (!islands.filter(other => (other.x < map.width / 2) === (site.x < map.width / 2))
          .every(other => tiles.some(tile => tile.x === other.x && tile.y === other.y))) return false;
        if (!tiles.some(land => steps.some(([dx, dy]) => {
          const water = {x: land.x + dx, y: land.y + dy};
          return isWater(map.terrain[water.y]?.[water.x]) && bySea(water);
        }))) return false;
      }
    }
    const kinds = side => map.sites.filter(site => site.owner === side).map(site => site.kind).sort().join();
    return kinds('friendly') === kinds('enemy') && kinds('friendly').includes('factory');
  }

  function generateMap(seed = Math.floor(Math.random() * 0x7fffffff)) {
    for (let tries = 0; tries < 400; tries++) {
      const map = attempt((seed + tries * 7919) >>> 0);
      if (map && validateGeneratedMap(map, true)) return {...map, seed};
    }
    throw new Error('map generation failed');
  }

  const api = {generateMap, validateGeneratedMap, landCrossings, mapVersion: diagonalVersion};
  if (typeof module !== 'undefined') module.exports = api;
  else self.MapGenerator = api;
})();
