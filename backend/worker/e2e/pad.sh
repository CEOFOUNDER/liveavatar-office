#!/bin/bash
# pad.sh in.wav out.wav : 12 s silence, speech, 6 s silence at 24 kHz mono (fake mic capture format)
f=$1; o=$2
d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
ffmpeg -v error -y -f lavfi -i anullsrc=r=24000:cl=mono -i "$f" -f lavfi -i anullsrc=r=24000:cl=mono \
  -filter_complex "[0:a]atrim=0:12[s1];[1:a]aresample=24000,aformat=sample_fmts=s16:channel_layouts=mono[s2];[2:a]atrim=0:6[s3];[s1][s2][s3]concat=n=3:v=0:a=1[o]" -map "[o]" -ar 24000 -ac 1 -c:a pcm_s16le "$o"
echo "$o $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$o")"
