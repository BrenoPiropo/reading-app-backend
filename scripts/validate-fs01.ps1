[CmdletBinding()]
param(
    [string]$BaselinePath,
    [switch]$Push
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (-not $BaselinePath) { $BaselinePath = Join-Path $root 'dist' }
$BaselinePath = (Resolve-Path -LiteralPath $BaselinePath).Path
$clone = Join-Path ([System.IO.Path]::GetTempPath()) ('readingapp-fs01-' + [guid]::NewGuid().ToString('N'))
$archive = "$clone.zip"
$oldBaseline = $env:RECOVERY_BASELINE
$oldTypeScript = $env:RECOVERY_TYPESCRIPT

function Invoke-Checked {
    param([string]$Label, [scriptblock]$Command)
    Write-Host "`n== $Label ==" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "$Label falhou (exit $LASTEXITCODE)." }
}

try {
    $dirty = & git -C $root status --porcelain
    if ($LASTEXITCODE -ne 0) { throw 'Não foi possível ler o status do Git.' }
    if ($dirty) { throw 'Faça commit das alterações antes da validação em clone limpo.' }
    # Export only tracked files from the exact commit, including hidden files.
    # Unlike copying the working tree, Git archive does not include local .env or node_modules.
    Invoke-Checked 'Exportação limpa do commit local' { git -C $root archive --format=zip "--output=$archive" HEAD }
    Expand-Archive -LiteralPath $archive -DestinationPath $clone
    Push-Location $clone
    try {
        $env:RECOVERY_BASELINE = $BaselinePath
        $env:RECOVERY_TYPESCRIPT = $null
        Invoke-Checked 'Instalação oficial do lockfile' { npm.cmd ci --legacy-peer-deps }
        Invoke-Checked 'Integridade da referência e comparação da recuperação' { node.exe verify-recovery.cjs }
        Invoke-Checked 'Typecheck' { npm.cmd run typecheck }
        Invoke-Checked 'Lint' { npm.cmd run lint }
        Invoke-Checked 'Testes unitários' { npm.cmd test -- --runInBand }
        Invoke-Checked 'Testes HTTP isolados' { npm.cmd run test:e2e -- --runInBand }
        Invoke-Checked 'Build NestJS' { npm.cmd run build }
        $built = @(Get-ChildItem -LiteralPath (Join-Path $clone 'dist') -Recurse -File -Filter '*.js')
        foreach ($file in $built) {
            & node.exe --check $file.FullName
            if ($LASTEXITCODE -ne 0) { throw "Falha de sintaxe: $($file.FullName)" }
        }
        if ($built.Count -ne 88) { throw "Esperados 88 módulos JS; encontrados $($built.Count)." }
        Write-Host "Build local validado: $($built.Count) módulos JS. A referência original permaneceu intacta." -ForegroundColor Green
    }
    finally { Pop-Location }
    if ($Push) {
        Invoke-Checked 'Envio ao repositório remoto configurado' { git -C $root push -u origin main }
    }
    Write-Host 'Validação local concluída. Confirme o smoke test e o CI do GitHub antes de encerrar FS-01.' -ForegroundColor Green
}
finally {
    $env:RECOVERY_BASELINE = $oldBaseline
    $env:RECOVERY_TYPESCRIPT = $oldTypeScript
    Write-Host "Cópia descartável preservada para inspeção: $clone"
}
