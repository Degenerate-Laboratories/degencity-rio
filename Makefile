# Thin wrappers over the package.json scripts.

# Dev and review servers listen on PORT; browser checks open BASE. Run a second server beside another with
# `make dev PORT=5191` and point checks at it with `make check-chaos BASE=http://127.0.0.1:5191`.
PORT ?= 5173
BASE ?= http://127.0.0.1:$(PORT)
.PHONY: help install check check-cheats check-worldgen review build build-review build-public preview preview-review dev start

help:
	@echo "make install | check | start | dev | review | build | build-review | build-public | preview | preview-review | check-money | check-jobs | check-compound-paths"

install:
	npm ci

# After a dependency is added or changed in package.json: install it and update the lockfile.
.PHONY: deps
deps:
	npm install

check:
	npm run check
	node scripts/check-rival-climb-logic.mjs
	node scripts/check-gang-switch.mjs
	node scripts/check-crew-nav.mjs
	node scripts/check-cast-lod.mjs
	node scripts/check-raid-bodies.mjs
	node scripts/check-swimmer-cast.mjs

.PHONY: perf-summary check-perf-log
perf-summary:
	node scripts/perf-summary.mjs $(ARGS)

check-perf-log:
	node scripts/check-perf-log.mjs $(if $(filter command line environment,$(origin BASE)),"$(BASE)")

.PHONY: check-rival-climb
check-rival-climb:
	node scripts/check-rival-climb.mjs "$(BASE)/"

check-cheats:
	node scripts/check-cheats.mjs

# A regular game skips nothing; the toolazytodrive code skips the trip only (dev server on BASE).
.PHONY: check-skips
check-skips:
	node scripts/check-skips.mjs $(BASE)/

check-worldgen:
	npm run check:worldgen

start: dev

dev:
	@pids=$$(lsof -ti tcp:$(PORT) -sTCP:LISTEN 2>/dev/null); \
	if [ -n "$$pids" ]; then \
		echo "Stopping existing server on port $(PORT) ($$pids)..."; \
		kill $$pids 2>/dev/null || true; \
		for _ in 1 2 3 4 5 6 7 8 9 10; do \
			lsof -ti tcp:$(PORT) -sTCP:LISTEN >/dev/null 2>&1 || break; \
			sleep 0.2; \
		done; \
		pids=$$(lsof -ti tcp:$(PORT) -sTCP:LISTEN 2>/dev/null); \
		[ -n "$$pids" ] && kill -9 $$pids 2>/dev/null || true; \
	fi
	npm run dev -- --port $(PORT) --strictPort

review:
	npm run review -- --port $(PORT) --strictPort

build:
	npm run build

build-review:
	npm run build:review

build-public:
	npm run build:public

preview:
	npm run preview $(if $(filter command line,$(origin PORT)),-- --port $(PORT) --strictPort)

preview-review:
	npm run preview:review

# Standalone gyms are served by the review dev server at /gyms/<name>/.
.PHONY: check-combat check-driving check-city-drive roads
check-combat:
	node scripts/check-combat-sim.mjs

check-driving:
	node scripts/check-driving-sim.mjs

# Bakes the workshop interior for Davi and Lia into src/gyms/combat/assets/models/<id>-interior.{json,bin} (review server on BASE).
# ARGS="--check" verifies the shipped files are byte-identical to a fresh bake of the current glb.
.PHONY: bake-combat-interior
bake-combat-interior:
	node scripts/bake-combat-interior.mjs --base $(BASE) $(ARGS)

# Court wound harness on real WebGPU (review server on BASE). ARGS="--wp <n> [--cast davi|lia]" picks a work package's
# section; --wp 0 records the baseline. Captures go to $$RIO_CAPTURES/wp<n> (default artifacts/combat-wounds).
.PHONY: check-combat-wounds
check-combat-wounds:
	node scripts/check-combat-wounds.mjs --base $(BASE) $(ARGS)

# The gym's car on the city's own streets: ground streaming and a drive down Avenida Atlântica.
check-city-drive:
	node scripts/check-city-drive.mjs

# Drives the gym's car round every race circuit and reports what the road does to it.
roads:
	node scripts/check-drive-city.mjs

# Compiles game-content/story/screenplay.md into src/story/acts/act-<n>.json. Run it after editing the screenplay.
.PHONY: story
story:
	node scripts/build-story.mjs

# Story voices (ElevenLabs): designs each speaker's voice once, speaks every screenplay line and bundles the clips into
# public/sound/story/. Only new or changed lines are spoken. See tools/voice/story.py.
.PHONY: story-voices
story-voices:
	python3 tools/voice/story.py

# The morro's street shouts (ElevenLabs stock voices and sound effects). Records only what is missing.
.PHONY: shout-voices
shout-voices:
	cd tools/voice && python3 shouts.py

# Recut from the archived originals. Pass ARGS=--plan to review without recording.
.PHONY: rival-table gang-table
gang-table:
	python3 tools/ending-review/gang-table.py $(ARGS)

rival-table:
	python3 tools/ending-review/polish-narration.py $(ARGS)

.PHONY: check-voices
check-voices:
	node tools/voice/check.mjs

# Story faces: packs the solved mouth curves of every on-screen line (tools/voice/faces.py) into
# public/sound/story/faces.u8 and faces.json. No network. See tools/voice/pack_faces.py.
.PHONY: story-faces
story-faces:
	python3 tools/voice/pack_faces.py

# Boot time of a served public build, stage by stage (see scripts/boot-time.mjs).
URL ?= http://127.0.0.1:4190/play/?start=1
.PHONY: boot-time
boot-time:
	node scripts/boot-time.mjs "$(URL)"

# The road grade's solved heights, read at boot instead of solved (about a second). Rerun after map data changes;
# the public build fails while the bake is stale.
.PHONY: bake-road-grade
bake-road-grade:
	node tools/world/bake-road-grade.mjs

# The game alone for OpenGame (opengame.json runs it). OpenGame refuses archives in a game: the OSM data download
# stays on degencity.ai (the credits link to it), and the gzip-baked cast and clip assets ship unpacked.
.PHONY: build-opengame
build-opengame:
	npm run build -- --mode opengame

# OpenGame (the jam host): its CLI, pinned. `make opengame ARGS="help --json"` runs any CLI command.
OPENGAME_CLI ?= 0.13.13
.PHONY: opengame-cli opengame
opengame-cli:
	npm i -g @opengamehq/cli@$(OPENGAME_CLI)
opengame:
	opengame $(ARGS)

# Publishes dist-public to degencity.ai. Run `make build-public` first and note the live version for rollback.
.PHONY: deploy deployments check-leaderboard
check-leaderboard:
	node scripts/check-leaderboard.mjs

deployments:
	wrangler deployments list --config wrangler.jsonc

deploy:
	wrangler deploy --config wrangler.jsonc

# Local blog preview with draft posts and their X threads, beside the current public build. Serves on 127.0.0.1:4180.
.PHONY: blog-preview
blog-preview:
	rm -rf dist-preview && cp -R dist-public dist-preview
	BLOG_DRAFTS=1 node scripts/build-milestones.mjs dist-preview
	cd dist-preview && python3 -m http.server 4180 --bind 127.0.0.1

# Story: compile the screenplay, then play it in the running game (dev server on BASE) and check the staging.
.PHONY: check-story
check-story:
	node scripts/build-story.mjs --check
	node scripts/check-story-places.mjs $(BASE)
	node scripts/check-story.mjs $(BASE)
	node scripts/check-story.mjs $(BASE) 0.01 0.08

# Ambient traffic in the running game (dev server on BASE): Lapa 180 s and Copacabana 120 s on foot. Fails on
# jams (under 20 moving cars), cars driving through each other (over 100 overlap samples a minute) or cost.
.PHONY: check-traffic
check-traffic:
	node scripts/check-traffic.mjs $(BASE)

# Traffic cars as solid bodies in the running game (dev server on BASE): drives the race car into stopped cars at
# 1.5, 5 and 14 m/s from behind and from the side. Fails when a bump wrecks or gives heat, a knock or wreck does not
# happen, a wreck loses its momentum or a traffic car falls through the ground.
.PHONY: check-collide
check-collide:
	node scripts/check-collide.mjs $(BASE)

# Traffic lane graph: compiles src/world/data/lanes.bin from regional.json, traffic-controls.json and the cached,
# checksummed Geofabrik PBF (no download). WORLD_PY is the build venv with pyosmium and shapely.
WORLD_PY ?= /Volumes/DQ-External/degen-labs/degencity/.venv/bin/python
OSM_CACHE ?= /Volumes/DQ-External/degen-labs/degencity/.cache
.PHONY: lanes check-lanes
lanes:
	$(WORLD_PY) tools/world/compile-lanes.py $(OSM_CACHE)/sudeste-261108.osm.pbf --node-index $(OSM_CACHE)/southeast-node-locations.idx

# Checks lanes.bin offline and in the running game (dev server on BASE): size, connectivity, signals, connectors on
# drivable ground, load time and the level-aware lookup. Add ARGS="--images <dir>" for debug maps of Copacabana and Lapa.
check-lanes:
	node scripts/check-lanes.mjs $(BASE) $(ARGS)

# Frame budget of the running game (dev server on BASE) at 1920 × 1080 on a 2× display: CPU time of the game's frame
# callback, GPU time of its passes, draws and triangles, on foot in Lapa and Copacabana, driving at Copacabana and from 150 m over it.
# Fails when a p95 goes over the 60 fps budget. `make check-frame WATER=advanced` measures the advanced water.
.PHONY: check-frame
check-frame:
	node scripts/check-frame.mjs $(BASE) "$(if $(WATER),water=$(WATER))" --big --gate

# Chaos gate 1 in the running game (dev server on BASE): walkers run from a shot and stay out of walls, knocked-down
# bodies stay on the ground, and at two stars Chaos mode puts a standing player down faster than the ordinary game.
.PHONY: check-chaos
check-chaos:
	node scripts/check-chaos.mjs $(BASE)

# The money loop in the running game (dev server on BASE): unarmed start, a punch answered, cash from a body and a
# mugging, the gun shop, the club, a delivery, the paint booth and the hospital bill. OUT=<dir> keeps screenshots.
# E11 Street Work: Nando's first jobs played through, from a clean profile (scripts/check-jobs.mjs).
.PHONY: check-jobs
check-jobs:
	node scripts/check-jobs.mjs $(BASE)

# Job guidance in the running game (dev server on BASE): heading-aware routes, missed turns, wrong way, off route.
.PHONY: check-nav
check-nav:
	node scripts/check-nav.mjs $(BASE)

.PHONY: check-money
check-money:
	node scripts/check-money.mjs $(BASE) $(if $(filter command line,$(origin OUT)),$(OUT))

# Calor 2.0 wanted stars in the running game (dev server on BASE): only witnessed crimes count, and the §7.2 table.
.PHONY: check-heat
check-heat:
	node scripts/check-heat.mjs $(BASE)

# E2 crowd spike (review only). bake-crowd-spike bakes one street skin's walk clip as a far model, a vertex animation
# texture and a bone texture into src/review/crowd-spike/. check-crowd-spike measures posed meshes, the vertex
# animation texture and instanced skinning at 500, 2,000 and 5,000 people on both renderers (review server on BASE).
# ARGS="--write" puts the table into docs/TECH.md; ARGS="--gate vat" fails if that option's 2,000 is over 3 ms GPU.
.PHONY: bake-crowd-spike check-crowd-spike
bake-crowd-spike:
	node tools/crowd/bake-crowd-spike.mjs $(ARGS)

check-crowd-spike:
	node scripts/check-crowd-spike.mjs $(BASE) $(ARGS)

# Building frontages offline: frontage plans match the lots, recessed bays stay inside them, canopies stay clear.
.PHONY: check-frontages
check-frontages:
	node scripts/check-frontages.mjs

# City look review cameras in the running game (dev server on BASE): four fixed poses plus dusk, saved as
# 1920 × 1080 screenshots in OUT (default artifacts/look). Shoot before and after into two folders and compare.
OUT ?= artifacts/look
.PHONY: look
look:
	node scripts/look.mjs $(BASE) $(OUT)

# Swimming and the graphics panel in the running game (dev server on BASE), advanced water: dive, surface, open the panel.
.PHONY: check-swim
check-swim:
	node scripts/check-swim.mjs $(BASE) $(OUT)

# Crowd clips: bake chosen Mixamo clips (VRM-normalized) into src/client/assets/crowd/clips.riomo.
MIXAMO ?= /Volumes/DQ-8TB/gamedev/Degen-charature/studio/assets/mixamo
# Street cast: stage a tested cast from the characters checkout into the roster, then rebake the distance meshes.
CHARACTERS ?= /Volumes/DQ-8TB/gamedev/DegenQuest-characters
JOG ?= /Volumes/DQ-8TB/gamedev/DegenQuest-v32/projects/game/src/world/assets/mp-jog.glb
CAST ?= v04
.PHONY: stage-cast stage-faces stage-intro-faces bake-crowd-lod
stage-cast:
	python3 tools/cast/stage-street-cast.py $(CHARACTERS) $(JOG) $(CAST)
# Face rigs for story close-ups: make stage-faces CAST=v03 FACES=leo,luana,dani writes only <id>.face.rioped.
stage-faces:
	$(if $(FACES),,$(error FACES=id,id is required))
	python3 tools/cast/stage-street-cast.py $(CHARACTERS) $(JOG) $(CAST) $(FACES)
# Run after any general cast restage to keep the rigged gold grill and bathroom wardrobe.
INTRO_RIGS ?= artifacts/private-authoring/intro-rigs
stage-intro-faces:
	python3 tools/cast/stage-street-cast.py $(CHARACTERS) $(JOG) intro $(INTRO_RIGS)
bake-crowd-lod:
	node tools/cast/bake-crowd-lod.mjs

.PHONY: bake-crowd-clips bake-fp-fists
bake-crowd-clips:
	node tools/crowd/bake-crowd-clips.mjs $(MIXAMO)
# First-person fists: Mixamo boxing clips as wrist, forearm and hand paths for the city's bare hands (src/client/assets/fp-fists.riomo).
bake-fp-fists:
	node tools/combat/bake-fp-fists.mjs $(MIXAMO)

.PHONY: check-campaign
check-campaign:
	node scripts/check-campaign-opening.mjs $(BASE)
	node scripts/check-campaign-phone.mjs $(BASE)
	node scripts/check-campaign-money.mjs $(BASE)
	node scripts/check-campaign-police.mjs $(BASE)
	node scripts/check-campaign-rival.mjs $(BASE) --whole-route

.PHONY: check-campaign-rival
check-campaign-rival:
	node scripts/check-campaign-rival.mjs $(BASE) --whole-route

.PHONY: check-raid
check-raid:
	node scripts/convoy-check.mjs "$(BASE)" $(ARGS)

# The run to the gate from the helicopter door. ARGS="<still prefix> [--from <metres>] [--human|--passive] [--stills]".
.PHONY: check-raid-run
check-raid-run:
	node scripts/check-raid-run.mjs "$(BASE)" $(ARGS)

.PHONY: check-compound-paths
check-compound-paths: OUT = test-results/bedroom
check-compound-paths:
	node scripts/check-compound-paths.mjs "$(BASE)" "$(OUT)" $(ARGS)

.PHONY: check-coruja-transit
check-coruja-transit:
	node scripts/check-coruja-transit.mjs $(BASE) $(if $(filter command line,$(origin OUT)),$(OUT))

.PHONY: bake-city-walks
bake-city-walks:
	node tools/world/prepare-city-walks.mjs

# Street grammar report (dead ends, buildings in streets, sidewalk gaps, uncontrolled junctions): test-results/grammar.
.PHONY: check-grammar
check-grammar:
	node scripts/check-grammar.mjs

# Favela power lines: poles, wire bundles and service drops on the survey housing and Santa Marta's lanes.
.PHONY: bake-power-lines
bake-power-lines:
	node tools/world/prepare-power-lines.mjs

.PHONY: check-geography
check-geography:
	node scripts/geography-check.mjs "$(BASE)" $(if $(filter command line,$(origin OUT)),"$(OUT)")

# Upper cableway ride, landmark cost and player-camera stills. Run against a dev server.
.PHONY: check-bondinho
check-bondinho: OUT = artifacts/bondinho/after
check-bondinho:
	node scripts/check-bondinho.mjs $(BASE) $(OUT) $(RENDERER)

.PHONY: check-rival-scenes
check-rival-scenes: OUT = artifacts/rival-check/after
check-rival-scenes:
	node scripts/check-campaign-rival.mjs "$(BASE)" "$(OUT)" $(ARGS)

# Capture every loadout in the city and check the hunting rifle through player input.
.PHONY: check-city-armory
check-city-armory:
	node scripts/check-city-armory.mjs $(BASE) $(if $(filter command line,$(origin OUT)),$(OUT)) $(ARGS)

.PHONY: check-campaign-money
check-campaign-money:
	node scripts/check-campaign-money.mjs "$(BASE)"

.PHONY: check-finale
check-finale: OUT = test-results/finale
check-finale:
	node scripts/check-finale.mjs "$(BASE)" "$(OUT)" $(ARGS)

.PHONY: check-crew-sheets
check-crew-sheets:
	python3 scripts/check-crew-sheets.py

.PHONY: crew-review
crew-review:
	python3 scripts/check-crew-sheets.py --write-review

.PHONY: check-ransom-ending
check-ransom-ending: PORT=4517
check-ransom-ending: OUT=test-results/ransom/after
check-ransom-ending:
	node scripts/check-ransom-ending.mjs $(BASE) "$(OUT)" "$(RENDERER)"

.PHONY: check-bastos
check-bastos: OUT = test-results/bastos
check-bastos:
	node scripts/check-bastos.mjs "$(BASE)" "$(OUT)"

.PHONY: check-betrayal
check-betrayal: OUT = test-results/betrayal
check-betrayal:
	node scripts/check-betrayal.mjs "$(BASE)" "$(OUT)" $(ARGS)

.PHONY: check-dopa-search
check-dopa-search: OUT = test-results/dopa-search
check-dopa-search:
	node scripts/dopa-scenes.mjs "$(BASE)" "$(OUT)/station"

.PHONY: check-rival-cast
check-rival-cast:
	node scripts/check-rival-cast.mjs "$(BASE)/" "$(or $(OUT),artifacts/rival-cast-check)" $(ARGS)

.PHONY: check-airframes check-airfields
check-airframes:
	node scripts/check-airframes.mjs
check-airfields:
	node scripts/check-airfields.mjs "$(BASE)" $(ARGS)

.PHONY: check-airframe
check-airframe: OUT = test-results/airframe
check-airframe:
	BASE="$(BASE)" node scripts/check-airframe.mjs "$(OUT)" $(ARGS)

.PHONY: check-music
check-music: PORT = 4518
check-music:
	node scripts/check-music.mjs "$(BASE)" $(ARGS)

# Four main-path Luana and Tomé beats in Chrome, with the subtitle and evidence stills.
.PHONY: check-luana
check-luana: PORT = 4519
check-luana: OUT = luana-review.local/stills
check-luana:
	node scripts/check-luana.mjs "$(BASE)" "$(OUT)" $(ARGS)

.PHONY: check-police-ending check-deadline
check-police-ending: OUT = test-results/police-ending
check-police-ending:
	node scripts/check-police-ending.mjs "$(BASE)" "$(OUT)" $(ARGS)

check-deadline: PORT = 4516
check-deadline:
	BASE="$(BASE)" node scripts/deadline-check.mjs $(ARGS)

.PHONY: check-credits
check-credits: PORT = 4523
check-credits:
	node scripts/check-credits.mjs "$(BASE)" $(ARGS)

.PHONY: check-ending-narrator
check-ending-narrator:
	node scripts/check-ending-narrator.mjs $(ARGS)

.PHONY: check-rival-endings
check-rival-endings: PORT = 4520
check-rival-endings: OUT = test-results/rival/after
check-rival-endings:
	BASE="$(BASE)" node scripts/check-rival-endings.mjs "$(OUT)" $(ARGS)

.PHONY: check-rival-stage
check-rival-stage:
	node scripts/check-rival-stage.mjs $(ARGS)

.PHONY: check-ending-playback
check-ending-playback:
	node scripts/check-ending-playback.mjs $(ARGS)

.PHONY: check-story-art
check-story-art:
	node scripts/check-story-art.mjs $(BASE) $(ARGS)

.PHONY: check-story-repaints
check-story-repaints:
	node scripts/check-story-repaints.mjs "$(BASE)" "$(if $(filter command line,$(origin OUT)),$(OUT),artifacts/story-repaints)"

.PHONY: check-prologue-door-art
check-prologue-door-art:
	node scripts/check-prologue-door-art.mjs "$(BASE)" "$(if $(filter command line,$(origin OUT)),$(OUT),artifacts/prologue-door-art)"

	DEADLINE_PORT=$(PORT) node scripts/deadline-check.mjs $(ARGS)

# Visual review sheets at one-second intervals plus the exact first, middle and final frames.
.PHONY: check-ending-likeness
check-ending-likeness: OUT = test-results/ending-likeness
check-ending-likeness:
	python3 scripts/check-ending-likeness.py "$(OUT)" $(ARGS)

.PHONY: check-cheats-menu check-quest-tools check-campaign-qa check-save check-quest-jumps check-codes
check-cheats-menu:
	node scripts/check-cheats-menu.mjs $(BASE)

check-quest-tools:
	node scripts/check-quest-tools.mjs $(BASE) $(ARGS)

check-campaign-qa:
	node scripts/check-campaign-qa.mjs $(BASE)

# The gang route's S1 (docs/GANG-ROUTE.md): the compound places, the G2 line through the car physics at 45 km/h (no
# flights), and the slice played in Chrome from breakfast to "Stay close" on a regular save.
.PHONY: check-gang-places check-gang-drive check-campaign-gang check-campaign-gang-route gang-batismo-film
gang-batismo-film:
	node tools/gang-film/batismo.mjs "$(BASE)" $(if $(OUT),"$(OUT)")
check-gang-places:
	node scripts/check-gang-places.mjs
check-gang-drive:
	RIO_VIA="-1014,7032;-564,6281;-1018,5700;-780,5698;-879,5559;-932,5525;-1004,5494" RIO_REPORT=artifacts/gang-check/drive.json node scripts/check-drive-city.mjs 45
.PHONY: check-gang-convoy
check-gang-convoy:
	node scripts/check-gang-convoy-feedback.mjs $(BASE) $(ARGS)
	node scripts/check-gang-convoy-audio.mjs $(BASE) $(ARGS)
check-campaign-gang:
	node scripts/check-campaign-gang.mjs $(BASE) $(ARGS)
check-campaign-gang-route:
	node scripts/check-campaign-gang.mjs $(BASE) --full-route
	node scripts/check-campaign-gang.mjs $(BASE) --full-route --kill

check-save:
	node scripts/save-check.mjs $(BASE)

check-quest-jumps:
	node scripts/check-quest-jumps.mjs $(BASE) $(ARGS)

check-codes:
	node scripts/code-check.mjs $(BASE)

.PHONY: check-phone check-phone-maps check-side-quests check-postgame-phone check-nando check-sound-mix check-campaign-phone check-campaign-ride check-opening-drivers playtest-walk
check-phone: OUT = artifacts/phone
check-phone:
	node scripts/check-phone.mjs "$(BASE)" "$(OUT)"

check-phone-maps check-side-quests check-postgame-phone check-nando check-sound-mix check-campaign-phone check-campaign-ride check-opening-drivers:
	node scripts/$@.mjs "$(BASE)"

playtest-walk: OUT = test-results/playtest-walk
playtest-walk:
	node scripts/playtest-walk.mjs "$(BASE)" "$(or $(ROUTE),money)" "$(OUT)" $(ARGS)

.PHONY: check-raid-art
check-raid-art: PORT = 4533
check-raid-art:
	node scripts/check-raid-art.mjs "$(BASE)" $(ARGS)

.PHONY: check-slow-assets
check-slow-assets:
	PORT=$(PORT) BROWSER=$(BROWSER) node scripts/check-slow-assets.mjs

.PHONY: check-cast-loading
check-cast-loading:
	node scripts/check-cast-loading.mjs "$(BASE)" $(ARGS)

.PHONY: check-rival-fight
check-rival-fight:
	node scripts/check-rival-fight.mjs "$(BASE)" $(ARGS)

# Tabajaras hillside (docs/HANDOFF-TABAJARAS.md). TAB_ARGS=--write changes src/world/data.
TAB_PY = artifacts/tabajaras/venv/bin/python
prepare-tabajaras:
	test -x $(TAB_PY) || (python3 -m venv artifacts/tabajaras/venv && $(TAB_PY) -m pip -q install shapely pillow)
	test -f artifacts/tabajaras/survey.geojson || $(TAB_PY) tools/world/fetch-tabajaras-survey.py
	$(TAB_PY) tools/world/prepare-tabajaras.py artifacts/tabajaras/survey.geojson $(TAB_ARGS)

check-tabajaras:
	python3 tools/world/check-tabajaras.py

shot-tabajaras:
	node scripts/shot-tabajaras.mjs

RIO_CAPTURES ?= artifacts/club-scene
.PHONY: check-club-scene
check-club-scene:
	RIO_CAPTURES="$(RIO_CAPTURES)" node scripts/check-club-scene.mjs "$(BASE)"

.PHONY: check-boat
check-boat:
	node scripts/check-boat.mjs $(ARGS)

.PHONY: story-faces-solve story-faces-check
story-faces-solve:
	python3 tools/voice/faces.py
story-faces-check:
	python3 tools/voice/pack_faces.py --check
