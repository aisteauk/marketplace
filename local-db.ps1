$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:Path="$PWD\.dev\go\bin;$env:Path"
$env:HOST='127.0.0.1'
$env:PORT='8080'
$pg = '.dev/node_modules/@embedded-postgres/windows-x64/native/bin'
if (!(Test-Path .dev/data/PG_VERSION)) {
    $password = [guid]::NewGuid().ToString('N')
    Set-Content .dev/password $password -Encoding ascii
    & "$pg/initdb.exe" -D .dev/data -U marketplace -A scram-sha-256 --pwfile=.dev/password --encoding=UTF8 --locale=C
    if ($LASTEXITCODE) {throw 'Database initialization failed'}
}
& "$pg/pg_ctl.exe" status -D .dev/data
if ($LASTEXITCODE) {
    & "$pg/pg_ctl.exe" start -D .dev/data -l .dev/postgres.log -o "-h 127.0.0.1 -p 55432" -w
    if ($LASTEXITCODE) {throw 'Database startup failed'}
}
$password = Get-Content .dev/password
$env:DATABASE_URL = "postgres://marketplace:$password@127.0.0.1:55432/postgres?sslmode=disable"
