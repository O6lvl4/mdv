#!/bin/sh
# Puts dist/ on the gh-pages branch as one commit on top of the last.
set -eu
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo 'commit first: the page names the commit it was made from'; exit 1; }
from=$(git rev-parse --short HEAD)
index=$(mktemp -u)
trap 'rm -f "$index"' EXIT
GIT_INDEX_FILE=$index git --work-tree=dist add -A -f .
tree=$(GIT_INDEX_FILE=$index git write-tree)
git fetch -q origin gh-pages 2>/dev/null && parent="-p FETCH_HEAD" || parent=
commit=$(git commit-tree "$tree" $parent -m "Publish $from")
git push origin "$commit:refs/heads/gh-pages"
