@echo off
rem AYS'yi sunucuya kurar; sonraki calistirmalarda yalnizca uygulamayi gunceller.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sunucu\gonder.ps1"
pause
