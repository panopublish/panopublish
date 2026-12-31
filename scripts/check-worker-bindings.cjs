// Read-only. Do not log Wrangler JSON or command errors containing response bodies.
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const cli = path.join(path.dirname(require.resolve("wrangler/package.json")), "bin/wrangler.js");
const required = ["JWT_SECRET", "RAZORPAY_KEY_SECRET"];

function read(args) {
  const result = spawnSync(process.execPath, [cli, ...args, "--name", "panopublish"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
    encoding: "utf8",
    timeout: 45000,
    windowsHide: true,
  });
  if (result.status !== 0) throw new Error("Wrangler lookup failed");
  return JSON.parse(result.stdout);
}

function assess(bindings, listed) {
  const types = new Map(bindings.map(({ name, type }) => [name, type]));
  return [...required, "RAZORPAY_WEBHOOK_SECRET"].map((name) => {
    const type = types.get(name);
    const state =
      type === "secret_text" && listed.has(name)
        ? "confirmed secret"
        : type === "plain_text"
          ? "plaintext"
          : !type && !listed.has(name)
            ? "absent"
            : "unconfirmed";
    return {
      name,
      state,
      blocked: state !== "confirmed secret" && (required.includes(name) || state !== "absent"),
    };
  });
}

function current() {
  const [latest] = read(["deployments", "list", "--json"]).sort(
    (a, b) => Date.parse(b.created_on) - Date.parse(a.created_on),
  );
  if (
    !latest.id ||
    !latest.versions.length ||
    latest.versions.reduce((sum, v) => sum + v.percentage, 0) !== 100
  )
    throw new Error();
  return latest;
}

function verify() {
  const deployment = current();
  const listed = new Set(read(["secret", "list", "--format", "json"]).map((s) => s.name));
  let blocked = false;
  for (const { version_id, percentage } of deployment.versions) {
    if (!/^[a-f0-9-]{36}$/i.test(version_id)) throw new Error();
    const version = read(["versions", "view", version_id, "--json"]);
    if (version.id !== version_id) throw new Error();
    console.log(version_id, percentage + "%", new Date(version.metadata.created_on).toISOString());
    for (const result of assess(version.resources.bindings, listed)) {
      console.log(result.name, result.state);
      if (result.blocked) blocked = true;
    }
  }
  if (current().id !== deployment.id) throw new Error();
  console.log(
    blocked
      ? "HOLD: binding checks failed"
      : "Binding types verified. Check release provenance separately.",
  );
  return blocked ? 1 : 0;
}

module.exports = { assess };
if (require.main === module) {
  try {
    process.exitCode = verify();
  } catch {
    console.error("HOLD: unable to verify a stable deployment. Check Wrangler login and metadata.");
    process.exitCode = 2;
  }
}
