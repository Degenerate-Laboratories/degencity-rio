# Open-data city frames beside their Mini World look target.
.PHONY: pair
pair:
	python3 -I pair.py copa

# Street-level captures of the running game: make shot STOP=copa LABEL=now
.PHONY: shot
shot:
	node shot.mjs $(or $(STOP),copa) $(or $(LABEL),now) $(EXTRA)

# Tree positions for a district, read from the aerial photo into src/world/data.
.PHONY: trees
trees:
	python3 -I trees.py $(or $(DISTRICT),copa)

# Road audit: every drivable road sampled for blocks, missing asphalt, jolts and dead ends.
.PHONY: roads
roads:
	node road-audit.mjs
	python3 -I road-map.py

# Race circuits: plan each on the road graph, report length, tunnels and grades, and draw it (out/circuit-<id>.png).
.PHONY: circuits
circuits:
	node probe.mjs circuits.mjs
	python3 -I circuit-map.py

# Preview lap: opens the running game (make dev) with the hatchback driving a circuit by itself. make lap CIRCUIT=aterro
.PHONY: lap
lap:
	open "http://127.0.0.1:5174/?lap=$(or $(CIRCUIT),tuneis)"
