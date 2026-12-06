const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { classifyEmail } = require('../src/ai/classifier');
const { authenticate } = require('../src/gmail/auth');
const { buildDefaultQuery, fetchRecentEmails, fetchEmailById } = require('../src/gmail/gmailClient');
const { downloadAttachment } = require('../src/gmail/attachmentDownloader');
const { findPendingKeys } = require('../scripts/sync-pending-internships');

test('all backend JS files pass node --check', () => {
  const srcDir = path.join(process.cwd(), 'src');
  const queue = [srcDir];
  const checked = [];

  while (queue.length > 0) {
    const current = queue.shift();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.js')) {
        execFileSync(process.execPath, ['--check', fullPath], { stdio: 'pipe' });
        checked.push(fullPath);
      }
    }
  }

  assert.ok(checked.length >= 6, 'Expected at least 6 backend JS files');
});

test('exported backend module functions are defined', () => {
  assert.equal(typeof classifyEmail, 'function');
  assert.equal(typeof authenticate, 'function');
  assert.equal(typeof fetchRecentEmails, 'function');
  assert.equal(typeof fetchEmailById, 'function');
  assert.equal(typeof downloadAttachment, 'function');
});

test('classifyEmail throws a clear error when GROQ_API_KEY is missing', async () => {
  const originalKey = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    await assert.rejects(
      () => classifyEmail('Test Subject', 'Test Body'),
      /Missing GROQ_API_KEY/
    );
  } finally {
    if (originalKey !== undefined) {
      process.env.GROQ_API_KEY = originalKey;
    }
  }
});

test('authenticate throws a clear error when Google OAuth env vars are missing', async () => {
  const saved = {
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
  };
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;

  try {
    await assert.rejects(
      () => authenticate(),
      /Missing Google OAuth credentials/
    );
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v !== undefined) process.env[k] = v;
    }
  }
});

test('buildDefaultQuery defaults to 7 hours before now', () => {
  const fixedNowMs = 1_700_000_000_000;
  const query = buildDefaultQuery(fixedNowMs);
  assert.equal(query, `after:${1_700_000_000 - 7 * 60 * 60}`);
});

test('findPendingKeys filters to unextracted supported files only', () => {
  const s3Keys = [
    'Internships/',
    'Internships/already_done.pdf',
    'Internships/new_role.pdf',
    'Internships/new_summary.txt',
    'Internships/logo.png',
  ];
  const existingBiData = {
    'already_done.pdf': { company_name: 'Acme', role: 'Intern', skills: [] },
  };

  assert.deepEqual(findPendingKeys(s3Keys, existingBiData), [
    'Internships/new_role.pdf',
    'Internships/new_summary.txt',
  ]);
  assert.deepEqual(findPendingKeys(null, existingBiData), []);
});

test('frontend/public/bi_data.json is valid JSON with expected record structure', () => {
  const biDataPath = path.join(process.cwd(), 'frontend', 'public', 'bi_data.json');
  if (!fs.existsSync(biDataPath)) {
    return;
  }

  const parsed = JSON.parse(fs.readFileSync(biDataPath, 'utf-8'));
  assert.equal(typeof parsed, 'object');
  assert.ok(parsed !== null && !Array.isArray(parsed));

  for (const [filename, entry] of Object.entries(parsed)) {
    assert.equal(typeof filename, 'string');
    assert.equal(typeof entry, 'object');
    assert.ok('company_name' in entry, `${filename} missing company_name`);
    assert.ok('role' in entry, `${filename} missing role`);
    assert.ok(Array.isArray(entry.skills), `${filename} skills must be an array`);
  }
});
