# Mirror Project Gutenberg cover images so the app doesn't hotlink gutenberg.org.
# Pulls only pg<id>.cover.medium.jpg from PG's rsync mirror (their preferred
# bulk route), flattens to covers-flat/<id>.jpg (hardlinks, no extra disk),
# and lists indexed books that have a cover URL but no mirrored file.
#
#   bash fetch-covers.sh           # fetch + flatten (re-runs only fetch changes)
#   bash fetch-covers.sh upload    # then sync covers-flat/ to the labs data bucket
set -euo pipefail
cd "$(dirname "$0")"

rsync -rt --contimeout=30 --timeout=300 --partial --info=stats2,progress2 \
  --include='/*/' --include='/*/pg*.cover.medium.jpg' --exclude='*' --prune-empty-dirs \
  aleph.gutenberg.org::gutenberg-epub/ covers/

mkdir -p covers-flat
for f in covers/*/pg*.cover.medium.jpg; do
  id=${f#covers/}; id=${id%%/*}
  ln -f "$f" "covers-flat/$id.jpg"
done
echo "$(ls covers-flat | wc -l) covers in covers-flat/"

grep -ho '"gutenberg_id": [0-9]*\|"image/jpeg": "[^"]*"' bulk/*.ndjson \
  | grep -B1 '"image/jpeg"' | grep -o '"gutenberg_id": [0-9]*' | grep -o '[0-9]*' \
  | while read id; do [ -f "covers-flat/$id.jpg" ] || echo "$id"; done > covers-missing.txt
echo "$(wc -l < covers-missing.txt) indexed books with no mirrored cover (covers-missing.txt)"

if [ "${1:-}" = "upload" ]; then
  aws s3 sync --profile bonsai-labs --content-type image/jpeg \
    covers-flat/ s3://bonsai-labs-data-878334484542/examples/covers/
fi
echo "Done!"
