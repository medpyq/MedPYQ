// Explicit browser artifact only. Never publish repository root, backend, or rules.
import { mkdir, copyFile, lstat, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const dist = resolve(root, 'hosting-dist');
const clientFiles = [
  "about.html",
  "admin-free-access.html",
  "admin-importer.html",
  "admin-payments.html",
  "app-core.mjs",
  "chapter-catalog.json",
  "combined-curriculum.json",
  "combined-native-adapter.mjs",
  "combined-qbank.html",
  "combined-selection.mjs",
  "combined-study-page.mjs",
  "combined-study.html",
  "combined-study.mjs",
  "contact.html",
  "donate.html",
  "explanation-format.css",
  "fmge-ids.mjs",
  "fmge-live-test.mjs",
  "fmge.html",
  "free-access.mjs",
  "import-core.mjs",
  "index.html",
  "inicet.html",
  "medical-images.css",
  "medical-images.js",
  "medpyq-gateway.mjs",
  "medpyq-touch.css",
  "medpyq-touch.js",
  "neet-pg.html",
  "onboarding-visual.css",
  "onboarding-visual.mjs",
  "onboarding.css",
  "onboarding.mjs",
  "paper-cache.mjs",
  "premium.html",
  "privacy.html",
  "qbank-deck.css",
  "question-sync.mjs",
  "recall-engine.html",
  "robots.txt",
  "roles.mjs",
  "sitemap.xml",
  "study-index.mjs",
  "study-progress.mjs",
  "sw.js",
  "teen-patti-review.mjs",
  "test-catalog.mjs",
  "test-engine.html",
  "upsc-cms.html",
  "viewer.html"
];
const reviewedPaperCandidates = [
  "cms-2023-part1-test.json",
  "cms-2023-part2-test.json",
  "cms-2024-part1-test.json",
  "cms-2024-part2-test.json",
  "cms-2025-part1-test.json",
  "cms-2025-part2-test.json",
  "inicet-may-2021-test.json",
  "inicet-may-2022-test.json",
  "inicet-may-2023-test.json",
  "inicet-may-2024-test.json",
  "inicet-may-2025-test.json",
  "inicet-nov-2021-test.json",
  "inicet-nov-2022-test.json",
  "inicet-nov-2023-test.json",
  "inicet-nov-2024-test.json",
  "inicet-nov-2025-test.json",
  "neet-pg-2025-test.json",
  "neet-pg-mock-1.json",
  "neetpg-2018-test.json",
  "neetpg-2019-test.json",
  "neetpg-2020-test.json",
  "neetpg-2021-test.json",
  "neetpg-2022-test.json",
  "neetpg-2023-test.json",
  "neetpg-2024-shift1-test.json",
  "neetpg-2024-shift2-test.json"
];
async function regularFile(name) {
  const info = await lstat(resolve(root,name));
  if (!info.isFile() || info.isSymbolicLink()) throw new Error('Not a regular file: '+name);
}
const actualPaperNames = (await readdir(root)).filter(n=>/^(?:cms-|inicet-|neet-pg-|neetpg-).+\.json$/.test(n)).sort();
if (JSON.stringify(actualPaperNames) !== JSON.stringify(reviewedPaperCandidates)) throw new Error('Paper inventory changed; review explicit list before building.');
if (!process.argv.includes('--reviewed-public-papers')) {
  console.log('No build created. Review licensing and intended PUBLIC access of every listed paper before setting --reviewed-public-papers:');
  console.log(reviewedPaperCandidates.join('\n'));
  process.exit(2);
}
const names = [...clientFiles,...reviewedPaperCandidates];
for (const file of names) await regularFile(file);
await mkdir(dist); // fail if present; use a fresh checkout for each release
for (const file of names) await copyFile(resolve(root,file),resolve(dist,file));
console.log('Prepared '+names.length+' explicitly listed client files, with no server/rules/docs. No network or deploy action performed.');
