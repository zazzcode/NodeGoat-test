"use strict";

const { MongoClient } = require("mongodb");

const NAMES_A_DATABASE = /^mongodb(\+srv)?:\/\/[^/?]+\/[^?]/;

/* Connects to MongoDB. An address without the name of a database means "admin", as it did with version 2 of the driver;
 * newer versions would open "test" without any message. */
const connectToDatabase = async (uri) => {
    const client = await MongoClient.connect(uri);
    return { client, database: NAMES_A_DATABASE.test(uri) ? client.db() : client.db("admin") };
};

module.exports = { connectToDatabase };
