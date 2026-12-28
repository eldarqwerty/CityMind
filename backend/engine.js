// Educational assumptions. Rates are percentage points, population is in people.
const percent = (x) => Math.max(0, Math.min(100, Math.round(x)));
const weekly = (day, offset) =>
  Math.sin(((day + offset) * 2 * Math.PI) / 7) -
  Math.sin((offset * 2 * Math.PI) / 7);
export function measure({ day, chosen, residents }) {
  const [homes, buses, park, solar, clinic] = [0, 1, 2, 3, 4].map((i) =>
    Number(chosen.includes(i)),
  );
  const population =
    residents + 4600 * homes + 300 * buses + 600 * park + 150 * clinic;
  const load = (population - 1248500) / 1000;
  const demand =
    100 + load * 0.18 + 2.4 * buses + 0.6 * clinic + weekly(day, 1);
  const energy = percent((100 * (92 + 6 * solar)) / demand);
  const traffic = percent(
    74 +
      8 * buses -
      2 * park +
      clinic -
      (0.72 * load) / (1 + 0.65 * buses) -
      3 * weekly(day, 0),
  );
  const air = percent(
    86 +
      7.5 * park +
      0.22 * (traffic - 74) +
      0.18 * (energy - 92) -
      0.08 * load +
      weekly(day, 2),
  );
  const care = percent(
    81 + 9 * clinic + 0.16 * (traffic - 74) - (0.42 * load) / (1 + clinic),
  );
  return [population, traffic, air, energy, care];
}
export function toggle(city, id) {
  const chosen = city.chosen.includes(id)
    ? city.chosen.filter((n) => n !== id)
    : [...city.chosen, id].sort();
  return { ...city, chosen };
}
export function tick(city) {
  const [, traffic, air, energy, care] = measure(city);
  // Net migration responds to quality of life and housing saturation.
  const growth = Math.round(
    34 +
      2 * (traffic - 74) +
      3 * (air - 86) +
      (energy - 92) +
      2 * (care - 81) -
      0.003 * (city.residents - 1248500),
  );
  return { ...city, day: city.day + 1, residents: city.residents + growth };
}
export function initial(chosen = []) {
  const past = Array.from({ length: 15 }, (_, i) =>
    measure({ chosen: [], day: i - 15, residents: 1248500 + 34 * (i - 15) }),
  );
  return { day: 0, residents: 1248500, chosen, past };
}
export function advance(city, days) {
  let current = city;
  for (let n = 0; n < days; n++) {
    const past = [...current.past.slice(-14), measure(current)];
    current = { ...tick(current), past };
  }
  return current;
}
export function snapshot(city, version) {
  const numbers = measure(city);
  return {
    version,
    day: city.day,
    chosen: city.chosen,
    numbers,
    history: [...city.past, numbers],
  };
}
export function compare(city, id, days) {
  let base = city,
    other = toggle(city, id);
  const timeline = [];
  for (let n = 0; n <= days; n++) {
    timeline.push({
      day: base.day,
      baseline: measure(base),
      scenario: measure(other),
    });
    base = tick(base);
    other = tick(other);
  }
  return {
    id,
    action: city.chosen.includes(id) ? "remove" : "apply",
    days,
    timeline,
  };
}
