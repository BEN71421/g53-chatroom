# 一键结束占用聊天室端口（默认 3000）的进程
# 只结束正在监听该端口的进程，不会按名字误杀其他程序
param(
    [int]$Port = 3000,
    [switch]$NoPause,
    [switch]$NoElevate
)

$ErrorActionPreference = 'Stop'

function Wait-Close {
    if (-not $NoPause) {
        Read-Host '按回车键关闭'
    }
}

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
$isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

function Get-ListenerPids {
    $pids = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique
    return @($pids | Where-Object { $_ -and $_ -gt 0 })
}

$listenerPids = Get-ListenerPids
if ($listenerPids.Count -eq 0) {
    Write-Host "端口 $Port 上没有正在监听的进程（聊天室服务器可能没有在运行）。"
    Write-Host '如果之前临时关闭过防火墙，请记得双击同文件夹里的“恢复防火墙.cmd”重新开启。'
    Wait-Close
    exit 0
}

$results = @()
foreach ($procId in $listenerPids) {
    $proc = $null
    try { $proc = Get-Process -Id $procId -ErrorAction Stop } catch {}
    $displayName = if ($proc) { $proc.ProcessName } else { '未知进程' }
    try {
        Stop-Process -Id $procId -Force -ErrorAction Stop
        $results += [pscustomobject]@{ Pid = $procId; Name = $displayName; Ok = $true; Error = '' }
    } catch {
        $results += [pscustomobject]@{ Pid = $procId; Name = $displayName; Ok = $false; Error = $_.Exception.Message }
    }
}

Start-Sleep -Milliseconds 800
$left = Get-ListenerPids

foreach ($r in $results) {
    if ($r.Ok) {
        Write-Host "已结束监听 $Port 端口的进程：$($r.Name)（PID $($r.Pid)）"
    } else {
        Write-Host "未能结束进程：$($r.Name)（PID $($r.Pid)）：$($r.Error)"
    }
}

if ($left.Count -eq 0) {
    Write-Host "$Port 端口已释放，占用它的进程已结束。"
    Write-Host '启动服务器的黑色窗口现在可以关闭了（如果它还开着）。'
} else {
    $failed = @($results | Where-Object { -not $_.Ok })
    if ($failed.Count -gt 0 -and -not $isAdmin -and -not $NoElevate) {
        Write-Host '还有一些进程没结束，正在申请管理员权限后重试...'
        try {
            Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
        } catch {
            Write-Host '无法申请管理员权限。请在弹窗中点击“是”，或右键本文件选择“以管理员身份运行”。'
        }
        exit
    }
    $leftText = ($left -join ', ')
    Write-Host "端口 $Port 仍被占用（PID: $leftText）。"
    Write-Host '可以按 Ctrl + Shift + Esc 打开任务管理器，结束对应 PID 的进程，或者重启电脑。'
}

Write-Host ''
Write-Host '如果之前临时关闭过防火墙，请记得双击同文件夹里的“恢复防火墙.cmd”重新开启。'
Wait-Close
