"use strict";

const assert = require("assert");
const { describe, it, before, after, beforeEach } = require("node:test");
const { App, USERS, resetDatabase } = require("../support/app");

const PROTECTED_PAGES = ["/dashboard", "/contributions", "/allocations/2", "/memos", "/profile", "/benefits",
    "/research", "/learn?url=/dashboard"
];

const NEW_USER = {
    userName: "new_user",
    firstName: "Ada",
    lastName: "Lovelace",
    password: "New1_123",
    verify: "New1_123",
    email: "ada@example.test"
};

describe("Sign-in, sign-up and sessions", () => {
    const app = new App();
    before(() => app.start());
    after(() => app.stop());
    beforeEach(resetDatabase);

    it("shows the sign-in form", async () => {
        const response = await app.client().get("/login");
        assert.strictEqual(response.status, 200);
        assert.ok(response.headers["content-type"].startsWith("text/html"));
        assert.ok(response.body.includes("id=\"userName\" name=\"userName\" value=\"\""));
        assert.ok(!response.body.includes("Invalid"));
    });

    it("sends a user to the dashboard and an administrator to the benefits", async () => {
        const user = await app.client().post("/login", USERS.user1);
        assert.deepStrictEqual([user.status, user.location], [302, "/dashboard"]);
        const admin = await app.client().post("/login", USERS.admin);
        assert.deepStrictEqual([admin.status, admin.location], [302, "/benefits"]);
    });

    it("sets a session cookie that scripts cannot read", async () => {
        const response = await app.client().post("/login", USERS.user1);
        assert.ok(/^connect\.sid=s%3A[^;]+; Path=\/; HttpOnly$/.test(response.headers["set-cookie"][0]));
    });

    [
        ["a wrong password", { userName: "user1", password: "wrong" }, "Invalid password"],
        ["an unknown user", { userName: "nobody", password: "wrong" }, "Invalid username"],
        ["empty fields", { userName: "", password: "" }, "Invalid username"],
        ["a missing password", { userName: "user1" }, "Invalid password"],
        ["a repeated field", "userName=user1&userName=user2&password=User1_123", "Invalid username"]
    ].forEach(([name, fields, message]) => {
        it(`refuses ${name}`, async () => {
            const client = app.client();
            const response = await client.post("/login", fields);
            assert.strictEqual(response.status, 200);
            assert.ok(response.body.includes(message));
            assert.strictEqual((await client.get("/dashboard")).location, "/login");
        });
    });

    it("refuses a sign-in without any content", async () => {
        const response = await app.client().request("POST", "/login");
        assert.strictEqual(response.status, 200);
        assert.ok(response.body.includes("Invalid username"));
    });

    it("accepts a sign-in as JSON", async () => {
        const response = await app.client().postJson("/login", USERS.user1);
        assert.deepStrictEqual([response.status, response.location], [302, "/dashboard"]);
    });

    it("answers broken JSON with the error page and keeps running", async () => {
        const response = await app.client().postJson("/login", "{\"userName\":");
        assert.strictEqual(response.status, 500);
        assert.ok(response.body.includes("SyntaxError"));
        assert.strictEqual((await app.client().get("/login")).status, 200);
    });

    it("answers a request above the size limit with the error page and keeps running", async () => {
        const response = await app.client().post("/login", { userName: "a".repeat(110 * 1024) });
        assert.strictEqual(response.status, 500);
        assert.ok(response.body.includes("request entity too large"));
        assert.strictEqual((await app.client().get("/login")).status, 200);
    });

    PROTECTED_PAGES.forEach((page) => {
        it(`sends a visitor from ${page} to the sign-in form`, async () => {
            const response = await app.client().get(page);
            assert.deepStrictEqual([response.status, response.location], [302, "/login"]);
        });
    });

    [
        ["/profile", { firstName: "Mallory" }],
        ["/contributions", { preTax: "1", afterTax: "1", roth: "1" }],
        ["/benefits", { userId: "2", benefitStartDate: "2031-01-01" }],
        ["/memos", { memo: "from a visitor" }]
    ].forEach(([page, fields]) => {
        it(`refuses a form that a visitor sends to ${page}`, async () => {
            const response = await app.client().post(page, fields);
            assert.deepStrictEqual([response.status, response.location], [302, "/login"]);

            // Nothing was stored
            const memos = await (await app.signedIn("user1")).get("/memos");
            assert.ok(!memos.body.includes("from a visitor"));
            const benefits = await (await app.signedIn("admin")).get("/benefits");
            assert.ok(benefits.body.includes("2030-01-10") && !benefits.body.includes("2031-01-01"));
        });
    });

    it("shows the sign-up form", async () => {
        const response = await app.client().get("/signup");
        assert.strictEqual(response.status, 200);
        assert.ok(response.body.includes("name=\"verify\""));
    });

    it("sends a visitor from / to the sign-in form and a user to the dashboard", async () => {
        assert.strictEqual((await app.client().get("/")).location, "/login");
        const response = await (await app.signedIn("user1")).get("/");
        assert.strictEqual(response.status, 200);
        assert.ok(response.body.includes("John Doe"));
    });

    it("refuses a session cookie with a changed signature", async () => {
        const client = await app.signedIn("user1");
        client.cookie = `${client.cookie.slice(0, -4)}AAAA`;
        assert.strictEqual((await client.get("/dashboard")).location, "/login");
    });

    it("ends the session on sign-out", async () => {
        const client = await app.signedIn("user1");
        assert.strictEqual((await client.get("/dashboard")).status, 200);
        const response = await client.get("/logout");
        assert.deepStrictEqual([response.status, response.location], [302, "/"]);
        assert.strictEqual((await client.get("/dashboard")).location, "/login");
    });

    it("keeps the sessions of two users apart", async () => {
        const [first, second] = [await app.signedIn("user1"), await app.signedIn("user2")];
        assert.ok((await first.get("/dashboard")).body.includes("John Doe"));
        assert.ok((await second.get("/dashboard")).body.includes("Will Smith"));
        assert.ok((await first.get("/dashboard")).body.includes("John Doe"));
    });

    it("signs up a new user, who can then sign in", async () => {
        const client = app.client();
        const response = await client.post("/signup", NEW_USER);
        assert.strictEqual(response.status, 200);
        assert.ok(response.body.includes("Ada Lovelace"));
        assert.ok(response.body.includes("href=\"/allocations/4\""));
        assert.ok((await client.get("/dashboard")).body.includes("Ada Lovelace"));

        const again = await app.client().post("/login", NEW_USER);
        assert.deepStrictEqual([again.status, again.location], [302, "/dashboard"]);
    });

    it("gives a new user an allocation of 100 percent", async () => {
        const client = app.client();
        await client.post("/signup", NEW_USER);
        const response = await client.get("/allocations/4");
        assert.strictEqual(response.status, 200);
        assert.ok(response.body.includes("Asset Allocations for Ada Lovelace"));
        const shares = response.body.match(/<strong>\d+ %<\/strong>/g).map((share) => parseInt(share.slice(8), 10));
        assert.strictEqual(shares.length, 3);
        assert.strictEqual(shares[0] + shares[1] + shares[2], 100);
    });

    it("gives every new user an account number of its own", async () => {
        await app.client().post("/signup", NEW_USER);
        const response = await app.client().post("/signup", { ...NEW_USER, userName: "second" });
        assert.ok(response.body.includes("href=\"/allocations/5\""));
    });

    [
        ["a user name that is taken", { userName: "user1" }, "User name already in use"],
        ["an empty user name", { userName: "" }, "Invalid user name."],
        ["passwords that differ", { verify: "other" }, "Password must match"],
        ["a wrong email address", { email: "nowhere" }, "Invalid email address"]
    ].forEach(([name, change, message]) => {
        it(`refuses a sign-up with ${name}`, async () => {
            const client = app.client();
            const response = await client.post("/signup", { ...NEW_USER, ...change });
            assert.strictEqual(response.status, 200);
            assert.ok(response.body.includes(message));
            assert.strictEqual((await client.get("/dashboard")).location, "/login");
        });
    });
});
