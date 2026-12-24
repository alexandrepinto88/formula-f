// Who the rivals are in a race: how good each one is (data/difficulty.json), its number and colour, the grid order.
export const RIVAL_PAINTS = ['#d00414', '#0a3fd0', '#eef0f3', '#5a14b8', '#ffc400', '#07873a', '#ff7a00', '#12b5c9', '#ff5fa8', '#2a2f3a', '#8a5a2b'];

// D: data/difficulty.json; pace: makePace on this track; count: how many rivals; taken: the player's number
export function makeField({ D, level, vehicle, pace, count, taken, rnd }) {
  const L = D.levels[level], [hi, lo] = vehicle === 'truck' && L.truckSkill || L.skill, nums = [];
  while (nums.length < count) { const n = 1 + Math.floor(rnd() * 99); if (n !== taken && !nums.includes(n)) nums.push(n); } // never two alike
  const field = nums.map((num, i) => {
    const u = count > 1 ? i / (count - 1) : .5, skill = hi + (lo - hi) * u;
    return { num, skill, plan: pace.at(skill), grid: u + (rnd() + rnd() - 1) * .35 };
  });
  field.sort((a, b) => a.grid - b.grid); // the fastest tend to start in front, but not always
  field.forEach((f, i) => { f.colour = RIVAL_PAINTS[(i * 4 + (i / RIVAL_PAINTS.length | 0)) % RIVAL_PAINTS.length]; });
  return { L, field };
}
