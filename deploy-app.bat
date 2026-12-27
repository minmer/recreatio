@echo off
setlocal

rem Builds the Android app (APK and AAB), offers the new APKs to the phones that already have the
rem app (they show one notification, a tap installs it) and uploads the AAB to Google Play if
rem configured. The same run builds the SMS edition (android-out\recreatio-sms-<version>.apk): SMS,
rem MMS and the phone address book - it never goes to Google Play.
rem The APKs are offered as files of the release "app" on GitHub - PUBLIC, both editions. The upload
rem uses the same GitHub sign-in as git push, or GITHUB_TOKEN.
rem The website is deployed separately with deploy-web.bat.
rem
rem   deploy-app.bat               builds the frontend itself, then the app (+ upload)
rem   deploy-app.bat --skip-web    uses frontend\dist as the last deploy-web.bat left it,
rem                                so the app carries exactly the files that went online
rem   deploy-app.bat --no-share    does not offer the new version to the phones
rem
rem The app needs the signing key in %USERPROFILE%\.recreatio\android (npm run android:keystore).
rem The Play upload needs play-service-account.json next to it (frontend\android\play\PLAY_CONSOLE.md).

set "SKIPWEB="
set "NOSHARE="
:args
if "%~1"=="" goto argsdone
if /i "%~1"=="--skip-web" set "SKIPWEB=--skip-web"
if /i "%~1"=="--no-share" set "NOSHARE=1"
shift
goto args
:argsdone

set "KEYDIR=%USERPROFILE%\.recreatio\android"
set "SIGNING=%RECREATIO_SIGNING%"
if "%SIGNING%"=="" set "SIGNING=%KEYDIR%\signing.properties"
set "PLAYKEY=%RECREATIO_PLAY_KEY%"
if "%PLAYKEY%"=="" set "PLAYKEY=%KEYDIR%\play-service-account.json"

if not exist "%SIGNING%" (
  echo No signing key at %SIGNING%
  echo Create it once with: cd frontend ^&^& npm run android:keystore
  exit /b 1
)

if defined SKIPWEB if not exist frontend\dist\index.html (
  echo No frontend build in frontend\dist - run deploy-web.bat first, or leave out --skip-web.
  exit /b 1
)

pushd frontend
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)

echo Building the Android app - APK, SMS edition APK and AAB...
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

echo.
echo Done.
endlocal
