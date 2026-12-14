/** Safe entry points rebuild their scene's cast and props before the director starts a beat. */
export interface PrologueCheckpoint {
  scene: string;
  opening?: "phone" | "tidy";
  cleaned: string[];
  homeArrival?: "tv-mess" | "tv-clean";
  runStart?:number;
  cheated?:boolean;
}

export function readPrologue(value: unknown): PrologueCheckpoint | undefined {
  if (!value || typeof value !== "object") return;
  const data = value as Partial<PrologueCheckpoint>;
  if (typeof data.scene !== "string" || !/^0\.0[1-8]$/.test(data.scene)) return;
  const homeArrival = data.homeArrival === "tv-mess" || data.homeArrival === "tv-clean" ? data.homeArrival : undefined;
  const scene = data.scene === "0.01" && homeArrival ? "0.02" : data.scene;
  return {
    scene, homeArrival,
    runStart:typeof data.runStart==="number"&&Number.isFinite(data.runStart)&&data.runStart>0?data.runStart:undefined,
    cheated:data.cheated===true||undefined,
    opening: scene === "0.01" ? (data.opening === "tidy" ? "tidy" : "phone") : undefined,
    cleaned: Array.isArray(data.cleaned) ? data.cleaned.filter((id): id is string => typeof id === "string") : [],
  };
}
