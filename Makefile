.PHONY: all content bundle test shots clean serve

# Full pipeline: study guide (.docx) -> curriculum -> game items -> bundle.
all: content bundle

content:
	python3 tools/parse_guide.py
	python3 tools/build_items.py

bundle:
	python3 tools/bundle.py

# Headless play-through of every mode; fails on any console error.
test:
	node tools/smoke.mjs

# Same, but writes screenshots to docs/shots/.
shots:
	rm -rf docs/shots
	node tools/smoke.mjs --shots

# Verify the single-file build works as well as the multi-file one.
test-bundle: bundle
	NG_TARGET=neurogame.html node tools/smoke.mjs

serve:
	npx --yes http-server . -p 8080 -c-1

clean:
	rm -f neurogame.html content/curriculum.json content/gamedata.js content/gamedata.json
	rm -rf docs/shots
