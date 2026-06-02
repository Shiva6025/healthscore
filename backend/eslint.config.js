import js from '@eslint/js';

export default [
  {
    // Explicitly exclude generated and vendored directories from all analysis
    ignores: [
      'node_modules/**',
      'prisma/migrations/**',
    ],
  },
  {
    ...js.configs.recommended,
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'no-console':     'off',
    },
  },
];
