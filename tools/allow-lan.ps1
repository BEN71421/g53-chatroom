# 允许局域网内的同学访问 G5-3 聊天室（TCP 3000 端口）
# 需要管理员权限：双击“允许手机访问.cmd”并在弹窗中点击“是”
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

$ruleName = 'G5-3 聊天室（TCP 3000）'

try {
    $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    if ($existing) {
        Remove-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    }
    New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Any -RemoteAddress LocalSubnet | Out-Null
    Write-Host '已添加防火墙规则：只允许同一局域网内的设备访问 TCP 3000 端口。'
    Write-Host ''
    Write-Host '电脑上的其它端口仍然受防火墙保护，不需要关闭整个防火墙。'
    Write-Host '完成！现在让同学连同一个 Wi-Fi，再打开 http://192.168.x.x:3000 试试。'
    Write-Host '（地址以聊天室服务器窗口里打印的“同一 Wi-Fi 的同学打开”为准。）'
} catch {
    Write-Host ('添加防火墙规则失败：' + $_.Exception.Message)
    Write-Host '如果电脑上装了 360、火绒等安全软件，也请在其中允许 Node.js 访问局域网。'
}

Read-Host '按回车键关闭'
