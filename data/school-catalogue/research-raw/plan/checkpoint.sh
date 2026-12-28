set -e
cd /home/claude/campus-tracker
rm -rf data/school-catalogue/universities && git checkout -q origin/sd -- data/school-catalogue/universities
git clean -fdq data/school-catalogue/universities
mkdir -p data/school-catalogue/research-raw
cp /home/claude/research/out/*.json data/school-catalogue/research-raw/ 2>/dev/null || true
python3 /home/claude/research/merge.py /home/claude/research/out/mba_*.json /home/claude/research/out/new_*.json $(ls /home/claude/research/out/depth_*.json 2>/dev/null)
python3 /home/claude/research/merge.py --replace /home/claude/research/out/gap_*.json
node scripts/school-data/build.mjs --check 2>&1 | tail -4
git add -A data/school-catalogue
git -c user.name=Octavia -c user.email=octavia.wenisah@gmail.com commit -qm "School data: master's and MBA coverage (work in progress checkpoint)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" || true
git push -q -u origin HEAD:claude/grad-coverage-2026-12-28 2>&1 | grep -v "^remote:" | tail -2
