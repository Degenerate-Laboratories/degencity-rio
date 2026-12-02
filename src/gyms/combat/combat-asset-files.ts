// The review gym can exhibit every prop, fighter and stage material.
export const files = import.meta.glob<string>("./assets/**/*.{glb,ogg,webp,bin}", { eager: true, query: "?url", import: "default" });
