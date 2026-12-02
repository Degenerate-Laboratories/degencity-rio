import cast from "./assets/crowd/roster.json";

const archived=new Set(["faisca","davi-19","gilvan-30"]);
export const roster=import.meta.env.DEV?cast:cast.filter(person=>!archived.has(person.id));
