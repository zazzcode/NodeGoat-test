"use strict";

const express = require("express");
const favicon = require("serve-favicon");
const bodyParser = require("body-parser");
const session = require("express-session");
const MongoClient = require("mongodb").MongoClient; // Driver for connecting to MongoDB
const http = require("http");
const app = express(); // Web framework to handle routing requests
const routes = require("./app/routes");
const { templateEngine } = require("./app/template-engine");
const { port, db, cookieSecret } = require("./config/config"); // Application config properties

const startApplication = (db) => {
    console.log(`Connected to the database`);

    // Adding/ remove HTTP Headers for security
    app.use(favicon(__dirname + "/app/assets/favicon.ico"));

    // Express middleware to populate "req.body" so we can access POST variables
    app.use(bodyParser.json());
    app.use(bodyParser.urlencoded({
        extended: false
    }));

    // The parsers leave "req.body" undefined when a request has no content that they can read
    app.use((req, res, next) => {
        req.body = req.body || {};
        next();
    });

    // Enable session management using express middleware
    app.use(session({
        // genid: (req) => {
        //    return genuuid() // use UUIDs for session IDs
        //},
        secret: cookieSecret,
        // Both mandatory since Express v4
        saveUninitialized: true,
        resave: true
    }));

    // Register templating engine
    app.engine(".html", templateEngine(`${__dirname}/app/views`));
    app.set("view engine", "html");
    app.set("views", `${__dirname}/app/views`);
    app.use(express.static(`${__dirname}/app/assets`));

    // Application routes
    routes(app, db);

    // HTTP connection
    http.createServer(app).listen(port, () => {
        console.log(`Express http server listening on port ${port}`);
    });

};

MongoClient.connect(db).then((client) => client.db(), (err) => {
    console.log("Error: DB: connect");
    console.log(err);
    process.exit(1);
}).then(startApplication);
