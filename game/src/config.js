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

// Our own Solar System, drawn the way NASA photographs it: cratered grey
// Mercury, cream-clouded Venus, blue Earth, rust-red Mars, banded Jupiter
// with its Great Red Spot, golden ringed Saturn, pale cyan Uranus and
// deep-blue Neptune — plus Ceres in the asteroid belt, Pluto with its
// bright heart, and Halley's Comet. Every surface is painted in canvas;
// no NASA imagery is used.
// orbitRadius: distance from the Sun. size: drawn radius. hazard: what it
// costs to linger close ('' means safe). blurb: what the log says on survey.
export const PLANETS = [
  { name: 'Mercury', type: 'Cratered iron world', orbitRadius: 620, size: 27, color: '#9c8e84', atmosphere: '#cbb9a6', speed: 0.024, moons: 0, hazard: 'solar heat', hazardDrain: 6, blurb: 'A grey, cratered iron ball baking beside the Sun. Caloris Basin confirmed.' },
  { name: 'Venus', type: 'Acid-cloud world', orbitRadius: 860, size: 41, color: '#e0b96f', atmosphere: '#f7e3ae', speed: 0.018, moons: 0, hazard: 'acid rain', hazardDrain: 4, blurb: 'Cream sulphuric clouds hide a crushing, furnace-hot surface.' },
  { name: 'Earth', type: 'Ocean world · home', orbitRadius: 1120, size: 43, color: '#2a6fd4', atmosphere: '#8fd8ff', speed: 0.014, moons: 1, hazard: '', hazardDrain: 0, blurb: 'Blue oceans, green continents, white weather. Home never looked better.' },
  { name: 'Mars', type: 'Rust-red desert', orbitRadius: 1420, size: 34, color: '#c1552e', atmosphere: '#f0b088', speed: 0.011, moons: 1, hazard: 'dust storm', hazardDrain: 3, blurb: 'Rust deserts, white polar caps, and Olympus Mons — tallest volcano known.' },
  { name: 'Jupiter', type: 'Banded gas giant', orbitRadius: 2080, size: 90, color: '#c8a06a', atmosphere: '#ecd9ae', speed: 0.007, moons: 4, hazard: 'radiation belt', hazardDrain: 4, blurb: 'Cream and rust bands. The Great Red Spot storm outlives empires.' },
  { name: 'Saturn', type: 'Ringed gas giant', orbitRadius: 2680, size: 78, color: '#c39a52', atmosphere: '#f4e6bc', speed: 0.0055, moons: 2, hazard: '', hazardDrain: 0, blurb: 'Pale gold giant wearing rings of shining ice, wide as worlds.' },
  { name: 'Uranus', type: 'Tilted ice giant', orbitRadius: 3280, size: 54, color: '#9fd8dd', atmosphere: '#d2f4f2', speed: 0.0042, moons: 2, hazard: '', hazardDrain: 0, blurb: 'Pale cyan and tipped on its side, rolling around the Sun.' },
  { name: 'Neptune', type: 'Deep-blue ice giant', orbitRadius: 3860, size: 52, color: '#2f5fd0', atmosphere: '#7fa8ff', speed: 0.0034, moons: 1, hazard: 'supersonic wind', hazardDrain: 3, blurb: 'Deep blue, dark storms, and the fastest winds in the Solar System.' },
];

// The three extra survey sites that complete the chart.
export const ANOMALIES = [
  { name: 'Ceres', type: 'Dwarf planet · asteroid belt', x: 1240, y: -1280, color: '#b0a294', blurb: 'Largest rock in the asteroid belt, bright salt spots shining.' },
  { name: 'Pluto', type: 'Dwarf planet · Kuiper belt', x: -3550, y: 2550, color: '#d9b48f', blurb: 'A tan dwarf world with a bright heart of nitrogen ice.' },
  { name: "Halley's Comet", type: 'Comet', x: 2850, y: -2350, color: '#bfefff', blurb: 'The famous visitor, trailing blue ion fire away from the Sun.' },
];
