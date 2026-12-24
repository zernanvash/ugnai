import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const [title, flag, ...ids] = process.argv.slice(2);
const slug = title?.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 64).replace(/^-|-$/g, "");
if (!slug || /[\[\]|\r\n]/.test(title) || (flag !== undefined && (flag !== "--from" || !ids.length))) {
  console.error('Usage: node docs/logs/new.mjs "Short title" [--from prior-id ...]');
  process.exit(1);
}

const read = name => readFileSync(join(dir, name), "utf8");
const index = read("README.md");
const header = "| --- | --- |";
if (!index.includes(header)) throw Error("Missing change history table");
const parents = [...new Set(ids)].map(id => {
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(id) || !index.includes(`](${id}.md)`))
    throw Error("Unknown prior log ID: " + id);
  return { id, body: read(id + ".md").trimEnd() };
});

const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
let number = 1;
let prefix;
do {
  prefix = date + "-" + String(number++).padStart(2, "0") + "-";
} while (index.includes(`](${prefix}`) || existsSync(join(dir, prefix + slug + ".md")));
const id = prefix + slug;

const prior = parents.map(p => `[${p.id}](${p.id}.md)`).join(" · ");
const body = read("template.md")
  .replace("{{date}}", date)
  .replace("{{prior}}", prior || "New topic")
  .replace("{{title}}", () => title.trim());
const link = `[${id} · ${title.trim()}](${id}.md)`;
writeFileSync(join(dir, id + ".md"), body, { flag: "wx" });
for (const parent of parents) {
  writeFileSync(join(dir, parent.id + ".md"), parent.body + "\n- " + link + "\n");
}
writeFileSync(join(dir, "README.md"), index.replace(header, () =>
  header + "\n| " + link + " | **In progress** |"));
console.log("Complete docs/logs/" + id + ".md and update its index outcome.");
