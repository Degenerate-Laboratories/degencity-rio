import districts from "./data/districts.json";
import frontages from "./data/frontage-plans.json";
import regional from "./data/regional.json";
import {mapData} from "./map-fetch";

// The browser takes the large map files from map-fetch.ts instead of parsing them inside the main script; the build then
// leaves the imports above out. Node tools (SSR) read the imports. Every importer of regional.json must read it from here,
// or it ships twice (bundled and fetched) and its ground mesh stays on the heap.
// ponytail: the dev server still sends the browser the imported copies too (dev only; check-rival-climb-logic bundles SSR into one module, so they can't be dynamic).
export const [districtData,frontageData,regionalData]:[typeof districts,typeof frontages,typeof regional]=import.meta.env.SSR?[districts,frontages,regional]:await mapData!;
