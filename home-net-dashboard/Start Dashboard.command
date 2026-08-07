#!/usr/bin/env bash
# Double-click this file in Finder to start the dashboard.
#
# macOS runs a ".command" file in Terminal when you double-click it — this is the
# Mac equivalent of a Windows .bat/.cmd file. It just runs start.sh next to it.
#
# First time only: if double-clicking says "cannot be opened", right-click the file
# → Open → Open, once. (macOS asks for permission the first time.)

cd "$(dirname "$0")"
bash ./start.sh

echo
echo "— Press Return to close this window —"
read -r _
