"use strict";

const globals = require("globals");

const mustBeStrict = ["error", {
    selector: "Program:has(:function):not(:has(ExpressionStatement[directive='use strict']))",
    message: "Missing \"use strict\"."
}];

// The rules that ESLint recommends, without the one for unused variables, and more that JSHint checked here before
const RULES = [
    "block-scoped-var", "constructor-super", "dot-notation", "eqeqeq", "for-direction", "getter-return",
    "no-array-constructor", "no-async-promise-executor", "no-bitwise", "no-caller", "no-case-declarations",
    "no-class-assign", "no-compare-neg-zero", "no-cond-assign", "no-const-assign",
    "no-constant-binary-expression", "no-constant-condition", "no-control-regex", "no-debugger",
    "no-delete-var", "no-dupe-args", "no-dupe-class-members", "no-dupe-else-if", "no-dupe-keys",
    "no-duplicate-case", "no-empty", "no-empty-character-class", "no-empty-pattern", "no-empty-static-block",
    "no-eval", "no-ex-assign", "no-extend-native", "no-extra-boolean-cast", "no-fallthrough", "no-func-assign",
    "no-global-assign", "no-implied-eval", "no-import-assign", "no-invalid-regexp",
    "no-irregular-whitespace", "no-iterator", "no-label-var", "no-loop-func", "no-loss-of-precision",
    "no-misleading-character-class", "no-multi-str", "no-new", "no-new-func", "no-new-native-nonconstructor",
    "no-new-wrappers", "no-nonoctal-decimal-escape", "no-obj-calls", "no-object-constructor", "no-octal",
    "no-octal-escape", "no-proto", "no-prototype-builtins", "no-redeclare", "no-regex-spaces",
    "no-return-assign", "no-script-url", "no-self-assign", "no-setter-return", "no-shadow-restricted-names",
    "no-sparse-arrays", "no-this-before-super", "no-unassigned-vars", "no-undef", "no-undef-init",
    "no-unexpected-multiline", "no-unreachable", "no-unsafe-finally", "no-unsafe-negation",
    "no-unsafe-optional-chaining", "no-unused-expressions", "no-unused-labels",
    "no-unused-private-class-members", "no-use-before-define", "no-useless-assignment",
    "no-useless-backreference", "no-useless-catch", "no-useless-escape", "no-with", "preserve-caught-error",
    "require-yield", "semi", "use-isnan", "valid-typeof", "wrap-iife"
];

module.exports = [
    { ignores: ["app/assets/vendor/**", ".agents/**", ".zazzles/**"] },
    {
        files: ["**/*.js"],
        languageOptions: {
            ecmaVersion: 2020,
            sourceType: "commonjs",
            globals: { ...globals.node }
        },
        rules: {
            ...Object.fromEntries(RULES.map((rule) => [rule, "error"])),
            "camelcase": ["error", { properties: "always" }],
            "max-len": ["error", { code: 120 }],
            "new-cap": ["error", { capIsNew: false }],
            "no-inner-declarations": ["error", "functions", { blockScopedFunctions: "disallow" }],
            "no-restricted-syntax": mustBeStrict,
            "quotes": ["error", "double", { allowTemplateLiterals: true }]
        }
    },
    {
        files: ["app/assets/js/**"],
        languageOptions: { sourceType: "script", globals: { ...globals.browser } }
    },
    {
        files: ["test/e2e/**"],
        languageOptions: { globals: { ...globals.browser, ...globals.mocha, cy: false, Cypress: false, expect: false } }
    }
];
