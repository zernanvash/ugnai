import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const git = (...args) => execFileSync("git", args, {encoding:"utf8", stdio:["ignore","pipe","inherit"]}).trim();
const [message, ...paths] = process.argv.slice(2);
const branch = git("branch","--show-current");
const initial = message === "--initial";
const retry = message === "--push";
const batches = [
  ["chore: protect private inputs and add Git checkpoint workflow", ".gitignore", "AGENTS.md", "scripts/checkpoint.mjs", "docs/git.md"],
  ["feat(web): checkpoint dictionary, Habi playback, learning and recognition with tests", "apps/web", ".github/workflows/checks.yml"],
  ["tools: preserve Blender, research and workspace utilities", "tools/blender", "research/scripts", "research/ATTRIBUTION.md", "scripts/copy-to-wsl.sh"],
  ["docs: checkpoint design, project knowledge and linked development history", "README.md", "WORKBOARD.md", "DESIGN.md", "docs"],
];

if (!branch || !message || (!initial && !retry && (!paths.length || message.startsWith("--"))) ||
    ((initial || retry) && paths.length)) {
  throw Error('Use --initial, --push, or "commit message" followed by explicit file paths on a branch.');
}
if (git("remote","get-url","--push","origin") !== "https://github.com/zernanvash/ugnai.git") {
  throw Error("Check origin before syncing UGN.AI.");
}
if (git("diff","--cached","--name-only")) throw Error("Existing staged work found. Review it first.");
if (initial && (branch !== "main" || !git("rev-parse","HEAD").startsWith("4919002"))) {
  throw Error("Initial setup is only for the original main checkout at 4919002.");
}

for (const [title,...files] of retry ? [] : initial ? batches : [[message,...paths]]) {
  git("--literal-pathspecs","add","--",...files);
  const changed = git("diff","--cached","--name-only","-z").split("\0").filter(Boolean);
  if (!changed.length) continue;
  if (!initial && changed.some(f => !files.includes(f))) {
    throw Error("Provide individual repository-relative file names. Review staged files.");
  }
  if (changed.some(f => /(^|\/)(\.env(?!\.example$)|node_modules\/|\.cache\/|\.next\/)|^(resources|research\/(datasets|experiments|visualizations))\/|\.(db|sqlite\d*|key|pem|zip|blend|mp4)$/i.test(f))) {
    throw Error("Private or generated files found. Review the index before continuing.");
  }
  console.log(git("commit","-m",title).split("\n")[0]);
}
const head = git("rev-parse","HEAD");
console.log("Local checkpoint", head);
git("push","-u","origin","HEAD:refs/heads/"+branch);
const remote = git("ls-remote","--exit-code","origin","refs/heads/"+branch).split(/\s/)[0];
if (remote !== head) throw Error("Remote differs from the local checkpoint.");
console.log("Verified origin/"+branch, head);
