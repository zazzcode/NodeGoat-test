"use strict";

const assert = require("assert");
const { describe, it, before, after, beforeEach } = require("node:test");
const http = require("http");
const { URLSearchParams } = require("url");
const { App, freePort, resetDatabase } = require("../support/app");

const TUTORIAL_PAGES = ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "redos", "ssrf"];

// The rows of a table or panel, without markup and repeated white space
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const memos = (html) => html.split("<div class=\"panel panel-info\">").slice(1)
    .map((part) => part.split("<div class=\"panel-body\">")[1].split("</div>")[0].trim());

describe("Pages", () => {
    const app = new App();
    before(() => app.start());
    after(() => app.stop());
    beforeEach(resetDatabase);

    describe("static files and unknown addresses", () => {
        [
            ["/favicon.ico", "image/x-icon"],
            ["/vendor/bootstrap/bootstrap.css", "text/css"],
            ["/images/owasplogo.png", "image/png"]
        ].forEach(([url, type]) => {
            it(`serves ${url}`, async () => {
                const response = await app.client().get(url);
                assert.strictEqual(response.status, 200);
                assert.ok(response.headers["content-type"].startsWith(type));
                assert.ok(response.body.length > 0);
            });
        });

        it("does not serve files outside of the public folder", async () => {
            for (const url of ["/../../package.json", "/..%2f..%2fpackage.json", "/%2e%2e/%2e%2e/server.js"]) {
                const response = await app.client().get(url);
                assert.ok([400, 403, 404].includes(response.status), `${url}: ${response.status}`);
                assert.ok(!response.body.includes("owasp-nodejs-goat"));
            }
        });

        it("answers an unknown address with 404", async () => {
            const response = await app.client().get("/invented");
            assert.strictEqual(response.status, 404);
            assert.ok(response.body.includes("Cannot GET /invented"));
        });

        it("shows every tutorial page inside its layout", async () => {
            for (const page of ["", ...TUTORIAL_PAGES.map((name) => `/${name}`)]) {
                const response = await app.client().get(`/tutorial${page}`);
                assert.strictEqual(response.status, 200, page);
                assert.ok(response.body.includes("side-nav"), page);
                assert.ok(response.body.includes("panel"), page);
                assert.ok(!/\{[{%]/.test(response.body), page);
            }
        });
    });

    describe("dashboard and menu", () => {
        it("shows a user the user's name and menu", async () => {
            const { status, body } = await (await app.signedIn("user1")).get("/dashboard");
            assert.strictEqual(status, 200);
            assert.ok(body.includes("John Doe"));
            assert.ok(body.includes("href=\"/allocations/2\""));
            assert.ok(body.includes("id=\"profile-menu-link\""));
            assert.ok(!/\{[{%]/.test(body));
        });

        it("shows the menu of an administrator on the benefits page", async () => {
            const { body } = await (await app.signedIn("admin")).get("/benefits");
            assert.ok(body.includes("href=\"/benefits\""));
            assert.ok(!body.includes("id=\"allocations-menu-link\""));
            assert.ok(!body.includes("id=\"profile-menu-link\""));
        });

        it("follows the link to the learning resources", async () => {
            const response = await (await app.signedIn("user1")).get("/learn?url=/dashboard");
            assert.deepStrictEqual([response.status, response.location], [302, "/dashboard"]);
        });
    });

    describe("contributions", () => {
        const rows = (html) => text(html.split("<tbody>")[1].split("</tbody>")[0]).match(/\d+ %/g);

        it("shows the default values", async () => {
            const { status, body } = await (await app.signedIn("user1")).get("/contributions");
            assert.strictEqual(status, 200);
            assert.deepStrictEqual(rows(body), ["2 %", "2 %", "2 %"]);
        });

        it("stores new values for this user only", async () => {
            const client = await app.signedIn("user1");
            const update = await client.post("/contributions", { preTax: "12", roth: "5", afterTax: "3" });
            assert.strictEqual(update.status, 200);
            assert.ok(update.body.includes("alert-success"));
            assert.ok(update.body.includes("John Doe"));
            assert.deepStrictEqual(rows(update.body), ["12 %", "5 %", "3 %"]);
            assert.deepStrictEqual(rows((await client.get("/contributions")).body), ["12 %", "5 %", "3 %"]);

            await client.post("/contributions", { preTax: "1", roth: "1", afterTax: "0" });
            assert.deepStrictEqual(rows((await client.get("/contributions")).body), ["1 %", "1 %", "0 %"]);

            const other = await app.signedIn("user2");
            assert.deepStrictEqual(rows((await other.get("/contributions")).body), ["2 %", "2 %", "2 %"]);
        });

        [
            ["more than 30 percent", { preTax: "20", roth: "10", afterTax: "1" }, "cannot exceed 30 %"],
            ["a negative value", { preTax: "-1", roth: "1", afterTax: "1" }, "Invalid contribution percentages"],
            ["empty values", { preTax: "", roth: "", afterTax: "" }, "Invalid contribution percentages"],
            ["missing values", {}, "Invalid contribution percentages"]
        ].forEach(([name, fields, message]) => {
            it(`refuses ${name}`, async () => {
                const client = await app.signedIn("user1");
                const response = await client.post("/contributions", fields);
                assert.strictEqual(response.status, 200);
                assert.ok(response.body.includes(message));
                assert.deepStrictEqual(rows((await client.get("/contributions")).body), ["2 %", "2 %", "2 %"]);
            });
        });
    });

    describe("allocations", () => {
        it("shows the allocation of the user", async () => {
            const { status, body } = await (await app.signedIn("user1")).get("/allocations/2");
            assert.strictEqual(status, 200);
            assert.ok(body.includes("Asset Allocations for John Doe"));
            const values = text(body.split("Asset Allocations for")[1]).match(/\d+(?= %)/g).map(Number);
            assert.strictEqual(values.length, 3);
            assert.strictEqual(values[0] + values[1] + values[2], 100);
        });

        it("keeps an allocation above the threshold", async () => {
            const { status, body } = await (await app.signedIn("user1")).get("/allocations/2?threshold=0");
            assert.strictEqual(status, 200);
            assert.ok(body.includes("Asset Allocations for John Doe"));
        });

        it("shows the error page when no allocation is above the threshold", async () => {
            const client = await app.signedIn("user1");
            const { status, body } = await client.get("/allocations/2?threshold=99");
            assert.strictEqual(status, 500);
            assert.ok(body.includes("ERROR: No allocations found for the user"));
            assert.strictEqual((await client.get("/dashboard")).status, 200);
        });
    });

    describe("memos", () => {
        const add = async (memo) => {
            const response = await (await app.signedIn("user1")).post("/memos", { memo });
            assert.strictEqual(response.status, 200);
            return memos(response.body);
        };

        it("shows an empty list", async () => {
            const { status, body } = await (await app.signedIn("user1")).get("/memos");
            assert.strictEqual(status, 200);
            assert.deepStrictEqual(memos(body), []);
        });

        it("shows the newest memo first, also to another user", async () => {
            await add("first");
            await add("second");
            const { body } = await (await app.signedIn("user2")).get("/memos");
            assert.deepStrictEqual(memos(body), ["<p>second</p>", "<p>first</p>"]);
        });

        [
            ["emphasis", "**bold** and *thin*", "<p><strong>bold</strong> and <em>thin</em></p>"],
            ["a list", "* one\n* two", "<ul>\n<li>one</li>\n<li>two</li>\n</ul>"],
            ["a link", "[site](https://example.test/a?b=1)", "<p><a href=\"https://example.test/a?b=1\">site</a></p>"],
            ["code", "`a < b`", "<p><code>a &lt; b</code></p>"],
            ["template code as text", "{{ 7 | times: 6 }} {% if true %}", "<p>{{ 7 | times: 6 }} {% if true %}</p>"],
            ["an empty memo", "", ""]
        ].forEach(([name, memo, expected]) => {
            it(`formats ${name}`, async () => {
                assert.deepStrictEqual(await add(memo), [expected]);
            });
        });

        it("shows a table", async () => {
            const [html] = await add("a | b\n--|--\n1 | 2");
            assert.strictEqual(text(html).trim(), "a b 1 2");
            assert.ok(html.includes("<th>a</th>") && html.includes("<td>1</td>"));
        });

        it("shows HTML as text", async () => {
            const [html] = await add("<b onclick=\"x()\">hi</b>");
            assert.ok(!html.includes("<b"));
            assert.ok(html.includes("&lt;b onclick="));
        });

        it("names no file of the server when a memo cannot be shown", async () => {
            const client = await app.signedIn("user1");
            const response = await client.request("POST", "/memos", {
                headers: { "content-type": "application/json" },
                body: "{\"memo\":5}"
            });
            assert.strictEqual(response.status, 500);
            assert.ok(response.body.includes("Oops.."));
            assert.ok(!/memos\.html|app\/views/.test(response.body));
        });

        it("refuses a memo with a name that MongoDB reserves and stays usable", async () => {
            const client = await app.signedIn("user1");
            assert.strictEqual((await client.postJson("/memos", { memo: { $a: 1 } })).status, 500);
            const { status, body } = await client.get("/memos");
            assert.strictEqual(status, 200);
            assert.deepStrictEqual(memos(body), []);
        });

        it("shows a small memo with a very wide table and stays usable", async () => {
            const client = await app.signedIn("user1");
            const memo = `${"a|".repeat(2000)}\n${"-|".repeat(2000)}\n${"x\n".repeat(10000)}`;
            const response = await client.post("/memos", { memo });
            assert.strictEqual(response.status, 200);
            assert.ok(response.body.length < 1000000);
        });

        it("drops a link that runs a script", async () => {
            const [html] = await add("[click](javascript:run())");
            assert.ok(!html.includes("href"));
        });
    });

    describe("benefits", () => {
        const dates = (html) => html.match(/name="benefitStartDate" value="[^"]*"/g)
            .map((input) => input.split("value=")[1].replace(/"/g, ""));

        it("lists the users without the administrator", async () => {
            const { status, body } = await (await app.signedIn("admin")).get("/benefits");
            assert.strictEqual(status, 200);
            assert.ok(body.includes("<td>John</td>") && body.includes("<td>Will</td>"));
            assert.ok(!body.includes("<td>Node Goat</td>"));
            assert.deepStrictEqual(dates(body), ["2030-01-10", "2025-11-30"]);
        });

        it("stores a new start date for one user", async () => {
            const client = await app.signedIn("admin");
            const response = await client.post("/benefits", { userId: "2", benefitStartDate: "2099-01-10" });
            assert.strictEqual(response.status, 200);
            assert.ok(response.body.includes("alert-success"));
            assert.deepStrictEqual(dates((await client.get("/benefits")).body), ["2099-01-10", "2025-11-30"]);
        });

        it("changes nobody for an unknown user", async () => {
            const client = await app.signedIn("admin");
            const response = await client.post("/benefits", { userId: "none", benefitStartDate: "2099-01-10" });
            assert.strictEqual(response.status, 200);
            assert.deepStrictEqual(dates(response.body), ["2030-01-10", "2025-11-30"]);
        });
    });

    describe("profile", () => {
        const value = (html, name) => html.match(new RegExp(`name="${name}" value="([^"]*)"`))[1];
        const PROFILE = {
            firstName: "Jane",
            lastName: "Roe",
            ssn: "111-22-3333",
            dob: "1980-01-02",
            address: "1 Main St",
            bankAcc: "42",
            bankRouting: "0198212#"
        };

        it("stores changes", async () => {
            const client = await app.signedIn("user1");
            const update = await client.post("/profile", PROFILE);
            assert.strictEqual(update.status, 200);
            assert.ok(update.body.includes("alert-success"));

            const { body } = await client.get("/profile");
            ["lastName", "ssn", "dob", "address", "bankAcc", "bankRouting"].forEach((name) => {
                assert.strictEqual(value(body, name), PROFILE[name], name);
            });
            assert.ok((await client.get("/dashboard")).body.includes("Jane Roe"));
        });

        it("refuses a routing number in the wrong form and stores nothing", async () => {
            const client = await app.signedIn("user1");
            const response = await client.post("/profile", { ...PROFILE, bankRouting: "123" });
            assert.strictEqual(response.status, 200);
            assert.ok(response.body.includes("Bank Routing number does not comply"));
            assert.ok((await client.get("/dashboard")).body.includes("John Doe"));
        });

        it("refuses an empty form", async () => {
            const response = await (await app.signedIn("user1")).post("/profile", {});
            assert.strictEqual(response.status, 200);
            assert.ok(response.body.includes("Bank Routing number does not comply"));
        });
    });

    describe("forms without any content", () => {
        [
            ["/contributions", "Invalid contribution percentages"],
            ["/profile", "Bank Routing number does not comply"],
            ["/benefits", "Benefits Start Date"],
            ["/memos", "Send a memo"]
        ].forEach(([page, message]) => {
            it(`answers ${page} with its page`, async () => {
                const response = await (await app.signedIn("user1")).request("POST", page);
                assert.strictEqual(response.status, 200);
                assert.ok(response.body.includes(message));
            });
        });
    });

    describe("research", () => {
        let quotes;
        let address;

        before((context, done) => {
            quotes = http.createServer((request, response) => {
                if (request.url === "/quote/BROKEN") return request.socket.destroy();
                const found = request.url === "/quote/ABC";
                response.writeHead(found ? 200 : 404, { "content-type": "text/html" });
                return response.end(found ? "<p>ABC 12.50</p>" : "<p>unknown</p>");
            });
            quotes.listen(0, "127.0.0.1", () => {
                address = `http://127.0.0.1:${quotes.address().port}/quote/`;
                done();
            });
        });
        after((context, done) => quotes.close(done));

        const ask = async (url, symbol) => (await app.signedIn("user1"))
            .get(`/research?${new URLSearchParams({ url, symbol })}`);

        it("shows the search form", async () => {
            const { status, body } = await (await app.signedIn("user1")).get("/research");
            assert.strictEqual(status, 200);
            assert.ok(body.includes("action=\"/research\""));
        });

        it("shows the answer of the quote service", async () => {
            const { status, headers, body } = await ask(address, "ABC");
            assert.strictEqual(status, 200);
            assert.strictEqual(headers["content-type"], "text/html");
            assert.ok(body.includes("stock information you requested") && body.includes("<p>ABC 12.50</p>"));
        });

        it("shows the answer for an unknown symbol", async () => {
            assert.ok((await ask(address, "NONE")).body.includes("<p>unknown</p>"));
        });

        it("answers when the quote service stops halfway or does not run", async () => {
            const closed = `http://127.0.0.1:${await freePort()}/`;
            for (const [url, symbol] of [[address, "BROKEN"], [closed, "ABC"]]) {
                const { status, body } = await ask(url, symbol);
                assert.strictEqual(status, 200);
                assert.strictEqual(text(body).trim(), "The following is the stock information you requested.");
            }
            assert.strictEqual((await app.client().get("/login")).status, 200);
        });
    });
});
