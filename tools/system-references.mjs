// Static checks for the OQ system's namespace, template and preload references.
// These functions are pure so they can be tested in Node without Foundry.

import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import Handlebars from 'handlebars';
import yaml from 'js-yaml';

const TEMPLATE_EXTENSIONS = ['.hbs', '.handlebars', '.html'];
const TEMPLATE_COMMENT = /\{\{!--[\s\S]*?--\}\}|\{\{![\s\S]*?\}\}|<!--[\s\S]*?-->/g;
const JS_EXTENSIONS = ['.js', '.mjs', '.cjs'];
const isTemplateFile = (name) => TEMPLATE_EXTENSIONS.some((extension) => name.endsWith(extension));
const isJsFile = (name) => JS_EXTENSIONS.some((extension) => name.endsWith(extension));

export function maskTemplateComments(text) {
  return text.replace(TEMPLATE_COMMENT, (comment) => comment.replace(/[^\n]/g, ' '));
}

export function maskJsComments(text) {
  const chars = [...text];
  let i = 0;
  const mask = (start, end) => {
    for (let index = start; index < end; index += 1) {
      if (chars[index] !== '\n' && chars[index] !== '\r') chars[index] = ' ';
    }
  };
  while (i < chars.length) {
    const char = chars[i];
    const next = chars[i + 1];
    if (char === '/' && next === '/') {
      const start = i;
      while (i < chars.length && chars[i] !== '\n') i += 1;
      mask(start, i);
      continue;
    }
    if (char === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < chars.length && !(chars[i] === '*' && chars[i + 1] === '/')) i += 1;
      i = Math.min(chars.length, i + 2);
      mask(start, i);
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      const quote = char;
      i += 1;
      while (i < chars.length) {
        if (chars[i] === '\\') {
          i += 2;
        } else if (chars[i] === quote) {
          i += 1;
          break;
        } else {
          i += 1;
        }
      }
      continue;
    }
    i += 1;
  }
  return chars.join('');
}

function maskSourceComments(path, text) {
  if (TEMPLATE_EXTENSIONS.some((extension) => path.endsWith(extension))) return maskTemplateComments(text);
  if (JS_EXTENSIONS.some((extension) => path.endsWith(extension))) return maskJsComments(text);
  return maskJsComments(maskTemplateComments(text));
}

function parseStringLiteral(raw) {
  const expr = raw.trim();
  if (expr.length < 2) return null;
  const quote = expr[0];
  if (!["'", '"', '`'].includes(quote) || expr[expr.length - 1] !== quote) return null;
  const body = expr.slice(1, -1);
  if (quote === '`' && body.includes('${')) return { kind: 'template', value: body };
  if (quote !== '`') {
    for (let i = 0; i < body.length; i += 1) {
      if (body[i] === '\\') i += 1;
      else if (body[i] === quote) return null;
    }
  }
  const value = body.replace(/\\(.)/g, (_, escaped) => {
    if (escaped === 'n') return '\n';
    if (escaped === 'r') return '\r';
    if (escaped === 't') return '\t';
    return escaped;
  });
  return { kind: 'string', value };
}

function extractCallArguments(text, openParenIndex) {
  const args = [];
  let current = '';
  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let sawComma = false;
  let i = openParenIndex + 1;
  while (i < text.length) {
    const char = text[i];
    if (char === "'" || char === '"' || char === '`') {
      const start = i;
      const quote = char;
      i += 1;
      while (i < text.length) {
        if (text[i] === '\\') i += 2;
        else if (text[i] === quote) {
          i += 1;
          break;
        } else i += 1;
      }
      current += text.slice(start, i);
      continue;
    }
    if (char === '(') paren += 1;
    else if (char === ')') {
      if (paren === 0 && bracket === 0 && brace === 0) {
        if (current.trim() !== '' || sawComma) args.push(current.trim());
        return args;
      }
      paren -= 1;
    } else if (char === '[') bracket += 1;
    else if (char === ']') bracket -= 1;
    else if (char === '{') brace += 1;
    else if (char === '}') brace -= 1;
    else if (char === ',' && paren === 0 && bracket === 0 && brace === 0) {
      args.push(current.trim());
      current = '';
      sawComma = true;
      i += 1;
      continue;
    }
    current += char;
    i += 1;
  }
  return null;
}

function callsOf(text, regex) {
  const calls = [];
  for (const match of text.matchAll(regex)) {
    const openIndex = match.index + match[0].lastIndexOf('(');
    calls.push({ match, args: extractCallArguments(text, openIndex) });
  }
  return calls;
}

function isVerifiedNamespaceExpression(expr) {
  return /^(?:CONFIG\.OQ\.|OQ\.|CONFIG\.)?SYSTEM_ID$/.test(expr.trim());
}

function isVerifiedSettingIdExpression(expr) {
  return /^(?:[A-Za-z_$][\w$]*\.)*settingId$/.test(expr.trim());
}

function namespaceAllowed(manifestId, namespace, method, externalReadNamespaces) {
  return namespace === manifestId || (method === 'get' && externalReadNamespaces.has(namespace));
}

function checkNamespaceExpression(raw) {
  const expr = raw.trim();
  const parsed = parseStringLiteral(expr);
  if (!parsed) {
    if (isVerifiedNamespaceExpression(expr)) return { kind: 'verified' };
    return { kind: 'unrecognized', expr };
  }
  if (parsed.kind === 'string') return { kind: 'literal', value: parsed.value };
  const match = /^\$\{([^{}]+)\}$/.exec(parsed.value.trim());
  if (match) {
    if (isVerifiedNamespaceExpression(match[1])) return { kind: 'verified' };
    return { kind: 'unrecognized', expr };
  }
  return { kind: 'unrecognized', expr };
}

export function systemIdDiagnostics({ manifestId, sources }) {
  const diagnostics = [];
  const declaration = /\b(?:const|let|var)\s+SYSTEM_ID\s*=\s*([^;\n]+)/g;
  let found = false;
  for (const { path, text } of sources) {
    const masked = maskJsComments(text);
    for (const match of masked.matchAll(declaration)) {
      found = true;
      const raw = match[1].trim();
      const parsed = parseStringLiteral(raw);
      if (parsed?.kind !== 'string') {
        diagnostics.push(`${path}: SYSTEM_ID must be a string literal '${manifestId}'`);
      } else if (parsed.value !== manifestId) {
        diagnostics.push(`${path}: SYSTEM_ID is '${parsed.value}', expected '${manifestId}'`);
      }
    }
  }
  if (!found) diagnostics.push(`no SYSTEM_ID declaration found (expected '${manifestId}')`);
  return diagnostics;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolvesTemplate(template, existing) {
  if (!template.includes('${')) return existing.includes(template);
  const pattern = new RegExp(
    `^${template
      .split(/\$\{[^}]*\}/)
      .map(escapeRegExp)
      .join('[^/]+')}$`,
  );
  return existing.some((file) => pattern.test(file));
}

export function templateReferenceDiagnostics({ sources, templateFiles }) {
  const diagnostics = [];
  const reference = /['"`]systems\/([\w-]+)\/templates\/([^'"`]*)['"`]/g;
  for (const { path, text } of sources) {
    const masked = maskSourceComments(path, text);
    for (const match of masked.matchAll(reference)) {
      const [, id, template] = match;
      const after = masked.slice(match.index + match[0].length);
      if (/^\s*\+/.test(after)) {
        diagnostics.push(
          `${path}: template systems/${id}/templates/${template} is concatenated and cannot be verified`,
        );
      } else if (template === '') {
        diagnostics.push(`${path}: template path systems/${id}/templates/ is empty`);
      } else if (!resolvesTemplate(template, templateFiles)) {
        diagnostics.push(
          `${path}: template systems/${id}/templates/${template} names the missing file public/templates/${template}`,
        );
      }
    }
  }
  return diagnostics;
}

function findLiteralBlock(text, name, openChar, closeChar) {
  const assignment = new RegExp(`\\b${escapeRegExp(name)}\\s*[:=]\\s*`);
  const match = assignment.exec(text);
  if (!match) return { missing: true };
  let index = match.index + match[0].length;
  while (index < text.length && /\s/.test(text[index])) index += 1;
  if (text[index] !== openChar) return { invalid: true };
  const start = index + 1;
  let depth = 1;
  index += 1;
  while (index < text.length) {
    const char = text[index];
    if (char === "'" || char === '"' || char === '`') {
      const quote = char;
      index += 1;
      while (index < text.length) {
        if (text[index] === '\\') index += 2;
        else if (text[index] === quote) {
          index += 1;
          break;
        } else index += 1;
      }
      continue;
    }
    if (char === openChar) depth += 1;
    else if (char === closeChar) {
      depth -= 1;
      if (depth === 0) return { content: text.slice(start, index) };
    }
    index += 1;
  }
  return { invalid: true };
}

function splitTopLevel(content) {
  const entries = [];
  let current = '';
  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let index = 0;
  while (index < content.length) {
    const char = content[index];
    if (char === "'" || char === '"' || char === '`') {
      const start = index;
      const quote = char;
      index += 1;
      while (index < content.length) {
        if (content[index] === '\\') index += 2;
        else if (content[index] === quote) {
          index += 1;
          break;
        } else index += 1;
      }
      current += content.slice(start, index);
      continue;
    }
    if (char === '(') paren += 1;
    else if (char === ')') paren -= 1;
    else if (char === '[') bracket += 1;
    else if (char === ']') bracket -= 1;
    else if (char === '{') brace += 1;
    else if (char === '}') brace -= 1;
    else if (char === ',' && paren === 0 && bracket === 0 && brace === 0) {
      if (current.trim() !== '') entries.push(current.trim());
      current = '';
      index += 1;
      continue;
    }
    current += char;
    index += 1;
  }
  if (current.trim() !== '') entries.push(current.trim());
  return entries;
}

export function extractPreloadPaths({ preloadTemplates, itemsConfig }) {
  const preloads = [];
  const problems = [];

  if (!preloadTemplates) {
    problems.push('preload-templates source is missing');
  } else {
    const path = preloadTemplates.path;
    const masked = maskJsComments(preloadTemplates.text);
    const block = findLiteralBlock(masked, 'templatePaths', '[', ']');
    if (block.missing) {
      problems.push(`${path}: missing templatePaths array`);
    } else if (block.invalid) {
      problems.push(`${path}: templatePaths must be an array literal`);
    } else {
      for (const entry of splitTopLevel(block.content)) {
        const parsed = parseStringLiteral(entry);
        if (parsed?.kind !== 'string') {
          problems.push(`${path}: unsupported templatePaths entry '${entry}' (expected a string literal)`);
        } else if (parsed.value === '') {
          problems.push(`${path}: templatePaths contains an empty path`);
        } else {
          preloads.push({ source: path, value: parsed.value });
        }
      }
    }
  }

  if (!itemsConfig) {
    problems.push('items-config source is missing');
  } else {
    const path = itemsConfig.path;
    const masked = maskJsComments(itemsConfig.text);
    const block = findLiteralBlock(masked, 'itemSheetPartials', '{', '}');
    if (block.missing) {
      problems.push(`${path}: missing itemSheetPartials object`);
    } else if (block.invalid) {
      problems.push(`${path}: itemSheetPartials must be an object literal`);
    } else {
      const property = /^(?:([A-Za-z_$][\w$]*)|(['"])([^'"]*)\2)\s*:\s*([\s\S]+)$/;
      for (const entry of splitTopLevel(block.content)) {
        const match = property.exec(entry);
        if (!match) {
          problems.push(`${path}: unsupported itemSheetPartials entry '${entry}'`);
          continue;
        }
        const key = match[1] ?? match[3];
        const parsed = parseStringLiteral(match[4]);
        if (parsed?.kind !== 'string' || parsed.value === '') {
          problems.push(`${path}: itemSheetPartials.${key} must be a template path string literal`);
        } else {
          preloads.push({ source: path, value: parsed.value });
        }
      }
    }
  }

  return { preloads, problems };
}

function partialName(node) {
  if (node.name?.type === 'StringLiteral') return node.name.value;
  if (node.name?.type !== 'PathExpression') return null;
  const name = node.name.original;
  return name && !name.startsWith('@') ? name : null;
}

function inlinePartialName(node) {
  if (node.type !== 'DecoratorBlock' || node.path?.original !== 'inline') return null;
  const parameter = node.params?.[0];
  return parameter?.type === 'StringLiteral' ? parameter.value : null;
}

function checkPartialScopes(program, visible, hasPreload, report) {
  const scope = new Set(visible);
  for (const node of program.body) {
    const name = inlinePartialName(node);
    if (name) scope.add(name);
  }
  const visit = (node) => {
    if (node.type === 'PartialStatement' || node.type === 'PartialBlockStatement') {
      const name = partialName(node);
      if (name && !scope.has(name) && !hasPreload(name)) report(name);
      if (node.program) checkPartialScopes(node.program, scope, hasPreload, report);
    } else if (node.type === 'BlockStatement') {
      if (node.program) checkPartialScopes(node.program, scope, hasPreload, report);
      if (node.inverse) checkPartialScopes(node.inverse, scope, hasPreload, report);
    } else if (node.type === 'DecoratorBlock' && node.path?.original === 'inline' && node.program) {
      checkPartialScopes(node.program, scope, hasPreload, report);
    }
  };
  for (const node of program.body) visit(node);
}

export function partialDiagnostics({ manifestId, templates, preloads, publicFiles }) {
  const diagnostics = [];
  const folder = `systems/${manifestId}/`;
  const preloadedPaths = new Set();
  for (const { source, value } of preloads) {
    if (typeof value === 'string') preloadedPaths.add(value);
    if (typeof value !== 'string' || !value.startsWith(folder)) {
      diagnostics.push(`${source}: preloaded template '${value}' is outside ${folder}`);
      continue;
    }
    const file = value.slice(folder.length);
    if (!publicFiles.includes(file)) {
      diagnostics.push(`${source}: preloaded template '${value}' names the missing file public/${file}`);
    }
  }
  const hasPreload = (name) => preloadedPaths.has(name);
  for (const { path, text } of templates) {
    let program;
    try {
      program = Handlebars.parse(text);
    } catch (error) {
      diagnostics.push(`${path}: invalid Handlebars template: ${error.message}`);
      continue;
    }
    const report = (name) =>
      diagnostics.push(`${path}: included partial '${name}' is not defined inline in this template or preloaded`);
    checkPartialScopes(program, new Set(), hasPreload, report);
  }
  return diagnostics;
}

async function listRelativeFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));
  const files = [];
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await listRelativeFiles(join(directory, entry.name), relative)));
    else if (entry.isFile()) files.push(relative);
  }
  return files;
}

async function readFiles(root, directory, relativeNames, sourcePrefix) {
  return Promise.all(
    relativeNames.map(async (name) => ({
      path: `${sourcePrefix}/${name}`,
      text: await readFile(join(root, directory, ...name.split('/')), 'utf8'),
    })),
  );
}

async function readOptionalSource(root, relativePath) {
  try {
    return { path: relativePath, text: await readFile(join(root, ...relativePath.split('/')), 'utf8') };
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function verifySourceReferences({ root, builtDir }) {
  let manifestSource;
  try {
    manifestSource = await readFile(join(root, 'src', 'system.yaml'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return ['src/system.yaml: missing manifest'];
    throw error;
  }
  let manifest;
  try {
    manifest = yaml.load(manifestSource);
  } catch (error) {
    const detail = error.mark
      ? `${error.reason} (line ${error.mark.line + 1}, column ${error.mark.column + 1})`
      : error.message;
    return [`src/system.yaml: invalid YAML: ${detail}`];
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return ['src/system.yaml: manifest must be a mapping'];
  }
  if (typeof manifest.id !== 'string' || manifest.id.trim() === '') {
    return ['src/system.yaml: manifest id must be a nonempty string'];
  }
  const manifestId = manifest.id;
  const diagnostics = [];
  for (const field of ['esmodules', 'styles', 'languages', 'packs']) {
    if (!Array.isArray(manifest[field]) || manifest[field].length === 0) {
      diagnostics.push(`src/system.yaml: ${field} must be a nonempty list`);
    }
  }
  if (diagnostics.length > 0) return diagnostics;

  let moduleFiles = null;
  try {
    moduleFiles = await listRelativeFiles(join(root, 'src/module'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (moduleFiles === null) diagnostics.push('src/module: missing source directory');
  const moduleNames = (moduleFiles ?? []).filter(isJsFile);
  const moduleSources = await readFiles(root, join('src', 'module'), moduleNames, 'src/module');

  let templateNames = null;
  try {
    templateNames = await listRelativeFiles(join(root, 'src/public/templates'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (templateNames === null) diagnostics.push('src/public/templates: missing template directory');
  const sourceTemplateNames = (templateNames ?? []).filter(isTemplateFile);
  const templateSources = await readFiles(
    root,
    join('src', 'public', 'templates'),
    sourceTemplateNames,
    'src/public/templates',
  );

  diagnostics.push(...systemIdDiagnostics({ manifestId, sources: moduleSources }));
  const allSources = [...moduleSources, ...templateSources];
  diagnostics.push(...namespaceDiagnostics({ manifestId, sources: allSources }));

  let publicFiles;
  let templateFiles;
  let builtTemplateProblems = [];
  if (builtDir) {
    let builtPublicFiles;
    try {
      builtPublicFiles = await listRelativeFiles(builtDir);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      builtPublicFiles = [];
    }
    publicFiles = builtPublicFiles;
    templateFiles = publicFiles
      .filter((name) => name.startsWith('templates/'))
      .map((name) => name.slice('templates/'.length))
      .filter(isTemplateFile);
    builtTemplateProblems = sourceTemplateNames
      .filter((name) => !publicFiles.includes(`templates/${name}`))
      .map((name) => `src/public/templates/${name}: template is missing from build output`);
  } else {
    let sourcePublicFiles;
    try {
      sourcePublicFiles = await listRelativeFiles(join(root, 'src/public'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      sourcePublicFiles = [];
    }
    publicFiles = sourcePublicFiles;
    templateFiles = sourceTemplateNames;
  }

  diagnostics.push(...templateReferenceDiagnostics({ sources: allSources, templateFiles }));

  const preloadPath = 'src/module/init/preload-templates.js';
  const itemsPath = 'src/module/consts/items-config.js';
  const preloadSource = await readOptionalSource(root, preloadPath);
  const itemsSource = await readOptionalSource(root, itemsPath);
  if (!preloadSource) diagnostics.push(`${preloadPath}: missing file`);
  if (!itemsSource) diagnostics.push(`${itemsPath}: missing file`);
  // Missing files are already reported; use empty declarations so extraction does not duplicate them.
  const extracted = extractPreloadPaths({
    preloadTemplates: preloadSource ?? { path: preloadPath, text: 'const templatePaths = [];' },
    itemsConfig: itemsSource ?? { path: itemsPath, text: 'const itemSheetPartials = {};' },
  });
  diagnostics.push(...extracted.problems);
  diagnostics.push(...builtTemplateProblems);
  diagnostics.push(
    ...partialDiagnostics({
      manifestId,
      templates: templateSources,
      preloads: extracted.preloads,
      publicFiles,
    }),
  );
  return diagnostics;
}

export function namespaceDiagnostics({ manifestId, sources, externalReadNamespaces = ['core'] }) {
  const externalRead = externalReadNamespaces instanceof Set ? externalReadNamespaces : new Set(externalReadNamespaces);
  const diagnostics = [];
  for (const { path, text } of sources) {
    const masked = maskSourceComments(path, text);
    const seenNamespaces = new Set();
    for (const match of masked.matchAll(/systems\/([\w-]+)\//g)) {
      const id = match[1];
      if (id === manifestId || seenNamespaces.has(id)) continue;
      seenNamespaces.add(id);
      diagnostics.push(`${path}: refers to systems/${id}/, expected systems/${manifestId}/`);
    }

    for (const { match, args } of callsOf(masked, /\bgame\.settings\.(get|set|register|registerMenu)\s*\(/g)) {
      const method = match[1];
      const raw = args?.[0];
      if (raw === undefined || raw === '') {
        diagnostics.push(`${path}: game.settings.${method} is missing a namespace argument`);
        continue;
      }
      const checked = checkNamespaceExpression(raw);
      if (checked.kind === 'verified') continue;
      if (checked.kind === 'unrecognized') {
        diagnostics.push(
          `${path}: game.settings.${method} uses an unrecognized namespace expression '${checked.expr}'`,
        );
        continue;
      }
      if (!namespaceAllowed(manifestId, checked.value, method, externalRead)) {
        diagnostics.push(
          `${path}: game.settings.${method} uses namespace '${checked.value}', expected '${manifestId}'`,
        );
      }
    }

    for (const { match, args } of callsOf(masked, /\bgame\.settings\.settings\.([A-Za-z_$][\w$]*)\s*\(/g)) {
      const method = match[1];
      const raw = args?.[0];
      if (raw === undefined || raw === '') {
        diagnostics.push(`${path}: setting key is missing a namespace`);
        continue;
      }
      const parsed = parseStringLiteral(raw);
      if (parsed?.kind === 'string') {
        const dot = parsed.value.indexOf('.');
        if (dot <= 0) {
          diagnostics.push(`${path}: setting key '${parsed.value}' does not include a namespace`);
          continue;
        }
        const namespaceValue = parsed.value.slice(0, dot);
        if (!namespaceAllowed(manifestId, namespaceValue, method, externalRead)) {
          diagnostics.push(`${path}: setting key uses namespace '${namespaceValue}', expected '${manifestId}'`);
        }
        continue;
      }
      if (parsed?.kind === 'template') {
        const dot = parsed.value.indexOf('.');
        if (dot > 0) {
          const prefix = parsed.value.slice(0, dot);
          if (!prefix.includes('${')) {
            if (!namespaceAllowed(manifestId, prefix, method, externalRead)) {
              diagnostics.push(`${path}: setting key uses namespace '${prefix}', expected '${manifestId}'`);
            }
            continue;
          }
          const templateExpr = /^\$\{([^{}]+)\}$/.exec(prefix);
          if (templateExpr && isVerifiedNamespaceExpression(templateExpr[1])) continue;
        }
        diagnostics.push(`${path}: setting key expression '${raw}' is not a recognized namespace expression`);
        continue;
      }
      if (isVerifiedSettingIdExpression(raw)) continue;
      diagnostics.push(`${path}: setting key expression '${raw}' is not a recognized namespace expression`);
    }

    for (const { match, args } of callsOf(
      masked,
      /([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\.(registerSheet|unregisterSheet)\s*\(/g,
    )) {
      const receiver = match[1];
      const index = receiver.endsWith('DocumentSheetConfig') ? 1 : 0;
      const raw = args?.[index];
      if (raw === undefined || raw === '') {
        diagnostics.push(`${path}: sheet registration is missing a namespace argument`);
        continue;
      }
      const checked = checkNamespaceExpression(raw);
      if (checked.kind === 'verified') continue;
      if (checked.kind === 'unrecognized') {
        diagnostics.push(`${path}: sheet registration uses an unrecognized namespace expression '${checked.expr}'`);
        continue;
      }
      if (checked.value !== manifestId) {
        diagnostics.push(`${path}: sheet registration uses namespace '${checked.value}', expected '${manifestId}'`);
      }
    }
  }
  return diagnostics;
}
