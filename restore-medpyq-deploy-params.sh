#!/usr/bin/env bash
# Recover non-secret functions parameters from the existing production functions.
# Run from repository root. Does not deploy, change IAM, read secrets or edit RTDB.
set -euo pipefail
umask 077
project=medpyq-elearning
region=us-central1
dest="functions/.env.$project"
[[ -f functions/index.js && -f firebase.json ]] || { echo "Run from the MedPYQ repository root." >&2; exit 1; }
get_value() {
  gcloud functions describe "$1" --gen2 --region="$region" --project="$project" --format="value($2)"
}
get_env() { get_value "$1" "serviceConfig.environmentVariables.$2"; }
get_runtime() { get_value "$1" serviceConfig.serviceAccountEmail; }
signer=$(get_env openProfsBridge PROFS_BRIDGE_SIGNER)
target=$(get_env openProfsBridge PROFS_TARGET_PROJECT_ID)
database=$(get_env openProfsBridge PROFS_TARGET_DATABASE_URL)
bridge=$(get_runtime openProfsBridge)
payments=$(get_runtime profsPaymentApi)
study=$(get_runtime syncProfsStudy)
registry=$(get_runtime refreshTeenPatti)
origin=$(get_env profsPaymentApi PROFS_ALLOWED_ORIGIN)
origin=${origin:-https://mbbsprofsprep.github.io}
[[ "$target" = "mbbs-profs-prep48c" && "$database" = "https://mbbs-profs-prep48c-default-rtdb.firebaseio.com" ]] || { echo "Unexpected Profs target; stopped without changing parameters." >&2; exit 1; }
[[ "$signer" =~ ^[a-z0-9-]+@mbbs-profs-prep48c\.iam\.gserviceaccount\.com$ ]] || { echo "Missing or unexpected bridge signer; stopped." >&2; exit 1; }
for runtime in "$bridge" "$payments" "$study" "$registry"; do
  [[ "$runtime" =~ ^[a-z0-9-]+@medpyq-elearning\.iam\.gserviceaccount\.com$ ]] || { echo "Missing or unexpected production function identity; stopped." >&2; exit 1; }
done
[[ "$origin" = "https://mbbsprofsprep.github.io" ]] || { echo "Unexpected allowed origin; stopped without changing parameters." >&2; exit 1; }
tmp=$(mktemp "functions/.restore-params.XXXXXX")
trap 'rm -f "$tmp"' EXIT
printf '%s\n' "PROFS_BRIDGE_SIGNER=$signer" "PROFS_TARGET_PROJECT_ID=$target" "PROFS_TARGET_DATABASE_URL=$database" "PROFS_BRIDGE_RUNTIME=$bridge" "PROFS_PAYMENTS_RUNTIME=$payments" "PROFS_STUDY_RUNTIME=$study" "TEEN_PATTI_RUNTIME=$registry" "PROFS_ALLOWED_ORIGIN=$origin" > "$tmp"
# Preserve any existing config. Reject conflicts; append only missing values.
if [[ -f "$dest" ]]; then
  while IFS= read -r line; do
    key=${line%%=*}
    if grep -q "^$key=" "$dest" && ! grep -Fxq "$line" "$dest"; then
      echo "Existing $key differs from the deployed configuration. Stopped; inspect locally." >&2
      exit 1
    fi
  done < "$tmp"
  while IFS= read -r line; do
    key=${line%%=*}
    grep -q "^$key=" "$dest" || printf '\n%s\n' "$line" >> "$dest"
  done < "$tmp"
else
  cp "$tmp" "$dest"
fi
echo "Verified and restored production function parameters. No deployment or secrets accessed."
