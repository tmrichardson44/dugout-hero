/**
 * LLM Update Scanner
 *
 * Monitors npm packages and GitHub releases for major LLM providers.
 * Scores each new release for criticality and writes outputs consumed
 * by the GitHub Actions workflow (issue creation, state commit).
 *
 * Outputs:
 *   data/llm-updates-state.json  — persisted per-source version state
 *   data/llm-scan-report.json    — issue title + body for Actions step
 *   public/llm-updates.json      — public JSON served by the React app
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');

const STATE_FILE  = join(ROOT, 'data', 'llm-updates-state.json');
const REPORT_FILE = join(ROOT, 'data', 'llm-scan-report.json');
const PUBLIC_FILE = join(ROOT, 'public', 'llm-updates.json');

// ─── Sources ────────────────────────────────────────────────────────────────

const SOURCES = [
  // npm packages (JS ecosystem)
  { id: 'anthropic-js',  name: 'Anthropic SDK (JS)',        type: 'npm',    package: '@anthropic-ai/sdk',       provider: 'Anthropic' },
  { id: 'openai-js',     name: 'OpenAI SDK (JS)',            type: 'npm',    package: 'openai',                  provider: 'OpenAI'    },
  { id: 'gemini-js',     name: 'Google Generative AI (JS)', type: 'npm',    package: '@google/generative-ai',   provider: 'Google'    },
  { id: 'mistral-js',    name: 'Mistral AI SDK (JS)',        type: 'npm',    package: '@mistralai/mistralai',    provider: 'Mistral'   },
  { id: 'groq-js',       name: 'Groq SDK (JS)',              type: 'npm',    package: 'groq-sdk',                provider: 'Groq'      },
  { id: 'cohere-js',     name: 'Cohere SDK (JS)',            type: 'npm',    package: 'cohere-ai',               provider: 'Cohere'    },
  { id: 'together-js',   name: 'Together AI SDK (JS)',       type: 'npm',    package: 'together-ai',             provider: 'Together'  },

  // GitHub releases (model repos & canonical SDKs)
  { id: 'anthropic-gh',  name: 'Anthropic SDK (GitHub)',    type: 'github', repo: 'anthropics/anthropic-sdk-js',        provider: 'Anthropic' },
  { id: 'openai-gh',     name: 'OpenAI Node (GitHub)',      type: 'github', repo: 'openai/openai-node',                 provider: 'OpenAI'    },
  { id: 'gemini-gh',     name: 'Google GenAI JS (GitHub)',  type: 'github', repo: 'google-gemini/generative-ai-js',     provider: 'Google'    },
  { id: 'mistral-py-gh', name: 'Mistral Python (GitHub)',   type: 'github', repo: 'mistralai/client-python',            provider: 'Mistral'   },
  { id: 'llama-gh',      name: 'Meta LLaMA Models',         type: 'github', repo: 'meta-llama/llama-models',            provider: 'Meta'      },
  { id: 'ollama-gh',     name: 'Ollama',                    type: 'github', repo: 'ollama/ollama',                      provider: 'Ollama'    },
];

// ─── Criticality scoring ────────────────────────────────────────────────────

const CRITICAL_RE = [
  /breaking[\s_-]?change/i, /breaking:/i,
  /deprecat/i, /security\s+fix/i, /vulnerability/i, /CVE-\d/i,
  /claude[-\s]4/i, /gpt[-\s]?5/i, /gemini[-\s]?2\.0/i,
  /llama[-\s]?4/i, /o[134][-\s]?(mini|pro|turbo)?/i,
];

const HIGH_RE = [
  /new\s+model/i, /new\s+release/i, /major\s+update/i,
  /claude[-\s]3/i, /gpt[-\s]?4o/i, /gemini[-\s]?1\.5/i, /llama[-\s]?3/i,
  /vision/i, /multimodal/i, /function[\s_-]?call/i, /tool[\s_-]?use/i,
  /computer[\s_-]?use/i, /extended[\s_-]?thinking/i,
];

function scoreCriticality(text) {
  if (!text) return 'LOW';
  if (CRITICAL_RE.some(re => re.test(text))) return 'CRITICAL';
  if (HIGH_RE.some(re => re.test(text))) return 'HIGH';
  return 'LOW';
}

function isMajorBump(next, prev) {
  if (!next || !prev) return false;
  const major = v => parseInt(v.replace(/^[^0-9]*/, '').split('.')[0] || '0', 10);
  return major(next) > major(prev);
}

// ─── Fetchers ───────────────────────────────────────────────────────────────

async function fetchNpm(packageName) {
  const url = `https://registry.npmjs.org/${encodeURIComponent(packageName)}/latest`;
  const res = await fetch(url, { headers: { 'User-Agent': 'dugout-hero-llm-scanner/1.0' } });
  if (!res.ok) throw new Error(`npm ${res.status} for ${packageName}`);
  const d = await res.json();
  return {
    version:     d.version,
    publishedAt: null,  // not available on /latest endpoint without full fetch
    description: d.description || '',
    url:         `https://www.npmjs.com/package/${packageName}`,
  };
}

async function fetchGithubReleases(repo, token) {
  const url = `https://api.github.com/repos/${repo}/releases?per_page=5`;
  const headers = {
    'Accept':               'application/vnd.github+json',
    'User-Agent':           'dugout-hero-llm-scanner/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${repo}`);
  const list = await res.json();
  if (!Array.isArray(list)) return [];
  return list
    .filter(r => !r.prerelease)
    .map(r => ({
      version:     r.tag_name,
      name:        r.name || r.tag_name,
      publishedAt: r.published_at,
      body:        (r.body || '').slice(0, 3000),
      url:         r.html_url,
    }));
}

// ─── State helpers ──────────────────────────────────────────────────────────

function loadState() {
  if (!existsSync(STATE_FILE)) return { sources: {}, lastScan: null };
  try { return JSON.parse(readFileSync(STATE_FILE, 'utf8')); }
  catch { return { sources: {}, lastScan: null }; }
}

function ensureDir(file) {
  const dir = dirname(file);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

// ─── Reporting ──────────────────────────────────────────────────────────────

const LEVEL_ICON = { CRITICAL: '🚨', HIGH: '⚠️', LOW: 'ℹ️' };

function buildIssueBody(updates, scanAt) {
  const byLevel = level => updates.filter(u => u.criticality === level);
  const critical = byLevel('CRITICAL');
  const high     = byLevel('HIGH');
  const low      = byLevel('LOW');

  let md = `## 🤖 LLM Update Scanner Report\n\n`;
  md += `**Scan date:** ${scanAt}\n`;
  md += `**New releases:** ${updates.length} total — `;
  md += `${critical.length} critical · ${high.length} high · ${low.length} low\n\n`;
  md += `---\n\n`;

  for (const [label, group] of [['Critical', critical], ['High Priority', high], ['Other', low]]) {
    if (group.length === 0) continue;
    const icon = group[0].criticality === 'CRITICAL' ? '🚨' : group[0].criticality === 'HIGH' ? '⚠️' : 'ℹ️';
    md += `### ${icon} ${label} Updates\n\n`;
    for (const u of group) {
      md += `#### ${u.sourceName}: \`${u.version}\`\n`;
      md += `- **Provider:** ${u.provider}\n`;
      if (u.publishedAt) md += `- **Published:** ${u.publishedAt}\n`;
      if (u.url) md += `- **Link:** [View release](${u.url})\n`;
      if (u.body) {
        md += `\n<details><summary>Release notes</summary>\n\n`;
        md += `\`\`\`\n${u.body}\n\`\`\`\n\n</details>\n`;
      }
      md += '\n';
    }
  }

  md += `---\n*Auto-generated by the [LLM Update Scanner workflow](.github/workflows/llm-update-scanner.yml)*\n`;
  return md;
}

// ─── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const token      = process.env.GITHUB_TOKEN;
  const forceScan  = process.env.FORCE_SCAN === 'true';

  console.log('🔍 LLM Update Scanner starting…\n');

  const state      = loadState();
  const newUpdates = [];
  const allSources = [];

  for (const source of SOURCES) {
    process.stdout.write(`  Scanning ${source.name}… `);
    try {
      let latest;

      if (source.type === 'npm') {
        const d   = await fetchNpm(source.package);
        latest = { version: d.version, publishedAt: d.publishedAt, body: d.description, url: d.url };
      } else {
        const releases = await fetchGithubReleases(source.repo, token);
        if (releases.length === 0) { console.log('no releases'); continue; }
        const r = releases[0];
        latest = { version: r.version, publishedAt: r.publishedAt, body: r.body, url: r.url };
      }

      const knownVersion = state.sources[source.id]?.version;
      const isNew = knownVersion !== latest.version;

      let criticality = 'LOW';
      if (isNew) {
        criticality = isMajorBump(latest.version, knownVersion)
          ? 'CRITICAL'
          : scoreCriticality(`${latest.version} ${latest.body}`);
      }

      const entry = {
        id:          source.id,
        sourceName:  source.name,
        provider:    source.provider,
        version:     latest.version,
        publishedAt: latest.publishedAt,
        url:         latest.url,
        body:        latest.body,
        isNew,
        criticality: isNew ? criticality : null,
      };

      allSources.push(entry);
      if (isNew || forceScan) newUpdates.push({ ...entry, criticality });

      // Advance persisted state
      state.sources[source.id] = { version: latest.version, lastSeen: new Date().toISOString() };

      console.log(isNew ? `${LEVEL_ICON[criticality]} ${latest.version} (new)` : `${latest.version} (no change)`);

    } catch (err) {
      console.log(`❌ ${err.message}`);
    }

    // Respect rate limits
    await new Promise(r => setTimeout(r, 120));
  }

  const scanAt     = new Date().toISOString();
  state.lastScan   = scanAt;

  const hasCritical   = newUpdates.some(u => u.criticality === 'CRITICAL' || u.criticality === 'HIGH');
  const stateChanged  = newUpdates.some(u => u.isNew);

  console.log(`\n📊 ${newUpdates.length} new releases · critical/high: ${hasCritical}`);

  // Persist state
  ensureDir(STATE_FILE);
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));

  // Public JSON (consumed by React app or CI badge)
  const publicPayload = {
    lastScan: scanAt,
    summary: {
      total:    newUpdates.length,
      critical: newUpdates.filter(u => u.criticality === 'CRITICAL').length,
      high:     newUpdates.filter(u => u.criticality === 'HIGH').length,
      low:      newUpdates.filter(u => u.criticality === 'LOW').length,
    },
    updates:    newUpdates,
    allSources,
  };
  ensureDir(PUBLIC_FILE);
  writeFileSync(PUBLIC_FILE, JSON.stringify(publicPayload, null, 2));

  // Report for Actions issue-creation step
  if (newUpdates.length > 0 || forceScan) {
    const issueTitle = hasCritical
      ? `🚨 LLM Critical Update: action required (${newUpdates.filter(u => ['CRITICAL','HIGH'].includes(u.criticality)).length} release(s))`
      : `ℹ️ LLM Updates: ${newUpdates.length} new release(s) found`;

    ensureDir(REPORT_FILE);
    writeFileSync(REPORT_FILE, JSON.stringify({
      issueTitle,
      issueBody:   buildIssueBody(newUpdates, scanAt),
      hasCritical,
      updateCount: newUpdates.length,
    }, null, 2));
  }

  // GitHub Actions step outputs
  if (process.env.GITHUB_OUTPUT) {
    const out = [
      `has_critical=${hasCritical}`,
      `has_updates=${newUpdates.length > 0}`,
      `state_changed=${stateChanged}`,
      `update_count=${newUpdates.length}`,
    ].join('\n');
    writeFileSync(process.env.GITHUB_OUTPUT, out + '\n', { flag: 'a' });
  }

  console.log('✅ Scan complete.');
}

main().catch(err => { console.error(err); process.exit(1); });
