"use strict";

const { BSON } = require("mongodb");
const { toCallback } = require("./to-callback");

/* Inserts a document. Refuses names that start with "$" or contain a dot, as version 2 of the driver did:
 * a request in JSON can contain them, MongoDB would store them, and the pages could not show them. */
const insert = (collection, document, callback) => {
    const checked = async () => {
        BSON.serialize(document, { checkKeys: true });
        return collection.insertOne(document);
    };
    toCallback(checked(), callback);
};

module.exports = { insert };
