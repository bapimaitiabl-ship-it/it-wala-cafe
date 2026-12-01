const { existsSync } = require("node:fs");
const { join } = require("node:path");

async function main() {
  const envFile = join(__dirname, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  await import("./prisma/setup.mjs");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
