#!/usr/bin/env python3
"""Update only three existing Combined Study Hosting files. No backend or rule writes."""
import argparse
import gzip
import hashlib
import importlib.util
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("combined_deploy", ROOT / "deploy-combined-tests.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
FILES = ("combined-tests.html", "combined-tests.mjs", "combined-tests-prompt.mjs")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--deploy", action="store_true")
    args = parser.parse_args()
    base.command("node", "--test", "combined-tests-prompt.test.mjs", "functions/combined-tests.test.cjs", cwd=ROOT)
    for name in FILES[1:]:
        base.command("node", "--check", name, cwd=ROOT)
    base.api(f"projects/{base.PROJECT}/sites/{base.SITE}/customDomains/medpyq.com")
    version = base.live_version()
    files = base.list_files(version)
    prefix = "/" if "/combined-tests.html" in files else ""
    if any(prefix + name not in files for name in FILES):
        raise RuntimeError("The scheduled test feature must already be deployed.")
    # Ensure the existing production page is the compatible Test Studio, not another app.
    page = base.request(base.DOMAIN+"/combined-tests.html", authenticated=False, raw=True)
    if b'prompt-studio' not in page or b'id="json"' not in page:
        raise RuntimeError("Unexpected live Test Studio page. No production writes.")
    payloads = {prefix+name: (ROOT/name).read_bytes() for name in FILES}
    print(f"PREFLIGHT OK: {len(files)-len(FILES)} unrelated live file mappings retained; only three Test Studio files will change.")
    if not args.deploy:
        print("No production writes. Re-run with --deploy to proceed.")
        return
    if base.live_version()["name"] != version["name"]:
        raise RuntimeError("Live release changed; rerun preflight.")
    compressed = {}
    for path, raw in payloads.items():
        data = gzip.compress(raw, mtime=0)
        digest = hashlib.sha256(data).hexdigest()
        files[path] = digest
        compressed[digest] = data
    fresh = base.api(f"sites/{base.SITE}/versions", "POST", {"config":version["config"]})
    name = fresh["name"]
    if not re.fullmatch(r"sites/"+base.SITE+r"/versions/[A-Za-z0-9_-]+", name):
        raise RuntimeError("Unexpected new Hosting version name.")
    items = list(files.items())
    for i in range(0,len(items),1000):
        result = base.api(name+":populateFiles","POST",{"files":dict(items[i:i+1000])})
        for digest in result.get("uploadRequiredHashes",[]):
            if digest not in compressed:
                raise RuntimeError("An unchanged live file needs uploading; refusing to release.")
            base.request(result["uploadUrl"].rstrip("/")+"/"+digest,"POST",compressed[digest],raw=True)
    base.api(name,"PATCH",{"status":"FINALIZED"},updateMask="status")
    if base.live_version()["name"] != version["name"]:
        raise RuntimeError("Concurrent release detected; refusing to release.")
    base.api(f"sites/{base.SITE}/releases","POST",{"message":"Test Studio import and optional images fix"},versionName=name)
    if base.live_version()["name"] != name:
        raise RuntimeError("New live release could not be verified.")
    for path, raw in payloads.items():
        served = base.request(base.DOMAIN+"/"+path.lstrip("/")+"?verify=import-fix-v3",authenticated=False,raw=True)
        if served != raw:
            raise RuntimeError("Served file differs from the reviewed version: "+path)
    print("DEPLOYMENT SUCCESS: "+base.DOMAIN+"/combined-tests.html")
    print("Previous Hosting version (rollback reference):", version["name"])

if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.CalledProcessError, OSError, KeyError, ValueError) as e:
        raise SystemExit("STOP: "+str(e))
