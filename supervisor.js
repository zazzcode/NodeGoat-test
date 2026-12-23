"use strict";

// Runs a script of Node.js and starts it again when it ends: node supervisor.js server.js
// It gives up after too many restarts in the life of the process, or when the script ends right after its start,
// and then ends with the exit code of the script, so that the platform can react.
const { spawn } = require("child_process");
const { constants } = require("os");

const MAX_RESTARTS = 4;
const MIN_UPTIME = 1000; // Milliseconds

if (process.argv.length < 3) {
    console.error("Usage: node supervisor.js SCRIPT [ARGUMENTS]");
    process.exit(2);
}

let child;
let restarts = 0;
let stopping = false;

const start = () => {
    const started = Date.now();
    child = spawn(process.execPath, process.argv.slice(2), { stdio: "inherit" });

    child.on("error", (err) => {
        console.error(`supervisor: cannot start: ${err.message}`);
        process.exit(1);
    });

    child.on("exit", (code, signal) => {
        const exitCode = signal ? 128 + constants.signals[signal] : code;
        if (stopping) process.exit(exitCode);

        const reason = signal ? `was ended by ${signal}` : `ended with code ${code}`;
        if (Date.now() - started < MIN_UPTIME || restarts === MAX_RESTARTS) {
            console.error(`supervisor: the script ${reason}, giving up after ${restarts} restarts`);
            process.exit(exitCode);
        }
        restarts += 1;
        console.error(`supervisor: the script ${reason}, restart ${restarts} of ${MAX_RESTARTS}`);
        start();
    });
};

["SIGINT", "SIGTERM", "SIGHUP"].forEach((signal) => process.on(signal, () => {
    stopping = true;
    child.kill(signal);
}));

start();
