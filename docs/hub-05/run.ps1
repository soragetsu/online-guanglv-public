foreach($test in 'profile','routes','audit'){
 python -X utf8 -u "docs/hub-05/$test.py" *> "docs/hub-05/$test.log"
}
