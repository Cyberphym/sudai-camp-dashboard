#!/bin/bash
# Double-click this file on a Mac to start the camp dashboard.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Download the LTS version from https://nodejs.org, install it, then open this file again."
  read -n 1 -s -r -p "Press any key to close."
  exit 1
fi
node server.js
