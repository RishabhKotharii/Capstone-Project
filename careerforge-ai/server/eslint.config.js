export default [{
  files: ["**/*.js"],
  languageOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    globals: {
      process: "readonly", console: "readonly", fetch: "readonly", AbortSignal: "readonly", Response: "readonly",
      beforeAll: "readonly", afterAll: "readonly", afterEach: "readonly",
    },
  },
  rules: { "no-unused-vars": ["error", { argsIgnorePattern: "^_" }], "no-undef": "error" },
}];
