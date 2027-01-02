#!/usr/bin/env python3
"""Release ONLY the home-page Admin Controls patch through Firebase Hosting.

Default preflight reads the current live version and verifies patch applicability.
--deploy creates a new Hosting version retaining all current files/config except
index.html. No functions, database rules, or other features are deployed.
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
ROOT = pathlib.Path(__file__).resolve().parent
def command(*args, cwd=None):
    subprocess.run(args, cwd=cwd, check=True)

def token():
    # Keep the short-lived access token in memory; never display or save it.
    return subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()

def request(url, method="GET", body=None, authenticated=True, raw=False):
    if authenticated and not (url.startswith(HOST) or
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

def patch_index(source):
    """Apply the reviewed patch against live bytes; refuse unexpected markup."""
    with tempfile.TemporaryDirectory(prefix="medpyq-red-admin-") as directory:
        root = pathlib.Path(directory)
        path = root / "index.html"
        path.write_bytes(source)
        patch = ROOT / "admin-controls-release.patch"
        # A reverse check recognizes an already-deployed patch without rewriting anything.
        reverse = subprocess.run(["git", "apply", "--reverse", "--check", str(patch)], cwd=root, capture_output=True)
        if reverse.returncode == 0:
            return source
        check = subprocess.run(["git", "apply", "--check", str(patch)], cwd=root, capture_output=True)
        if check.returncode != 0:
            raise RuntimeError("Live index.html differs from the reviewed patch context. No files were changed.")
        command("git", "apply", str(patch), cwd=root)
        result = path.read_bytes()
        if b'id="admin-controls-title"' not in result or b'window.openAdminControls' not in result or b'id="admin-tool-search"' not in result:
            raise RuntimeError("Patched admin panel failed marker checks")
        # Check the existing main inline module's syntax, without executing the app.
        scripts = re.findall(rb'<script type="module">([\s\S]*?)</script>', result)
        if len(scripts) != 1:
            raise RuntimeError("Expected one existing inline module")
        (root/"index-check.mjs").write_bytes(scripts[0])
        command("node", "--check", "index-check.mjs", cwd=root)
        return result

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--deploy", action="store_true")
    args = parser.parse_args()
    for executable in ["gcloud", "git", "node"]:
        if not shutil.which(executable):
            raise RuntimeError(f"{executable} is unavailable in this Cloud Shell")
    api(f"projects/{PROJECT}/sites/{SITE}/customDomains/medpyq.com")
    version = live_version()
    files = list_files(version)
    prefix = "/" if "/index.html" in files else ""
    if prefix + "index.html" not in files:
        raise RuntimeError("Live Hosting manifest does not contain index.html")
    live_html = request(DOMAIN+"/index.html?admin-controls-preflight="+version["name"].split("/")[-1], authenticated=False, raw=True)
    updated = patch_index(live_html)
    if updated == live_html:
        print("ALREADY DEPLOYED: red Admin Controls patch is present. No changes made.")
        return
    payloads = {prefix+"index.html": updated}
    print("PREFLIGHT OK: correct custom domain, reviewed admin patch and JavaScript syntax verified.")
    print(f"Preserving {len(files)-1} other live files and Hosting configuration; updating only index.html.")
    if not args.deploy:
        print("No production writes. Re-run with --deploy to proceed.")
        return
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
    api(f"sites/{SITE}/releases","POST",{"message":"Home-page Admin Controls only"},versionName=name)
    if live_version()["name"] != name:
        raise RuntimeError("Production release could not be verified")
    served = request(DOMAIN+"/index.html?verify-admin-controls="+name.split("/")[-1],authenticated=False,raw=True)
    if b'id="admin-controls-title"' not in served or b'id="admin-tool-search"' not in served:
        raise RuntimeError("Production release exists, but patched panel could not be verified at the custom domain")
    print("DEPLOYMENT SUCCESS: "+DOMAIN+"/")
    print("Previous Hosting version (rollback reference):",version["name"])

if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.CalledProcessError, OSError, KeyError, ValueError) as e:
        raise SystemExit("STOP: "+str(e))
