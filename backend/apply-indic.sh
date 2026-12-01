#!/usr/bin/env bash
# Copy the Indic lyric overlay onto a local ACE-Step 1.5 checkout.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
ACE_HOME="${1:-${ACESTEP_HOME:-$HOME/Development/ACE-Step-1.5}}"
if [[ ! -f "$ACE_HOME/acestep/acestep_v15_pipeline.py" ]]; then
  echo "ACE-Step was not found at $ACE_HOME. Set ACESTEP_HOME or pass the folder." >&2
  exit 1
fi
cp -R "$ROOT/overlay/." "$ACE_HOME/"
if [[ -x "$ACE_HOME/.venv/bin/python" ]]; then
  "$ACE_HOME/.venv/bin/python" -m pip install indic-transliteration || uv pip install --python "$ACE_HOME/.venv/bin/python" indic-transliteration
else
  echo "Python venv not found yet. After you create it, run: uv pip install --python .venv/bin/python indic-transliteration"
fi
echo "Indic lyrics overlay applied to $ACE_HOME"
