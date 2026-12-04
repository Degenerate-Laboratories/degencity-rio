// E11 Street Work: the givers, the little shops and the jobs (docs/EPIC-STREET-WORK.md). Every job is one shape:
// the giver's lines, one thing to buy at a named shop, one task somewhere else, and back to the giver to be paid.
// Places were picked on the pavement in the running game (2–5 m off the roadway, clear of walls).

export type Spot = { x: number; z: number };
export type Place = Spot & { name: string };

export const places = {
  nando: { x: 6, z: -2, name: "Maré Alta · Rua Joaquim Silva" },
  caio: { x: -298, z: -302, name: "Barbearia do Cacá · Rua do Lavradio" },
  largo: { x: 114, z: -123, name: "Largo da Lapa" },
  memDeSa: { x: -98, z: -214, name: "Avenida Mem de Sá" },
  garagem: { x: -404, z: -240, name: "Garagem Riachuelo · Av. Gomes Freire" },
} satisfies Record<string, Place>;

export type Giver = { id: string; name: string; look: string; at: Place };
export const givers: Giver[] = [
  { id: "nando", name: "Nando", look: "nando", at: places.nando },
  // ponytail: Cacá has no cast sheet yet, so a street look stands in.
  { id: "caio", name: "Cacá", look: "city-student", at: places.caio },
];

/** A kiosk: counter, awning and a lit sign. `sells` is what it has for anyone (an açaí heals). */
export type Shop = { id: string; kind: "acai" | "ferragem"; name: string; at: Spot; sells?: { label: string; price: number } };
export const shops: Shop[] = [
  { id: "acai-arco", kind: "acai", name: "Açaí do Arco", at: { x: -60, z: -202 }, sells: { label: "Açaí", price: 12 } },
  { id: "ferragem-riachuelo", kind: "ferragem", name: "Ferragem Riachuelo", at: { x: -302, z: -146 } },
];

/** `armaria` is the existing gun shop: the need is met once the gun is owned. */
export type Need = { shop: string; item: string; label: string; price: number };
export type Task =
  | { goto: Place; who?: string; give?: string; take?: string }
  | { boost: { near: Place; to: Place } };
/** A spoken line: the Portuguese, and its English subtitle. */
export type Line = [pt: string, en: string];
export type Job = { id: string; giver: string; title: string; open: Line[]; need: Need; task: Task; close: Line[]; pay: number };

export function jobRefusal(giver: string): Line {
  return [`${giver.toUpperCase()}: Tá maluco? Vem com a polícia atrás de você? Some primeiro.`, "Are you crazy? Coming here with the cops on you? Lose them first."];
}

export function jobHandover(recipient: string, giver: string): Line {
  return [`${recipient.toUpperCase()}: Valeu. Fala pro ${giver} que tá tudo certo.`, `Thanks. Tell ${giver} it's all good.`];
}

export const jobs: Job[] = [
  {
    id: "nando-1", giver: "nando", title: "Errand",
    open: [["NANDO: Ô, tu é novo por aqui? Tenho um trampo fácil.", "Hey, you new around here? I've got an easy job."],
      ["NANDO: Leva um açaí pro Cacá, lá na barbearia. Ele tá me devendo um favor.", "Take an açaí to Cacá at the barbershop. He owes me a favour."]],
    need: { shop: "acai-arco", item: "acai", label: "an açaí", price: 12 },
    task: { goto: places.caio, who: "caio", give: "acai" },
    close: [["NANDO: O Cacá gostou? Beleza. Toma aqui, pelo corre.", "Cacá liked it? Nice. Here, for the run."]], pay: 350,
  },
  {
    id: "nando-2", giver: "nando", title: "Piece",
    open: [["NANDO: Tem um envelope me esperando no Largo da Lapa.", "There's an envelope waiting for me at Largo da Lapa."],
      ["NANDO: Mas ninguém vai lá de mão vazia. Compra um ferro na Armaria.", "But nobody goes there empty-handed. Buy a piece at the Armaria."]],
    need: { shop: "armaria", item: "sidearm", label: "the .40 Sentinel Pistol", price: 400 },
    task: { goto: places.largo, take: "envelope" },
    close: [["NANDO: Envelope inteiro. Tu é de confiança.", "Envelope's sealed. You're trustworthy."]], pay: 250,
  },
  {
    id: "nando-3", giver: "nando", title: "Hotwire",
    open: [["NANDO: Um cliente quer um carro. Qualquer um, desde que chegue rodando.", "A client wants a car. Any car, as long as it arrives running."],
      ["NANDO: Pega uma chave mixa na Ferragem Riachuelo, rouba um na Mem de Sá e leva pra garagem.", "Get a picklock at Ferragem Riachuelo, steal one on Mem de Sá and take it to the garage."]],
    need: { shop: "ferragem-riachuelo", item: "mixa", label: "a picklock", price: 60 },
    task: { boost: { near: places.memDeSa, to: places.garagem } },
    close: [["NANDO: Chegou inteiro? Quase. Tá pago.", "In one piece? Almost. You're paid."]], pay: 300,
  },
];

export const shopName = (id: string) => id === "armaria" ? "Armaria Tiro Certo" : shops.find(s => s.id === id)?.name ?? id;
