$ErrorActionPreference='Stop'
foreach($i in 1..3){
 python -X utf8 -u docs/hub-05/final/loop.py --single
 if($LASTEXITCODE -ne 0){throw '环线异常'}
 Copy-Item docs/hub-05/final/single.json "docs/hub-05/final/cold$i.json"
}
