#!/bin/bash
# resumable: runs each "arch core λ" whose log doesn't exist yet in $OUT, three at a time
OUT=$1; shift; cd /home/claude/build; mkdir -p $OUT
run(){ [ -s $OUT/$1-$3.json ] && exit 0; ALL=1 MATCHUP=1 LAMBDA=$3 LOG=$OUT/$1-$3.json.tmp node test/fill_run.js test/$2 $1 $OUT/$1-$3.md 5 2>$OUT/$1-$3.err && mv $OUT/$1-$3.json.tmp $OUT/$1-$3.json && echo "$1 $3 done $(date +%T)" >> $OUT/progress.log; }
export -f run; export OUT
for x in "$@"; do a=${x%%:*}; c=${x#*:}; for l in 0.15 0.6 2; do echo "$a $c $l"; done; done | xargs -P 3 -L 1 bash -c 'run $0 $1 $2'
echo ALL DONE >> $OUT/progress.log
