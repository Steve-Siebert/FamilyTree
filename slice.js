/**
 * slice.js - Script Node.js untuk memotong shio.png menjadi 60 file gambar terpisah
 * Cara menjalankan: node slice.js
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🌳 Memulai proses pemotongan 60 sprite shio dari shio.png...');

const outputDir = path.join(__dirname, 'images', 'shio');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const tempPsFile = path.join(__dirname, '_temp_slice.ps1');
const srcFile = path.join(__dirname, 'shio.png');

const psCode = `
Add-Type -AssemblyName System.Drawing

$srcFile = '${srcFile}'
$outDir = '${outputDir}'

$bmp = [System.Drawing.Bitmap]::FromFile($srcFile)
$w = $bmp.Width
$h = $bmp.Height

$rowIntervals = @(
    @{ R=0; Top=11; Bottom=90 },
    @{ R=1; Top=95; Bottom=176 },
    @{ R=2; Top=182; Bottom=257 },
    @{ R=3; Top=267; Bottom=342 },
    @{ R=4; Top=350; Bottom=429 },
    @{ R=5; Top=432; Bottom=510 },
    @{ R=6; Top=519; Bottom=595 },
    @{ R=7; Top=603; Bottom=680 },
    @{ R=8; Top=684; Bottom=762 },
    @{ R=9; Top=770; Bottom=848 },
    @{ R=10; Top=851; Bottom=930 },
    @{ R=11; Top=937; Bottom=1011 }
)

$colSplits = @(
    @{ C=0; MinX=0; MaxX=115 },
    @{ C=1; MinX=115; MaxX=230 },
    @{ C=2; MinX=230; MaxX=345 },
    @{ C=3; MinX=345; MaxX=460 },
    @{ C=4; MinX=460; MaxX=575 }
)

$TARGET_SIZE = 100

foreach ($ri in $rowIntervals) {
    $r = $ri.R
    $top = $ri.Top
    $bottom = $ri.Bottom
    
    foreach ($cs in $colSplits) {
        $c = $cs.C
        $bMinX = 9999; $bMaxX = -1; $bMinY = 9999; $bMaxY = -1
        
        for ($y = $top; $y -le $bottom; $y++) {
            for ($x = $cs.MinX; $x -le $cs.MaxX; $x++) {
                if ($bmp.GetPixel($x, $y).A -gt 25) {
                    if ($x -lt $bMinX) { $bMinX = $x }
                    if ($x -gt $bMaxX) { $bMaxX = $x }
                    if ($y -lt $bMinY) { $bMinY = $y }
                    if ($y -gt $bMaxY) { $bMaxY = $y }
                }
            }
        }
        
        $bw = $bMaxX - $bMinX + 1
        $bh = $bMaxY - $bMinY + 1
        
        $target = New-Object System.Drawing.Bitmap($TARGET_SIZE, $TARGET_SIZE)
        $g = [System.Drawing.Graphics]::FromImage($target)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        
        $destX = [int][math]::Round(($TARGET_SIZE - $bw) / 2.0)
        $destY = [int][math]::Round(($TARGET_SIZE - $bh) / 2.0)
        
        $rectDest = New-Object System.Drawing.Rectangle($destX, $destY, $bw, $bh)
        $rectSrc = New-Object System.Drawing.Rectangle($bMinX, $bMinY, $bw, $bh)
        
        $g.DrawImage($bmp, $rectDest, $rectSrc, [System.Drawing.GraphicsUnit]::Pixel)
        $g.Dispose()
        
        $filename = 'shio_' + $r + '_' + $c + '.png'
        $outPath = Join-Path $outDir $filename
        $target.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
        $target.Dispose()
    }
}
$bmp.Dispose()
Write-Output "OK"
`;

try {
  fs.writeFileSync(tempPsFile, psCode, 'utf8');
  execSync(`powershell -ExecutionPolicy Bypass -File "${tempPsFile}"`, { stdio: 'inherit' });
  fs.unlinkSync(tempPsFile);
  const files = fs.readdirSync(outputDir).filter(f => f.endsWith('.png'));
  console.log(`✅ Berhasil memotong ${files.length} file gambar ke folder: images/shio/`);
} catch (err) {
  if (fs.existsSync(tempPsFile)) fs.unlinkSync(tempPsFile);
  console.error('❌ Gagal memotong gambar:', err.message);
}
