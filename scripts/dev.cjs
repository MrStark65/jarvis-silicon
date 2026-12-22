const { concurrently } = require("concurrently");

const services = [
  { name: "web", port: 3000, path: "/", matches: body => body.includes("Jarvis Silicon") && body.includes("/model-studio") },
  { name: "api", port: 8001, path: "/health", matches: body => {
    const health = JSON.parse(body);
    return health.service === "jarvis-silicon-api" && health.status === "healthy";
  }},
];

async function check({ name, port, path, matches }) {
  const url = "http://127.0.0.1:" + port + path;
  try {
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15000) });
    if (response.ok && matches(await response.text())) {
      console.log("Reusing Jarvis " + name + " at " + url);
      return null;
    }
  } catch (error) {
    if (error.cause?.code === "ECONNREFUSED") {
      return { command: "npm run dev:" + name, name };
    }
  }
  throw new Error("Cannot verify Jarvis on port " + port + ". Check the existing server at " + url);
}

async function start() {
  const commands = (await Promise.all(services.map(check))).filter(Boolean);
  if (!commands.length) {
    console.log("Jarvis is already running. Open http://localhost:3000");
    return;
  }
  const { result } = concurrently(commands, { killOthersOn: ["failure"] });
  await result;
}

start().catch(error => {
  if (error instanceof Error) console.error(error.message);
  process.exitCode = 1;
});
