import type { Bark } from "../drive/street";

type Reply = [portuguese: string, english: string];

export const garageReplies = {
  driving: ["Você já tá no carro, parceiro.", "You're already in the car, pal."],
  delivered: ["Teu carro tá aí do lado. Cuida dele.", "Your car's right next to you. Take care of it."],
  blocked: ["Não consigo chegar aí. Vai pra rua que eu levo.", "I can't get there. Get to a street and I'll bring it."],
} satisfies Record<string, Reply>;

export const lawyerReplies = {
  clean: ["Tá tudo limpo, querido. Me liga quando precisar.", "You're clean, dear. Call me when you need me."],
  wanted: ["Com a polícia em cima de você agora? Não posso fazer nada, querido. Some primeiro.", "With the police on you right now? I can't do a thing, dear. Lose them first."],
} satisfies Record<string, Reply>;

export const taxiReply: Reply = ["Pra onde, chefe? Escolhe no mapa.", "Where to, boss? Pick it on the map."];
export const hotlineReply: Reply = ["Quer barulho? Já liguei pra eles.", "Want trouble? I've already called them."];
export const voicemailNames = ["Lia Nascimento", "Davi Vale", "Beatriz Rocha", "Nando Lima"];
export function voicemailReply(name: string): Reply {
  return [`Caixa postal de ${name}. Deixe seu recado após o sinal.`, `${name}'s voicemail. Leave a message after the tone.`];
}

export const deliveryReplies = {
  busy: ["Você já tá com uma entrega. Anda!", "You've already got a delivery. Move!"],
  rest: ["Calma. Daqui a pouco tem mais.", "Easy. There'll be more in a bit."],
  none: ["Agora não tenho nada pra você. Passa mais tarde.", "Nothing for you right now. Come back later."],
} satisfies Record<string, Reply>;

// The exact street names and pay vary by the generated route. These offers are caption-only.
export const deliveryOffers = {
  Pacote: (a: string, b: string, pay: string): Reply =>
    [`Pega um pacote na ${a} e leva pra ${b}. ${pay} se chegar no tempo.`, `Pick up a package on ${a} and take it to ${b}. ${pay} if it's on time.`],
  Produto: (a: string, b: string, pay: string): Reply =>
    [`Tem um produto lacrado na ${a}. Leva pra ${b} sem abrir. Vai chamar a polícia, mas paga ${pay}.`, `There's a sealed product on ${a}. Take it to ${b} without opening it. It'll bring the police, but it pays ${pay}.`],
};

export const witnessReply: Reply = ["Alô, polícia? Tem um maluco aqui!", "Hello, police? There's a maniac here!"];

export type Shout = "near" | "hit" | "gun" | "cop" | "launcher" | "taunt" | Bark;
/** Who is shouting: someone on the sand, anyone else on the street, or an officer. */
export type ShoutGroup = "beach" | "street" | "police" | "morro";
/** The lines to record (E9), by shout. */
export const shoutLines: Record<Shout, string[]> = {
  near: ["Ei!", "Cuidado!", "Tá maluco?", "Olha o carro!", "Devagar!", "Opa!"],
  hit: ["Ai!", "Socorro!", "Me ajuda!", "Ai, minha perna!"],
  gun: ["Ele tá armado!", "Corre!", "Socorro!", "Abaixa!", "Sai daí!"],
  cop: ["Parado!", "Mão na cabeça!", "Larga a arma!", "Polícia! Parado!"],
  run: ["Corre, corre!", "Sai da frente!", "Vai, vai!", "Tão atirando!"],
  hide: ["Abaixa atrás do carro!", "Se esconde!", "Aqui, atrás!"],
  cower: ["Meu Deus…", "Não, não, não…", "Pelo amor de Deus!"],
  beg: ["Calma, calma!", "Não atira!", "Tô com as mãos pra cima!", "Não fiz nada!"],
  film: ["Tá gravando?", "Filma, filma!", "Olha isso!", "Vai viralizar…"],
  body: ["Chama a ambulância!", "Tem gente caída!", "Ele não tá respirando!"],
  launcher: [],
  taunt: [],
};
/** Lines a group says in place of the street's own. */
export const groupShoutLines: Record<ShoutGroup, Partial<Record<Shout, string[]>>> = {
  street: {},
  beach: {
    run: ["Sai da areia!", "Corre pro calçadão!", "Larga a cadeira e corre!"],
    hide: ["Atrás do quiosque!", "Abaixa na areia!"],
    cower: ["Ai, meu Deus, meu Deus…", "Socorro, gente!"],
    beg: ["Calma, moço!", "Tô só tomando sol!", "Não atira!"],
    film: ["Filma daqui!", "Gente, olha isso!"],
    body: ["Salva-vidas! Alguém!", "Tem um cara caído na areia!"],
  },
  police: {
    body: ["Civil ferido!", "Manda o resgate!"],
    run: ["Cerca ele!", "Vai pela esquerda!"],
  },
  morro: {
    run: ["Corre, corre!", "Tiroteio! Corre!", "Sai da rua! Sai da rua!", "Vai, vai, vai!", "Tão atirando, corre!", "Entra, entra!"],
    hide: ["Abaixa! Abaixa!", "Atrás do carro!", "Pra dentro, menino!", "Fecha a porta!"],
    cower: ["Meu Deus do céu!", "Não, não, não!", "Pelo amor de Deus!", "Ai, meu pai!"],
    beg: ["Não atira! Sou morador!", "Morador! Morador!", "Tô desarmado!", "Calma, moço, calma!", "Não fiz nada!"],
    hit: ["Ai! Me acertaram!", "Socorro!", "Me ajuda, pelo amor de Deus!", "Ai, minha perna!"],
    gun: ["É tiro! É tiro!", "Olha o tiro!", "Abaixa todo mundo!", "Ele tá armado!"],
    body: ["Mataram ele!", "Tem gente caída aqui!", "Chama alguém!"],
    launcher: ["Olha o foguete!", "Lança! Lança!", "Manda o rojão!"],
    taunt: ["Aqui é Coruja!", "Sobe não, moleque!", "Pega ele!", "Fecha o beco! Fecha!", "Derruba ele!", "Volta pra Santa Marta!"],
  },
};
