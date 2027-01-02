#!/usr/bin/env python3
"""Release only reviewed education-page content, shared UI styles and a read-only admin schedule tile."""
import argparse
import gzip
import hashlib
import importlib.util
import pathlib
import re
import subprocess
import socket
import time
import urllib.error
import urllib.parse

ROOT=pathlib.Path(__file__).resolve().parent
def module(name,file):
    spec=importlib.util.spec_from_file_location(name,ROOT/file)
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m
base=module("host","deploy-admin-controls.py")
patcher=module("patcher","medpyq-page-patch.py")
# Retry only read-only requests on transient DNS failures. Never blindly repeat
# a write/release operation after a transport error.
_original_request=base.request
def resilient_request(url, method="GET", body=None, authenticated=True, raw=False):
    target=urllib.parse.urlsplit(url)
    for attempt in range(1,5):
        try:
            return _original_request(url,method,body,authenticated,raw)
        except urllib.error.URLError as exc:
            temporary=isinstance(exc.reason,socket.gaierror) and exc.reason.errno==socket.EAI_AGAIN
            if method.upper()!="GET" or not temporary or attempt==4:
                raise RuntimeError(f"{method} {target.hostname}{target.path}: {exc.reason}") from exc
            delay=attempt*3
            print(f"Temporary DNS failure at {target.hostname}; retrying read in {delay}s ({attempt}/3).",flush=True)
            time.sleep(delay)
base.request=resilient_request
ASSETS=("medpyq-page-polish.css","medpyq-admin-test-summary.mjs","medpyq-plus-membership.mjs","medpyq-scheduled-shortcut.mjs")
REQUIRED=("index.html","about.html","pro.html","neet-pg.html","inicet.html","fmge.html","upsc-cms.html","combined-tests.html","combined-tests.mjs")
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--deploy",action="store_true")
    args=parser.parse_args()
    base.command("node","--check",ASSETS[1],cwd=ROOT)
    base.command("node","--check",ASSETS[2],cwd=ROOT)
    base.command("node","--check",ASSETS[3],cwd=ROOT)
    base.command("node","--test","medpyq-admin-test-summary.test.mjs","medpyq-plus-membership.test.mjs","medpyq-scheduled-shortcut.test.mjs","membership.test.mjs",cwd=ROOT)
    base.command("node","--test","verification.test.cjs",cwd=ROOT)
    print("Checking Firebase Hosting connection...",flush=True)
    base.api(f"projects/{base.PROJECT}/sites/{base.SITE}/customDomains/medpyq.com")
    version=base.live_version()
    files=base.list_files(version)
    prefix="/" if "/index.html" in files else ""
    absent=[name for name in REQUIRED if prefix+name not in files]
    if absent:
        raise RuntimeError("Required live pages missing: "+", ".join(absent))
    names=[name for name in patcher.PAGES if prefix+name in files]+["combined-tests.mjs"]
    def read_and_patch(name):
        source=base.request(base.DOMAIN+"/"+name+"?medpyq=page-polish-v1",authenticated=False,raw=True).decode("utf-8")
        updated=patcher.patch(name,source)
        if patcher.patch(name,updated)!=updated:
            raise RuntimeError("Patch is not idempotent: "+name)
        return prefix+name,updated.encode(),updated!=source
    results=[]
    for i,name in enumerate(names,1):
        print(f"Checking page {i}/{len(names)}: {name}",flush=True)
        results.append(read_and_patch(name))
    payload={path:body for path,body,changed in results if changed}
    payload.update({prefix+name:(ROOT/name).read_bytes() for name in ASSETS})
    if base.live_version()["name"]!=version["name"]:
        raise RuntimeError("Live Hosting changed during preflight; rerun.")
    print("PREFLIGHT OK: reviewed",len(names),"existing educational pages; updating",len(payload),"paths.")
    print("Preserving all unrelated files and current Hosting configuration; no database or Cloud Function changes.")
    if not args.deploy:
        print("No production writes. Re-run with --deploy to proceed.")
        return
    compressed={}
    for path,raw in payload.items():
        data=gzip.compress(raw,mtime=0)
        digest=hashlib.sha256(data).hexdigest()
        files[path]=digest
        compressed[digest]=data
    print("Creating new Hosting version...",flush=True)
    fresh=base.api(f"sites/{base.SITE}/versions","POST",{"config":version["config"]})
    name=fresh["name"]
    if not re.fullmatch(r"sites/"+base.SITE+r"/versions/[A-Za-z0-9_-]+",name):
        raise RuntimeError("Unexpected Hosting version.")
    items=list(files.items())
    for i in range(0,len(items),1000):
        result=base.api(name+":populateFiles","POST",{"files":dict(items[i:i+1000])})
        for digest in result.get("uploadRequiredHashes",[]):
            if digest not in compressed:
                raise RuntimeError("An unrelated existing file requires uploading; stop.")
            base.request(result["uploadUrl"].rstrip("/")+"/"+digest,"POST",compressed[digest],raw=True)
    base.api(name,"PATCH",{"status":"FINALIZED"},updateMask="status")
    if base.live_version()["name"]!=version["name"]:
        raise RuntimeError("Concurrent release detected; refusing to release.")
    base.api(f"sites/{base.SITE}/releases","POST",{"message":"MedPYQ public content, mobile polish and admin schedule preview"},versionName=name)
    if base.live_version()["name"]!=name:
        raise RuntimeError("Live release verification failed.")
    for path in [prefix+"index.html",prefix+"about.html",prefix+"combined-study.html",prefix+"combined-tests.html",prefix+"combined-tests.mjs",*[prefix+x for x in ASSETS]]:
        check=base.request(base.DOMAIN+"/"+path.lstrip("/")+"?verify=page-polish-v1",authenticated=False,raw=True)
        if path in payload and check!=payload[path]:
            raise RuntimeError("Served file differs: "+path)
    print("DEPLOYMENT SUCCESS:",base.DOMAIN)
    print("Previous Hosting version (rollback reference):",version["name"])
if __name__=="__main__":
    try:
        main()
    except (RuntimeError,subprocess.CalledProcessError,OSError,ValueError,KeyError) as e:
        raise SystemExit("STOP: "+str(e))
