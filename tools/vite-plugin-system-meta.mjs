import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import yaml from 'js-yaml';

function parseMapping(source, path, label, root) {
  const value = yaml.load(source);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    const shown = relative(root, path).split('\\').join('/');
    throw new Error(`${shown}: ${label} must be a YAML mapping`);
  }
  return value;
}

export function systemMeta() {
  let root = process.cwd();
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

  const readAsset = async (fileName, path, label) => {
    const value = parseMapping(await readFile(path, 'utf8'), path, label, root);
    return { fileName, source: `${JSON.stringify(value, null, 2)}\n` };
  };

  return {
    name: 'system-meta',
    configResolved(config) {
      root = resolve(config.root);
      publicDir = config.publicDir ? resolve(root, config.publicDir) : null;
      srcDir = resolve(root, 'src');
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
      const pendingAssets = [await readAsset('system.json', join(srcDir, 'system.yaml'), 'system manifest')];
      for (const name of catalogs) {
        const fileName = `lang/${name.replace(/\.ya?ml$/, '.json')}`;
        pendingAssets.push(await readAsset(fileName, join(langDir, name), 'language catalog'));
      }
      emittedAssets = pendingAssets;
    },
    generateBundle() {
      for (const asset of emittedAssets) this.emitFile({ type: 'asset', ...asset });
    },
  };
}
