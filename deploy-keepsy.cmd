@echo off
setlocal
title Keepsy - Cloudflare deployment
cd /d "%~dp0"
echo [1/4] Building Keepsy...
call npm run build
if errorlevel 1 goto failed
echo [2/4] Checking release...
node tests/release.test.mjs
if errorlevel 1 goto failed
echo [3/4] Sign in to Cloudflare in the browser that opens.
call npm run cloudflare:login
if errorlevel 1 goto failed
echo [4/4] Deploying Keepsy to your Cloudflare account...
call npx --no-install wrangler deploy --config dist/server/wrangler.json
if errorlevel 1 goto failed
echo.
echo Deployment command completed. Copy the workers.dev URL above to the chat.
echo Email confirmation redirect settings still need to be checked in Supabase.
pause
exit /b 0
:failed
echo.
echo Deployment stopped. Send the error message above to the chat.
echo Do not send passwords, API keys or access tokens.
pause
exit /b 1
