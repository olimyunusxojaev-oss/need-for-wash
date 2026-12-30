@echo off
chcp 65001 >nul
title Need for Wash
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Не найден Node.js. Установите версию 24 или новее с сайта nodejs.org и запустите файл снова.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Первый запуск: ставлю библиотеки, это займёт около минуты...
  call npm.cmd install --no-audit --no-fund
)
node tools\build.mjs
if errorlevel 1 (
  echo Сборка не прошла, текст ошибки выше.
  pause
  exit /b 1
)
echo Сайт откроется в браузере. Не закрывайте это окно, пока пользуетесь сайтом.
node --env-file-if-exists=.env server\index.js --open
if errorlevel 1 pause
