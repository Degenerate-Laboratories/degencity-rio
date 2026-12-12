"""One instrumental per cut. Rejoin the same piece after a deliberate pause."""
def score_for(name, scenes):
    start, delay, stop, resume = {
        "deadline": ("deadline-memory", 0, "deadline-return", "deadline-later"),
        "ransom": ("ransom-release", 0, "ransom-party", "ransom-kitchen"),
        "police": ("police-folder", 0, None, None),
        "rival-kill": ("rival-black-chair", 0, "rival-betrayal", "rival-black-table"),
        "gang-kill": ("rival-pool-fall", 2.5, "gang-shots", "rival-black-table"),
        "rival-spare": ("rival-black-hill", 0, None, None),
        "gang-spare": ("rival-black-hill", 0, None, None),
    }[name]
    prefix = "ending-" + name
    cue = dict(id=prefix, src=f"music/{prefix}.ogg", scene=start, at=delay)
    if stop:
        times = {scene["id"]: scene["start"] for scene in scenes}
        played = round(times[stop] - times[start] - delay, 5)
        assert played > 0 and times[stop] < times[resume]
        cue["reprise"] = dict(until=stop, scene=resume, offset=played)
    return cue
