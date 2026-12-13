$ErrorActionPreference = 'Stop'
pnpm typecheck *> docs/hub-06/check.log
if ($LASTEXITCODE) {exit 1}
pnpm build *> docs/hub-06/build.log
if ($LASTEXITCODE) {exit 1}
foreach ($test in 'solo','walk') {
  python -u -X utf8 "docs/hub-06/after/$test.py" *> "docs/hub-06/after/$test.log"
  "$test $LASTEXITCODE" | Add-Content docs/hub-06/final-results.txt
}
