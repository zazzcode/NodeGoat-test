/* jshint mocha: true */
"use strict";

const assert = require("assert");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Client, ROOT, environment, freePort, resetDatabase, waitFor } = require("../support/app");

// The command that the Procfile runs in production
const [command, ...args] = fs.readFileSync(path.join(ROOT, "Procfile"), "utf8").trim().replace(/^web: /, "").split(" ");

describe("The process manager of the Procfile", function() {
    this.timeout(60000);

    let manager;
    let port;
    let output = "";
    let home;
    let started;

    const answers = () => new Client(port).get("/login").then((response) => response.status === 200, () => false);
    const starts = () => output.split(`listening on port ${port}`).length - 1;
    // The process that listens on the port is the only one that has server.js as its script
    const server = () => new Promise((resolve) => {
        const list = spawn("ps", ["-A", "-o", "pid,ppid,args"]);
        let lines = "";
        list.stdout.on("data", (data) => { lines += data; });
        list.on("close", () => {
            const rows = lines.split("\n").map((line) => line.trim().split(/\s+/));
            const row = rows.find(([, parent, ...rest]) =>
                parent === String(manager.pid) && /server\.js$/.test(rest.join(" ")));
            resolve(row && Number(row[0]));
        });
    });

    before(async () => {
        await resetDatabase();
        port = await freePort();
        home = fs.mkdtempSync(path.join(os.tmpdir(), "nodegoat-"));
        manager = spawn(command, args, { cwd: ROOT, env: { ...environment(port), HOME: home } });
        manager.stdout.on("data", (data) => { output += data; });
        manager.stderr.on("data", (data) => { output += data; });
        await waitFor("the first start", answers, 30000);
        started = Date.now();
    });

    after(async () => {
        const last = await server();
        if (manager.exitCode === null && manager.signalCode === null) {
            const stopped = new Promise((resolve) => manager.once("exit", resolve));
            manager.kill();
            await stopped;
        }
        // The manager can leave the application running when it is stopped
        if (last && await answers()) process.kill(last);
        await waitFor("the application to stop", async () => !(await answers()));
    });

    it("starts the application again when it was killed", async () => {
        const first = await waitFor("the server process", server);
        // The manager gives up on a process that ends within its first second
        await waitFor("the first second to pass", () => Date.now() - started > 1500);
        process.kill(first, "SIGKILL");
        await waitFor("the second start", () => starts() === 2, 30000).catch((err) => {
            throw new Error(`${err.message}. The output was:\n${output}`);
        });
        assert.ok(await waitFor("an answer", answers));
        assert.notStrictEqual(await waitFor("the new server process", server), first);
    });
});
