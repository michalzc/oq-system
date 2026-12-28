// Static checks for the OQ system's namespace, template and preload references.
// These functions are pure so they can be tested in Node without Foundry.

import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseJavaScript } from 'espree';
import Handlebars from 'handlebars';
import yaml from 'js-yaml';

const TEMPLATE_EXTENSIONS = ['.hbs', '.handlebars', '.html'];
const TEMPLATE_COMMENT = /\{\{!--[\s\S]*?--\}\}|\{\{![\s\S]*?\}\}|<!--[\s\S]*?-->/g;
const JS_EXTENSIONS = ['.js', '.mjs', '.cjs'];
const TEMPLATE_PATH_PREFIX = /^systems\/([^/]+)\/(.*)$/;
const VERIFIED_NAMESPACE_EXPRESSION = /^(?:CONFIG\.OQ\.|OQ\.|CONFIG\.)?SYSTEM_ID$/;
const isTemplateFile = (name) => TEMPLATE_EXTENSIONS.some((extension) => name.endsWith(extension));
const isJsFile = (name) => JS_EXTENSIONS.some((extension) => name.endsWith(extension));

export function maskTemplateComments(text) {
  return text.replace(TEMPLATE_COMMENT, (comment) => comment.replace(/[^\n]/g, ' '));
}

function maskJsCommentsFallback(text) {
  const chars = text.split('');
  let i = 0;
  const mask = (start, end) => {
    for (let index = start; index < end; index += 1) {
      if (chars[index] !== '\n' && chars[index] !== '\r') chars[index] = ' ';
    }
  };
  let previous = '';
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
        if (chars[i] === '\\') i += 2;
        else if (chars[i] === quote) {
          i += 1;
          break;
        } else i += 1;
      }
      previous = 'literal';
      continue;
    }
    if (char === '/' && previous !== 'literal') {
      i += 1;
      let inClass = false;
      while (i < chars.length) {
        if (chars[i] === '\\') i += 2;
        else if (chars[i] === '[') {
          inClass = true;
          i += 1;
        } else if (chars[i] === ']') {
          inClass = false;
          i += 1;
        } else if (chars[i] === '/' && !inClass) {
          i += 1;
          break;
        } else if (chars[i] === '\n') break;
        else i += 1;
      }
      previous = 'literal';
      continue;
    }
    if (!/\s/.test(char)) previous = /[\w$)\]}]/.test(char) ? 'literal' : 'operator';
    i += 1;
  }
  return chars.join('');
}

export function maskJsComments(text) {
  try {
    const program = parseJavaScript(text, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      comment: true,
      range: true,
    });
    const comments = program.comments ?? [];
    if (comments.length === 0) return text;
    const chars = text.split('');
    for (const comment of comments) {
      for (let index = comment.range[0]; index < comment.range[1]; index += 1) {
        if (chars[index] !== '\n' && chars[index] !== '\r') chars[index] = ' ';
      }
    }
    return chars.join('');
  } catch {
    return maskJsCommentsFallback(text);
  }
}

function parseJs(text) {
  return parseJavaScript(text, { ecmaVersion: 'latest', sourceType: 'module', loc: true, range: true });
}

function childNodes(node) {
  if (!node || typeof node !== 'object') return [];
  const children = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent' || key === 'loc' || key === 'range' || key === 'start' || key === 'end') continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item === 'object' && typeof item.type === 'string') children.push(item);
      }
    } else if (value && typeof value === 'object' && typeof value.type === 'string') {
      children.push(value);
    }
  }
  return children;
}

function walk(node, visit, parent = null) {
  if (!node) return;
  visit(node, parent);
  for (const child of childNodes(node)) walk(child, visit, node);
}

function expressionPath(node) {
  if (!node) return null;
  if (node.type === 'ChainExpression') return expressionPath(node.expression);
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'ThisExpression') return 'this';
  if (node.type === 'MemberExpression') {
    const object = expressionPath(node.object);
    if (!object) return null;
    if (!node.computed && node.property?.type === 'Identifier') return `${object}.${node.property.name}`;
    if (node.computed && node.property?.type === 'Literal' && typeof node.property.value === 'string') {
      return `${object}.${node.property.value}`;
    }
  }
  return null;
}

function isVerifiedNamespaceExpression(expr) {
  return VERIFIED_NAMESPACE_EXPRESSION.test(expr?.trim() ?? '');
}

function namespaceAllowed(manifestId, namespace, method, externalReadNamespaces) {
  return namespace === manifestId || (method === 'get' && externalReadNamespaces.has(namespace));
}

function staticStringValue(node) {
  if (!node) return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis.map((quasi) => quasi.value.cooked ?? quasi.value.raw).join('');
  }
  return null;
}

function nodeText(source, node) {
  return source.slice(node.start, node.end).trim();
}

function checkNamespaceArgument(node, source) {
  if (!node) return { kind: 'missing' };
  const literal = staticStringValue(node);
  if (literal !== null) return { kind: 'literal', value: literal };
  if (node.type === 'TemplateLiteral') {
    if (node.expressions.length === 1 && node.quasis.every((quasi) => (quasi.value.cooked ?? quasi.value.raw) === '')) {
      return checkNamespaceArgument(node.expressions[0], source);
    }
    return { kind: 'unrecognized', expr: nodeText(source, node) };
  }
  const path = expressionPath(node);
  if (path && isVerifiedNamespaceExpression(path)) return { kind: 'verified' };
  return { kind: 'unrecognized', expr: nodeText(source, node) };
}

function templateParts(node) {
  const parts = [];
  for (let index = 0; index < node.quasis.length; index += 1) {
    const value = node.quasis[index].value.cooked ?? node.quasis[index].value.raw;
    if (value !== '') parts.push({ type: 'text', value });
    if (index < node.expressions.length) parts.push({ type: 'expression', node: node.expressions[index] });
  }
  return parts;
}

function analyzeTemplateKey(node) {
  const parts = templateParts(node);
  const prefix = [];
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (part.type === 'expression') {
      prefix.push(part);
      continue;
    }
    const dot = part.value.indexOf('.');
    if (dot === -1) {
      if (part.value !== '') prefix.push(part);
      continue;
    }
    if (dot > 0) prefix.push({ type: 'text', value: part.value.slice(0, dot) });
    let suffixNonEmpty = dot + 1 < part.value.length;
    for (let rest = index + 1; rest < parts.length; rest += 1) {
      if (parts[rest].type === 'expression' || parts[rest].value !== '') suffixNonEmpty = true;
    }
    if (prefix.length === 0) return { hasDot: true, namespace: { kind: 'empty' }, suffixNonEmpty };
    if (prefix.length === 1 && prefix[0].type === 'expression') {
      return { hasDot: true, namespace: { kind: 'expression', node: prefix[0].node }, suffixNonEmpty };
    }
    if (prefix.every((entry) => entry.type === 'text')) {
      return {
        hasDot: true,
        namespace: { kind: 'text', value: prefix.map((entry) => entry.value).join('') },
        suffixNonEmpty,
      };
    }
    return { hasDot: true, namespace: { kind: 'mixed' }, suffixNonEmpty };
  }
  return { hasDot: false, namespace: { kind: 'none' }, suffixNonEmpty: false };
}

function checkTemplateNamespace(node, manifestId, method, externalRead) {
  const info = analyzeTemplateKey(node);
  if (!info.hasDot) return { kind: 'unrecognized' };
  if (info.namespace.kind === 'empty' || info.namespace.kind === 'mixed') return { kind: 'unrecognized' };
  if (info.namespace.kind === 'text') {
    return namespaceAllowed(manifestId, info.namespace.value, method, externalRead)
      ? { kind: 'verified' }
      : { kind: 'wrong', value: info.namespace.value };
  }
  const checked = checkNamespaceArgument(info.namespace.node, '');
  if (checked.kind === 'verified') return { kind: 'verified' };
  if (checked.kind === 'literal') {
    return namespaceAllowed(manifestId, checked.value, method, externalRead)
      ? { kind: 'verified' }
      : { kind: 'wrong', value: checked.value };
  }
  return { kind: 'unrecognized' };
}

function verifiedSettingIdGetterReturn(expression, manifestId) {
  if (!expression) return false;
  const literal = staticStringValue(expression);
  if (literal !== null) {
    const dot = literal.indexOf('.');
    return dot > 0 && literal.slice(0, dot) === manifestId && literal.length > dot + 1;
  }
  if (expression.type !== 'TemplateLiteral') return false;
  const info = analyzeTemplateKey(expression);
  if (!info.hasDot || !info.suffixNonEmpty) return false;
  if (info.namespace.kind === 'text') return info.namespace.value === manifestId;
  if (info.namespace.kind !== 'expression') return false;
  const checked = checkNamespaceArgument(info.namespace.node, '');
  if (checked.kind === 'verified') return true;
  return checked.kind === 'literal' && checked.value === manifestId;
}

function collectVerifiedSettingGetters(parsedSources, manifestId, diagnostics) {
  const verified = new Set();
  for (const { path, ast } of parsedSources) {
    if (!ast) continue;
    walk(ast, (node) => {
      if (
        (node.type !== 'ClassDeclaration' && node.type !== 'ClassExpression') ||
        !node.id?.name ||
        !Array.isArray(node.body?.body)
      ) {
        return;
      }
      for (const member of node.body.body) {
        if (
          member.type !== 'MethodDefinition' ||
          member.kind !== 'get' ||
          member.static !== true ||
          member.key?.type !== 'Identifier' ||
          member.key.name !== 'settingId'
        ) {
          continue;
        }
        const returns = [];
        walk(member.value?.body, (inner) => {
          if (inner.type === 'ReturnStatement') returns.push(inner);
        });
        const valid =
          returns.length > 0 &&
          returns.every((statement) => verifiedSettingIdGetterReturn(statement.argument, manifestId));
        if (valid) {
          verified.add(`${node.id.name}.settingId`);
        } else {
          diagnostics.push(`${path}: ${node.id.name}.settingId getter must return a key in namespace '${manifestId}'`);
        }
      }
    });
  }
  return verified;
}

export function systemIdDiagnostics({ manifestId, sources }) {
  const diagnostics = [];
  let found = false;
  const haveOqAssignment = new Set();
  for (const { path, text } of sources) {
    let ast;
    try {
      ast = parseJs(text);
    } catch (error) {
      diagnostics.push(`${path}: invalid JavaScript: ${error.message}`);
      continue;
    }
    walk(ast, (node) => {
      if (node.type === 'VariableDeclarator' && node.id?.type === 'Identifier' && node.id.name === 'SYSTEM_ID') {
        found = true;
        const value = staticStringValue(node.init);
        if (value === null) {
          diagnostics.push(`${path}: SYSTEM_ID must be a string literal '${manifestId}'`);
        } else if (value !== manifestId) {
          diagnostics.push(`${path}: SYSTEM_ID is '${value}', expected '${manifestId}'`);
        }
      }
      if (
        node.type === 'VariableDeclarator' &&
        node.id?.type === 'Identifier' &&
        node.id.name === 'OQ' &&
        node.init?.type === 'ObjectExpression'
      ) {
        const property = node.init.properties.find(
          (entry) =>
            entry.type === 'Property' &&
            ((entry.key?.type === 'Identifier' && entry.key.name === 'SYSTEM_ID') ||
              (entry.key?.type === 'Literal' && entry.key.value === 'SYSTEM_ID')),
        );
        if (!property) {
          diagnostics.push(`${path}: OQ config object is missing SYSTEM_ID`);
        } else if (
          !(property.shorthand && property.value?.type === 'Identifier' && property.value.name === 'SYSTEM_ID')
        ) {
          const value = staticStringValue(property.value);
          if (value !== null) {
            if (value !== manifestId) {
              diagnostics.push(`${path}: OQ.SYSTEM_ID is '${value}', expected '${manifestId}'`);
            }
          } else if (property.value?.type === 'Identifier' && property.value.name === 'SYSTEM_ID') {
            // Verified by the SYSTEM_ID declaration check above.
          } else {
            diagnostics.push(`${path}: OQ.SYSTEM_ID must reference SYSTEM_ID or be the string literal '${manifestId}'`);
          }
        }
      }
      if (node.type === 'AssignmentExpression' && expressionPath(node.left) === 'CONFIG.OQ') {
        if (node.right?.type !== 'Identifier' || node.right.name !== 'OQ') {
          diagnostics.push(`${path}: CONFIG.OQ must be assigned the OQ config object`);
        } else {
          haveOqAssignment.add(node.right.name);
        }
      }
    });
  }
  if (!found) diagnostics.push(`no SYSTEM_ID declaration found (expected '${manifestId}')`);
  let foundOqObject = false;
  for (const { text } of sources) {
    try {
      const ast = parseJs(text);
      walk(ast, (node) => {
        if (
          node.type === 'VariableDeclarator' &&
          node.id?.type === 'Identifier' &&
          node.id.name === 'OQ' &&
          node.init?.type === 'ObjectExpression'
        ) {
          foundOqObject = true;
        }
      });
    } catch {
      // Parse errors are already reported above.
    }
  }
  if (!foundOqObject && haveOqAssignment.size > 0) {
    diagnostics.push(`no OQ config object found for CONFIG.OQ = ${[...haveOqAssignment][0]}`);
  }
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

function renderTemplateValue(node, source, manifestId) {
  if (node.type === 'Literal' && typeof node.value === 'string') return { value: node.value, dynamicNamespace: false };
  if (node.type !== 'TemplateLiteral') return null;
  let value = '';
  let dynamicNamespace = false;
  for (let index = 0; index < node.quasis.length; index += 1) {
    value += node.quasis[index].value.cooked ?? node.quasis[index].value.raw;
    if (index >= node.expressions.length) continue;
    const expression = node.expressions[index];
    const path = expressionPath(expression);
    if (path && isVerifiedNamespaceExpression(path)) {
      value += manifestId;
    } else {
      const literal = staticStringValue(expression);
      if (literal !== null && value === 'systems/') {
        value += literal;
      } else {
        value += `\${${nodeText(source, expression)}}`;
        if (value.startsWith('systems/') && !value.slice('systems/'.length).includes('/')) {
          dynamicNamespace = true;
        }
      }
    }
  }
  return { value, dynamicNamespace };
}

function templateCandidateDiagnostics({ path, candidate, dynamicNamespace, templateFiles }) {
  const diagnostics = [];
  if (dynamicNamespace) {
    diagnostics.push(`${path}: template path ${candidate} uses an unsupported dynamic namespace`);
    return diagnostics;
  }
  const match = TEMPLATE_PATH_PREFIX.exec(candidate);
  if (!match) return diagnostics;
  const [, id, rest] = match;
  if (rest === '' || rest === 'templates/') {
    diagnostics.push(`${path}: template path systems/${id}/${rest} is empty`);
    return diagnostics;
  }
  const firstSegment = rest.split('/')[0];
  const looksLikeTemplateDirectory = firstSegment.startsWith('templat');
  const looksLikeTemplateFile = isTemplateFile(rest);
  if (!looksLikeTemplateDirectory && !looksLikeTemplateFile) return diagnostics;
  if (!rest.startsWith('templates/')) {
    diagnostics.push(
      `${path}: template path ${candidate} uses malformed template directory (expected systems/${id}/templates/)`,
    );
    return diagnostics;
  }
  const template = rest.slice('templates/'.length);
  if (template === '') {
    diagnostics.push(`${path}: template path systems/${id}/templates/ is empty`);
    return diagnostics;
  }
  if (!resolvesTemplate(template, templateFiles)) {
    diagnostics.push(
      `${path}: template systems/${id}/templates/${template} names the missing file public/templates/${template}`,
    );
  }
  return diagnostics;
}

function templateCandidatesFromTemplateText(text) {
  const masked = maskTemplateComments(text);
  const candidates = [];
  for (const match of masked.matchAll(/systems\/[^\s'"`<>{}()]+/g)) {
    let candidate = match[0];
    const punctuation = /[),.;:!?]+$/;
    candidate = candidate.replace(punctuation, '');
    if (candidate.includes('$')) continue;
    candidates.push(candidate);
  }
  return candidates;
}

export function templateReferenceDiagnostics({ sources, templateFiles, manifestId = 'oq' }) {
  const diagnostics = [];
  for (const { path, text } of sources) {
    if (!isJsFile(path)) {
      for (const candidate of templateCandidatesFromTemplateText(text)) {
        diagnostics.push(
          ...templateCandidateDiagnostics({
            path,
            candidate,
            dynamicNamespace: false,
            templateFiles,
          }),
        );
      }
      continue;
    }
    let ast;
    try {
      ast = parseJs(text);
    } catch (error) {
      diagnostics.push(`${path}: invalid JavaScript: ${error.message}`);
      continue;
    }
    const parents = new Map();
    walk(ast, (node, parent) => {
      if (parent) parents.set(node, parent);
    });
    const concatenated = new Set();
    const seenCandidates = new Set();
    for (const node of collectAstNodes(ast)) {
      if (node.type !== 'Literal' && node.type !== 'TemplateLiteral') continue;
      const parent = parents.get(node);
      if (parent?.type === 'BinaryExpression' && parent.operator === '+' && !concatenated.has(parent)) {
        const left = renderTemplateValue(node, text, manifestId);
        const candidate = left?.value;
        if (candidate?.includes('systems/')) {
          const match = TEMPLATE_PATH_PREFIX.exec(candidate);
          const rest = match?.[2] ?? '';
          const looksTemplate =
            rest.split('/')[0]?.startsWith('templat') || isTemplateFile(rest) || candidate.endsWith('/');
          if (looksTemplate) {
            concatenated.add(parent);
            diagnostics.push(`${path}: template ${candidate} is concatenated and cannot be verified`);
            continue;
          }
        }
      }
      const rendered = renderTemplateValue(node, text, manifestId);
      if (!rendered || !rendered.value.includes('systems/')) continue;
      const match = TEMPLATE_PATH_PREFIX.exec(rendered.value);
      if (!match) {
        if (!rendered.dynamicNamespace) continue;
        const key = `${rendered.value}:${rendered.dynamicNamespace}`;
        if (seenCandidates.has(key)) continue;
        seenCandidates.add(key);
        diagnostics.push(`${path}: template path ${rendered.value} uses an unsupported dynamic namespace`);
        continue;
      }
      const [, id, rest] = match;
      const firstSegment = rest.split('/')[0];
      const looksLikeTemplate = firstSegment.startsWith('templat') || isTemplateFile(rest) || rendered.dynamicNamespace;
      if (!looksLikeTemplate) continue;
      if (rest === '' || rest === 'templates/') {
        const key = `${rendered.value}:empty`;
        if (seenCandidates.has(key)) continue;
        seenCandidates.add(key);
        diagnostics.push(`${path}: template path systems/${id}/${rest} is empty`);
        continue;
      }
      if (!rest.startsWith('templates/')) {
        const key = `${rendered.value}:malformed`;
        if (seenCandidates.has(key)) continue;
        seenCandidates.add(key);
        diagnostics.push(
          `${path}: template path ${rendered.value} uses malformed template directory (expected systems/${id}/templates/)`,
        );
        continue;
      }
      const template = rest.slice('templates/'.length);
      if (template === '') {
        const key = `${rendered.value}:empty`;
        if (seenCandidates.has(key)) continue;
        seenCandidates.add(key);
        diagnostics.push(`${path}: template path systems/${id}/templates/ is empty`);
        continue;
      }
      if (rendered.dynamicNamespace) {
        const key = `${rendered.value}:dynamic`;
        if (seenCandidates.has(key)) continue;
        seenCandidates.add(key);
        diagnostics.push(
          `${path}: template path systems/${id}/templates/${template} uses an unsupported dynamic namespace`,
        );
        continue;
      }
      if (!resolvesTemplate(template, templateFiles)) {
        diagnostics.push(
          `${path}: template systems/${id}/templates/${template} names the missing file public/templates/${template}`,
        );
      }
    }
  }
  return diagnostics;
}

function collectAstNodes(node) {
  const nodes = [];
  walk(node, (current) => nodes.push(current));
  return nodes;
}

function findLiteralNode(ast, name) {
  let result = null;
  walk(ast, (node) => {
    if (result) return;
    if (node.type === 'VariableDeclarator' && node.id?.type === 'Identifier' && node.id.name === name) {
      result = node.init;
    }
  });
  return result;
}

function propertyKeyName(property) {
  if (property.computed) return null;
  if (property.key?.type === 'Identifier') return property.key.name;
  if (property.key?.type === 'Literal' && typeof property.key.value === 'string') return property.key.value;
  return null;
}

function referencesName(node, name) {
  let found = false;
  walk(node, (current) => {
    if (found) return;
    if (current.type === 'Identifier' && current.name === name) found = true;
    if (
      current.type === 'MemberExpression' &&
      !current.computed &&
      current.property?.type === 'Identifier' &&
      current.property.name === name
    ) {
      found = true;
    }
    if (current.type === 'Property' && !current.computed) {
      const key = current.key?.type === 'Identifier' ? current.key.name : current.key?.value;
      if (key === name) found = true;
    }
  });
  return found;
}

function loadTemplateCalls(ast) {
  const calls = [];
  walk(ast, (node) => {
    if (node.type !== 'CallExpression') return;
    const path = expressionPath(node.callee);
    if (path === 'loadTemplates' || path?.endsWith('.loadTemplates')) calls.push(node);
  });
  return calls;
}

export function extractPreloadPaths({ preloadTemplates, itemsConfig }) {
  const preloads = [];
  const itemPartials = [];
  const problems = [];
  let loadCalls = [];
  let templatePathsCount = 0;

  if (!preloadTemplates) {
    problems.push('preload-templates source is missing');
  } else {
    const path = preloadTemplates.path;
    let ast;
    try {
      ast = parseJs(preloadTemplates.text);
    } catch (error) {
      problems.push(`${path}: invalid JavaScript: ${error.message}`);
      ast = null;
    }
    if (ast) {
      const templateNode = findLiteralNode(ast, 'templatePaths');
      if (!templateNode) {
        problems.push(`${path}: missing templatePaths array`);
      } else if (templateNode.type !== 'ArrayExpression') {
        problems.push(`${path}: templatePaths must be an array literal`);
      } else {
        for (const element of templateNode.elements) {
          if (!element || element.type === 'SpreadElement') {
            const entry = element ? nodeText(preloadTemplates.text, element) : '';
            problems.push(`${path}: unsupported templatePaths entry '${entry}' (expected a string literal)`);
            continue;
          }
          const value = staticStringValue(element);
          if (value === null) {
            problems.push(
              `${path}: unsupported templatePaths entry '${nodeText(
                preloadTemplates.text,
                element,
              )}' (expected a string literal)`,
            );
          } else if (value === '') {
            problems.push(`${path}: templatePaths contains an empty path`);
          } else {
            templatePathsCount += 1;
            preloads.push({ source: path, value });
          }
        }
      }
      loadCalls = loadTemplateCalls(ast);
    }
  }

  if (!itemsConfig) {
    problems.push('items-config source is missing');
  } else {
    const path = itemsConfig.path;
    let ast;
    try {
      ast = parseJs(itemsConfig.text);
    } catch (error) {
      problems.push(`${path}: invalid JavaScript: ${error.message}`);
      ast = null;
    }
    if (ast) {
      const blocks = [];
      walk(ast, (node) => {
        if (
          node.type === 'VariableDeclarator' &&
          node.id?.type === 'Identifier' &&
          node.id.name === 'itemSheetPartials'
        ) {
          blocks.push(node.init);
        }
        if (node.type === 'Property' && propertyKeyName(node) === 'itemSheetPartials') {
          blocks.push(node.value);
        }
      });
      if (blocks.length === 0) {
        problems.push(`${path}: missing itemSheetPartials object`);
      }
      for (const block of blocks) {
        if (!block || block.type !== 'ObjectExpression') {
          problems.push(`${path}: itemSheetPartials must be an object literal`);
          continue;
        }
        for (const property of block.properties) {
          if (property.type === 'SpreadElement') {
            problems.push(`${path}: unsupported itemSheetPartials entry '${nodeText(itemsConfig.text, property)}'`);
            continue;
          }
          const key = propertyKeyName(property);
          if (key === null) {
            problems.push(`${path}: unsupported itemSheetPartials entry '${nodeText(itemsConfig.text, property)}'`);
            continue;
          }
          const value = staticStringValue(property.value);
          if (value === null || value === '') {
            problems.push(`${path}: itemSheetPartials.${key} must be a template path string literal`);
            continue;
          }
          itemPartials.push({ type: key, source: path, value });
          preloads.push({ source: path, value });
        }
      }
    }
  }

  if (preloadTemplates && loadCalls.length === 0 && (templatePathsCount > 0 || itemPartials.length > 0)) {
    problems.push(`${preloadTemplates.path}: no loadTemplates call receives the preload declarations`);
  } else if (preloadTemplates && loadCalls.length > 0) {
    const references = (name) =>
      loadCalls.some((call) => call.arguments.some((argument) => referencesName(argument, name)));
    if (templatePathsCount > 0 && !references('templatePaths')) {
      problems.push(`${preloadTemplates.path}: loadTemplates call does not receive templatePaths`);
    }
    if (itemPartials.length > 0 && !references('itemSheetPartials')) {
      problems.push(`${preloadTemplates.path}: loadTemplates call does not receive itemSheetPartials`);
    }
  }
  return { preloads, itemPartials, problems };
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

function specialPartial(node) {
  return node.name?.type === 'PathExpression' && node.name.original?.startsWith('@');
}

function checkPartialScopes(program, visible, hasPreload, report, reportDynamic) {
  const scope = new Set(visible);
  for (const node of program.body) {
    const name = inlinePartialName(node);
    if (name) scope.add(name);
  }
  const visit = (node) => {
    if (node.type === 'PartialStatement' || node.type === 'PartialBlockStatement') {
      const name = partialName(node);
      if (name && !scope.has(name) && !hasPreload(name)) report(name);
      else if (!name && !specialPartial(node)) reportDynamic();
      if (node.program) checkPartialScopes(node.program, scope, hasPreload, report, reportDynamic);
    } else if (node.type === 'BlockStatement') {
      if (node.program) checkPartialScopes(node.program, scope, hasPreload, report, reportDynamic);
      if (node.inverse) checkPartialScopes(node.inverse, scope, hasPreload, report, reportDynamic);
    } else if (node.type === 'DecoratorBlock' && node.path?.original === 'inline' && node.program) {
      checkPartialScopes(node.program, scope, hasPreload, report, reportDynamic);
    }
  };
  for (const node of program.body) visit(node);
}

export function partialDiagnostics({ manifestId, templates, preloads, publicFiles }) {
  const diagnostics = [];
  const folder = `systems/${manifestId}/`;
  const templatesFolder = `${folder}templates/`;
  const preloadedPaths = new Set();
  for (const { source, value } of preloads) {
    if (typeof value === 'string') preloadedPaths.add(value);
    if (typeof value !== 'string' || !value.startsWith(folder)) {
      diagnostics.push(`${source}: preloaded template '${value}' is outside ${folder}`);
      continue;
    }
    if (!value.startsWith(templatesFolder)) {
      diagnostics.push(`${source}: preloaded template '${value}' is not under ${templatesFolder}`);
      continue;
    }
    const file = value.slice(folder.length);
    if (!isTemplateFile(file)) {
      diagnostics.push(`${source}: preloaded template '${value}' is not a template file`);
      continue;
    }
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
    const reportDynamic = () =>
      diagnostics.push(`${path}: included partial uses an unsupported dynamic expression and cannot be verified`);
    checkPartialScopes(program, new Set(), hasPreload, report, reportDynamic);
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

  diagnostics.push(...templateReferenceDiagnostics({ manifestId, sources: allSources, templateFiles }));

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
  const declaredItemTypes = manifest.documentTypes?.Item;
  if (declaredItemTypes && typeof declaredItemTypes === 'object' && !Array.isArray(declaredItemTypes)) {
    const mappedItemTypes = new Set(extracted.itemPartials.map((entry) => entry.type));
    for (const type of Object.keys(declaredItemTypes)) {
      if (!mappedItemTypes.has(type)) {
        diagnostics.push(
          `${itemsPath}: itemSheetPartials is missing item type '${type}' declared in src/system.yaml documentTypes.Item`,
        );
      }
    }
  }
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
  const parsedSources = sources.map(({ path, text }) => {
    if (!isJsFile(path)) return { path, text, ast: null };
    try {
      return { path, text, ast: parseJs(text) };
    } catch (error) {
      diagnostics.push(`${path}: invalid JavaScript: ${error.message}`);
      return { path, text, ast: null };
    }
  });
  const verifiedSettingGetters = collectVerifiedSettingGetters(parsedSources, manifestId, diagnostics);
  for (const { path, text, ast } of parsedSources) {
    if (!ast) {
      if (!isJsFile(path)) {
        const masked = maskTemplateComments(text);
        const seenNamespaces = new Set();
        for (const match of masked.matchAll(/systems\/([\w-]+)\//g)) {
          const id = match[1];
          if (id === manifestId || seenNamespaces.has(id)) continue;
          seenNamespaces.add(id);
          diagnostics.push(`${path}: refers to systems/${id}/, expected systems/${manifestId}/`);
        }
      }
      continue;
    }
    const seenNamespaces = new Set();
    const namespaceMatches = [];
    walk(ast, (node) => {
      if (node.type === 'Literal' && typeof node.value === 'string') namespaceMatches.push(node.value);
      if (node.type === 'TemplateElement') namespaceMatches.push(node.value.cooked ?? node.value.raw ?? '');
    });
    for (const value of namespaceMatches) {
      for (const match of value.matchAll(/systems\/([\w-]+)\//g)) {
        const id = match[1];
        if (id === manifestId || seenNamespaces.has(id)) continue;
        seenNamespaces.add(id);
        diagnostics.push(`${path}: refers to systems/${id}/, expected systems/${manifestId}/`);
      }
    }
    walk(ast, (node) => {
      if (node.type !== 'CallExpression') return;
      const pathExpression = expressionPath(node.callee);
      if (!pathExpression) return;
      const settingsMatch = /^game\.settings\.(get|set|register|registerMenu)$/.exec(pathExpression);
      if (settingsMatch) {
        const method = settingsMatch[1];
        const args = node.arguments;
        if (args.length === 0) {
          diagnostics.push(`${path}: game.settings.${method} is missing a namespace argument`);
          return;
        }
        const checked = checkNamespaceArgument(args[0], text);
        if (checked.kind === 'verified') return;
        if (checked.kind === 'unrecognized') {
          diagnostics.push(
            `${path}: game.settings.${method} uses an unrecognized namespace expression '${checked.expr}'`,
          );
          return;
        }
        if (checked.kind === 'missing') {
          diagnostics.push(`${path}: game.settings.${method} is missing a namespace argument`);
          return;
        }
        if (!namespaceAllowed(manifestId, checked.value, method, externalRead)) {
          diagnostics.push(
            `${path}: game.settings.${method} uses namespace '${checked.value}', expected '${manifestId}'`,
          );
        }
        return;
      }
      const settingKeyMatch = /^game\.settings\.settings\.([A-Za-z_$][\w$]*)$/.exec(pathExpression);
      if (settingKeyMatch) {
        const method = settingKeyMatch[1];
        const args = node.arguments;
        if (args.length === 0) {
          diagnostics.push(`${path}: setting key is missing a namespace`);
          return;
        }
        const raw = nodeText(text, args[0]);
        const literal = staticStringValue(args[0]);
        if (literal !== null) {
          const dot = literal.indexOf('.');
          if (dot <= 0) {
            diagnostics.push(`${path}: setting key '${literal}' does not include a namespace`);
            return;
          }
          const namespaceValue = literal.slice(0, dot);
          if (!namespaceAllowed(manifestId, namespaceValue, method, externalRead)) {
            diagnostics.push(`${path}: setting key uses namespace '${namespaceValue}', expected '${manifestId}'`);
          }
          return;
        }
        if (args[0].type === 'TemplateLiteral') {
          const checked = checkTemplateNamespace(args[0], manifestId, method, externalRead);
          if (checked.kind === 'verified') return;
          if (checked.kind === 'wrong') {
            diagnostics.push(`${path}: setting key uses namespace '${checked.value}', expected '${manifestId}'`);
            return;
          }
          diagnostics.push(`${path}: setting key expression '${raw}' is not a recognized namespace expression`);
          return;
        }
        const settingIdPath = expressionPath(args[0]);
        if (settingIdPath && verifiedSettingGetters.has(settingIdPath)) return;
        diagnostics.push(`${path}: setting key expression '${raw}' is not a recognized namespace expression`);
        return;
      }
      const sheetMatch = /^(.+)\.(registerSheet|unregisterSheet)$/.exec(pathExpression);
      if (sheetMatch) {
        const receiver = sheetMatch[1];
        const index = receiver.endsWith('DocumentSheetConfig') ? 1 : 0;
        const raw = node.arguments[index];
        if (!raw) {
          diagnostics.push(`${path}: sheet registration is missing a namespace argument`);
          return;
        }
        const checked = checkNamespaceArgument(raw, text);
        if (checked.kind === 'verified') return;
        if (checked.kind === 'missing') {
          diagnostics.push(`${path}: sheet registration is missing a namespace argument`);
          return;
        }
        if (checked.kind === 'unrecognized') {
          diagnostics.push(`${path}: sheet registration uses an unrecognized namespace expression '${checked.expr}'`);
          return;
        }
        if (checked.value !== manifestId) {
          diagnostics.push(`${path}: sheet registration uses namespace '${checked.value}', expected '${manifestId}'`);
        }
      }
    });
  }
  return diagnostics;
}
