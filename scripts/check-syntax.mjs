// Fast syntax check for the plain JavaScript that `next build` does not compile:
// the browser scripts in public/legacy, the service worker, Netlify functions and tooling.
import { readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, extname } from "node:path";

const roots = ["public/legacy", "public/sw.js", "netlify/functions", "supabase/generate-seed.mjs", "scripts"];
const skip = new Set(["vendor"]); // third-party, minified files
const files = [];

function collect(path) {
    const stat = statSync(path);
    if (stat.isDirectory()) {
        for (const entry of readdirSync(path)) {
            if (!skip.has(entry)) collect(join(path, entry));
        }
    } else if ([".js", ".mjs"].includes(extname(path))) {
        files.push(path);
    }
}

roots.forEach(collect);

let failed = 0;
for (const file of files) {
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (result.status !== 0) {
        failed += 1;
        console.error(`✗ ${file}\n${result.stderr}`);
    }
}

console.log(`${files.length - failed}/${files.length} files OK`);
process.exit(failed ? 1 : 0);
