"use strict";

const globals = require("globals");

const mustBeStrict = ["error", {
    selector: "Program:has(:function):not(:has(ExpressionStatement[directive='use strict']))",
    message: "Missing \"use strict\"."
}];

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
            "camelcase": ["error", { properties: "always" }],
            "eqeqeq": "error",
            "max-len": ["error", { code: 120 }],
            "new-cap": ["error", { capIsNew: false }],
            "no-bitwise": "error",
            "no-array-constructor": "error",
            "no-caller": "error",
            "no-cond-assign": "error",
            "no-debugger": "error",
            "no-dupe-args": "error",
            "no-dupe-else-if": "error",
            "no-dupe-keys": "error",
            "no-duplicate-case": "error",
            "no-empty": "error",
            "no-eval": "error",
            "no-extend-native": "error",
            "no-fallthrough": "error",
            "no-func-assign": "error",
            "no-implied-eval": "error",
            "no-invalid-regexp": "error",
            "no-loop-func": "error",
            "no-new-func": "error",
            "no-new-wrappers": "error",
            "no-object-constructor": "error",
            "no-redeclare": "error",
            "no-restricted-syntax": mustBeStrict,
            "no-self-assign": "error",
            "no-undef": "error",
            "no-unreachable": "error",
            "no-unused-expressions": "error",
            "no-use-before-define": "error",
            "quotes": ["error", "double", { allowTemplateLiterals: true }],
            "semi": "error",
            "use-isnan": "error"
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
