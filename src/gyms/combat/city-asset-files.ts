// The playable city shares the gym's combat audio, first-person pistol and injury mesh.
export const files = import.meta.glob<string>([
  "./assets/audio/*.ogg",
  "./assets/models/{p226.glb,arms_basecolor.webp,arms_normal.webp,davi-interior.bin,davi-organs.glb}",
], { eager: true, query: "?url", import: "default" });
