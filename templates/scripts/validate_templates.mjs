import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATES_ROOT = path.resolve(__dirname, '..');

const errors = [];

function checkTextRules(label, content) {
  if (content.includes('https://giggy.ai/v1')) {
    errors.push(`${label}: contains retired URL https://giggy.ai/v1`);
  }
  if (content.includes('\u2014')) {
    errors.push(`${label}: contains forbidden em dash (U+2014)`);
  }
  if (content.includes('giggy_sk_')) {
    errors.push(`${label}: contains hardcoded giggy_sk_ prefix`);
  }
}

function readJson(filePath, label) {
  if (!fs.existsSync(filePath)) {
    errors.push(`${label}: file does not exist (${filePath})`);
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  checkTextRules(label, raw);
  try {
    return JSON.parse(raw);
  } catch (err) {
    errors.push(`${label}: invalid JSON (${err.message})`);
    return null;
  }
}

const manifestPath = path.join(TEMPLATES_ROOT, 'manifest.json');
const manifest = readJson(manifestPath, 'manifest.json');

if (!Array.isArray(manifest)) {
  errors.push('manifest.json: root must be an array');
} else if (manifest.length !== 50) {
  errors.push(`manifest.json: expected exactly 50 entries, got ${manifest.length}`);
} else {
  const requiredFields = [
    'rank',
    'slug',
    'title',
    'summary',
    'audience',
    'category',
    'platforms',
    'giggyCapabilities',
    'effort',
    'giggyBacklinks',
    'files',
    'relatedRepoPath',
    'steps',
  ];

  const seenSlugs = new Set();

  for (const entry of manifest) {
    const prefix = `manifest[${entry.slug || entry.rank}]`;
    for (const field of requiredFields) {
      if (entry[field] === undefined || entry[field] === null) {
        errors.push(`${prefix}: missing required field "${field}"`);
      }
    }
    if (seenSlugs.has(entry.slug)) {
      errors.push(`${prefix}: duplicate slug "${entry.slug}"`);
    }
    seenSlugs.add(entry.slug);

    const expectedTemplateUrl = `https://giggy.ai/templates/${entry.slug}`;
    if (entry.giggyBacklinks?.templateUrl !== expectedTemplateUrl) {
      errors.push(`${prefix}: templateUrl mismatch (expected ${expectedTemplateUrl})`);
    }
    if (entry.giggyBacklinks?.galleryUrl !== 'https://giggy.ai/templates') {
      errors.push(`${prefix}: galleryUrl mismatch`);
    }
    if (entry.giggyBacklinks?.docsUrl !== 'https://giggy.ai/docs/speech-api') {
      errors.push(`${prefix}: docsUrl mismatch`);
    }
    if (entry.giggyBacklinks?.appUrl !== 'https://giggy.ai/app/speech-api') {
      errors.push(`${prefix}: appUrl mismatch`);
    }

    // Validate n8n JSON
    const n8nPath = path.join(TEMPLATES_ROOT, entry.files.n8n);
    const n8nJson = readJson(n8nPath, entry.files.n8n);
    if (n8nJson) {
      const nodes = Array.isArray(n8nJson.nodes) ? n8nJson.nodes : [];
      const nodeNames = new Set(nodes.map((n) => n.name));
      const sticky = nodes.find((n) => n.type === 'n8n-nodes-base.stickyNote');
      if (!sticky) {
        errors.push(`${entry.files.n8n}: missing n8n-nodes-base.stickyNote`);
      } else {
        const noteText = String(sticky.parameters?.content || '');
        if (!noteText.includes(expectedTemplateUrl)) {
          errors.push(`${entry.files.n8n}: stickyNote missing ${expectedTemplateUrl}`);
        }
        if (!noteText.includes('https://giggy.ai/templates)')) {
          errors.push(`${entry.files.n8n}: stickyNote missing https://giggy.ai/templates`);
        }
        if (!noteText.includes('https://giggy.ai/docs/speech-api')) {
          errors.push(`${entry.files.n8n}: stickyNote missing https://giggy.ai/docs/speech-api`);
        }
        if (!noteText.includes('https://giggy.ai/app/speech-api')) {
          errors.push(`${entry.files.n8n}: stickyNote missing https://giggy.ai/app/speech-api`);
        }
        const wordCount = noteText.trim().split(/\s+/).filter(Boolean).length;
        if (wordCount < 150) {
          errors.push(`${entry.files.n8n}: stickyNote too short (${wordCount} words; minimum 150 for n8n Creator Portal)`);
        }
        const snBottom = Number(sticky.position?.[1] ?? 0) + Number(sticky.parameters?.height ?? 0);
        const nonStickyNodes = nodes.filter((n) => n !== sticky);
        const minNodeY = nonStickyNodes.length ? Math.min(...nonStickyNodes.map((n) => Number(n.position?.[1] ?? 0))) : Infinity;
        if (snBottom > minNodeY - 20) {
          errors.push(`${entry.files.n8n}: stickyNote overlaps workflow nodes (bottom=${snBottom}, minNodeY=${minNodeY})`);
        }
      }

      if (!n8nJson.connections || typeof n8nJson.connections !== 'object') {
        errors.push(`${entry.files.n8n}: missing connections object`);
      } else {
        for (const [source, outputs] of Object.entries(n8nJson.connections)) {
          if (!nodeNames.has(source)) {
            errors.push(`${entry.files.n8n}: connection source "${source}" not found in nodes`);
          }
          const mainBranches = Array.isArray(outputs?.main) ? outputs.main : [];
          for (const branch of mainBranches) {
            for (const edge of branch || []) {
              if (!nodeNames.has(edge.node)) {
                errors.push(`${entry.files.n8n}: connection target "${edge.node}" not found in nodes`);
              }
            }
          }
        }
      }
    }

    // Validate Make JSON
    const makePath = path.join(TEMPLATES_ROOT, entry.files.make);
    const makeJson = readJson(makePath, entry.files.make);
    if (makeJson) {
      if (makeJson.metadata?.giggy?.templateUrl !== expectedTemplateUrl) {
        errors.push(`${entry.files.make}: metadata.giggy.templateUrl mismatch (expected ${expectedTemplateUrl})`);
      }
      if (makeJson.metadata?.giggy?.galleryUrl !== 'https://giggy.ai/templates') {
        errors.push(`${entry.files.make}: metadata.giggy.galleryUrl mismatch`);
      }
      if (makeJson.metadata?.giggy?.docsUrl !== 'https://giggy.ai/docs/speech-api') {
        errors.push(`${entry.files.make}: metadata.giggy.docsUrl mismatch`);
      }
      if (makeJson.metadata?.giggy?.appUrl !== 'https://giggy.ai/app/speech-api') {
        errors.push(`${entry.files.make}: metadata.giggy.appUrl mismatch`);
      }
      const flow = Array.isArray(makeJson.flow) ? makeJson.flow : [];
      if (flow.length === 0) {
        errors.push(`${entry.files.make}: empty flow array`);
      }
      let sawHttp = false;
      for (const mod of flow) {
        if (mod.module === 'http:ActionSendData') {
          sawHttp = true;
          const url = String(mod.mapper?.url || '');
          if (!url.startsWith('https://api.giggy.ai/v1')) {
            errors.push(`${entry.files.make}: module ${mod.id} URL does not use https://api.giggy.ai/v1 (${url})`);
          }
        }
      }
      if (!sawHttp) {
        errors.push(`${entry.files.make}: expected at least one http:ActionSendData module`);
      }
    }
  }
}

const readmePath = path.join(TEMPLATES_ROOT, 'README.md');
if (!fs.existsSync(readmePath)) {
  errors.push('README.md: file does not exist');
} else {
  const readmeRaw = fs.readFileSync(readmePath, 'utf8');
  checkTextRules('README.md', readmeRaw);
  if (!readmeRaw.includes('https://giggy.ai/templates')) {
    errors.push('README.md: missing https://giggy.ai/templates link');
  }
  if (!readmeRaw.includes('https://giggy.ai/docs/speech-api')) {
    errors.push('README.md: missing https://giggy.ai/docs/speech-api link');
  }
  if (!readmeRaw.includes('https://giggy.ai/app/speech-api')) {
    errors.push('README.md: missing https://giggy.ai/app/speech-api link');
  }
}

if (errors.length > 0) {
  console.error(`Validation FAILED with ${errors.length} error(s):`);
  for (const err of errors) {
    console.error(` - ${err}`);
  }
  process.exit(1);
}

console.log('Validation PASSED: 50/50 templates valid (manifest.json, 50 n8n, 50 make, README.md).');
