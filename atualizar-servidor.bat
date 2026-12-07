@echo off
rem Atualiza o Hibraw no servidor pelo git (GitHub) na hora, sem esperar a atualizacao automatica.
rem Fica em C:\Hibraw; rode como Administrador. Opcional: o nome do ramo (padrao: feature/multi-user).
rem O trabalho todo esta em scripts\windows\atualizar.ps1 (o mesmo que a tarefa "Hibraw - atualizar" roda a cada 5 minutos).
setlocal
set "RAMO=%~1"
if "%RAMO%"=="" set "RAMO=feature/multi-user"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows\atualizar.ps1" -Ramo "%RAMO%"
echo.
pause
