const fs = require("node:fs");
const path = require("node:path");

const templatesPath = path.join(__dirname, "../static/templates.json");
const outputPath = path.join(__dirname, "../static/scenario-stars.json");

function getRepoSlug(source) {
  if (typeof source !== "string" || !source.trim()) return null;
  let url;
  try {
    url = new URL(source);
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
  if (!["https:", "http:"].includes(url.protocol) || url.hostname.toLowerCase() !== "github.com") {
    return null;
  }
  const [, owner, repoName] = url.pathname.split("/");
  const repo = repoName?.replace(/\.git$/i, "");
  if (!owner || !repo || !/^[a-z0-9-]+$/i.test(owner) || !/^[a-z0-9_.-]+$/i.test(repo) ||
      repo === "." || repo === "..") return null;
  return { owner, repo };
}

async function fetchStars(owner, repo) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`GitHub returned HTTP ${response.status} for ${owner}/${repo}`);
  }
  const data = await response.json();
  if (!Number.isSafeInteger(data.stargazers_count) || data.stargazers_count < 0) {
    throw new Error(`GitHub returned an invalid star count for ${owner}/${repo}`);
  }
  return data.stargazers_count;
}

async function refreshStars(templates, existing) {
  if (!existing || typeof existing !== "object" || Array.isArray(existing) ||
      Object.values(existing).some((entry) =>
        !entry || !Number.isSafeInteger(entry.stars) || entry.stars < 0)) {
    throw new Error("Existing star snapshot is invalid; refusing to overwrite it.");
  }
  const counts = {};
  const requests = new Map();
  let failures = 0;
  let updated = 0;
  for (const template of templates) {
    const info = getRepoSlug(template.source);
    if (!info) continue;
    const key = `${info.owner}/${info.repo}`.toLowerCase();
    if (!requests.has(key)) {
      try {
        requests.set(key, await fetchStars(info.owner, info.repo));
      } catch (error) {
        console.error(`Star refresh failed for ${key}: ${error.message}`);
        requests.set(key, null);
        failures++;
      }
    }
    const stars = requests.get(key);
    if (stars !== null) {
      counts[template.source] = { stars };
      updated++;
    } else if (Object.hasOwn(existing, template.source)) {
      counts[template.source] = existing[template.source];
    }
  }
  return { counts, failures, updated };
}

async function main() {
  if (!process.env.GITHUB_TOKEN) {
    console.warn("No GITHUB_TOKEN provided; GitHub's unauthenticated rate limit may prevent a full refresh.");
  }
  const templates = JSON.parse(fs.readFileSync(templatesPath, "utf8"));
  const existing = fs.existsSync(outputPath) ? JSON.parse(fs.readFileSync(outputPath, "utf8")) : {};
  const { counts, failures, updated } = await refreshStars(templates, existing);
  fs.writeFileSync(outputPath, `${JSON.stringify(counts, null, 2)}\n`);
  console.log(`Star snapshot: ${updated} sources refreshed; ${failures} repositories failed.`);
  if (failures) {
    console.error("Prior counts were retained where available; failed repositories without prior counts remain unknown.");
    process.exitCode = 1;
  }
}

module.exports = { getRepoSlug, fetchStars, refreshStars };

if (require.main === module) {
  main().catch((error) => {
    console.error(`Star snapshot refresh failed: ${error.message}`);
    process.exitCode = 1;
  });
}