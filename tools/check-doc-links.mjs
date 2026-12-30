#!/usr/bin/env node
// Validate documentation relative links, heading anchors, Foundry source references and line width.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDocumentation } from './doc-links.mjs';

const root = process.argv[2] ? resolve(process.argv[2]) : resolve(fileURLToPath(new URL('..', import.meta.url)));
const diagnostics = checkDocumentation(root);
if (diagnostics.length === 0) {
  console.log('check-doc-links: ok');
} else {
  diagnostics.forEach((diagnostic) => console.error(diagnostic));
  console.error(`check-doc-links: ${diagnostics.length} problem(s)`);
  process.exitCode = 1;
}
