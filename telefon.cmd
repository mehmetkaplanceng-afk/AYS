@echo off
rem Calisan AYS'yi gecici ve ucretsiz bir https adresiyle telefona acar (Cloudflare Quick Tunnel).
setlocal
set "TUNEL=cloudflared"
where cloudflared >nul 2>&1 || set "TUNEL=%ProgramFiles(x86)%\cloudflared\cloudflared.exe"
if not "%TUNEL%"=="cloudflared" if not exist "%TUNEL%" (
    echo Once ucretsiz cloudflared programini kurun, sonra bu pencereyi kapatip yeniden acin:
    echo     winget install Cloudflare.cloudflared
    pause
    exit /b 1
)
curl -s -o nul http://localhost:8081/ || (
    echo AYS calismiyor. Once baslat.cmd dosyasini acin, hazir olunca bunu yeniden calistirin.
    pause
    exit /b 1
)
echo.
echo  Birazdan asagida trycloudflare.com ile biten bir adres cikar. Telefonda o adresi acin.
echo  Adresin acilmasi 15 dakikayi bulabilir. Acilmazsa bu pencereyi kapatmadan bekleyin;
echo  yeniden baslatirsaniz adres degisir ve bekleme bastan baslar.
echo.
echo  - Adresi bilen herkes giris ekranini gorebilir. Yonetici sifresi guclu olsun.
echo  - Adres her seferinde degisir; uygulama telefona yeni adresten yeniden kurulur.
echo  - Kapatmak icin bu pencerede Ctrl+C yapin.
echo.
"%TUNEL%" tunnel --url http://localhost:8081
pause
