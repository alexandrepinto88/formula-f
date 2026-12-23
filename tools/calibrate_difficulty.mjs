// Works out each level's skill range in data/difficulty.json from its target lap times at Interlagos (F1, dry).
//   node --import ./tools/three-loader.mjs tools/calibrate_difficulty.mjs
import fs from 'node:fs';
import { buildTrack } from '../src/engine/track.js';
import { makePace } from '../src/engine/pace.js';

const J = f => JSON.parse(fs.readFileSync(f)), D = J('data/difficulty.json'), trk = buildTrack(J('data/tracks/interlagos-v1.json').game), veh = J('data/vehicles/f1.json');
let text = fs.readFileSync('data/difficulty.json', 'utf8');
for (const [id, L] of Object.entries(D.levels)) {
  const pace = makePace(trk, veh, 1, L.line), skill = L.interlagos.map(t => { let a = .04, b = 1.3; for (let n = 0; n < 30; n++) { const m = (a + b) / 2; if (pace.at(m).t > t) a = m; else b = m; } return +((a + b) / 2).toFixed(4); });
  text = text.replace(new RegExp(`("${id}": \\{[^}]*?"skill": )\\[[^\\]]*\\]`), `$1[${skill.join(', ')}]`); console.log(id, L.interlagos, '->', skill, skill.map(k => pace.at(k).t.toFixed(2)));
}
fs.writeFileSync('data/difficulty.json', text);
