#!/usr/bin/env bash
# Scoped production deployment. Tokens are entered directly into Firebase CLI.
set -euo pipefail
project=medpyq-elearning
[[ -f functions/answer-studio-assets.cjs && -f firebase.hosting.json && -f restore-medpyq-deploy-params.sh ]] || { echo 'Run this script in the MedPYQ repository root.' >&2; exit 1; }
[[ $# -eq 0 || ($# -eq 1 && "$1" == "--reuse-secrets") ]] || { echo 'Usage: bash deploy-answer-studio.sh [--reuse-secrets]' >&2; exit 1; }
node --test functions/answer-studio-assets.test.cjs admin-answer-studio.test.mjs hosting-combined-release.test.mjs
bash restore-medpyq-deploy-params.sh
(cd functions && npm install)
node hosting-prepare.mjs
if [[ ${1:-} != "--reuse-secrets" ]]; then
  echo 'Enter the token restricted to medpyq/assets at the masked Firebase prompt.'
  firebase functions:secrets:set MEDPYQ_ASSETS_TOKEN --project "$project"
  echo 'Enter the token restricted to mbbsprofsprep/MBBS-PROFS-PREP-assets at the masked Firebase prompt.'
  firebase functions:secrets:set PROFS_ASSETS_TOKEN --project "$project"
else
  echo 'Reusing existing credentials; no secret values will be read or changed.'
fi
firebase deploy --only functions:uploadAnswerAsset --project "$project"
firebase deploy --only hosting --config firebase.hosting.json --project "$project"
echo 'Answer Studio deployment completed. Test one upload from each native source.'
