#!/bin/zsh
# The keeper's page, by a double click (index/docs/KEEP.md §3). It stays open as long as this window does.
cd "$(dirname "$0")/.." || exit 1
URL="http://127.0.0.1:4691/"
# The browser is opened once the page answers, not before: a first start can take some seconds.
(for i in {1..100}; do curl -s -o /dev/null "$URL" && { open "$URL"; break; }; sleep 0.3; done) &
npm run --silent index:keep
