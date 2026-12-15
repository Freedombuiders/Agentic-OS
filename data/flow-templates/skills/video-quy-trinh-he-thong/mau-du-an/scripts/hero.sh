#!/bin/sh
a=$1; i=$2
ffmpeg -nostats -loglevel error -y -ss 2 -t 7 -i "http://localhost:3151/api/kol/media/asset/$a" -an -vf "scale=540:960:force_original_aspect_ratio=decrease,pad=540:960:(ow-iw)/2:(oh-ih)/2:color=0x141210,fps=30,setsar=1" -c:v libx264 -preset veryfast -crf 21 -g 15 -pix_fmt yuv420p "comp/assets/rv/r$i.mp4"
