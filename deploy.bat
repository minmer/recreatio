@echo off
setlocal

rem Deploys REcreatio: the website and the Android app, both from ONE build.
rem
rem   deploy.bat                    website, then the app
rem   deploy.bat web                only the website
rem   deploy.bat app                only the app (builds the frontend itself, docs\ stays as it is)
rem   deploy.bat app --skip-web     only the app, from frontend\dist as the last run left it
rem   ... --no-share                does not offer the new app to the phones
rem
rem Website: builds the frontend and replaces docs\. It goes online when you commit and push docs\.
rem
rem App: builds the APK, the SMS edition APK and the AAB into frontend\android-out, then offers both
rem APKs to the phones that have the app (one notification, a tap installs it). They are files of the
rem release "app" on GitHub - PUBLIC, both editions. The upload uses the same GitHub sign-in as git
rem push, or GITHUB_TOKEN. The AAB goes to Google Play if play-service-account.json exists
rem (frontend\android\play\PLAY_CONSOLE.md). The SMS edition never goes to Google Play.
rem The app needs the signing key in %USERPROFILE%\.recreatio\android (npm run android:keystore).
rem
rem Not in here: the service (backend\Api) and its database migrations. If they changed, they go first.

cd /d "%~dp0"

set "WEB=1"
set "APP=1"
set "SKIPWEB="
set "NOSHARE="
:args
if "%~1"=="" goto argsdone
if /i "%~1"=="web" (
  set "APP="
) else if /i "%~1"=="app" (
  set "WEB="
) else if /i "%~1"=="--skip-web" (
  set "WEB="
  set "SKIPWEB=--skip-web"
) else if /i "%~1"=="--no-share" (
  set "NOSHARE=1"
) else (
  echo Unknown: %~1
  echo Use: deploy.bat [web ^| app] [--skip-web] [--no-share]
  exit /b 1
)
shift
goto args
:argsdone
if not defined WEB if not defined APP (
  echo Nothing to do: "web" does not go together with "app" or --skip-web. For both, run deploy.bat alone.
  exit /b 1
)

set "KEYDIR=%USERPROFILE%\.recreatio\android"
set "SIGNING=%RECREATIO_SIGNING%"
if "%SIGNING%"=="" set "SIGNING=%KEYDIR%\signing.properties"
set "PLAYKEY=%RECREATIO_PLAY_KEY%"
if "%PLAYKEY%"=="" set "PLAYKEY=%KEYDIR%\play-service-account.json"

rem What is missing is said before anything is built or replaced.
if defined APP if not exist "%SIGNING%" (
  echo No signing key at %SIGNING%
  echo Create it once with: cd frontend ^&^& npm run android:keystore
  echo Only the website: deploy.bat web
  exit /b 1
)
if defined SKIPWEB if not exist frontend\dist\index.html (
  echo No frontend build in frontend\dist - leave out --skip-web.
  exit /b 1
)

pushd frontend
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
popd

if not defined WEB goto app

echo Building the website...
pushd frontend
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
if errorlevel 1 (
  echo Copying the site to docs failed.
  exit /b 1
)

rem Windows takes Visuals-x.css and visuals-x.css for one file, git keeps the old spelling, the web server gives 404.
node frontend\scripts\docs-case.mjs
if errorlevel 1 (
  echo Checking the file names in docs failed - the published site may miss files.
  exit /b 1
)
rem The app carries exactly the files that go online.
set "SKIPWEB=--skip-web"

if not defined APP goto done

:app
echo Building the Android app - APK, SMS edition APK and AAB...
pushd frontend
call npm run android:release -- %SKIPWEB%
if errorlevel 1 (
  echo Android build failed.
  popd
  exit /b 1
)

if defined NOSHARE (
  echo Not offered to the phones, as asked. Later: cd frontend ^&^& npm run android:share
) else (
  echo Offering the new version to the phones...
  call npm run android:share
  if errorlevel 1 (
    echo The new version was not offered. Try again: cd frontend ^&^& npm run android:share
    popd
    exit /b 1
  )
)

if exist "%PLAYKEY%" (
  echo Uploading to Google Play - internal testing, as draft...
  call npm run android:publish
  if errorlevel 1 (
    echo Google Play upload failed. The app files are in frontend\android-out.
    popd
    exit /b 1
  )
) else (
  echo Google Play upload skipped: no service account at %PLAYKEY%
  echo The files for a manual upload are in frontend\android-out.
)
popd

:done
echo.
echo Done.
if defined WEB echo Commit and push the docs folder to publish the website.
endlocal
