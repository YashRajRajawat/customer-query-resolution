# Uses only the local image, no network, no ports and no host database configuration.
$ErrorActionPreference = 'Stop'
$name = 'cqr-recovery-' + [guid]::NewGuid().ToString('N')
$schema = Get-Content -Raw (Join-Path $PSScriptRoot '../backend/db/fresh.sql')
$container = docker run --pull=never --rm -d --network none --name $name -e MYSQL_ALLOW_EMPTY_PASSWORD=yes mysql:8.0
if ($LASTEXITCODE -ne 0) { throw 'Could not start disposable MySQL 8' }
try {
    $ready = $false
    for ($i = 0; $i -lt 180; $i++) {
        $starting = docker exec $container mysql -uroot --protocol=socket -BN -e 'SELECT @@skip_networking' 2>$null
        if ($LASTEXITCODE -eq 0 -and $starting -eq '0') { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if (!$ready) { throw 'MySQL startup timed out' }
    @"
CREATE DATABASE source_test CHARACTER SET utf8mb4;
CREATE DATABASE restore_test CHARACTER SET utf8mb4;
USE source_test;
$schema
INSERT INTO admins(name,email,password) VALUES('Operator','ops@example.invalid','disabled');
INSERT INTO customers(name,email,contact) VALUES('Tester','test@example.invalid','2025550111');
INSERT INTO tickets(ticket_id,``query``,status,customer_id,assigned_admin_id,resolution,version)
VALUES('TCK-00000000-0000-4000-8000-000000000001','Sample','CLOSED',1,1,'Resolved',2);
"@ | docker exec -i $container mysql -uroot
    if ($LASTEXITCODE -ne 0) { throw 'Fixture creation failed' }
    $timer = [Diagnostics.Stopwatch]::StartNew()
    docker exec $container sh -ec 'mysqldump -uroot --single-transaction --no-tablespaces source_test > /tmp/check.sql && mysql -uroot restore_test < /tmp/check.sql'
    if ($LASTEXITCODE -ne 0) { throw 'Restore failed' }
    $timer.Stop()
    $sql = "SELECT COUNT(*) FROM tickets t JOIN customers c ON t.customer_id=c.id JOIN admins a ON t.assigned_admin_id=a.id WHERE c.email='test@example.invalid' AND a.email='ops@example.invalid' AND t.status='CLOSED' AND t.version=2 AND t.resolution='Resolved'"
    $count = docker exec $container mysql -uroot -BN restore_test -e $sql
    if ($LASTEXITCODE -ne 0 -or $count -ne '1') { throw 'Restored ticket mismatch' }
    $checks = docker exec $container mysql -uroot -BN restore_test -e 'CHECK TABLE admins, customers, tickets'
    if ($LASTEXITCODE -ne 0 -or @($checks -match '\sstatus\sOK$').Count -ne 3) { throw 'Table verification failed' }
    Write-Output $checks
    Write-Output "Synthetic dump and restore passed in $($timer.ElapsedMilliseconds) ms"
} finally {
    docker stop $container | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Check test container $name" }
}
