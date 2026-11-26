# Bloody Mess workshop

The workshop uses the same original Davi Vale and Lia Nascimento bodies as the combat court. The character selector chooses either cast member; reset restores the selected body, skin, joints, organs and blood supply. Invalid cast IDs fall back to Lia. Both clothed shells support the existing wound, severing, organ, circulation and tool systems. Facial animation is absent in these source meshes; interior face guides come from each head's measured surface.

This drill ports the DegenQuest Characters workshop from `demo/three-daemon-sandbox` at `15b7508d1798e469f48c948ba561f73c80b4a2f7`, including its reviewed runtime worktree changes. It retains seven tool families, physics, sound, blood tuning, circulation and floor effects. The combat gym adds its firearm profiles, performance panel and opening notice. Shared implementation filenames retain their upstream names; runtime character assets come only from the [Rio cast](../assets/README.md).

The workshop uses the site's Three.js and Rapier packages. Dependencies and data ship with the static gym. The engine handoff and roster authoring utilities remain in the character project.

The base architecture and selected effect recipes derive from wumpus-torture-simulator. Reused files retain their source comments and the distributed [MIT notice](LICENSE-wumpus.txt), © 2026 winchxyz. The workshop uses DegenCity's own characters and scene. The owner authorized integration into DegenCity Rio.
