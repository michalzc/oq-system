export default {
  '*.(js|cjs|mjs)': 'eslint --fix',
  '*.(less)': 'stylelint',
  '*.(json|yml|less)': 'prettier --write',
  // A function, so the staged paths are not passed as arguments.
  '{docs/packs,src/packs/documentation}/**': () => 'yarn check:docs',
  '*.md': () => 'yarn check:docs:links',
};
