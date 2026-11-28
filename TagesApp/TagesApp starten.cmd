@echo off
title TagesApp
cd /d "%~dp0"
echo Die TagesApp laeuft, solange dieses Fenster offen ist.
python server.py --heimnetz %*
pause
