param(
 [Parameter(Mandatory=$true)][string]$DbHost,
 [Parameter(Mandatory=$true)][string]$DbUser,
 [Parameter(Mandatory=$true)][string]$Destino,
 [int]$Porta=5432,
 [string]$Confirmacao
)
$ErrorActionPreference='Stop'
# Backup do projeto correto, usando conexão direta ou pooler em modo sessão.
$projeto='wkvdbtwswnvcakvuvvwg'
$direto=$DbHost -ceq "db.$projeto.supabase.co"
$pooler=$DbHost -cmatch '^aws-(?:[0-9]+-)?us-west-2\.pooler\.supabase\.com$'
if ($Porta -ne 5432 -or (-not $direto -and -not $pooler)) { throw 'Host ou porta do projeto incorretos; use conexao direta ou session pooler 5432' }
if ($direto -and $DbUser -cnotmatch '^[a-zA-Z_][a-zA-Z0-9_]*$') { throw 'Usuario direto invalido' }
if ($pooler -and $DbUser -cnotmatch "^[a-zA-Z_][a-zA-Z0-9_]*\.$projeto$") { throw 'Usuario do session pooler deve identificar o projeto Amar Angola' }
foreach ($variavel in @('PGHOSTADDR','PGSERVICE','PGSERVICEFILE','PGPASSWORD','PGPASSFILE','PGOPTIONS')) {
 if (Test-Path "Env:$variavel") { throw "Remova $variavel; use a solicitacao interativa e a conexao indicada" }
}
# O operador confirma criptografia real do volume e suspensão de mutações.
# A confirmação não testa criptografia; não grave em volume não criptografado.
if ($Confirmacao -cne 'VOLUME-CRIPTOGRAFADO-E-MUTACOES-SUSPENSAS') { throw 'Confirme volume criptografado e mutacoes suspensas antes do backup' }
$item=Get-Item -LiteralPath $Destino -Force
if ($item.PSProvider.Name -ne 'FileSystem' -or -not $item.PSIsContainer) { throw 'Destino deve ser um diretorio existente no sistema de arquivos' }
$dir=[IO.Path]::GetFullPath($item.FullName)
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$sep=[IO.Path]::DirectorySeparatorChar
$cmp=if ([IO.Path]::DirectorySeparatorChar -eq '\') { [StringComparison]::OrdinalIgnoreCase } else { [StringComparison]::Ordinal }
if ($dir.Equals($repo,$cmp) -or $dir.StartsWith($repo.TrimEnd([char[]]@('/','\'))+$sep,$cmp) -or $dir -match '(?i)OneDrive' -or -not $item.Parent) { throw 'Destino inadequado: use pasta externa ao repositorio, nao sincronizada' }
# Rejeita junções/symlinks e qualquer ancestral que seja repositório Git.
for ($p=$item; $null -ne $p; $p=$p.Parent) {
 if (($p.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or (Test-Path -LiteralPath (Join-Path $p.FullName '.git'))) { throw 'Destino inadequado: link, juncao ou repositorio Git' }
}
Get-Command pg_dump,pg_restore -CommandType Application -ErrorAction Stop | Out-Null
$stamp=[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')
$file=Join-Path $dir "amar-angola-$stamp-$([guid]::NewGuid().ToString('N')).dump"
$tmp="$file.partial"
$hashTmp="$file.sha256.partial"
$old=$env:PGSSLMODE
try {
 $env:PGSSLMODE='verify-full'
 & pg_dump --host=$DbHost --port=$Porta --username=$DbUser --dbname=postgres --schema=public --extension=pgcrypto --format=custom --password --file=$tmp
 if ($LASTEXITCODE -ne 0) { throw 'Falha na exportacao' }
 $catalogo = & pg_restore --list $tmp
 if ($LASTEXITCODE -ne 0 -or -not ($catalogo -match 'EXTENSION\s+-\s+pgcrypto(?:\s|$)')) { throw 'Catalogo invalido ou pgcrypto ausente' }
 $hash=(Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash
 "$hash  $([IO.Path]::GetFileName($file))" | Set-Content -LiteralPath $hashTmp -Encoding ascii
 Move-Item -LiteralPath $tmp -Destination $file
 Move-Item -LiteralPath $hashTmp -Destination "$file.sha256"
 Write-Output "Backup criado: $file"
} finally {
 $env:PGSSLMODE=$old
 foreach ($parcial in @($tmp,$hashTmp)) { if(Test-Path -LiteralPath $parcial){Remove-Item -LiteralPath $parcial -Force} }
}
