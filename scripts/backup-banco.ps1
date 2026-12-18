param(
 [Parameter(Mandatory=$true)][string]$DbHost,
 [Parameter(Mandatory=$true)][string]$DbUser,
 [Parameter(Mandatory=$true)][string]$Destino,
 [int]$Porta=5432
)
$ErrorActionPreference='Stop'
# Destino deve ser volume criptografado, restrito e fora de Git/OneDrive.
$dir=(Resolve-Path -LiteralPath $Destino).Path
if ($dir -match '(?i)OneDrive|\\\.git(\\|$)') { throw 'Destino inadequado' }
if (Test-Path Env:PGPASSWORD) { throw 'Remova PGPASSWORD; use a solicitacao interativa.' }
Get-Command pg_dump,pg_restore -ErrorAction Stop | Out-Null
$stamp=[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')
$file=Join-Path $dir "amar-angola-$stamp.dump"
$tmp="$file.partial"
$old=$env:PGSSLMODE
try {
 $env:PGSSLMODE='verify-full'
 & pg_dump --host=$DbHost --port=$Porta --username=$DbUser --dbname=postgres --schema=public --extension=pgcrypto --format=custom --password --file=$tmp
 if ($LASTEXITCODE -ne 0) { throw 'Falha na exportacao' }
 $catalogo = & pg_restore --list $tmp
 if ($LASTEXITCODE -ne 0 -or -not ($catalogo -match 'EXTENSION\s+-\s+pgcrypto(?:\s|$)')) { throw 'Catalogo invalido ou pgcrypto ausente' }
 Move-Item -LiteralPath $tmp -Destination $file
 $hash=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
 "$hash  $([IO.Path]::GetFileName($file))" | Set-Content -LiteralPath "$file.sha256" -Encoding ascii
 Write-Output "Backup criado: $file"
} finally {
 $env:PGSSLMODE=$old
 if(Test-Path -LiteralPath $tmp){Remove-Item -LiteralPath $tmp -Force}
}
