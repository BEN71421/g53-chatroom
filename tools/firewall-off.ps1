# 临时关闭 Windows 防火墙（需要管理员权限）
# 双击“关闭防火墙.cmd”并在弹窗中点击“是”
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
    Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled False
    Write-Host 'Windows 防火墙已关闭（域、专用、公用网络全部关闭）。'
    Write-Host ''
    Write-Host '⚠️ 注意：重启电脑不会自动恢复防火墙！'
    Write-Host '   测试完成后，请双击同文件夹里的“恢复防火墙.cmd”重新打开防火墙。'
    Write-Host ''
    Write-Host '现在让同学用手机重新打开局域网地址试试。'
    Write-Host '如果还是打不开，说明问题不在防火墙（可能是学校 Wi-Fi 禁止设备互访），'
    Write-Host '请马上双击“恢复防火墙.cmd”把防火墙打开。'
} catch {
    Write-Host ('关闭防火墙失败：' + $_.Exception.Message)
    Write-Host '如果电脑装了 360、火绒等安全软件，还需要在它们里面放行 Node.js 或检查其防火墙设置。'
}

Read-Host '按回车键关闭'
