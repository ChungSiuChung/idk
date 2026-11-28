#!/bin/zsh
set -e
unset ELECTRON_RUN_AS_NODE
TASK_DIR="${0:A:h}"
open "$TASK_DIR/dist/美債股市研究室-darwin-arm64/美債股市研究室.app"
