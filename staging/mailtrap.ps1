param(
    [ValidateSet('Global', 'EU')][string]$Region = 'Global',
    [ValidatePattern('^TCK-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$')]
    [string]$ResolveOnly
)

$ErrorActionPreference = 'Stop'
if ($env:CQR_SANDBOX_USER -or $env:CQR_SANDBOX_PASSWORD) {
    throw 'Use a fresh PowerShell window without CQR_SANDBOX variables.'
}
if ((Read-Host 'Confirm Mailtrap Email Sandbox forwarding is OFF by typing OFF') -cne 'OFF') {
    throw 'Cancelled before requesting credentials.'
}
Push-Location (Join-Path $PSScriptRoot '../backend')
try {
    foreach ($field in 'USER', 'PASSWORD') {
        $secret = Read-Host "Mailtrap Sandbox SMTP $field" -AsSecureString
        try {
            if (!$secret.Length) { throw 'Empty sandbox credential' }
            [Environment]::SetEnvironmentVariable("CQR_SANDBOX_$field",
                [System.Net.NetworkCredential]::new('sandbox', $secret).Password, 'Process')
        } finally {
            $secret.Dispose()
        }
    }
    $extra = @()
    if ($ResolveOnly) { $extra += "-Dmailtrap.resolveOnly=$ResolveOnly" }
    mvn.cmd -o '-Dtest=MailtrapSandboxIT' '-Dmailtrap.mode=capture-only' "-Dmailtrap.region=$Region" @extra test
    if ($LASTEXITCODE -ne 0) { throw 'Sandbox check failed. Check the inbox before retrying.' }
} finally {
    [Environment]::SetEnvironmentVariable('CQR_SANDBOX_USER', $null, 'Process')
    [Environment]::SetEnvironmentVariable('CQR_SANDBOX_PASSWORD', $null, 'Process')
    Pop-Location
}
