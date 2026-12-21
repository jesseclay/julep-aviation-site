#!/bin/bash
# Turns original photos into the web versions in static/img (macOS, needs `brew install webp`).
# Usage: scripts/make-images.sh <folder-with-originals>
# Expects the original file names listed below. Converts colour to sRGB and drops all metadata.
set -euo pipefail
src="$1"; out="$(cd "$(dirname "$0")/.." && pwd)/static/img"; tmp="$(mktemp -d)"
icc="/System/Library/ColorSync/Profiles/sRGB Profile.icc"
while read -r file name; do
  sips -s format png -m "$icc" "$src/$file" --out "$tmp/$name.png" >/dev/null
  for w in 480 800 1200 1600; do
    cwebp -quiet -q 74 -m 6 -sharp_yuv -metadata none -resize "$w" 0 "$tmp/$name.png" -o "$out/$name-$w.webp"
  done
done <<'LIST'
fgg_2513_4.jpg hangar-entrance
dscf0029_169.jpg hangar-open-at-dusk
fgg_2500_220.jpg hangar-interior
prf00039_435.jpg hangar-door-operators
prf09978-enhanced-nr-21_810.jpg jet-in-hangar
prf09963-enhanced-nr-2-copy_752.jpg xcub-in-hangar
prf09928-enhanced-nr-2_649.jpg light-sport-in-hangar
fgg_2563_266.jpg jet-facing-apron
fgg_2551_647.jpg lounge-hangar-view
fgg_2548_707.jpg lounge
fgg_2543_761.jpg kitchen-counter
fgg_2542_204.jpg kitchen
fgg_2539_928.jpg bathroom
fgg_2528_797.jpg laundry
fgg_2527_893.jpg hangar-at-sunset
LIST
# Social share image, 1200 x 630
sips -Z 1200 "$tmp/hangar-open-at-dusk.png" --out "$tmp/og.png" >/dev/null
sips -c 630 1200 "$tmp/og.png" --out "$tmp/og.png" >/dev/null
sips -s format jpeg -s formatOptions 78 "$tmp/og.png" --out "$out/julep-aviation-share.jpg" >/dev/null
rm -rf "$tmp"
