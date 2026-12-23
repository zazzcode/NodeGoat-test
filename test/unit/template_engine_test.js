"use strict";

const assert = require("assert");
const { describe, it, before, after } = require("node:test");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { templateEngine } = require("../../app/template-engine");

describe("The template engine", () => {
    let folder;
    before(() => { folder = fs.mkdtempSync(path.join(os.tmpdir(), "views-")); });
    after(() => fs.rmSync(folder, { recursive: true }));

    const render = (template, values) => new Promise((resolve, reject) => {
        const file = path.join(folder, "page.html");
        fs.writeFileSync(file, template);
        templateEngine(folder)(file, values, (err, html) => err ? reject(err) : resolve(html));
    });

    it("shows values as they are and nothing for missing ones", async () => {
        assert.strictEqual(await render("{{ a }}|{{ b }}|{{ c.d }}", { a: "<i>", b: null }), "<i>||");
    });

    ["", 0, false, null, undefined].forEach((value) => {
        it(`takes ${JSON.stringify(value)} as false`, async () => {
            assert.strictEqual(await render("{% if a %}yes{% else %}no{% endif %}", { a: value }), "no");
        });
    });

    it("refuses an unknown filter", async () => {
        await assert.rejects(render("{{ a | memo_htm }}", { a: "<script>" }), /undefined filter/);
    });

    it("hands an error that the callback throws back to the callback", async () => {
        const file = path.join(folder, "page.html");
        fs.writeFileSync(file, "text");
        const calls = [];
        await new Promise((resolve) => templateEngine(folder)(file, {}, (err, html) => {
            calls.push([err && err.message, html]);
            if (err) return resolve();
            throw new Error("already answered");
        }));
        assert.deepStrictEqual(calls, [[null, "text"], ["already answered", undefined]]);
    });
});
