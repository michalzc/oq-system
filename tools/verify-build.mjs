#!/usr/bin/env node
// Isolated build verification for the OpenQuest system.
//
// Adapted from foundry-dev's docs/examples/verify-build.mjs. It builds code and
// compiles packs into a temporary output directory, validates the built
// manifest's declared paths and the source/template/namespace references, and
// removes the temporary directory on success and failure. The live build/
// directory is never read or modified, so this is safe while a world runs.

import { spawnSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compilePack } from '@foundryvtt/foundryvtt-cli';
import { validatePackSources } from './pack-sources.mjs';
import { verifySourceReferences } from './system-references.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestName = 'system.json';
const REMOTE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

function packageDirectory(manifest, manifestFile) {
  if (manifest.type === 'system' || manifest.type === 'module') return `${manifest.type}s`;
  const name = manifestFile.replace(/^.*[\\/]/, '');
  if (name === 'system.json') return 'systems';
  if (name === 'module.json') return 'modules';
  return null;
}

function isInside(base, target) {
  const path = relative(base, target);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

function declaredPaths(manifest, manifestFile) {
  const paths = [];
  if (manifest.type != null && manifest.type !== 'system' && manifest.type !== 'module') {
    paths.push({ source: 'type', kind: 'file', problem: "must be 'system' or 'module'" });
  }
  const directory = packageDirectory(manifest, manifestFile);
  const ownPrefix = typeof manifest.id === 'string' && manifest.id && directory ? `${directory}/${manifest.id}/` : null;
  const add = (value, source, kind) => {
    if (typeof value !== 'string' || value === '') {
      paths.push({ source, kind, problem: 'must be a nonempty string' });
      return;
    }
    if (REMOTE.test(value)) return;
    let path = value.replace(/^\.\//, '');
    const namespace = path.match(/^(systems|modules)\/([^/]+)\//);
    if (namespace) {
      if (ownPrefix && path.startsWith(ownPrefix)) {
        path = path.slice(ownPrefix.length);
      } else {
        const expected = ownPrefix ? `expected ${ownPrefix}` : 'no package id or type is declared';
        paths.push({
          source,
          kind,
          problem: `references ${namespace[1]}/${namespace[2]}/ (${expected})`,
        });
        return;
      }
    }
    paths.push({ path, declared: value, source, kind });
  };
  const listField = (field) => {
    const value = manifest[field];
    if (value == null) return [];
    if (!Array.isArray(value)) {
      paths.push({ source: field, kind: 'file', problem: 'must be a list' });
      return [];
    }
    return value;
  };

  for (const field of ['scripts', 'esmodules']) {
    for (const [index, path] of listField(field).entries()) add(path, `${field}[${index}]`, 'file');
  }
  for (const [index, style] of listField('styles').entries()) {
    if (typeof style === 'string' || style === undefined || style === null) {
      add(style, `styles[${index}]`, 'file');
    } else if (typeof style === 'object' && !Array.isArray(style)) {
      add(style.src, `styles[${index}].src`, 'file');
    } else {
      paths.push({ source: `styles[${index}]`, kind: 'file', problem: 'must be a nonempty string' });
    }
  }
  for (const [index, language] of listField('languages').entries()) {
    const path = language && typeof language === 'object' && !Array.isArray(language) ? language.path : undefined;
    add(path, `languages[${index}].path`, 'file');
  }
  for (const [index, pack] of listField('packs').entries()) {
    const mapping = pack && typeof pack === 'object' && !Array.isArray(pack) ? pack : null;
    const path = mapping?.path ?? (typeof mapping?.name === 'string' ? `packs/${mapping.name}` : undefined);
    add(path, `packs[${index}].path`, 'directory');
    if (mapping && mapping.banner != null) add(mapping.banner, `packs[${index}].banner`, 'file');
  }
  if (manifest.background != null) add(manifest.background, 'background', 'file');
  if (manifest.quickstart != null) {
    if (typeof manifest.quickstart !== 'object' || Array.isArray(manifest.quickstart)) {
      paths.push({ source: 'quickstart', kind: 'file', problem: 'must be a mapping' });
    } else if (manifest.quickstart.world != null) {
      const world = manifest.quickstart.world;
      if (typeof world !== 'object' || Array.isArray(world)) {
        paths.push({ source: 'quickstart.world', kind: 'file', problem: 'must be a mapping' });
      } else {
        if (world.background != null) add(world.background, 'quickstart.world.background', 'file');
        if (world.cover != null) add(world.cover, 'quickstart.world.cover', 'file');
      }
    }
  }
  for (const [index, media] of listField('media').entries()) {
    const mapping = media && typeof media === 'object' && !Array.isArray(media) ? media : null;
    if (mapping) {
      add(mapping.url, `media[${index}].url`, 'file');
      if (mapping.thumbnail != null) add(mapping.thumbnail, `media[${index}].thumbnail`, 'file');
    } else {
      add(undefined, `media[${index}].url`, 'file');
    }
  }
  return paths;
}

export async function readBuiltManifest(outDir, manifestFile = manifestName) {
  const base = resolve(outDir);
  const manifestPath = resolve(base, manifestFile);
  if (!isInside(base, manifestPath)) {
    throw new Error(`built manifest ${manifestFile} is outside the output directory`);
  }
  let realBase;
  let resolvedManifest;
  try {
    realBase = await realpath(base);
    resolvedManifest = await realpath(manifestPath);
  } catch (error) {
    throw new Error(`cannot read built manifest ${manifestFile}: ${error.message}`, { cause: error });
  }
  if (!isInside(realBase, resolvedManifest)) {
    throw new Error(`built manifest ${manifestFile} points outside the output directory`);
  }
  let manifest;
  try {
    manifest = JSON.parse(await readFile(resolvedManifest, 'utf8'));
  } catch (error) {
    throw new Error(`cannot read built manifest ${manifestFile}: ${error.message}`, { cause: error });
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error(`built manifest ${manifestFile} is not a JSON object`);
  }
  return manifest;
}

// Checks the built manifest and returns the local paths it declares.
export async function verifyManifest(outDir, manifestFile = manifestName) {
  const base = resolve(outDir);
  const manifest = await readBuiltManifest(outDir, manifestFile);
  const realBase = await realpath(base);
  const verified = [];
  const problems = [];
  for (const { path, declared, source, kind, problem } of declaredPaths(manifest, manifestFile)) {
    if (problem) {
      problems.push(`${source}: ${problem}`);
      continue;
    }
    const target = resolve(base, path);
    if (!isInside(base, target)) {
      problems.push(`${source} (${declared}) is outside the output directory`);
      continue;
    }
    let resolved;
    try {
      resolved = await realpath(target);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        problems.push(`${source} (${declared}) is missing`);
        continue;
      }
      throw error;
    }
    if (!isInside(realBase, resolved)) {
      problems.push(`${source} (${declared}) points outside the output directory`);
      continue;
    }
    const info = await stat(resolved);
    const rightType = kind === 'directory' ? info.isDirectory() : info.isFile();
    if (!rightType) {
      problems.push(`${source} (${declared}) is not a ${kind}`);
      continue;
    }
    verified.push(path);
  }
  if (problems.length > 0) {
    throw new Error(`manifest ${manifestFile} has invalid paths:\n  ${problems.join('\n  ')}`);
  }
  return verified;
}

const RELEASE_FIELDS = ['url', 'manifest', 'download'];

export function releaseMetadataDiagnostics(manifest, tag) {
  if (typeof tag !== 'string' || tag.trim() === '') return ['release tag must be a nonempty string'];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return ['manifest must be a JSON object'];
  const trimmedTag = tag.trim();
  const expected = trimmedTag.replace(/^v/i, '');
  const diagnostics = [];
  const version = manifest.version;
  if (typeof version !== 'string' || version.trim() === '') {
    diagnostics.push('manifest version must be a nonempty string');
  } else if (version !== expected) {
    diagnostics.push(
      `manifest version '${version}' does not match release tag '${trimmedTag}' (expected '${expected}')`,
    );
  }
  for (const field of RELEASE_FIELDS) {
    const value = manifest[field];
    if (value === undefined || value === null) {
      diagnostics.push(`release metadata ${field} is missing`);
      continue;
    }
    if (typeof value !== 'string') {
      diagnostics.push(`release metadata ${field} must be a nonempty string`);
      continue;
    }
    const trimmed = value.trim();
    if (trimmed === '') {
      diagnostics.push(`release metadata ${field} is empty`);
      continue;
    }
    if (/^tbd$/i.test(trimmed)) {
      diagnostics.push(`release metadata ${field} is a placeholder ('${trimmed}')`);
      continue;
    }
    let url;
    try {
      url = new URL(trimmed);
    } catch {
      diagnostics.push(`release metadata ${field} '${trimmed}' is not a valid URL`);
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      diagnostics.push(`release metadata ${field} '${trimmed}' must be an http(s) URL`);
    }
  }
  return diagnostics;
}

export function verifyReleaseMetadata(manifest, tag) {
  const diagnostics = releaseMetadataDiagnostics(manifest, tag);
  if (diagnostics.length > 0) {
    throw new Error(`release metadata is invalid:\n  ${diagnostics.join('\n  ')}`);
  }
  return tag.trim().replace(/^v/i, '');
}

function parseArguments(argv, env) {
  let tag;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--tag') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) throw new Error('--tag requires a value');
      tag = value;
      index += 1;
    } else if (argument.startsWith('--tag=')) {
      tag = argument.slice('--tag='.length);
    } else {
      throw new Error(`unknown argument '${argument}'`);
    }
  }
  if (tag === undefined) {
    const envTag = env.RELEASE_TAG;
    if (typeof envTag === 'string' && envTag.trim() !== '') tag = envTag;
  }
  if (tag !== undefined) {
    tag = tag.trim();
    if (tag === '') throw new Error('release tag must be a nonempty string');
  }
  return { tag };
}

function runCodeBuild(projectRoot, outDir) {
  const viteCli = join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
  const env = { ...process.env };
  delete env.FOUNDRY_ADMIN_PASSWORD;
  delete env.FOUNDRY_ADMIN_USERNAME;
  const result = spawnSync(process.execPath, [viteCli, 'build', '--outDir', outDir, '--logLevel', 'warn'], {
    cwd: projectRoot,
    env,
    encoding: 'utf8',
  });
  if (result.error) throw new Error(`code build could not run: ${result.error.message}`);
  if (result.status !== 0) {
    const reason = result.signal ? `signal ${result.signal}` : `exit code ${result.status}`;
    const detail = [result.stdout, result.stderr]
      .filter((text) => text && text.trim() !== '')
      .map((text) => text.trimEnd())
      .join('\n');
    throw new Error(`code build failed with ${reason}${detail ? `\n${detail}` : ''}`);
  }
}

async function compilePacks(projectRoot, outDir, packs) {
  if (packs.length === 0) return;
  const realBase = await realpath(outDir);
  const packsDir = join(outDir, 'packs');
  let packsEntry;
  try {
    packsEntry = await lstat(packsDir);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (packsEntry?.isSymbolicLink()) throw new Error('packs build destination is a symlink');
  if (!packsEntry) {
    await mkdir(packsDir, { recursive: true });
  } else if (!packsEntry.isDirectory()) {
    throw new Error('packs build destination is not a directory');
  }
  if (!isInside(realBase, await realpath(packsDir))) {
    throw new Error('packs build destination is outside the temporary output');
  }
  for (const pack of packs) {
    const destination = resolve(outDir, ...pack.path.split('/'));
    const relativeDestination = relative(resolve(outDir), destination);
    if (
      relativeDestination === '' ||
      relativeDestination === '..' ||
      relativeDestination.startsWith(`..${sep}`) ||
      isAbsolute(relativeDestination)
    ) {
      throw new Error(`Refusing to compile ${pack.path} outside output directory ${outDir}`);
    }
    const name = pack.path.split('/').slice(1).join('/');
    let existing;
    try {
      existing = await lstat(destination);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (existing) {
      if (existing.isSymbolicLink()) throw new Error(`packs build destination for ${name} is a symlink`);
      if (!isInside(realBase, await realpath(destination))) {
        throw new Error(`packs build destination for ${name} is outside the temporary output`);
      }
      await rm(destination, { recursive: true, force: true });
    }
  }
  for (const pack of packs) {
    const name = pack.path.split('/').slice(1).join('/');
    const source = join(projectRoot, 'src', ...pack.path.split('/'));
    const destination = resolve(outDir, ...pack.path.split('/'));
    try {
      await compilePack(source, destination, { yaml: true, recursive: true, log: false });
    } catch (error) {
      throw new Error(`packs build failed for ${name}: ${error.message}`, { cause: error });
    }
  }
}

async function runVerification({ projectRoot, outDir, tag }) {
  const { packs, problems } = await validatePackSources(projectRoot);
  if (problems.length > 0) {
    throw new Error(`pack sources are invalid:\n  ${problems.join('\n  ')}`);
  }
  console.log('verify-build: code build');
  runCodeBuild(projectRoot, outDir);
  console.log('verify-build: packs build');
  await compilePacks(projectRoot, outDir, packs);
  const verified = await verifyManifest(outDir, manifestName);
  console.log(`verify-build: verified ${verified.length} manifest path(s) in ${manifestName}`);
  const diagnostics = await verifySourceReferences({ root: projectRoot, builtDir: outDir });
  if (diagnostics.length > 0) {
    throw new Error(`system references are invalid:\n  ${diagnostics.join('\n  ')}`);
  }
  if (tag !== undefined) {
    const manifest = await readBuiltManifest(outDir, manifestName);
    verifyReleaseMetadata(manifest, tag);
    console.log(`verify-build: release metadata matches ${tag}`);
  }
}

async function main() {
  let outDir;
  try {
    const { tag } = parseArguments(process.argv.slice(2), process.env);
    outDir = await mkdtemp(join(tmpdir(), 'oq-verify-build-'));
    await runVerification({ projectRoot: root, outDir, tag });
    console.log('verify-build: ok');
  } catch (error) {
    console.error(`verify-build: ${error.message}`);
    process.exitCode = 1;
  } finally {
    if (outDir) {
      try {
        await rm(outDir, { recursive: true, force: true });
      } catch (error) {
        console.error(`verify-build: could not remove temporary output: ${error.message}`);
        process.exitCode = 1;
      }
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
