# convertFlow helper installer for Windows.
#   irm https://convertflow.live/helper/install.ps1 | iex
# Puts the helper in %USERPROFILE%\.convertflow, installs yt-dlp and ffmpeg there (each checked against its published
# checksum), starts the helper when you log in, and opens the Downloader. Remove it with:
#   py %USERPROFILE%\.convertflow\convertflow-helper.py --uninstall
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:USERPROFILE '.convertflow'
$py = $null
foreach ($name in 'py', 'python3', 'python') {
  $c = Get-Command $name -ErrorAction SilentlyContinue
  # skip the Microsoft Store placeholder that only opens the Store
  if ($c -and $c.Source -notlike '*WindowsApps*') { $py = $c.Source; break }
}
if (-not $py) {
  Write-Host 'Python 3 is needed. Installing it with winget...'
  winget install -e --id Python.Python.3.12 --scope user --accept-source-agreements --accept-package-agreements
  Write-Host 'Python is installed. Close this window, open a new PowerShell and run the same line again.'
  return
}
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Write-Host 'Downloading the convertFlow helper...'
Invoke-WebRequest -UseBasicParsing -Uri 'https://convertflow.live/helper/convertflow-helper.py' -OutFile (Join-Path $dir 'convertflow-helper.py')
& $py (Join-Path $dir 'convertflow-helper.py') --install
