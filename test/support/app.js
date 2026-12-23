"use strict";

// Starts the real application on a free port, with a database of its own, and sends it requests.
// The database is wiped before every test: never point TEST_MONGODB_URI at data that you want to keep.

const { execFile, spawn } = require("child_process");
const http = require("http");
const net = require("net");
const path = require("path");
const { URLSearchParams } = require("url");

const ROOT = path.resolve(__dirname, "../..");
const DATABASE = process.env.TEST_MONGODB_URI || "mongodb://localhost:27017/nodegoat_test";

const USERS = {
    admin: { userName: "admin", password: "Admin_123" },
    user1: { userName: "user1", password: "User1_123" },
    user2: { userName: "user2", password: "User2_123" }
};

const freePort = () => new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        server.close(() => resolve(port));
    });
});

const environment = (port) => ({ ...process.env, NODE_ENV: "test", PORT: String(port), MONGODB_URI: DATABASE });

const resetDatabase = () => new Promise((resolve, reject) => {
    execFile(process.execPath, ["artifacts/db-reset.js"], { cwd: ROOT, env: environment(0) }, (err, stdout) => {
        if (err || !stdout.includes("Database reset performed successfully")) {
            return reject(new Error(`The database reset failed: ${stdout}`));
        }
        return resolve();
    });
});

// Runs the check again until it returns something, or fails after the time limit
const waitFor = async (what, check, limit = 15000) => {
    const end = Date.now() + limit;
    while (Date.now() < end) {
        const result = await check();
        if (result) return result;
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Timed out while waiting for ${what}`);
};

const send = (port, method, url, { headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const request = http.request({ host: "127.0.0.1", port, method, path: url, headers, agent: false }, (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("error", reject);
        response.on("end", () => resolve({
            status: response.statusCode,
            headers: response.headers,
            location: response.headers.location,
            body: Buffer.concat(chunks).toString()
        }));
    });
    request.setTimeout(10000, () => request.destroy(new Error(`No answer from ${method} ${url}`)));
    request.on("error", reject);
    request.end(body);
});

// A browser session: keeps the cookie between requests
class Client {
    constructor(port) {
        this.port = port;
        this.cookie = "";
    }

    async request(method, url, options = {}) {
        const headers = { ...options.headers };
        if (this.cookie) headers.cookie = this.cookie;
        const response = await send(this.port, method, url, { ...options, headers });
        const [cookie] = response.headers["set-cookie"] || [];
        if (cookie) this.cookie = cookie.split(";")[0];
        return response;
    }

    get(url) {
        return this.request("GET", url);
    }

    post(url, fields) {
        const body = typeof fields === "string" ? fields : new URLSearchParams(fields).toString();
        return this.request("POST", url, {
            headers: {
                "content-type": "application/x-www-form-urlencoded",
                "content-length": Buffer.byteLength(body)
            },
            body
        });
    }

    postJson(url, value) {
        const body = typeof value === "string" ? value : JSON.stringify(value);
        return this.request("POST", url, {
            headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) },
            body
        });
    }
}

class App {
    async start() {
        this.port = await freePort();
        this.output = "";
        this.process = spawn(process.execPath, ["server.js"], { cwd: ROOT, env: environment(this.port) });
        this.process.stdout.on("data", (data) => { this.output += data; });
        this.process.stderr.on("data", (data) => { this.output += data; });
        await waitFor("the application to start", () => {
            if (this.process.exitCode !== null) throw new Error(`The application stopped:\n${this.output}`);
            return this.output.includes(`listening on port ${this.port}`);
        });
    }

    stop() {
        if (!this.process || this.process.exitCode !== null) return Promise.resolve();
        return new Promise((resolve) => {
            this.process.once("exit", resolve);
            this.process.kill();
        });
    }

    client() {
        return new Client(this.port);
    }

    async signedIn(name) {
        const client = this.client();
        const response = await client.post("/login", USERS[name]);
        if (response.status !== 302) throw new Error(`${name} could not sign in`);
        return client;
    }
}

module.exports = { App, Client, ROOT, USERS, environment, freePort, resetDatabase, waitFor };
