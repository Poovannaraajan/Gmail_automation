const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SUPPORTED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.txt']);

function findPendingKeys(s3Keys, existingBiData) {
  if (!Array.isArray(s3Keys)) return [];
  const processedNames = new Set(Object.keys(existingBiData || {}));

  return s3Keys.filter((key) => {
    if (!key || key.endsWith('/')) return false;
    const filename = path.posix.basename(key);
    const ext = path.posix.extname(filename).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) return false;
    return !processedNames.has(filename);
  });
}

function loadExistingBiData(biDataPath) {
  if (!fs.existsSync(biDataPath)) return {};
  return JSON.parse(fs.readFileSync(biDataPath, 'utf-8'));
}

function main() {
  const bucket = process.env.DATA_BUCKET;
  if (!bucket) {
    throw new Error('Missing DATA_BUCKET environment variable.');
  }

  const internshipDir = path.resolve(process.cwd(), process.env.INTERNSHIP_FOLDER || 'Internships');
  const biDataPath = path.resolve(process.cwd(), 'frontend', 'public', 'bi_data.json');
  fs.mkdirSync(internshipDir, { recursive: true });

  const existingBiData = loadExistingBiData(biDataPath);
  const rawList = execFileSync(
    'aws',
    ['s3api', 'list-objects-v2', '--bucket', bucket, '--prefix', 'Internships/', '--query', 'Contents[].Key', '--output', 'json'],
    { encoding: 'utf-8' }
  ).trim();

  const s3Keys = rawList && rawList !== 'null' ? JSON.parse(rawList) : [];
  const pendingKeys = findPendingKeys(s3Keys, existingBiData);

  console.log(`Found ${s3Keys.length} object(s) in S3; ${pendingKeys.length} pending BI extraction.`);

  for (const key of pendingKeys) {
    const filename = path.posix.basename(key);
    const targetPath = path.join(internshipDir, filename);
    console.log(`Downloading ${key} -> ${targetPath}`);
    execFileSync('aws', ['s3', 'cp', `s3://${bucket}/${key}`, targetPath], { stdio: 'inherit' });
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  findPendingKeys,
};
