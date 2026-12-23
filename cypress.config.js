"use strict";

const { execFileSync } = require("child_process");
const { defineConfig } = require("cypress");
const { port, hostName } = require("./config/env/all");

const tasks = {
    dbReset() {
        execFileSync(process.execPath, ["artifacts/db-reset.js"], {
            cwd: __dirname,
            env: { ...process.env, NODE_ENV: "test" }
        });
        return null;
    }
};

module.exports = defineConfig({
    allowCypressEnv: false,
    blockHosts: "*:35729",
    fixturesFolder: "test/e2e/fixtures",
    screenshotsFolder: "test/e2e/screenshots",
    videosFolder: "test/e2e/videos",
    video: false,
    e2e: {
        baseUrl: `http://${hostName}:${port}`,
        specPattern: "test/e2e/integration/**/*_spec.js",
        supportFile: "test/e2e/support/index.js",
        setupNodeEvents(on) {
            on("task", tasks);
        }
    }
});
