// Explicit browser artifact only. Never publish repository root, backend, or rules.
import { mkdtemp, copyFile, lstat, readdir, readFile, writeFile, rm, rename } from 'node:fs/promises';
import { resolve, dirname, posix } from 'node:path';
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
  "admin-usage.html",
  "usage-client.mjs",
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
  "combined-tests.html",
  "combined-tests.mjs",
  "combined-tests-prompt.mjs",
  "medpyq-scheduled-shortcut.mjs",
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
// Verify local module dependencies before copying; a successful build must not
// omit a file needed by a browser entry point. Keep the explicit allowlist.
for(const file of clientFiles)await regularFile(file);
const shipped=new Set(clientFiles);
for(const name of clientFiles.filter(n=>/\.(?:html|mjs|js)$/.test(n))){
  const source=await readFile(resolve(root,name),'utf8');
  const imports=/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"]((?:\.{1,2}\/|\/(?!\/))[a-zA-Z0-9_.\/-]+\.(?:mjs|js))(?:[?#][^'"\s]*)?['"]/g;
  const scripts=/<script\b[^>]*\bsrc\s*=\s*['"]([a-zA-Z0-9_.\/-]+\.(?:mjs|js))(?:[?#][^'"\s]*)?['"]/gi;
  for(const match of [...source.matchAll(imports),...source.matchAll(scripts)]){
    if(match[1].startsWith('//'))continue;
    const dependency=posix.normalize(match[1].replace(/^\//,''));
    if(!shipped.has(dependency))throw new Error('Missing hosting dependency: '+name+' -> '+dependency);
  }
}
// Build into a clean sibling directory. Stale or unallowlisted files must
// never carry over from an earlier build; leave the old output until validation.
const staged=await mkdtemp(resolve(root,'.hosting-dist-'));
try{
for(const file of clientFiles)await copyFile(resolve(root,file),resolve(staged,file));
// Pin the entire local Combined Study module graph to a single content-derived release.
// Existing Firebase SDK URLs, data paths and unrelated pages are left unchanged.
const combinedModules=new Set(['combined-tests-prompt.mjs','combined-tests.mjs','usage-client.mjs','combined-admin-export.mjs','admin-answer-studio.mjs','combined-study-page.mjs','combined-startup.mjs','combined-native-adapter.mjs','combined-selection.mjs','combined-study.mjs','curriculum-core.mjs','curriculum-ui.mjs','unified-curriculum.mjs','roles.mjs','global-tag-core.mjs','study-progress.mjs','question-sync.mjs','app-core.mjs','fmge-ids.mjs']);
const releaseHash=createHash('sha256');
for(const name of [...combinedModules].sort())releaseHash.update(name).update(await readFile(resolve(root,name)));
const release=releaseHash.digest('hex').slice(0,16);
for(const name of ['combined-study.html','combined-tests.html','combined-qbank.html','viewer.html',...combinedModules]){
 const path=resolve(staged,name),source=await readFile(path,'utf8');
 const pinned=source.replace(/(['"])(\.\/[a-zA-Z0-9_-]+\.mjs)(?:\?[^'"\s]*)?\1/g,(match,quote,relative)=>combinedModules.has(relative.slice(2))?quote+relative+'?v='+release+quote:match);
 if(pinned!==source)await writeFile(path,pinned);
}
// Pin just usage reporting on home and tests, without changing their other modules.
for(const name of ['index.html','test-engine.html']){
 const path=resolve(staged,name),source=await readFile(path,'utf8');
 const pinned=source.replace(/(['"])(\.\/usage-client\.mjs)(?:\?[^'"\s]*)?\1/g,(_match,quote,relative)=>quote+relative+'?v='+release+quote);
 if(pinned!==source)await writeFile(path,pinned);
}
const previous=await lstat(dist).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
if(previous&&(!previous.isDirectory()||previous.isSymbolicLink()))throw Error('Not a regular hosting output directory: '+dist);
if(previous)await rm(dist,{recursive:true});
await rename(staged,dist);
console.log('Combined Study release: '+release);
console.log('Prepared '+clientFiles.length+' allowlisted client files; no protected papers, backend, rules or docs. No deployment performed.');
}finally{await rm(staged,{recursive:true,force:true});}


