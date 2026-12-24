@echo off
rem AYS'yi baslatir.
rem Java, yolunda Turkce harf bulunan bir klasorden acilamayabiliyor ("could not find java.dll").
rem Bu yuzden proje klasoru, uygulama calistigi surece bos bir surucu harfine baglanir.
setlocal
set "KLASOR=%~dp0."
set "HARFLER=Z Y X W V U T S R Q P"

rem Pencere kapatilarak durdurulmussa baglanti acik kalmistir; yenisini eklemek yerine o kullanilir.
set "SURUCU="
set "IZ=ays-%RANDOM%%RANDOM%.tmp"
type nul > "%KLASOR%\%IZ%"
for %%D in (%HARFLER%) do if exist "%%D:\%IZ%" set "SURUCU=%%D:"
del "%KLASOR%\%IZ%"

set "YENI_BAGLANTI="
if not defined SURUCU for %%D in (%HARFLER%) do if not defined SURUCU subst %%D: "%KLASOR%" >nul 2>&1 && set "SURUCU=%%D:" && set "YENI_BAGLANTI=1"
if not defined SURUCU (
    echo Bos bir surucu harfi bulunamadi, AYS baslatilamadi.
    pause
    exit /b 1
)

rem .tools klasoru yoksa sistemde kurulu Java ve Maven kullanilir.
set "MAVEN=mvn"
for /d %%J in ("%SURUCU%\.tools\jdk*") do set "JAVA_HOME=%%J"
for /d %%M in ("%SURUCU%\.tools\apache-maven*") do set "MAVEN=%%M\bin\mvn.cmd"

rem Arguman verilirse Maven'e aktarilir, ornegin: baslat.cmd test
set "HEDEF=%*"
if not defined HEDEF (
    set "HEDEF=spring-boot:run"
    echo AYS hazirlaniyor. Acilinca adresi: http://localhost:8081  ^(durdurmak icin Ctrl+C^)
)
pushd "%SURUCU%\"
call "%MAVEN%" %HEDEF%
set "SONUC=%ERRORLEVEL%"
popd

if defined YENI_BAGLANTI subst %SURUCU% /D
if not "%SONUC%"=="0" pause
exit /b %SONUC%
