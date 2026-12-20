@echo off
setlocal

rem Deploys the website: builds the frontend and replaces docs\ for GitHub Pages.
rem The Android app is built separately with deploy-app.bat.

echo Building frontend...
pushd frontend
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
rem The Thunderbird add-on goes with the site (public\thunderbird\recreatio-filelink.xpi, offered in Pliki przez link).
call npm run thunderbird:xpi
if errorlevel 1 (
  echo Thunderbird add-on build failed.
  popd
  exit /b 1
)
call npm run build
if errorlevel 1 (
  echo Build failed.
  popd
  exit /b 1
)
popd

echo Updating docs folder for GitHub Pages...
if exist docs (
  rmdir /s /q docs
)
xcopy /E /I /Y frontend\dist docs >nul

rem Windows takes Visuals-x.css and visuals-x.css for one file, git keeps the old spelling, the web server gives 404.
node frontend\scripts\docs-case.mjs
if errorlevel 1 (
  echo Checking the file names in docs failed - the published site may miss files.
  exit /b 1
)

echo.
echo Done. Commit and push the docs folder to publish the site.
endlocal
