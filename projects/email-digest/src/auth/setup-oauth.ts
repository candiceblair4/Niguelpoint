import { google } from "googleapis";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const credentialsDir = path.join(__dirname, "..", "..", "credentials");
const tokensDir = path.join(credentialsDir, "tokens");

const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
];

function loadClientConfig() {
  const raw = readFileSync(path.join(credentialsDir, "oauth-client.json"), "utf-8");
  const parsed = JSON.parse(raw);
  return parsed.installed ?? parsed.web;
}

async function main() {
  const accountLabel = process.argv[2];
  if (!accountLabel) {
    console.error(
      "Usage: npm run setup-oauth -- <account-label>\n" +
        "Example: npm run setup-oauth -- niguelpoint"
    );
    process.exit(1);
  }

  const { client_id, client_secret } = loadClientConfig();
  const redirectUri = "http://localhost:53682/oauth2callback";
  const oauth2Client = new google.auth.OAuth2(client_id, client_secret, redirectUri);

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES,
  });

  console.log("\nOpen this URL in your browser, log into the account you want");
  console.log(`(${accountLabel}), and click Allow:\n`);
  console.log(authUrl, "\n");

  const code: string = await new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? "", redirectUri);
      const code = url.searchParams.get("code");
      if (code) {
        res.end("You're done here — you can close this tab and go back to the terminal.");
        server.close();
        resolve(code);
      } else {
        res.end("Something went wrong — no code received.");
        server.close();
        reject(new Error("No authorization code received"));
      }
    });
    server.listen(53682);
  });

  const { tokens } = await oauth2Client.getToken(code);

  mkdirSync(tokensDir, { recursive: true });
  const tokenPath = path.join(tokensDir, `${accountLabel}.json`);
  writeFileSync(tokenPath, JSON.stringify(tokens, null, 2));

  console.log(`Saved refresh token for "${accountLabel}" to ${tokenPath}`);
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
