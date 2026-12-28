module.exports = {
  extends: ['stylelint-config-recommended-less'],
  rules: {
    'declaration-property-value-disallowed-list': [
      { '/.*/': ['/@(npc-)?dark-color\\b/'] },
      { message: 'Use var(--oq-accent), which follows the PC or NPC palette (src/styles/accent.less).' },
    ],
  },
  overrides: [
    {
      files: ['src/styles/accent.less'],
      rules: { 'declaration-property-value-disallowed-list': null },
    },
  ],
};
