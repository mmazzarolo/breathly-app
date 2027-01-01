#!/bin/bash
# Make the offline, mono 16 kHz signed 16-bit cue bank from the original recordings.
set -e
cd "$(dirname "$0")/.."
dest=modules/breathly-session/ios/Cues
mkdir -p "$dest"
for input in assets/audio/*.mp3; do
  name=$(basename "$input" .mp3)
  options=()
  # Fade only the quiet tails of direction bells to fit one-second breaths.
  if [[ "$name" == cuebell* ]]; then
    options=(-af afade=t=out:st=0.88:d=0.11 -t 0.99)
  fi
  ffmpeg -y -nostdin -loglevel error -i "$input" "${options[@]}" -ar 16000 -ac 1 -f s16le "$dest/$name.pcm"
done
