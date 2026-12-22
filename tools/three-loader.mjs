// Lets Node resolve the bare 'three' import to the vendored copy, like the browser's import map.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
const url = new URL('../vendor/three/three.module.min.js', ${JSON.stringify(import.meta.url)}).href;
export async function resolve(spec, ctx, next) { return spec === 'three' ? { url, shortCircuit: true } : next(spec, ctx); }
`));
