"use strict";

// Security regression test of the profile page. It needs
// - the application, running with a fresh database on the host and port of the config,
// - ZAP, running on "zapHostName" and "zapPort" of the config, with "zapApiKey" as its API key,
// - Chrome. Selenium finds or downloads the matching driver by itself.
// Run it with: npm run test:security
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { describe, it, before, after } = require("node:test");
const { setTimeout: sleep } = require("timers/promises");
const { Browser, Builder, By, until } = require("selenium-webdriver");
const chrome = require("selenium-webdriver/chrome");
const config = require("../../config/config");

const ZAP = `${config.zapHostName}:${config.zapPort}`;
const APP = `http://${config.hostName}:${config.port}/`;
const PROFILE = `${APP}profile`;
const USER = { userName: "user1", password: "User1_123" };
const ALERT_THRESHOLD = 3;

// Calls the API of ZAP, for example zap("spider/action/scan", { url }).
// A good way to find the right calls is to set up the same thing in ZAP by hand and to look at the views of the API.
const zap = async (call, parameters = {}, format = "JSON") => {
    const response = await fetch(`http://${ZAP}/${format}/${call}/?${new URLSearchParams(parameters)}`, {
        headers: { "X-ZAP-API-Key": config.zapApiKey }
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`ZAP answered ${call} with ${response.status}: ${text}`);
    return format === "JSON" ? JSON.parse(text) : text;
};

const finished = async (scanner, scanId, report = () => {}) => {
    for (;;) {
        const { status } = await zap(`${scanner}/view/status`, { scanId });
        await report(status);
        if (status === "100") return;
        await sleep(config.zapApiFeedbackSpeed);
    }
};

const numberOfAlerts = async () => Number((await zap("core/view/numberOfAlerts", { baseurl: PROFILE })).numberOfAlerts);

describe("profile regression test suite", () => {
    let browser;

    // ZAP can only attack pages that it knows, so a browser visits them through ZAP first
    before(async () => {
        browser = await new Builder()
            .forBrowser(Browser.CHROME)
            // Only the browser gets the proxy: with setProxy() Selenium would also download the driver through ZAP.
            // Chrome sends requests to localhost past a proxy unless "<-loopback>" is on the bypass list.
            .setChromeOptions(new chrome.Options().addArguments(
                `--proxy-server=http://${ZAP}`,
                "--proxy-bypass-list=<-loopback>"
            ))
            .build();
        const fill = async (values) => {
            for (const [name, value] of Object.entries(values)) {
                const input = await browser.wait(until.elementLocated(By.name(name)), 10000);
                await input.clear();
                await input.sendKeys(value);
            }
        };

        await browser.get(APP);
        await fill(USER);
        await browser.findElement(By.css("button[type=submit]")).click();
        await browser.wait(until.urlContains("dashboard"), 10000);

        await browser.get(PROFILE);
        await fill({
            firstName: "seleniumJohn",
            lastName: "seleniumDoe",
            ssn: "seleniumSSN",
            bankAcc: "seleniumBankAcc",
            bankRouting: "0198212#",
            address: "seleniumAddress"
        });
        await browser.findElement(By.name("submit")).click();
        await browser.wait(until.elementLocated(By.css(".alert-success")), 10000);
    });

    after(async () => {
        if (browser) await browser.quit();
        await zap("core/action/newSession", { name: "new NodeGoat session", overwrite: true });
    });

    it("does not exceed the decided threshold of vulnerabilities known to ZAP", async () => {
        const contextName = `NodeGoat ${Date.now()}`;
        const { contextId } = await zap("context/action/newContext", { contextName });

        await finished("spider", (await zap("spider/action/scan", { url: APP, maxChildren: 1 })).scan);

        // Tell ZAP how to sign in
        await zap("context/action/includeInContext", { contextName, regex: `\\Q${APP}\\E.*` });
        await zap("authentication/action/setAuthenticationMethod", {
            contextId,
            authMethodName: "formBasedAuthentication",
            authMethodConfigParams: String(new URLSearchParams({
                loginUrl: `${APP}login`,
                loginRequestData: "userName={%username%}&password={%password%}&_csrf="
            }))
        });
        await zap("authentication/action/setLoggedInIndicator", {
            contextId,
            // The answer to the sign-in, or any page of a signed-in user
            loggedInIndicatorRegex: "Redirecting to /dashboard|href=\"/logout\""
        });
        const { userId } = await zap("users/action/newUser", { contextId, name: USER.userName });
        await zap("users/action/setAuthenticationCredentials", {
            contextId,
            userId,
            authCredentialsConfigParams: String(new URLSearchParams({
                username: USER.userName,
                password: USER.password
            }))
        });
        await zap("users/action/setUserEnabled", { contextId, userId, enabled: true });
        await zap("forcedUser/action/setForcedUser", { contextId, userId });
        await zap("forcedUser/action/setForcedUserModeEnabled", { boolean: true });
        const { scanAsUser } = await zap("spider/action/scanAsUser", { contextId, userId, url: APP, maxChildren: 1 });
        await finished("spider", scanAsUser);

        const { scan } = await zap("ascan/action/scan", {
            url: PROFILE,
            recurse: true,
            inScopeOnly: false,
            method: "POST",
            // ZAP finds the page only when the names are the same as those that the browser sent
            postData: "firstName=JohnseleniumJohn&lastName=DoeseleniumDoe&ssn=seleniumSSN&dob=12/23/5678&" +
                "bankAcc=seleniumBankAcc&bankRouting=0198212#&address=seleniumAddress&website=&_csrf=&submit="
        });
        await finished("ascan", scan, async (status) => {
            console.log(`Scan ${scan} is ${status}% complete with ${await numberOfAlerts()} alerts.`);
        });

        const time = new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "-");
        const report = path.join(__dirname, `report_${time}.html`);
        fs.writeFileSync(report, await zap("core/other/htmlreport", {}, "OTHER"));

        const alerts = await numberOfAlerts();
        assert.ok(alerts <= ALERT_THRESHOLD, `${alerts} alerts, ${ALERT_THRESHOLD} are allowed. See ${report}`);
    });
});
