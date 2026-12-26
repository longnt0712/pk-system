#Requires -Version 4.0
#Requires -RunAsAdministrator
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$taskName = 'PK SQL Express Restart'
$homeDir = 'C:\ProgramData\PKMigrationBridge\Restart'
$scriptFile = Join-Path $homeDir 'Restart-SqlExpress.ps1'
if ($env:COMPUTERNAME -ne '118-27-192-59') { throw 'This package is for the Windows database VPS only.' }
if ((Get-ScheduledTask -TaskName 'PK Migration SQL Tunnel').State -ne 'Running') { throw 'The existing database tunnel is not running.' }
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
    if ($task.Actions.Arguments -notlike ('*"' + $scriptFile + '"')) { throw 'A different task is using this name.' }
    & $scriptFile -CheckOnly
    if ($task.State -ne 'Running') { Start-ScheduledTask -TaskName $taskName }
    Write-Output 'Task already installed. Connection check passed.'
    return
}
& (Join-Path $PSScriptRoot 'Restart-SqlExpress.ps1') -CheckOnly
if (-not (Test-Path -LiteralPath $homeDir)) { New-Item -ItemType Directory -Path $homeDir | Out-Null }
if ((Get-Item -LiteralPath $homeDir).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected link.' }
& icacls.exe $homeDir /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Cannot protect the SQL worker folder.' }
foreach ($file in @('Restart-SqlExpress.ps1','sql.key')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination (Join-Path $homeDir $file) -Force
}
& $scriptFile -CheckOnly
$action = New-ScheduledTaskAction -Execute "$env:windir\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument ('-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "' + $scriptFile + '"')
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) -Settings $settings -User 'SYSTEM' -Description 'Handle confirmed SQLEXPRESS restarts from the local PK tunnel.' | Out-Null
Start-ScheduledTask -TaskName $taskName
for ($n = 0; $n -lt 25; $n++) {
    Start-Sleep -Seconds 1
    $log = Join-Path $homeDir 'status.txt'
    if ((Test-Path -LiteralPath $log) -and (Get-Content -LiteralPath $log -Last 1) -like '*bridge connected') {
        Write-Output 'OK - Windows SQL bridge connected. Reload the SYSTEM menu.'
        return
    }
}
throw "Check the task and $log before using the button."
