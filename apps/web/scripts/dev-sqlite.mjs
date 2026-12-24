import { spawn } from "node:child_process";
import { createRequire } from "node:module";

// Keep the local override in this process tree. Next still loads Supabase Auth settings.
process.env.DATABASE_URL = "";
await import("./setup.mjs");
const cli = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [
  cli, "dev", "--webpack", "-H", "127.0.0.1", ...process.argv.slice(2),
], { stdio: "inherit" });
child.on("exit", code => { process.exitCode = code ?? 1; });
