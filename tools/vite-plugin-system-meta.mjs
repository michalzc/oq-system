import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';

const toJson = (source) => `${JSON.stringify(yaml.load(source), null, 2)}\n`;

export function systemMeta() {
  let publicDir;
  let srcDir;
  let langDir;
  let emittedAssets = [];

  const catalogFiles = async () => {
    try {
      return (await readdir(langDir)).filter((name) => /\.ya?ml$/.test(name));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  };

  const readAsset = async (fileName, path) => ({
    fileName,
    source: toJson(await readFile(path, 'utf8')),
  });

  return {
    name: 'system-meta',
    configResolved(config) {
      publicDir = config.publicDir ? resolve(config.root, config.publicDir) : null;
      srcDir = resolve(config.root, 'src');
      langDir = join(srcDir, 'lang');
    },
    async buildStart() {
      // Watch directories so new and deleted files also rebuild, and register all inputs before
      // validating so a failed build can recover on the next valid edit.
      if (publicDir) this.addWatchFile(publicDir);
      this.addWatchFile(join(srcDir, 'system.yaml'));
      this.addWatchFile(langDir);
      const catalogs = await catalogFiles();
      for (const name of catalogs) this.addWatchFile(join(langDir, name));
      const pendingAssets = [await readAsset('system.json', join(srcDir, 'system.yaml'))];
      for (const name of catalogs) {
        const fileName = `lang/${name.replace(/\.ya?ml$/, '.json')}`;
        pendingAssets.push(await readAsset(fileName, join(langDir, name)));
      }
      emittedAssets = pendingAssets;
    },
    generateBundle() {
      for (const asset of emittedAssets) this.emitFile({ type: 'asset', ...asset });
    },
  };
}
