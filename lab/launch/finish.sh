#!/bin/sh
set -eu
cd "$(dirname "$0")"
f=../Jarvis-Silicon-Launch.mp4
ffmpeg -v error -y -i "$1/silent.mp4" -i master.wav -i Launch.srt -map 0:v -map 1:a -map 2:s -c:v copy -c:a aac -b:a 224k -c:s mov_text -metadata:s:s:0 language=eng -metadata:s:a:0 language=eng -metadata title='Jarvis Silicon | Start with a sentence' -movflags +faststart "$f"
ffprobe -v error -show_entries stream=codec_name,width,height,duration,nb_frames,avg_frame_rate:format=size "$f"
