# 重新打开 Windows 防火墙（需要管理员权限）
# 双击“恢复防火墙.cmd”并在弹窗中点击“是”
$ErrorActionPreference = 'Stop'

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
$isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    try {
        Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    } catch {
        Write-Host '需要管理员权限。请在弹窗中点击“是”，或右键本文件选择“以管理员身份运行”。'
        Read-Host '按回车键退出'
    }
    exit
}

try {
    Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True
    Write-Host 'Windows 防火墙已重新开启。'
    Write-Host ''
    Get-NetFirewallProfile | ForEach-Object {
        $state = if ($_.Enabled) { '已开启' } else { '关闭' }
        Write-Host ("  {0}：{1}" -f $_.Name, $state)
    }
} catch {
    Write-Host ('重新开启防火墙失败：' + $_.Exception.Message)
    Write-Host '请打开“Windows 安全中心 → 防火墙和网络保护”，手动把防火墙打开。'
}

Read-Host '按回车键关闭'
