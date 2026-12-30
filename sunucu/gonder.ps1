# AYS'yi derleyip sunucuya gönderir. Sunucuda veritabanı varsa ona dokunmaz.
$ErrorActionPreference = 'Stop'
$proje = Split-Path $PSScriptRoot
$ayarDosyasi = Join-Path $env:USERPROFILE '.ays-sunucu.json'
$ssh = "$env:SystemRoot\System32\OpenSSH\ssh.exe"
$scp = "$env:SystemRoot\System32\OpenSSH\scp.exe"

function Stop-Kurulum($mesaj) {
    Write-Host $mesaj -ForegroundColor Red
    exit 1
}

if (Test-Path $ayarDosyasi) {
    $ayar = Get-Content $ayarDosyasi -Raw | ConvertFrom-Json
    Write-Host "Sunucu: $($ayar.adres)  (değiştirmek için $ayarDosyasi dosyasını silin)"
} else {
    $ayar = [pscustomobject]@{
        adres = (Read-Host 'Sunucunun adresi (örn. ays-ornek.westeurope.cloudapp.azure.com)').Trim().ToLowerInvariant()
        kullanici = 'azureuser'
        anahtar = (Read-Host 'Azure''dan indirdiğin .pem dosyası (pencereye sürükleyebilirsin)').Trim().Trim('"')
    }
    if ($ayar.adres -notmatch '^[a-z0-9-]+(\.[a-z0-9-]+)+$') { Stop-Kurulum 'Adres hatalı. Başına https:// yazmayın.' }
    if (-not (Test-Path -LiteralPath $ayar.anahtar -PathType Leaf)) { Stop-Kurulum 'Anahtar dosyası bulunamadı.' }
    # ssh, başka Windows kullanıcılarının okuyabildiği anahtarı kabul etmez
    $anahtar = Join-Path $env:USERPROFILE '.ssh\ays-sunucu.pem'
    New-Item -ItemType Directory -Force (Split-Path $anahtar) | Out-Null
    Copy-Item -LiteralPath $ayar.anahtar $anahtar -Force
    & icacls $anahtar /inheritance:r /grant:r "${env:USERNAME}:(R,W,D)" | Out-Null
    $ayar.anahtar = $anahtar
}
$hedef = "$($ayar.kullanici)@$($ayar.adres)"
$secenek = @('-i', $ayar.anahtar, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=15')

Write-Host 'Sunucuya bağlanılıyor...'
$durum = & $ssh @secenek $hedef 'sudo test -e /var/lib/ays/aysdb.mv.db && echo var || echo yok'
if ($LASTEXITCODE -ne 0) { Stop-Kurulum 'Sunucuya bağlanılamadı. Adresi, 22 numaralı portu ve anahtar dosyasını kontrol edin.' }
$ayar | ConvertTo-Json | Out-File $ayarDosyasi -Encoding utf8
$ilkKurulum = "$durum".Trim() -ne 'var'

$veri = Join-Path $proje 'data\deneme2\aysdb.mv.db'
if ($ilkKurulum) {
    Write-Host 'İlk kurulum: deneme verileri de gönderilecek.'
    if (-not (Test-Path -LiteralPath $veri)) { Stop-Kurulum 'Deneme verileri bulunamadı (data\deneme2).' }
    if (Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue) { Stop-Kurulum 'AYS açık. deneme.cmd penceresini kapatıp yeniden deneyin.' }
    if ((Read-Host 'Deneme verisindeki bütün hesapların şifresini değiştirdin mi? (evet/hayır)') -ne 'evet') { Stop-Kurulum 'Önce şifreleri değiştirin; bu adres herkese açık olacak.' }
}

Write-Host 'Uygulama hazırlanıyor...'
& "$proje\baslat.cmd" -q -DskipTests package
if ($LASTEXITCODE -ne 0) { Stop-Kurulum 'Uygulama derlenemedi.' }

$paket = Join-Path $env:TEMP 'ays-kurulum'
if (Test-Path $paket) { Remove-Item $paket -Recurse -Force }
New-Item -ItemType Directory $paket | Out-Null
try {
    $jar = Get-ChildItem "$proje\target\ays-*.jar" | Sort-Object LastWriteTime | Select-Object -Last 1
    Copy-Item -LiteralPath $jar.FullName "$paket\ays.jar"
    foreach ($ad in 'kur.sh', 'yedek.sh', 'ays.service', 'ays-yedek.service', 'ays-yedek.timer') {
        $metin = [IO.File]::ReadAllText((Join-Path $PSScriptRoot $ad)).Replace("`r`n", "`n")
        [IO.File]::WriteAllText("$paket\$ad", $metin)
    }
    if ($ilkKurulum) { Copy-Item -LiteralPath $veri "$paket\aysdb.mv.db" }

    Write-Host 'Gönderiliyor (yaklaşık 60 MB)...'
    & $ssh @secenek $hedef 'rm -rf ays-kurulum'
    & $scp @secenek -q -r $paket "${hedef}:ays-kurulum"
    if ($LASTEXITCODE -ne 0) { Stop-Kurulum 'Dosyalar gönderilemedi.' }
    & $ssh @secenek $hedef "sudo bash ays-kurulum/kur.sh $($ayar.adres); sonuc=`$?; rm -rf ays-kurulum; exit `$sonuc"
    if ($LASTEXITCODE -ne 0) { Stop-Kurulum 'Kurulum tamamlanamadı. Yukarıdaki son satırlara bakın.' }
} finally {
    Remove-Item $paket -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host "Bitti: https://$($ayar.adres)" -ForegroundColor Green
