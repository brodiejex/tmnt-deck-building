# Makes the game's card images from the original PNGs.
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File tools\shrink-images.ps1
# Reads tools\image-list.txt (lines of "card-id|original file name"), writes
#   img\cards\<id>.jpg   full size, for the card zoom
#   img\thumbs\<id>.jpg  300 px wide, for the board
param([string]$Source = "$env:USERPROFILE\OneDrive\Pictures\TMNT Deck-Building Game\Cards\All Cards")
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$full = Join-Path $root 'img\cards'; $thumb = Join-Path $root 'img\thumbs'
New-Item -ItemType Directory -Force $full, $thumb | Out-Null
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
function Save-Jpeg($img, $w, $path, $q) {
  $h = [int]($img.Height * $w / $img.Width)
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
  $g.Clear([System.Drawing.Color]::White)
  $g.DrawImage($img, 0, 0, $w, $h)
  $p = New-Object System.Drawing.Imaging.EncoderParameters 1
  $p.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]$q)
  $bmp.Save($path, $codec, $p)
  $g.Dispose(); $bmp.Dispose()
}
$n = 0
foreach ($line in Get-Content -Encoding UTF8 (Join-Path $PSScriptRoot 'image-list.txt')) {
  $id, $file = $line -split '\|', 2
  $img = [System.Drawing.Image]::FromFile((Join-Path $Source $file))
  Save-Jpeg $img ([Math]::Min(822, $img.Width)) (Join-Path $full "$id.jpg") 85
  Save-Jpeg $img 300 (Join-Path $thumb "$id.jpg") 80
  $img.Dispose(); $n++
}
"Made $n card images."
