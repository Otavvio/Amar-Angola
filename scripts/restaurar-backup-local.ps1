param(
 [Parameter(Mandatory=$true)][string]$Arquivo,
 [Parameter(Mandatory=$true)][string]$Banco,
 [Parameter(Mandatory=$true)][int]$Porta,
 [Parameter(Mandatory=$true)][string]$Usuario
)
$ErrorActionPreference='Stop'
if ($Banco -notmatch '^amar_angola_teste_[a-z0-9_]+$') { throw 'Use banco descartavel com prefixo amar_angola_teste_' }
if ($Porta -lt 1 -or $Porta -gt 65535) { throw 'Porta invalida' }
& (Join-Path $PSScriptRoot 'validar-backup.ps1') -Arquivo $Arquivo
$file=(Resolve-Path -LiteralPath $Arquivo).Path
Get-Command pg_restore,psql -ErrorAction Stop | Out-Null
if ((Read-Host 'Confirme que a instancia local e descartavel, sem tunel para producao. Digite RESTAURAR LOCAL') -cne 'RESTAURAR LOCAL') { throw 'Cancelado' }
foreach ($variavel in @('PGHOSTADDR','PGSERVICE','PGSERVICEFILE','PGPASSWORD','PGOPTIONS')) {
 if (Test-Path "Env:$variavel") { throw "Remova $variavel antes de restaurar localmente" }
}
$env:PGCONNECT_TIMEOUT='5'
$preparacao=Join-Path $PSScriptRoot 'preparar-restauracao-isolada.sql'
& psql -X --host=127.0.0.1 --port=$Porta --username=$Usuario --dbname=$Banco --password --set=ON_ERROR_STOP=1 --file=$preparacao
if ($LASTEXITCODE -ne 0) { throw 'Pre-validacao falhou' }
& pg_restore --host=127.0.0.1 --port=$Porta --username=$Usuario --dbname=$Banco --password --exit-on-error --single-transaction $file
if ($LASTEXITCODE -ne 0) { throw 'Restauracao falhou' }
Write-Output 'Restauracao local concluida. Validar dados, permissoes e revogar sessoes antes de conectar aplicacao.'
