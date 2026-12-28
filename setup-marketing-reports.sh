#!/usr/bin/env bash
# Set up only the HMAC key for private aggregate marketing reports.
# Does not grant GitHub, Telegram or Buffer access to Firestore/RTDB.
set -euo pipefail
umask 077
project=medpyq-elearning
repo=medpyq/MedPYQ
name=MARKETING_REPORT_SIGNING_KEY
[[ -f functions/marketing-report.cjs && -f firebase.json ]] || { echo 'Run from the MedPYQ repository root.' >&2; exit 1; }
for tool in gh gcloud firebase openssl; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }; done
gh auth status >/dev/null 2>&1 || { echo 'Sign in to GitHub with gh auth login first, then rerun.' >&2; exit 1; }
github_names=$(gh secret list --repo "$repo" --json name --jq '.[].name')
cloud_names=$(gcloud secrets list --project="$project" --filter="name:$name" --format='value(name)')
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
if grep -Eq "(^|/)$name$" <<<"$cloud_names"; then
  gcloud secrets versions access latest --secret="$name" --project="$project" --out-file="$tmp"
elif grep -Fxq "$name" <<<"$github_names"; then
  echo 'GitHub report key exists but matching Firebase key was not found. Stop and inspect; no rotation performed.' >&2; exit 1
else
  openssl rand -hex 32 | tr -d '\n' >"$tmp"
  firebase functions:secrets:set "$name" --project "$project" --data-file "$tmp"
fi
[[ $(wc -c <"$tmp") -eq 64 ]] && grep -Eq '^[a-f0-9]{64}$' "$tmp" || { echo 'Invalid report key format; stopped.' >&2; exit 1; }
gh secret set "$name" --repo "$repo" <"$tmp"
echo 'Private report signing key configured. Existing publishing secrets were not changed.'
