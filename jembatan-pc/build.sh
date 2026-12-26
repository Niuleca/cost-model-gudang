#!/bin/sh
# Butuh mono-mcs. Hasil: dist/JembatanPC-v2.exe (jalan di Windows 10/11 tanpa instalasi).
set -e
cd "$(dirname "$0")"
mkdir -p dist
mcs -sdk:4.5 -target:exe -out:dist/test.exe src/Link.cs test/LinkTest.cs
mono dist/test.exe
mcs -sdk:4.5 -target:winexe -optimize+ -out:dist/JembatanPC-v2.exe \
  -r:System.Windows.Forms.dll -r:System.Drawing.dll src/Link.cs src/Input.cs src/Browser.cs src/App.cs
rm dist/test.exe
