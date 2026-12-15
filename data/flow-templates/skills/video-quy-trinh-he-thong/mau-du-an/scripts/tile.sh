#!/bin/sh
a="$1"
ffmpeg -nostats -loglevel error -y -ss 1.5 -t 8 -i "http://localhost:3151/api/kol/media/asset/$a" -an -vf "scale=144:256:force_original_aspect_ratio=increase,crop=144:256,fps=30,setsar=1" -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p "work/tile/$a.mp4" || echo "FAIL $a"
