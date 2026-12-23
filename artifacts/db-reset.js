#!/usr/bin/env nodejs

"use strict";

// This script initializes the database. You can set the environment variable
// before running it (default: development). ie:
// NODE_ENV=production node artifacts/db-reset.js

const { connectToDatabase } = require("../app/data/connect-to-database");
const { db } = require("../config/config");

const USERS_TO_INSERT = [
    {
        "_id": 1,
        "userName": "admin",
        "firstName": "Node Goat",
        "lastName": "Admin",
        "password": "Admin_123",
        "isAdmin": true
    }, {
        "_id": 2,
        "userName": "user1",
        "firstName": "John",
        "lastName": "Doe",
        "benefitStartDate": "2030-01-10",
        "password": "User1_123"
    }, {
        "_id": 3,
        "userName": "user2",
        "firstName": "Will",
        "lastName": "Smith",
        "benefitStartDate": "2025-11-30",
        "password": "User2_123"
    }];

const dropCollection = async (db, name) => {
    try {
        await db.dropCollection(name);
        console.log(`Dropped collection: ${name}`);
    } catch (err) {
        // Remove existing data, if any. We don't want to look for errors here
    }
};

const logResponse = (comm, res) => {
    console.log(comm);
    console.log(JSON.stringify(res));
};

const reset = async () => {
    const { client, database } = await connectToDatabase(db);
    console.log("Connected to the database");

    const collectionNames = [
        "users",
        "allocations",
        "contributions",
        "memos",
        "counters"
    ];

    console.log("Dropping existing collections");
    await Promise.all(collectionNames.map((name) => dropCollection(database, name)));

    // reset unique id counter
    logResponse("countersCol.insertOne", await database.collection("counters").insertOne({
        _id: "userId",
        seq: 3
    }));

    // insert admin and test users
    console.log("Users to insert:");
    USERS_TO_INSERT.forEach((user) => console.log(JSON.stringify(user)));
    logResponse("users.insertMany", await database.collection("users").insertMany(USERS_TO_INSERT));

    const finalAllocations = USERS_TO_INSERT.map((user) => {
        const stocks = Math.floor((Math.random() * 40) + 1);
        const funds = Math.floor((Math.random() * 40) + 1);

        return {
            userId: user._id,
            stocks: stocks,
            funds: funds,
            bonds: 100 - (stocks + funds)
        };
    });

    console.log("Allocations to insert:");
    finalAllocations.forEach(allocation => console.log(JSON.stringify(allocation)));
    logResponse("allocations.insertMany", await database.collection("allocations").insertMany(finalAllocations));

    await client.close();
    console.log("Database reset performed successfully");
};

// Starting here
reset().catch((err) => {
    console.log("ERROR:");
    console.log(err);
    process.exit(1);
});
