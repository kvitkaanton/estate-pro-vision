// Copies projects/<id> (without the heavy source/ passes) into public/projects/<id> for Vite.
// PROJECT=<id> npm run build   ->  a build that contains only that client project.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const src = join(root, 'projects');
const dst = join(root, 'public', 'projects');
const only = process.env.PROJECT;

rmSync(dst, { recursive: true, force: true });
mkdirSync(dst, { recursive: true });

const ids = readdirSync(src).filter((d) => statSync(join(src, d)).isDirectory() && (!only || d === only));
if (only && !ids.length) {
  console.error(`sync-project: projects/${only} not found`);
  process.exit(1);
}
for (const id of ids) {
  if (!existsSync(join(src, id, 'project.json'))) continue;
  cpSync(join(src, id), join(dst, id), {
    recursive: true,
    filter: (p) => !p.includes(`${id}/source`) && !p.endsWith('.DS_Store'),
  });
  console.log(`sync-project: ${id}`);
}
