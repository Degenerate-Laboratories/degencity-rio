// Where Act I happens, in world metres (x east, z south). Each place is the kerb where the car stands; people and
// cameras are placed from it. Routes are waypoints: the road graph fills in the streets between, and a route ends
// on the graph point nearest its last waypoint, so each kerb is beside one.
// `node scripts/check-story-places.mjs` checks every place and route here against the city on the dev server.
import { circuits, raceStarts } from "../../world/circuits";
import { region } from "../../world/regional";
import { createCityRace, raceGrid, type CityRace } from "../city-race";
import type { ControllerState, Pose, SceneStage, Seat } from "../types";

/** A spot `ahead` and to the `right` of a pose, in metres. */
const from = (p: Pose, ahead: number, right: number) => ({
  x: p.x + Math.sin(p.yaw) * ahead + Math.cos(p.yaw) * right,
  z: p.z - Math.cos(p.yaw) * ahead + Math.sin(p.yaw) * right,
});
/** That spot, `up` metres above the ground there. */
const above = (p: { x: number; z: number }, up: number) => ({ x: p.x, y: region.groundHeight(p.x, p.z) + up, z: p.z });
/** Standing on the kerb at the passenger door, facing the car. */
const kerb = (car: Pose): Pose => ({ ...from(car, 0, 2.6), yaw: car.yaw - Math.PI / 2 });
/** A fixed camera on the kerb ahead of the passenger doors, looking back at the whole car. */
const kerbShot = (car: Pose) => ({ kind: "fixed" as const, ...above(from(car, 6, 3.6), 1.4), look: above(car, 0.9) });

// Rua do Catete, northbound, where the 1997 ride starts.
const catete: Pose = { x: 187.1, z: 1508, yaw: 0.255 };
// Rua Joaquim Silva, 42 m down from the foot of the Lapa stair: the hall, later Maré Alta, fronts the pavement on
// the right. The street is one-way and one lane wide, and cars reach it by Rua Teotônio Regadas at the stair foot.
const hall: Pose = { x: 19.4, z: 37.9, yaw: 2.656 };
// The stepped lane on Santa Marta where the district opens.
const steps: Pose = { x: -1519, z: 3590.2, yaw: -1.478 };
// Lower Rua Marechal Francisco de Moura, level, pointing out toward Rua São Clemente with the hill behind.
// The pavement on the right is 10 m deep here, which leaves room to walk and to circle the car.
const garage: Pose = { x: -1431.6, z: 3862.5, yaw: 2.746 };
// Rua Duvivier, just inland of Avenida Nossa Senhora de Copacabana. The street is one-way inland from the beach.
const duvivier: Pose = { x: 123.1, z: 5574.2, yaw: -0.494 };
// The beach side of the avenue at Leme, where the fare ends.
const leme: Pose = { x: 1391.2, z: 5230.9, yaw: 1.488 };
// Rua do Lavradio, 55 m north of Avenida Mem de Sá, house fronts on the left.
const lavradio = { x: -296.4, z: -283.5 };

// The Volta da Lapa: its start venue, the Posto Onda forecourt beside the start line, and the two grid slots.
const lap = circuits.find(c => c.id === "lapa")!, line = raceStarts.find(r => r.id === "lapa")!;
/** A spot on the forecourt side of the start line: metres `across` from the centre of the road and `back` behind it. */
const lotL = (across: number, back: number) => ({ x: line.x - line.fz * across - line.fx * back, z: line.z + line.fx * across - line.fz * back });
// Faísca's gold Brasa parked on the forecourt, engine running, at the end of the row.
const gold: Pose = { ...lotL(9, 5), yaw: line.yaw };
// The driver's door of the gold coupé, and the spot the objective asks the player to reach.
const door = from(gold, 0, -2.2);
// The grid: the player ahead on the left, Faísca behind on the right. Planned on first use, not at module load: it
// routes the lap over the road graph (about 0.4 s of boot otherwise).
let planned: ReturnType<typeof raceGrid> | undefined;
const grid = () => planned ??= raceGrid("lapa");
const gridPlayer = (): Pose => ({ x: grid().player.x, z: grid().player.z, yaw: grid().player.yaw });

// Night holds from about 18:30 to 05:30. The sun is warmest at 17:30 and 06:30.
// The sun sets at 18 and rises at 6 in src/client/light.ts; half an hour either side it is still full day.
const NIGHT = 22, DUSK = 18, DAWN = 6;
const crew: Record<string, Seat> = { "LÉO": "driver", NANDO: "front", BIA: "rearLeft", DANI: "rearRight" };
const duo: Record<string, Seat> = { "LÉO": "driver", LIA: "front" };

// The staged city race of scene 1.04. The beats set it up and the leave of scene 1.05 strikes it.
let lapaRace: CityRace | undefined;

export const act1Stage: Record<string, SceneStage> = {
  // On the forecourt among the parked cars, facing the gold coupé at the end of the row.
  "1.01": {
    at: { ...lotL(16, 9), yaw: line.yaw }, hour: NIGHT, weather: "clear",
    objective: (state: ControllerState) => Math.hypot(state.x - door.x, state.z - door.z) <= 5,
  },
  // From the pavement ahead of the coupé on the driver's side, looking back along the row.
  "1.02": {
    at: { ...door, yaw: gold.yaw + Math.PI / 2 }, car: gold, hour: NIGHT, weather: "clear",
    shot: { kind: "fixed", ...above(from(gold, 4.5, -2.6), 1.3), look: above(gold, 0.8) },
  },
  // Out of the forecourt, onto the road and up to the grid behind the start line.
  "1.03": {
    at: gold, hour: NIGHT, weather: "clear", cruise: 8,
    get route(): [number, number][] { return [[253.2, 97.4], [grid().player.x, grid().player.z]]; },
    seats: duo,
  },
  // The staged race: the player's physics car on the grid, Faísca's black Onça behind, gates round the lap.
  "1.04": {
    get at() { return gridPlayer(); }, get car() { return gridPlayer(); }, inCar: true, hour: NIGHT, weather: "clear", seats: duo,
    on: {
      "race:start": async ({ world, ui, wait, until, eachFrame }) => {
        const host = world.race;
        if (!host) return;
        const slot = raceGrid("lapa");
        host.place(slot.player, slot.player.y);
        lapaRace = await createCityRace(world.scene, host.city, "onca", "lapa", 2, slot.rival);
        eachFrame(dt => lapaRace?.update(dt));
        lapaRace.race.start();
        const race = lapaRace;
        await until(() => race.race.state === "countdown" || race.race.state === "running");
        for (const word of ["Três", "Dois", "Um"]) { ui.caption("", word); await wait(0.9); }
        ui.caption("", "Valeu!");
        await wait(0.5);
        ui.clearCaption();
      },
      "race:50%": async ({ until }) => {
        if (!lapaRace) return;
        const race = lapaRace;
        await until(() => race.playerProgress() >= 0.5);
      },
      "choice:tires": async ({ ui, flags }) => {
        const answer = await ui.choose("Lia can lean out and shoot out Faísca's tyres. Cheat to win?", "tires");
        flags["choice:tires"] = answer;
        if (answer === "yes") lapaRace?.provoke();
      },
      "race:finished(win|lose)": async ({ flags, until, eachFrame }) => {
        if (!lapaRace) return;
        const race = lapaRace;
        let elapsed = 0;
        const cap = eachFrame(dt => { elapsed += dt; });
        await until(() => race.result() !== undefined || elapsed > 300);
        cap();
        flags.outcome = race.result() ?? "lose";
      },
    },
  },
  // Kerb wide on both cars back at the line, the crowd spilling in.
  "1.05": {
    get at() { return kerb(gridPlayer()); }, get car() { return gridPlayer(); }, hour: NIGHT, weather: "clear",
    get shot() { return { kind: "fixed" as const, ...above(from(gridPlayer(), 9, 5), 1.7), look: above(gridPlayer(), 0.9) }; },
    leave: () => { lapaRace?.dispose(); lapaRace = undefined; },
  },
  // The lap home: down Rua Joaquim Silva to the kerb at the hall, alone. The memory takes over a quarter in.
  "1.06": {
    get at() { return gridPlayer(); }, hour: NIGHT, weather: "clear", cruise: 8,
    route: [[253.2, 97.4], [204.1, 78.4], [54.6, 87.5], [20.3, 37.4]],
    seats: { "LÉO": "driver" },
  },
  // Catete to the hall by Rua do Russel, Avenida Beira-Mar, Rua Teixeira de Freitas and Largo da Lapa. The waypoint
  // on Beira-Mar keeps the car off the shorter way up Avenida Augusto Severo.
  "1.07": {
    at: catete, hour: NIGHT, weather: "clear", cruise: 12,
    route: [[187, 1508], [372, 302], [20.3, 37.4]],
    seats: { SERGINHO: "driver", "LÉO-8": "front" },
  },
  // Low, from the pavement ahead of the car, on the boy at the hall door.
  "1.08": {
    at: { ...from(hall, 0, 4.8), yaw: hall.yaw - Math.PI / 2 }, car: hall, hour: NIGHT, weather: "clear",
    shot: { kind: "fixed", ...above(from(hall, 5, 1.9), 1.2), look: above(from(hall, 0, 4.8), 1) },
  },
  // From below, looking up the steps. The car stays at the foot of the hill.
  "1.09": {
    at: steps, car: garage, hour: NIGHT, weather: "clear",
    shot: { kind: "fixed", ...above(from(steps, -4.5, 0), 1.5), look: above(from(steps, 8, 0), 1.5) },
  },
  // The doors: Nando in front, the sisters in the back, at the hall kerb.
  "1.10": { at: kerb(hall), car: hall, hour: NIGHT, weather: "clear", shot: kerbShot(hall), seats: crew },
  // Out of Lapa by Rua Joaquim Silva, down the Aterro, through Túnel do Pasmado and Túnel Novo, and round by
  // Rua Barata Ribeiro to reach Rua Duvivier from Avenida Nossa Senhora de Copacabana.
  "1.11": {
    at: hall, hour: NIGHT, weather: "clear", cruise: 20,
    route: [[20.3, 37.4], [551, 1898], [323, 5057], [121, 5575.3]],
    seats: crew,
  },
  "1.12": { at: kerb(duvivier), car: duvivier, hour: NIGHT, weather: "clear", shot: kerbShot(duvivier), seats: crew },
  // The Leme end of the avenue: the sea behind the doors, the kiosk across the way.
  "1.13": { at: kerb(leme), car: leme, hour: NIGHT, weather: "clear", shot: kerbShot(leme), seats: crew },
  // Round the Leme end, back through Túnel Novo, up the Aterro and into Lapa by Rua Teixeira de Freitas and
  // Avenida Mem de Sá. The waypoint on the Aterro keeps the car off Rua do Catete and Avenida Augusto Severo.
  "1.14": {
    at: leme, hour: 2, weather: "clear", cruise: 20,
    route: [[1391, 5229], [574, 1904], [lavradio.x, lavradio.z]],
    marks: { lavradio },
    seats: { "LÉO": "driver", NANDO: "front" },
  },
  // Circling the car at head height, a lap in a minute.
  "1.15": {
    at: kerb(garage), car: garage, hour: DAWN, weather: "clear",
    shot: { kind: "orbit", centre: above(garage, 1), radius: 6.5, height: 0.7, rate: 0.1 },
  },
};
