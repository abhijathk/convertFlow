#!/bin/sh
# convertFlow helper installer for macOS and Linux.
#   curl -fsSL https://convertflow.live/helper/install.sh | sh
# Puts the helper in ~/.convertflow, installs yt-dlp and ffmpeg there (each checked against its published checksum),
# starts the helper when you log in, and opens the Downloader. Remove it with:
#   python3 ~/.convertflow/convertflow-helper.py --uninstall
set -eu
DIR="$HOME/.convertflow"
if ! command -v python3 >/dev/null 2>&1; then
  if [ "$(uname)" = "Darwin" ]; then
    xcode-select --install >/dev/null 2>&1 || true
    echo "Python 3 is needed. Finish the Apple installer that just opened, then run this line again."
  else
    echo "Python 3 is needed. Install it (for example: sudo apt install python3), then run this line again."
  fi
  exit 1
fi
mkdir -p "$DIR"
echo "Downloading the convertFlow helper..."
curl -fsSL "https://convertflow.live/helper/convertflow-helper.py" -o "$DIR/convertflow-helper.py"
exec python3 "$DIR/convertflow-helper.py" --install
