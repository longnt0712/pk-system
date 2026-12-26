#Requires -Version 4.0
[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$serviceName = 'MSSQL$SQLEXPRESS'
$log = Join-Path $PSScriptRoot 'status.txt'
$lastAttempt = Join-Path $PSScriptRoot 'last-attempt.txt'

function Get-PkMac([string]$Text) {
    $mac = New-Object System.Security.Cryptography.HMACSHA256
    try {
        $mac.Key = $key
        return [Convert]::ToBase64String($mac.ComputeHash([Text.Encoding]::ASCII.GetBytes($Text)))
    } finally { $mac.Dispose() }
}

function Get-PkRestartJob([string]$State) {
    $epoch = [long][Math]::Floor(([DateTime]::UtcNow - [DateTime]'1970-01-01').TotalMilliseconds)
    $message = '{0}:{1}:{2}' -f $epoch, [Guid]::NewGuid().ToString('N'), $State
    $request = [Net.HttpWebRequest]::Create('http://127.0.0.1:8085/service/public/system/sql-restart/poll')
    $request.Method = 'POST'
    $request.ContentLength = 0
    $request.Proxy = $null
    $request.Timeout = 6000
    $request.ReadWriteTimeout = 6000
    $request.AllowAutoRedirect = $false
    $request.KeepAlive = $false
    $request.Headers['X-PK-Poll'] = $message
    $request.Headers['X-PK-Mac'] = Get-PkMac ('poll:' + $message)
    $response = $request.GetResponse()
    try {
        if ([int]$response.StatusCode -ne 200) { throw 'Unexpected status from the local bridge.' }
        $reader = New-Object IO.StreamReader($response.GetResponseStream())
        try {
            $chars = New-Object char[] 128
            $length = $reader.ReadBlock($chars, 0, $chars.Length)
            $body = -join ($chars[0..($length - 1)])
        } finally { $reader.Dispose() }
    } finally { $response.Dispose() }
    if ($body -cnotmatch '\A(idle|restart-[0-9a-f]{32}):([A-Za-z0-9+/]{43}=)\z') { throw 'Invalid reply.' }
    $action = $Matches[1]
    $received = $Matches[2]
    $expected = Get-PkMac ('reply:' + $message + ':' + $action)
    if ($received -cne $expected) { throw 'Invalid reply signature.' }
    return $action
}

function Invoke-PkRestartJob {
    $service = Get-Service -Name $serviceName
    if ($service.Status -ne 'Running') { throw 'SQLEXPRESS is not running.' }
    if (Test-Path -LiteralPath $lastAttempt) {
        if (([DateTime]::UtcNow - (Get-Item -LiteralPath $lastAttempt).LastWriteTimeUtc).TotalSeconds -lt 300) { return }
    }
    $action = Get-PkRestartJob 'ready'
    if ($action -ceq 'idle') { return }
    if ($action -cnotmatch '\Arestart-([a-f0-9]{32})\z') { throw 'Unsupported action.' }
    $job = $Matches[1]
    Set-Content -LiteralPath $lastAttempt -Value $job -Encoding ASCII
    Set-Content -LiteralPath $log -Value ("{0:u} Restarting SQLEXPRESS" -f (Get-Date))
    Restart-Service -InputObject $service
    $service.WaitForStatus('Running', [TimeSpan]::FromSeconds(90))
    Set-Content -LiteralPath $log -Value ("{0:u} SQLEXPRESS is running" -f (Get-Date))
    # The existing SQL tunnel reconnects after the database changes its listener.
    for ($attempt = 0; $attempt -lt 8; $attempt++) {
        try {
            $null = Get-PkRestartJob ('done-' + $job)
            return
        } catch {
            if ($attempt -eq 7) { throw }
            Start-Sleep -Seconds 4
        }
    }
}

if ($env:COMPUTERNAME -ne '118-27-192-59') { throw 'Run only on the configured Windows database server.' }
$key = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot 'sql.key'))
if ($key.Length -ne 32) { throw 'Invalid SQL bridge key.' }
if ($CheckOnly) {
    if ((Get-Service -Name $serviceName).Status -ne 'Running') { throw 'SQLEXPRESS is not running.' }
    if ((Get-PkRestartJob 'check') -cne 'idle') { throw 'Unexpected check response.' }
    Write-Output 'OK - SQLEXPRESS is running. Signed Ubuntu connection verified.'
    return
}
while ($true) {
    try {
        Invoke-PkRestartJob
        if (-not $connected) {
            Set-Content -LiteralPath $log -Value ("{0:u} Windows SQL bridge connected" -f (Get-Date))
            $connected = $true
        }
    } catch {
        $connected = $false
        Set-Content -LiteralPath $log -Value ("{0:u} {1}" -f (Get-Date), $_.Exception.Message)
    }
    Start-Sleep -Seconds 10
}
