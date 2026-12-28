import { mkdir, readdir, readFile, readlink, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export async function writeProjectFile(root, name, content) {
  const path = join(root, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

export async function atomicWrite(path, content) {
  const temporary = `${path}.tmp-${process.pid}`;
  await writeFile(temporary, content);
  await rename(temporary, path);
}

export async function snapshotDirectory(directory, prefix = '') {
  const entries = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) entries.push([name, `symlink:${await readlink(path)}`]);
    else if (entry.isDirectory()) entries.push(...(await snapshotDirectory(path, name)));
    else entries.push([name, await readFile(path)]);
  }
  return entries.sort(([left], [right]) => left.localeCompare(right));
}
