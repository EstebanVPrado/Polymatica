#!/bin/sh
# Launch the dev bundle whose Dock name is Polymatica AI, not Electron.
set -e
DIR=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
BIN=$(node "$DIR/ensure-dock-name.cjs")
exec "$BIN" "$@"
