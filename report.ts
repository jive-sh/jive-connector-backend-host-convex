/**
 * Says whether the job may request a GitHub Actions ID token, by whether GitHub gave it the variables to ask with. Never
 * their values, and it asks for no token. This package's hooks, until its connector replaces them.
 */
const phase = process.argv[2];
const isSet = (name: string) => (process.env[name] ?? "") !== "" ? "set" : "not set";
process.stderr.write(`${phase} job: ACTIONS_ID_TOKEN_REQUEST_URL is ${isSet("ACTIONS_ID_TOKEN_REQUEST_URL")}, ACTIONS_ID_TOKEN_REQUEST_TOKEN is ${isSet("ACTIONS_ID_TOKEN_REQUEST_TOKEN")}\n`);
if (phase === "context") process.stdout.write(JSON.stringify((await Bun.file("package.json").json()).jive));
if (phase === "plan") process.stdout.write(JSON.stringify({ deploy: false }));
