// Cheat codes offered in the pause menu and on the phone. Data only: each code runs through runCode in qa-console.ts,
// exactly as if it were typed into the console (/ then X).
export interface Cheat{code:string;label:string}
export const cheatGroups:{name:string;about?:string;items:Cheat[]}[]=[];
