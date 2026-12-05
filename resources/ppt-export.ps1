param(
  [Parameter(Mandatory = $true)][string]$PptPath,
  [Parameter(Mandatory = $true)][string]$OutDir,
  [int]$Width = 2560,
  [int]$Height = 1440
)

$ErrorActionPreference = 'Stop'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
} catch {
}

if (-not (Test-Path -LiteralPath $PptPath)) {
  Write-Output 'ERROR 找不到 PPT 文件'
  exit 3
}

if (-not (Test-Path -LiteralPath $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}
Get-ChildItem -LiteralPath $OutDir -Filter 'slide-*.png' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue

$app = $null

try {
  $app = New-Object -ComObject PowerPoint.Application
} catch {
  try {
    $app = New-Object -ComObject KWPP.Application
  } catch {
    Write-Output 'ERROR 未检测到 PowerPoint 或 WPS 演示，无法导出 PPT'
    exit 2
  }
}

$pres = $null
try {
  $pres = $app.Presentations.Open($PptPath, $true, $false, $false)
} catch {
  Write-Output ('ERROR 打开 PPT 失败：' + $_.Exception.Message)
  try { $app.Quit() } catch { }
  exit 4
}

try {
  $count = [int]$pres.Slides.Count
  Write-Output ('COUNT ' + $count)
  for ($i = 1; $i -le $count; $i++) {
    $file = Join-Path $OutDir ('slide-{0:D3}.png' -f $i)
    try {
      $pres.Slides.Item($i).Export($file, 'PNG', $Width, $Height)
    } catch {
      Write-Output ('ERROR 导出第 ' + $i + ' 页失败：' + $_.Exception.Message)
      exit 5
    }
    Write-Output ('PROGRESS ' + $i + ' ' + $count)
  }
} finally {
  try { $pres.Close() } catch { }
  try {
    if ($app.Presentations.Count -eq 0) { $app.Quit() }
  } catch { }
}

Write-Output 'DONE'
exit 0
