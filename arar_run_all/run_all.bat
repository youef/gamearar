@echo off
set "P=%USERPROFILE%\Arar_Digital_Twin"
set "B=C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
if not exist "%P%\arar_osm.blend" (echo arar_osm.blend not found in %P% & pause & exit /b 1)
copy /y "%~dp0arar_fix.py" "%P%\" >nul
copy /y "%~dp0arar_export.py" "%P%\" >nul
if exist "%P%\arar_final.blend" goto export
"%B%" -b "%P%\arar_osm.blend" --python-exit-code 1 -P "%P%\arar_fix.py" > "%P%\log_fix.txt" 2>&1
if errorlevel 1 goto fail
:export
"%B%" -b "%P%\arar_final.blend" --python-exit-code 1 -P "%P%\arar_export.py" > "%P%\log_export.txt" 2>&1
if errorlevel 1 goto fail
echo DONE
explorer "%P%\arar_export"
pause
exit /b 0
:fail
echo FAILED - send log_fix.txt or log_export.txt from %P%
explorer "%P%"
pause
