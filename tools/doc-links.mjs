// Static checks for documentation relative links, heading anchors, Foundry source references and line width.
// Pure Node code, runnable without Foundry; references into foundry-dev-docs or foundryvtt-api are skipped when
// those dev-shell symlinks are absent.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const SKIPPED_DIRECTORIES = new Set([
  '.claude',
  '.dev',
  '.direnv',
  '.git',
  '.opencode',
  'backlog',
  'build',
  'dist',
  'foundryvtt-data',
  'node_modules',
  'temp',
]);
const DEV_ONLY_ROOTS = new Set(['foundry-dev-docs', 'foundryvtt-api']);
const EXTERNAL_LINK = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const MARKDOWN_LINK = /!?\[([^\]]*)\]\(([^)\n]+)\)/g;
const INLINE_CODE = /(`+)([^`\n]*?)\1/g;
const FENCE = /^\s*(`{3,}|~{3,})/;
const FOUNDRY_REFERENCE =
  /^((?:client|common|public|dist)\/[\w./()-]+\.(?:mjs|js|css|json|hbs|html)|templates\/[\w./()-]+\.(?:hbs|html))(?::(\d+)(?:-(\d+))?)?$/;

const MAX_COLUMNS = 120;
/** Text the Backlog.md CLI writes and rewrites. */
const MANAGED_BLOCK = /<!-- BACKLOG\.MD GUIDELINES START -->[\s\S]*?<!-- BACKLOG\.MD GUIDELINES END -->/g;
const LINE_PREFIX = /^\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+)?/;

function maskFencedCode(text) {
  const lines = text.split('\n');
  let fence = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (fence) {
      const closed = line.trim().startsWith(fence);
      lines[index] = ' '.repeat(line.length);
      if (closed) fence = null;
      continue;
    }
    const opening = line.match(FENCE);
    if (opening) {
      fence = opening[1];
      lines[index] = ' '.repeat(line.length);
    }
  }
  return lines.join('\n');
}

function maskInlineCode(text) {
  return text.replace(INLINE_CODE, (match) => match.replace(/[^\n]/g, ' '));
}

export function parseLinkTarget(raw) {
  const target = raw.trim();
  if (target.startsWith('<')) {
    const end = target.indexOf('>');
    return end === -1 ? target : target.slice(1, end);
  }
  const titleStart = target.search(/\s+(?:"[^"]*"|'[^']*'|\([^)]*\))\s*$/);
  return titleStart === -1 ? target : target.slice(0, titleStart);
}

export function headingSlug(heading) {
  return heading
    .replace(/<[^>]*>/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
}

function headingAnchors(text) {
  const anchors = new Set();
  const seen = new Map();
  for (const match of maskFencedCode(text).matchAll(/^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)) {
    const base = headingSlug(match[1]);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  return anchors;
}

export function findDocumentationFiles(root) {
  const files = [];
  const visit = (directory) => {
    const path = directory ? join(root, directory) : root;
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = directory ? `${directory}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(entry.name)) visit(child);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        files.push(child);
      }
    }
  };
  visit('');
  return files.sort();
}

function checkAnchor(diagnostics, file, targetFile, anchor, raw) {
  if (!targetFile.toLowerCase().endsWith('.md')) return;
  let decoded;
  try {
    decoded = decodeURIComponent(anchor);
  } catch {
    decoded = anchor;
  }
  if (!headingAnchors(readFileSync(targetFile, 'utf8')).has(decoded.toLowerCase())) {
    diagnostics.push(`${file}: ${raw}: missing heading anchor '#${decoded}'`);
  }
}

function checkFoundryReference(diagnostics, file, ref, foundryRoot) {
  const match = ref.match(FOUNDRY_REFERENCE);
  if (!match) return;
  const [, path, startText, endText] = match;
  const target = join(foundryRoot, path);
  if (!existsSync(target)) {
    diagnostics.push(`${file}: ${ref}: missing Foundry source ${path}`);
    return;
  }
  if (!startText) return;
  const source = readFileSync(target, 'utf8');
  const lineCount = source.split('\n').length - (source.endsWith('\n') ? 1 : 0);
  const start = Number(startText);
  const end = Number(endText ?? startText);
  if (start < 1 || end < start || end > lineCount) {
    diagnostics.push(`${file}: ${ref}: lines outside ${path} (${lineCount} lines)`);
  }
}

/** Lines that are too long and have a space to wrap at. Headings and table rows cannot be wrapped. */
function checkLineWidth(diagnostics, file, withoutFences) {
  const prose = withoutFences.replace(MANAGED_BLOCK, (match) => match.replace(/[^\n]/g, ''));
  prose.split('\n').forEach((line, index) => {
    const text = line.trimEnd();
    if (text.length <= MAX_COLUMNS || /^\s*(?:\||#)/.test(text)) return;
    if (/\s/.test(text.replace(LINE_PREFIX, ''))) {
      diagnostics.push(`${file}:${index + 1}: longer than ${MAX_COLUMNS} columns; wrap it`);
    }
  });
}

export function checkDocumentation(root, { foundryRoot = join(root, 'foundryvtt-api') } = {}) {
  const diagnostics = [];
  const hasFoundrySources = existsSync(foundryRoot);
  for (const file of findDocumentationFiles(root)) {
    const source = readFileSync(join(root, file), 'utf8');
    const withoutFences = maskFencedCode(source);
    checkLineWidth(diagnostics, file, withoutFences);
    const withoutCode = maskInlineCode(withoutFences);
    for (const match of withoutCode.matchAll(MARKDOWN_LINK)) {
      const raw = parseLinkTarget(match[2]);
      if (!raw || EXTERNAL_LINK.test(raw)) continue;
      const hash = raw.indexOf('#');
      const pathPart = hash === -1 ? raw : raw.slice(0, hash);
      const anchor = hash === -1 ? null : raw.slice(hash + 1);
      if (!pathPart) {
        if (anchor) checkAnchor(diagnostics, file, join(root, file), anchor, raw);
        continue;
      }
      const targetFile = resolve(root, dirname(file), pathPart);
      if (!existsSync(targetFile)) {
        const relativeTarget = relative(root, targetFile).split(sep).join('/');
        if (!DEV_ONLY_ROOTS.has(relativeTarget.split('/')[0])) {
          diagnostics.push(`${file}: ${raw}: missing link target`);
        }
        continue;
      }
      if (anchor) checkAnchor(diagnostics, file, targetFile, anchor, raw);
    }
    if (!hasFoundrySources) continue;
    for (const match of withoutFences.matchAll(INLINE_CODE)) {
      checkFoundryReference(diagnostics, file, match[2].trim(), foundryRoot);
    }
  }
  return diagnostics;
}
