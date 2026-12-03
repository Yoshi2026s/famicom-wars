const UnitCombatEffects = (() => {
  // The cadence is in milliseconds from the start of the weapon cue. The two
  // surfaces describe the visible material on a hit and on the final loss.
  const choreography = {
    infantry:   {cadence: [0, 84, 168], round: 'bullet', muzzle: 'pin', color: '#ffdb98', hit: 'dust', loss: 'cloth', size: .55},
    scout:      {cadence: [0, 52, 104, 156, 208, 260], round: 'tracer', muzzle: 'fan', color: '#ffed8f', hit: 'gravel', loss: 'wheel', size: .7},
    support:    {cadence: [0], round: 'rocket', muzzle: 'vent', color: '#ffc483', arc: .17, hit: 'vent', loss: 'spring', size: .82},
    tank:       {cadence: [0], round: 'shell', muzzle: 'ring', color: '#ffae65', hit: 'track', loss: 'track', size: 1.03},
    artillery:  {cadence: [0], round: 'shell', muzzle: 'ring', color: '#ffd184', arc: .28, hit: 'gravel', loss: 'carriage', size: 1.16},
    rocket:     {cadence: [0, 100, 200], round: 'rocket', muzzle: 'flare', color: '#ff985b', arc: .22, hit: 'ember', loss: 'rack', size: 1},
    antiair:    {cadence: [0, 46, 92, 138, 184, 230], round: 'tracer', muzzle: 'fan', color: '#f7ffa5', hit: 'shard', loss: 'shard', size: .81},
    helicopter: {cadence: [0, 130], round: 'rocket', muzzle: 'vent', color: '#f9ce82', arc: .075, hit: 'rotor', loss: 'rotor', size: .88},
    fighter:    {cadence: [120], round: 'missile', muzzle: 'needle', color: '#a7edff', arc: .09, hit: 'vapor', loss: 'wing', size: .86},
    bomber:     {cadence: [65, 192], round: 'bomb', muzzle: 'drop', color: '#fff4d0', hit: 'ember', loss: 'engine', size: 1.32},
    patrol:     {cadence: [0, 87, 174, 261], round: 'tracer', muzzle: 'fan', color: '#ffce91', hit: 'foam', loss: 'foam', size: .72},
    destroyer:  {cadence: [34], round: 'missile', muzzle: 'vent', color: '#f1debb', arc: .13, hit: 'spray', loss: 'hull', size: 1},
    battleship: {cadence: [0, 145], round: 'shell', muzzle: 'ring', color: '#ffb06d', hit: 'hull', loss: 'magazine', size: 1.5},
    antitank:   {cadence: [20], round: 'missile', muzzle: 'flare', color: '#ffce9d', arc: .04, hit: 'cloth', loss: 'tube', size: .68},
    heavytank:  {cadence: [0], round: 'shell', muzzle: 'ring', color: '#fff2b3', hit: 'plate', loss: 'turret', size: 1.42},
    drone:      {cadence: [46], round: 'missile', muzzle: 'needle', color: '#c5a9ff', arc: .06, hit: 'electric', loss: 'electric', size: .65},
    submarine:  {cadence: [43], round: 'torpedo', muzzle: 'water', color: '#8eece5', hit: 'bubble', loss: 'bubble', size: .94},
    mortar:     {cadence: [0], round: 'shell', muzzle: 'drop', color: '#fff0b1', arc: .34, hit: 'gravel', loss: 'tube', size: .61},
    samlauncher:{cadence: [140], round: 'missile', muzzle: 'flare', color: '#c5ebff', arc: .31, hit: 'electric', loss: 'rack', size: 1.13},
    cruiser:    {cadence: [92], round: 'missile', muzzle: 'flare', color: '#b2ecff', arc: .23, hit: 'hull', loss: 'spray', size: 1.17},
    striker:    {cadence: [0, 72], round: 'missile', muzzle: 'flare', color: '#ffd19c', arc: .04, hit: 'shard', loss: 'wing', size: 1.08},
    apc:        {cadence: [], hit: 'skirt', loss: 'axle', size: .96},
    transportheli: {cadence: [], hit: 'drive', loss: 'blade', size: 1.04},
    landingcraft: {cadence: [], hit: 'ramp', loss: 'wash', size: 1.25},
  };

  // [shape, color, sideways travel, rise, drop]. Distances use CSS pixels at
  // unit scale; large or small subjects adjust the same material accordingly.
  const materials = {
    dust:     ['cloud', '#c0a68e', 27, 12, -6],
    gravel:   ['stone', '#c4a17d', 35, 25, 18],
    cloth:    ['ribbon', '#b3a589', 31, 24, 15],
    wheel:    ['wheel', '#b7a48c', 54, 29, 30],
    vent:     ['cloud', '#c7d6d7', 24, 40, -15],
    spring:   ['ribbon', '#e9c898', 43, 46, 20],
    track:    ['stone', '#ffb77b', 50, 19, 20],
    plate:    ['plate', '#e8f1fa', 40, 25, 27],
    turret:   ['plate', '#ffd5a7', 34, 69, 35],
    carriage: ['plate', '#d2bbb0', 42, 55, 21],
    ember:    ['spark', '#ff912f', 35, 43, -9],
    rack:     ['spark', '#ffbd7e', 50, 67, 16],
    shard:    ['plate', '#ffdeab', 46, 35, 23],
    rotor:    ['ribbon', '#d1e5dc', 59, 14, 45],
    vapor:    ['cloud', '#eef6ff', 49, 22, 9],
    wing:     ['plate', '#e4f1fa', 60, 30, 48],
    engine:   ['spark', '#ffb667', 41, 48, 44],
    foam:     ['droplet', '#c9fbff', 57, 17, 10],
    spray:    ['droplet', '#b3edf7', 36, 63, 17],
    hull:     ['plate', '#a9d7e3', 43, 46, 31],
    magazine: ['spark', '#ffd186', 66, 72, 28],
    tube:     ['ribbon', '#d6c883', 39, 41, 25],
    electric: ['spark', '#c9b8ff', 36, 33, 15],
    bubble:   ['bubble', '#a8eaff', 31, 36, -42],
    skirt:    ['plate', '#c5cdd0', 47, 18, 18],
    axle:     ['wheel', '#9ba7ac', 61, 25, 35],
    drive:    ['spark', '#ffe0a1', 45, 26, 35],
    blade:    ['ribbon', '#c8d9e1', 77, 45, 51],
    ramp:     ['plate', '#dfc19e', 33, 35, 46],
    wash:     ['droplet', '#d0f7f8', 69, 43, 29],
  };

  const profile = kind => choreography[kind] ?? choreography.tank;

  function launch(layer, spec, x, y, delay, angle) {
    const flash = document.createElement('i');
    flash.className = 'weapon-flash';
    flash.dataset.shape = spec.muzzle;
    flash.style.setProperty('--x', x * 100 + '%');
    flash.style.setProperty('--y', y * 100 + '%');
    flash.style.setProperty('--wait', delay + 'ms');
    flash.style.setProperty('--facing-angle', angle + 'rad');
    flash.style.setProperty('--energy', spec.color);
    flash.style.setProperty('--weight', spec.size);
    layer.append(flash);
  }

  function impact(layer, spec, {fatal, deflected, damage, direction}) {
    const surface = fatal ? spec.loss : deflected ? 'plate' : spec.hit;
    const [shape, color, spread, rise, drop] = materials[surface];
    const quantity = fatal ? 16 : deflected ? 5 : Math.min(11, 5 + damage);
    const mass = spec.size * (fatal ? 1.2 : 1);
    const debris = document.createDocumentFragment();
    for (let index = 0; index < quantity; index++) {
      const piece = document.createElement('i');
      const sign = deflected ? -direction : index % 2 ? -1 : 1;
      const offset = .35 + (index * 7 % 13) / 16;
      piece.dataset.shape = shape;
      piece.className = 'unit-fragment';
      piece.style.cssText = `--dx:${Math.round(sign * spread * offset * mass)}px;--lift:${-Math.round(rise * offset * mass)}px;`
        + `--drop:${Math.round(drop * offset * mass)}px;--turn:${sign * (115 + index * 31)}deg;`
        + `--width:${Math.round((3 + index % 5) * mass)}px;--tint:${color};--wait:${(index % 5) * (fatal ? 28 : 12)}ms;`
        + `--life:${(fatal ? 605 : 345) + (index % 4) * 53}ms`;
      debris.append(piece);
    }
    layer.replaceChildren(debris);
  }

  return {profile, choreography, launch, impact};
})();

if (typeof module !== 'undefined') module.exports = UnitCombatEffects;
