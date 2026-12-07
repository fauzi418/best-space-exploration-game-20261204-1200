// Astra Surveyor — station upgrades: credits earned selling samples buy
// real capability at Gateway Station, so every detour home is a decision.
// Press 1 / 2 / 3 while docked. Each system has three tiers.
export const UPGRADES = [
  {
    id: 'engine',
    key: '1',
    name: 'Ion Engine',
    tiers: [
      { cost: 60, label: '+25% thrust, sips fuel', thrustMul: 1.25, fuelMul: 0.85 },
      { cost: 140, label: '+55% thrust, frugal burn', thrustMul: 1.55, fuelMul: 0.7 },
      { cost: 260, label: 'Double thrust, miserly burn', thrustMul: 2.0, fuelMul: 0.55 },
    ],
  },
  {
    id: 'shield',
    key: '2',
    name: 'Aegis Shield',
    tiers: [
      { cost: 50, label: '150 shield, faster regen', capacity: 150, regenMul: 1.6 },
      { cost: 120, label: '210 shield, hazard-hardened', capacity: 210, regenMul: 2.2 },
      { cost: 240, label: '300 shield, near-impervious', capacity: 300, regenMul: 3.0 },
    ],
  },
  {
    id: 'scanner',
    key: '3',
    name: 'Deep Scanner',
    tiers: [
      { cost: 70, label: 'Scan from further, 40% faster', rangeMul: 1.5, speedMul: 0.62 },
      { cost: 150, label: 'Long reach, twice as fast', rangeMul: 2.0, speedMul: 0.45 },
      { cost: 280, label: 'Survey at a glance', rangeMul: 2.6, speedMul: 0.3 },
    ],
  },
];

export function createUpgrades() {
  return { engine: 0, shield: 0, scanner: 0 };
}

// The live multipliers the physics and scan code read each frame.
export function upgradeEffects(levels) {
  const tier = (id) => (levels[id] > 0 ? UPGRADES.find((u) => u.id === id).tiers[levels[id] - 1] : null);
  const engine = tier('engine');
  const shield = tier('shield');
  const scanner = tier('scanner');
  return {
    thrustMul: engine ? engine.thrustMul : 1,
    fuelMul: engine ? engine.fuelMul : 1,
    shieldCapacity: shield ? shield.capacity : 100,
    shieldRegenMul: shield ? shield.regenMul : 1,
    scanRangeMul: scanner ? scanner.rangeMul : 1,
    scanSpeedMul: scanner ? scanner.speedMul : 1,
  };
}

// Buy the next tier of a system. Returns a log line, or null if the
// purchase cannot happen (maxed out or not enough credits).
export function buyUpgrade(levels, id, credits) {
  const def = UPGRADES.find((u) => u.id === id);
  const next = def.tiers[levels[id]];
  if (!next || credits < next.cost) return null;
  levels[id] += 1;
  return {
    cost: next.cost,
    text: `Installed ${def.name} Mk ${levels[id]} — ${next.label} (-${next.cost} credits).`,
  };
}

// Rows for the docked panel: what each key buys next, and whether the
// captain can afford it right now.
export function upgradePanelRows(levels, credits) {
  return UPGRADES.map((def) => {
    const level = levels[def.id];
    const next = def.tiers[level];
    const pips = '●'.repeat(level) + '○'.repeat(def.tiers.length - level);
    if (!next) return { key: def.key, text: `${def.name} ${pips} MAX`, afford: false };
    return {
      key: def.key,
      text: `${def.name} ${pips} → Mk ${level + 1}: ${next.label} · ${next.cost}¢`,
      afford: credits >= next.cost,
    };
  });
}
