#!/bin/sh
set -eu

DATA_DIR="${DATA_DIR:-/app/data}"
DB_PATH="${DB_PATH:-${DATA_DIR}/govcapture.db}"

mkdir -p "${DATA_DIR}" "$(dirname "${DB_PATH}")"

if [ ! -w "${DATA_DIR}" ]; then
  echo "Error: DATA_DIR (${DATA_DIR}) is not writable by user $(id -u):$(id -g)." >&2
  exit 1
fi

exec "$@"
