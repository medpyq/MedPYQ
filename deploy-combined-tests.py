#!/usr/bin/env python3
"""Deploy only the manually scheduled Combined Study test feature.

Run from the reviewed MedPYQ checkout in an authorized Google Cloud Shell.
By default preflight performs no production writes. --deploy explicitly
enables the database rule additions, one callable, and five Hosting files.
Existing live Hosting files are retained by hash; no unrelated code is built.
"""
import argparse
import gzip
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import tempfile
import urllib.error
import urllib.parse
import urllib.request

PROJECT = "medpyq-elearning"
SITE = "medpyq-elearning"
DOMAIN = "https://medpyq.com"
HOST = "https://firebasehosting.googleapis.com/v1beta1/"
DB_URL = "https://medpyq-elearning-default-rtdb.firebaseio.com/.settings/rules.json"
ROOT = pathlib.Path(__file__).resolve().parent
RULES = {
    "combined_test_catalog": {".read": False, ".write": False, ".indexOn": ["startAt"]},
    "combined_test_definitions": {".read": False, ".write": False},
    "combined_test_attempts": {".read": False, ".write": False},
}

def command(*args, cwd=None):
    subprocess.run(args, cwd=cwd, check=True)

def token():
    # Keep the short-lived access token in memory; never display or save it.
    return subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()

def request(url, method="GET", body=None, authenticated=True, raw=False):
    if authenticated and not (url.startswith(HOST) or url == DB_URL or
                              url.startswith("https://upload-firebasehosting.googleapis.com/upload/")):
        raise RuntimeError("Unexpected authenticated API destination")
    headers = {"Accept": "application/json" if not raw else "*/*"}
    if authenticated:
        headers["Authorization"] = "Bearer " + token()
    if isinstance(body, dict):
        body = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    elif isinstance(body, bytes):
        headers["Content-Type"] = "application/octet-stream"
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=90) as response:
            data = response.read()
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"{method} {urllib.parse.urlsplit(url).hostname}: HTTP {exc.code}. Stop and inspect access.") from None
    return data if raw else json.loads(data or b"{}")

def api(path, method="GET", body=None, **params):
    return request(HOST + path + ("?" + urllib.parse.urlencode(params) if params else ""), method, body)

def live_version():
    releases = api(f"sites/{SITE}/channels/live/releases", pageSize=1).get("releases", [])
    if len(releases) != 1 or not releases[0].get("version", {}).get("name"):
        raise RuntimeError("Cannot identify the current live Hosting release")
    name = releases[0]["version"]["name"]
    if not re.fullmatch(r"sites/" + SITE + r"/versions/[A-Za-z0-9_-]+", name):
        raise RuntimeError("Unexpected live Hosting version")
    version = api(name)
    if version.get("status") != "FINALIZED" or "config" not in version:
        raise RuntimeError("Live Hosting version is not finalized or config missing")
    return version

def list_files(version):
    files, page = {}, None
    while True:
        params = {"pageSize": 1000, "status": "ACTIVE"}
        if page:
            params["pageToken"] = page
        result = api(version["name"] + "/files", **params)
        for f in result.get("files", []):
            path, hash_value = f["path"], f["hash"]
            if path in files or not re.fullmatch(r"[a-fA-F0-9]{64}", hash_value):
                raise RuntimeError("Unexpected Hosting file manifest")
            files[path] = hash_value
        page = result.get("nextPageToken")
        if not page:
            break
    if not files or len(files) != int(version["fileCount"]):
        raise RuntimeError("Hosting manifest is incomplete; refusing to release")
    return files

def patch_page(page):
    marker = '<div class="combined-hero"><h1>'
    css = '.combined-hero h1{'
    old_link = '<a class="combined-test-link" href="combined-tests.html" aria-label="Open Combined Study test mode" title="Test mode"><i class="fa-solid fa-clipboard-check" aria-hidden="true"></i></a>'
    button = '<button type="button" class="combined-test-link" style="background:transparent;padding:0;cursor:pointer;touch-action:manipulation" aria-label="Open Test Series with five taps or activations" title="Tap five times to open Test Series"><i class="fa-solid fa-clipboard-check" aria-hidden="true"></i></button>'
    style = '.combined-hero{position:relative;padding-right:64px}.combined-test-link{position:absolute;top:12px;right:13px;color:#e9c653;border:1px solid #e9c65380;border-radius:10px;display:flex;align-items:center;justify-content:center;width:44px;height:44px;text-decoration:none;font-size:19px}.combined-test-link:focus-visible{outline:2px solid white}'
    shortcut = '<script type="module" src="/medpyq-scheduled-shortcut.mjs?v=3"></script>'
    page=page.replace('<script type="module" src="/medpyq-scheduled-shortcut.mjs?v=2"></script>',"")
    if old_link in page:
        page=page.replace(old_link,button,1)
    if button in page and style in page:
        return page if shortcut in page else page.replace("</body>",shortcut+"</body>",1)
    if page.count(marker) != 1 or page.count(css) != 1 or 'combined-tests.html' in page or 'class="combined-test-link"' in page:
        raise RuntimeError("Live Combined Study markup changed; no automatic overwrite")
    return page.replace(marker, '<div class="combined-hero">'+button+'<h1>', 1).replace(css, style+css, 1).replace('</body>',shortcut+'</body>',1)


def plan_rules(old):
    result = json.loads(json.dumps(old))
    root = result.get("rules", {})
    if root.get(".read") is not False or root.get(".write") is not False:
        raise RuntimeError("Live root rules differ from the expected deny-by-default policy")
    for key, value in RULES.items():
        if key in root and root[key] != value:
            raise RuntimeError("Existing scheduled-test rules differ; refusing to replace")
        root[key] = value
    return result

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--deploy", action="store_true")
    args = parser.parse_args()
    for executable in ["gcloud", "firebase", "npm", "node"]:
        if not shutil.which(executable):
            raise RuntimeError(f"{executable} is unavailable in this Cloud Shell")
    command("node", "--test", "functions/combined-tests.test.cjs", "combined-tests-prompt.test.mjs","medpyq-scheduled-shortcut.test.mjs", cwd=ROOT)
    command("node", "--check", "combined-tests.mjs", cwd=ROOT)
    api(f"projects/{PROJECT}/sites/{SITE}/customDomains/medpyq.com")
    version = live_version()
    files = list_files(version)
    prefix = "/" if "/combined-study.html" in files else ""
    if any(prefix + name not in files for name in ["combined-study.html","combined-study.mjs","unified-curriculum.mjs","combined-curriculum.json","profs-curriculum.json"]):
        raise RuntimeError("Live Hosting site does not contain the Combined Study module")
    live_html = request(DOMAIN+"/combined-study.html", authenticated=False, raw=True).decode("utf-8")
    live_study = request(DOMAIN+"/combined-study.mjs", authenticated=False, raw=True).decode("utf-8")
    if "SUBJECT_LABELS" not in live_study:
        raise RuntimeError("Live Combined Study JS is not compatible")
    old_rules = request(DB_URL)
    new_rules = plan_rules(old_rules)
    payloads = {
        prefix+"combined-study.html": patch_page(live_html).encode(),
        prefix+"combined-tests.html": (ROOT/"combined-tests.html").read_bytes(),
        prefix+"combined-tests.mjs": (ROOT/"combined-tests.mjs").read_bytes(),
        prefix+"combined-tests-prompt.mjs": (ROOT/"combined-tests-prompt.mjs").read_bytes(),
        prefix+"medpyq-scheduled-shortcut.mjs": (ROOT/"medpyq-scheduled-shortcut.mjs").read_bytes(),
    }
    print("PREFLIGHT OK: correct custom domain, live version, existing rules, and compatible Combined Study files.")
    print(f"Preserving {len(files)} current file mappings and existing Hosting configuration; updating only 5 educational paths.")
    if not args.deploy:
        print("No production writes. Re-run with --deploy to proceed.")
        return
    # Use isolated source with only the scheduled-test callable, no secret params.
    with tempfile.TemporaryDirectory(prefix="medpyq-combined-deploy-") as tmp:
        folder = pathlib.Path(tmp)
        functions = folder/"functions"
        functions.mkdir()
        for f in ["combined-tests.cjs","combined-tests-core.cjs","profs-bridge-core.cjs","payment-core.cjs","package.json"]:
            shutil.copy2(ROOT/"functions"/f, functions/f)
        (functions/"index.js").write_text("require('firebase-admin/app').initializeApp();\nexports.combinedTestApi=require('./combined-tests.cjs').combinedTestApi;\n")
        (folder/"firebase.json").write_text(json.dumps({"functions":{"source":"functions","runtime":"nodejs22"}}))
        command("npm","install","--omit=dev","--no-audit","--no-fund",cwd=functions)
        command("firebase","deploy","--project",PROJECT,"--only","functions:combinedTestApi","--non-interactive",cwd=folder)
    # Back up the current rules and prevent accidental overwrites of concurrent edits.
    if request(DB_URL) != old_rules:
        raise RuntimeError("Database rules changed during deployment; stop and rerun preflight")
    backup = pathlib.Path(tempfile.mkdtemp(prefix="medpyq-rules-backup-",dir=pathlib.Path.home()))/"rules.json"
    backup.write_text(json.dumps(old_rules, indent=2))
    backup.chmod(0o600)
    if new_rules != old_rules:
        request(DB_URL,"PUT",new_rules)
    if request(DB_URL) != new_rules:
        raise RuntimeError("Database-rule verification failed; Hosting is unchanged")
    print("Scheduled test private rules verified. Backup:", backup)
    # Verify the callable exists and rejects anonymous requests before releasing UI.
    callable_url = "https://us-central1-"+PROJECT+".cloudfunctions.net/combinedTestApi"
    req = urllib.request.Request(callable_url,data=b'{"data":{"action":"list"}}',headers={"Content-Type":"application/json"},method="POST")
    try:
        with urllib.request.urlopen(req,timeout=60) as res:
            raise RuntimeError("Callable did not reject an anonymous user")
    except urllib.error.HTTPError as exc:
        error = json.loads(exc.read().decode()).get("error",{})
        if exc.code != 401 or error.get("status") != "UNAUTHENTICATED":
            raise RuntimeError("Callable authentication check failed; Hosting is unchanged") from None
    if live_version()["name"] != version["name"]:
        raise RuntimeError("Live Hosting changed during setup. Stop and rerun.")
    compressed = {}
    for path, body in payloads.items():
        data = gzip.compress(body, mtime=0)
        digest = hashlib.sha256(data).hexdigest()
        files[path] = digest
        compressed[digest] = data
    fresh = api(f"sites/{SITE}/versions","POST",{"config":version["config"]})
    name = fresh["name"]
    if not re.fullmatch(r"sites/"+SITE+r"/versions/[A-Za-z0-9_-]+", name):
        raise RuntimeError("Unexpected new Hosting version name")
    items = list(files.items())
    for i in range(0,len(items),1000):
        result = api(name+":populateFiles","POST",{"files":dict(items[i:i+1000])})
        upload_url = result.get("uploadUrl","")
        for digest in result.get("uploadRequiredHashes",[]):
            if digest not in compressed:
                raise RuntimeError("An existing live file needs uploading; refusing to replace site")
            request(upload_url.rstrip("/")+"/"+digest,"POST",compressed[digest],raw=True)
    api(name,"PATCH",{"status":"FINALIZED"},updateMask="status")
    if live_version()["name"] != version["name"]:
        raise RuntimeError("A concurrent Hosting release appeared; not releasing new version")
    api(f"sites/{SITE}/releases","POST",{"message":"Combined Study scheduled tests only"},versionName=name)
    if live_version()["name"] != name:
        raise RuntimeError("Production release could not be verified")
    for path in payloads:
        url = DOMAIN+"/"+path.lstrip("/")
        page = request(url+"?verify=combined-tests",authenticated=False,raw=True)
        if path.endswith("combined-tests-prompt.mjs") and b"makePrompt" not in page:
            raise RuntimeError("New prompt module was not served")
        if path.endswith("combined-tests.mjs") and b"combinedTestApi" not in page:
            raise RuntimeError("New test module was not served")
        if path.endswith("combined-study.html") and b"combined-tests.html" not in page:
            raise RuntimeError("New test link was not served")
        if path.endswith("combined-tests.html") and b"Concept Mastery Tests" not in page:
            raise RuntimeError("New test page was not served")
    print("DEPLOYMENT SUCCESS: "+DOMAIN+"/combined-study.html")
    print("Previous Hosting version (rollback reference):",version["name"])

if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.CalledProcessError, OSError, KeyError, ValueError) as e:
        raise SystemExit("STOP: "+str(e))
