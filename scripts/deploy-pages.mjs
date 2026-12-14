import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const outDir = path.join(root, "out");
const remoteUrl = execSync("git remote get-url origin", { encoding: "utf8" }).trim();

console.log("[1/3] Building static export for GitHub Pages (/tape-cipher)...");
execSync("npm run build", {
  stdio: "inherit",
  env: { ...process.env, GITHUB_ACTIONS: "true" },
});

fs.writeFileSync(path.join(outDir, ".nojekyll"), "");

console.log("[2/3] Preparing gh-pages branch commit...");
const gitDir = path.join(outDir, ".git");
if (fs.existsSync(gitDir)) {
  fs.rmSync(gitDir, { recursive: true, force: true });
}

const runOut = (cmd) => execSync(cmd, { cwd: outDir, stdio: "inherit" });
const userName = execSync("git config user.name", { encoding: "utf8" }).trim() || "Tape Cipher";
const userEmail =
  execSync("git config user.email", { encoding: "utf8" }).trim() ||
  "noreply@users.noreply.github.com";

runOut("git init -b gh-pages");
runOut(`git config user.name "${userName.replace(/"/g, "")}"`);
runOut(`git config user.email "${userEmail.replace(/"/g, "")}"`);
runOut("git add -A");
runOut('git commit -m "Deploy Tape Cipher to GitHub Pages"');

console.log("[3/3] Pushing to origin/gh-pages...");
runOut(`git push --force "${remoteUrl}" gh-pages:gh-pages`);

fs.rmSync(gitDir, { recursive: true, force: true });
console.log("Deployed successfully! Live URL: https://qiansiwei-745.github.io/tape-cipher/");
