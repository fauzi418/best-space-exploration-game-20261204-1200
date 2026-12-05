// Astra Surveyor — configuration: the numbers that make a route a decision.
// Fuel burns on thrust, the mission clock never stops, and every survey
// costs a little power. Tune here, nowhere else.
export const CONFIG = {
  worldRadius: 5200, // playable space is a disc this wide (px)
  missionSeconds: 600, // 10:00 on the mission clock
  ship: {
    thrust: 260, // px/s^2
    maxSpeed: 420, // px/s
    drag: 0.12, // gentle space drag, per second
    radius: 14,
    fuelCapacity: 100,
    thrustFuelPerSecond: 7,
    scanFuelCost: 2,
    shieldCapacity: 100,
    shieldRegenPerSecond: 2,
    collisionDamage: 18,
  },
  scan: {
    range: 150, // must be this close to a body to scan it
    holdSeconds: 1.2, // hold the scan to complete it
  },
  station: {
    refuelPerSecond: 25,
    dockRange: 190,
  },
  gravity: {
    starPull: 26000, // star gravity strength (px^3/s^2)
    planetPull: 5200, // big-planet gravity strength
    minDistance: 60, // avoid divide-by-zero near a centre
  },
  scoring: {
    planetSurvey: 100,
    anomalySurvey: 150,
    hazardBonus: 50, // extra for surveying a hazardous world
    timeBonusPerSecond: 2, // leftover clock when the survey is complete
    sampleValue: 25, // credits earned per sample sold at the station
  },
};

// The bodies of the Veyra Reach system. Original names, original worlds.
// orbitRadius: distance from the star. size: drawn radius. hazard: what it
// costs to linger close ('' means safe). blurb: what the log says on survey.
export const PLANETS = [
  { name: 'Cinder', type: 'Lava world', orbitRadius: 620, size: 34, color: '#e2583e', atmosphere: '#ff9a3c', speed: 0.021, hazard: 'heat', hazardDrain: 6, blurb: 'Rivers of molten rock under a sulphur sky. Heat shields held.' },
  { name: 'Verdant', type: 'Ocean world', orbitRadius: 980, size: 46, color: '#2e9e6b', atmosphere: '#7fe0b2', speed: 0.016, hazard: '', hazardDrain: 0, blurb: 'Endless teal seas. Biosigns flicker in the shallows.' },
  { name: 'Dustfall', type: 'Desert world', orbitRadius: 1380, size: 40, color: '#d9a05b', atmosphere: '#f2d09a', speed: 0.012, hazard: 'storm', hazardDrain: 4, blurb: 'Dune seas and glass storms. Ancient riverbeds, long dry.' },
  { name: 'Glaciem', type: 'Ice world', orbitRadius: 1820, size: 42, color: '#bfe6f5', atmosphere: '#e8f7ff', speed: 0.0095, hazard: '', hazardDrain: 0, blurb: 'Frozen methane lakes. Something glints under the ice.' },
  { name: 'Thistledown', type: 'Ringed giant', orbitRadius: 2340, size: 78, color: '#c98f5f', atmosphere: '#e8c39a', speed: 0.0075, hazard: '', hazardDrain: 0, blurb: 'A giant wearing a crown of ice and stone. Rings sing on the radio.' },
  { name: 'Ferrum', type: 'Metal world', orbitRadius: 2920, size: 36, color: '#9aa3ad', atmosphere: '#d7dde3', speed: 0.006, hazard: 'radiation', hazardDrain: 5, blurb: 'A stripped iron core, rich in ore. Radiation hums in the dark.' },
  { name: 'Hollow', type: 'Asteroid field', orbitRadius: 3480, size: 30, color: '#8a7a68', atmosphere: '#b8a88f', speed: 0.005, hazard: 'debris', hazardDrain: 3, blurb: 'A shattered moon, still falling apart. Ore everywhere, if you dare.' },
  { name: 'Nyx', type: 'Dark world', orbitRadius: 4120, size: 44, color: '#5b5f8a', atmosphere: '#8f93c9', speed: 0.004, hazard: '', hazardDrain: 0, blurb: 'A world that never sees its sun. Quiet. Too quiet.' },
];

// Free-floating points of interest beyond the planets.
export const ANOMALIES = [
  { name: 'Derelict Kestrel', type: 'Derelict ship', x: 1500, y: -1900, blurb: 'A lost survey ship, adrift for decades. Her logs are intact.' },
  { name: 'Comet Veyra-9', type: 'Comet', x: -2600, y: 2400, blurb: 'A dirty snowball from the deep dark, trailing blue fire.' },
  { name: 'The Whisper', type: 'Signal source', x: 3300, y: 1500, blurb: 'A repeating signal in no known language. It counts down.' },
];
