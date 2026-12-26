#!/bin/bash
# Quits a running copy, then opens the built app. Pass a folder of chat files to test with it instead of the real ones.
cd "$(dirname "$0")"
pkill -x PulseWiseLive 2>/dev/null; sleep 0.5
if [ $# -gt 0 ]; then open "build/PulseWise Live.app" --args --chats "$@"; else open "build/PulseWise Live.app"; fi
