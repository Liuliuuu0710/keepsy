@echo off
setlocal
title Keepsy - Publish white-screen fix
cd /d "%~dp0"
call npm run build
if errorlevel 1 goto failed
node tests/scroll-effect.test.mjs
if errorlevel 1 goto failed
node tests/release.test.mjs
if errorlevel 1 goto failed
call npx --no-install wrangler deploy --config dist/server/wrangler.json
if errorlevel 1 goto failed
echo.
echo Keepsy fix published. Refresh your website.
pause
exit /b 0
:failed
echo.
echo Publish stopped. Send the error shown above, without any keys or tokens.
pause
exit /b 1
