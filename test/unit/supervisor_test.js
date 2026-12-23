"use strict";

const assert = require("assert");
const { describe, it, beforeEach, afterEach } = require("node:test");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { ROOT, waitFor } = require("../support/app");

const isRunning = (pid) => {
    try {
        return process.kill(pid, 0);
    } catch (err) {
        return false;
    }
};

describe("The supervisor", () => {
    let folder;
    let supervisor;

    // Runs a script under the supervisor. The script prints its process id first.
    const run = (script, ...args) => {
        const file = path.join(folder, "script.js");
        fs.writeFileSync(file, `console.log("pid " + process.pid);\n${script}`);
        supervisor = spawn(process.execPath, [path.join(ROOT, "supervisor.js"), file, ...args]);
        const result = {
            output: "",
            pids: () => (result.output.match(/pid \d+/g) || []).map((pid) => Number(pid.slice(4)))
        };
        supervisor.stdout.on("data", (data) => { result.output += data; });
        supervisor.stderr.on("data", (data) => { result.output += data; });
        result.end = new Promise((resolve) => supervisor.once("close", (code) => resolve(code)));
        return result;
    };

    beforeEach(() => { folder = fs.mkdtempSync(path.join(os.tmpdir(), "supervisor-")); });
    afterEach(() => {
        supervisor.kill("SIGKILL");
        fs.rmSync(folder, { recursive: true });
    });

    it("starts a script 4 times again and then ends with its exit code", async () => {
        const script = run("setTimeout(() => process.exit(3), 1050);");
        assert.strictEqual(await script.end, 3);
        assert.strictEqual(script.pids().length, 5);
        assert.match(script.output, /restart 4 of 4[^]*ended with code 3, giving up after 4 restarts/);
    });

    it("gives up at once on a script that ends right after its start", async () => {
        const script = run("throw new Error('broken');");
        assert.strictEqual(await script.end, 1);
        assert.strictEqual(script.pids().length, 1);
    });

    it("ends with an error when no script is given", async () => {
        supervisor = spawn(process.execPath, [path.join(ROOT, "supervisor.js")]);
        assert.strictEqual(await new Promise((resolve) => supervisor.once("close", resolve)), 2);
    });

    it("hands the arguments to the script as they are", async () => {
        const script = run("console.log(JSON.stringify(process.argv.slice(2)));", "a b", "$(id)", "; exit 9");
        assert.strictEqual(await script.end, 0);
        assert.ok(script.output.includes("[\"a b\",\"$(id)\",\"; exit 9\"]"));
    });

    ["SIGTERM", "SIGINT", "SIGHUP"].forEach((signal) => {
        it(`stops the script on ${signal} and does not start it again`, async () => {
            const script = run("setInterval(() => {}, 1000);");
            await waitFor("the script", () => script.pids().length === 1);
            supervisor.kill(signal);
            assert.strictEqual(await script.end, 128 + os.constants.signals[signal]);
            assert.strictEqual(script.pids().length, 1);
            assert.ok(!isRunning(script.pids()[0]));
        });
    });

    it("lets the script finish its own work on SIGTERM", async () => {
        const script = run(`
            process.on("SIGTERM", () => setTimeout(() => { console.log("done"); process.exit(0); }, 300));
            setInterval(() => {}, 1000);
            console.log("ready");`);
        await waitFor("the script", () => script.output.includes("ready"));
        supervisor.kill("SIGTERM");
        assert.strictEqual(await script.end, 0);
        assert.ok(script.output.includes("done"));
    });
});
