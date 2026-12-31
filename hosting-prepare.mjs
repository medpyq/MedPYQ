// Explicit browser artifact only. Never publish repository root, backend, or rules.
import { mkdir, copyFile, lstat, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = dirname(fileURLToPath(import.meta.url));
const dist = resolve(root, 'hosting-dist');
const clientFiles = [
  "start.html",
  "pro.html",
  "study-anaesthesia.html",
  "study-fmt.html",
  "study-obg.html",
  "study-surgery.html",
  "study-biochemistry.html",
  "404.html",
  "public-growth.css",
  "public-growth.mjs",
  "about.html",
  "approved-quiz.mjs",
  "approved-quizzes.json",
  "quiz.html",
  "account-profile.mjs",
  "auth-feedback.mjs",
  "hero-mentor.mjs",
  "auth-action.html",
  "admin-free-access.html",
  "admin-importer.html",
  "paper-studio-ui.mjs",
  "paper-studio-core.mjs",
  "studio-catalog.mjs",
  "admin-tags.html",
  "admin-tags.mjs",
  "admin-answer-studio.mjs",
  "global-tag-core.mjs",
  "admin-marketing.html",
  "admin-payments.html",
  "app-core.mjs",
  "analysis-core.mjs",
  "analysis-dashboard.mjs",
  "analysis-dashboard.css",
  "analysis-tracking.mjs",
  "chapter-catalog.json",
  "combined-curriculum.json",
  "profs-curriculum.json",
  "curriculum-core.mjs",
  "unified-curriculum.mjs",
  "admin-curriculum.html",
  "admin-curriculum.mjs",
  "curriculum-ui.mjs",
  "combined-native-adapter.mjs",
  "combined-admin-export.mjs",
  "combined-qbank.html",
  "combined-selection.mjs",
  "combined-study-page.mjs",
  "combined-startup.mjs",
  "combined-study.html",
  "combined-study.mjs",
  "contact.html",
  "donate.html",
  "explanation-format.css",
  "favicon.ico",
  "favicon.png",
  "fmge-ids.mjs",
  "fmge-live-test.mjs",
  "fmge.html",
  "free-access.mjs",
  "growth-share.mjs",
  "medpyq-social.png",
  "study-guides.html",
  "study-anatomy.html",
  "study-physiology.html",
  "study-pathology.html",
  "study-pharmacology.html",
  "study-medicine.html",
  "study-cfm.html",
  "import-core.mjs",
  "index.html",
  "inicet.html",
  "medical-images.css",
  "medical-images.js",
  "medpyq-gateway.mjs",
  "medpyq-select.css",
  "medpyq-select.js",
  "medpyq-touch.css",
  "medpyq-touch.js",
  "neet-pg.html",
  "onboarding-visual.css",
  "onboarding-visual.mjs",
  "onboarding.css",
  "onboarding.mjs",
  "paper-cache.mjs",
  "premium.html",
  "protected-papers.mjs",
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
async function regularFile(name) {
  const info = await lstat(resolve(root,name));
  if (!info.isFile() || info.isSymbolicLink()) throw new Error('Not a regular file: '+name);
}
const actualPaperNames=(await readdir(root)).filter(n=>/^(?:cms-|inicet-|neet-pg-|neetpg-).+\.json$/.test(n));
if(actualPaperNames.length)throw new Error('Protected exam paper found in source root; remove before building.');
if(process.argv.length!==2)throw new Error('Public-paper override has been removed.');
for(const file of clientFiles)await regularFile(file);
await mkdir(dist,{recursive:true});
for(const file of clientFiles)await copyFile(resolve(root,file),resolve(dist,file));
// Pin the entire local Combined Study module graph to a single content-derived release.
// Existing Firebase SDK URLs, data paths and unrelated pages are left unchanged.
const combinedModules=new Set(['combined-admin-export.mjs','admin-answer-studio.mjs','combined-study-page.mjs','combined-startup.mjs','combined-native-adapter.mjs','combined-selection.mjs','combined-study.mjs','curriculum-core.mjs','curriculum-ui.mjs','unified-curriculum.mjs','roles.mjs','global-tag-core.mjs','study-progress.mjs','question-sync.mjs','app-core.mjs','fmge-ids.mjs']);
const releaseHash=createHash('sha256');
for(const name of [...combinedModules].sort())releaseHash.update(name).update(await readFile(resolve(root,name)));
const release=releaseHash.digest('hex').slice(0,16);
for(const name of ['combined-study.html','combined-qbank.html','viewer.html',...combinedModules]){
 const path=resolve(dist,name),source=await readFile(path,'utf8');
 const pinned=source.replace(/(['"])(\.\/[a-zA-Z0-9_-]+\.mjs)(?:\?[^'"\s]*)?\1/g,(match,quote,relative)=>combinedModules.has(relative.slice(2))?quote+relative+'?v='+release+quote:match);
 if(pinned!==source)await writeFile(path,pinned);
}
console.log('Combined Study release: '+release);
console.log('Prepared '+clientFiles.length+' allowlisted client files; no protected papers, backend, rules or docs. No deployment performed.');


