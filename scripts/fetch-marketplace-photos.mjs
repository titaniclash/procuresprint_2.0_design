// Downloads every remote marketplace photo listed in public/assets/img/marketplace/photos.js into that folder
// and marks it local, so the prototype no longer depends on Pexels. Run: npm run photos
import { readFile, writeFile } from 'node:fs/promises';
import vm from 'node:vm';

const dir = new URL('../public/assets/img/marketplace/', import.meta.url);
const manifest = new URL('photos.js', dir);
let src = await readFile(manifest, 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(src, sandbox);
const photos = sandbox.window.CAT_PHOTOS;

for (const [id, p] of Object.entries(photos)) {
  if (p.local || !p.url) continue;
  const res = await fetch(p.url);
  if (!res.ok) { console.warn(`${id}: ${res.status} from ${p.url} (left remote)`); continue; }
  await writeFile(new URL(p.file, dir), Buffer.from(await res.arrayBuffer()));
  src = src.replace(new RegExp(`('${id}': \\{ file: '[^']+', local: )false`), '$1true');
  console.log(`${id}: saved ${p.file}`);
}
await writeFile(manifest, src);
