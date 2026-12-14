param([Parameter(Mandatory=$true)][string]$Arquivo)
$ErrorActionPreference='Stop'
$file=(Resolve-Path -LiteralPath $Arquivo).Path
if (-not $file.EndsWith('.dump')) { throw 'Formato esperado: .dump' }
$manifest=Get-Content -LiteralPath "$file.sha256" -Raw
if ($manifest -notmatch '^([A-Fa-f0-9]{64})  ([^\r\n]+)\s*$') { throw 'Manifesto invalido' }
$expected=$Matches[1]; $name=$Matches[2].Trim()
if ($name -ne [IO.Path]::GetFileName($file)) { throw 'Nome divergente' }
if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expected) { throw 'Checksum divergente' }
Get-Command pg_restore -ErrorAction Stop | Out-Null
& pg_restore --list $file | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Catalogo invalido' }
Write-Output 'Checksum e catalogo conferidos. Restauracao ainda necessaria.'
