$ErrorActionPreference = 'Stop'
pnpm typecheck *> docs/hub-06/check.log
if ($LASTEXITCODE) {exit 1}
pnpm build *> docs/hub-06/build.log
if ($LASTEXITCODE) {exit 1}
foreach ($test in 'solo','timing','walk','film','collision','roads','routes') {
  python -u -X utf8 "docs/hub-06/after/$test.py" *> "docs/hub-06/after/$test.log"
  if ($LASTEXITCODE) {throw $test}
}
