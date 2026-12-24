"use strict";

const assert = require("assert");
const { describe, it } = require("node:test");
const { connectToDatabase } = require("../../app/data/connect-to-database");

const [, HOST] = /^mongodb:\/\/([^/?]+)/.exec(process.env.TEST_MONGODB_URI || "mongodb://localhost:27017");

describe("The address of the database", () => {
    [
        ["/shop", "shop"],
        ["/shop?retryWrites=true", "shop"],
        ["", "admin"],
        ["/", "admin"],
        ["/?retryWrites=true", "admin"],
        ["/ ", "admin"]
    ].forEach(([path, name]) => {
        it(`"${path}" opens the database "${name}"`, async () => {
            const { client, database } = await connectToDatabase(`mongodb://${HOST}${path}`);
            await client.close();
            assert.strictEqual(database.databaseName, name);
        });
    });
});
