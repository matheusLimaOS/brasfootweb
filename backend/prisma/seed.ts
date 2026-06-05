import { PrismaClient, type PlayerPosition } from "@prisma/client";

const prisma = new PrismaClient();

type Tier = 1 | 2 | 3;

function roll(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function statsForTier(tier: Tier): {
  attack: number;
  creativity: number;
  defense: number;
} {
  const [lo, hi] =
    tier === 1 ? [78, 94] : tier === 2 ? [70, 88] : [62, 80];
  return {
    attack: roll(lo, hi),
    creativity: roll(lo, hi),
    defense: roll(lo, hi),
  };
}

const FIRST_NAMES = [
  "Caio",
  "Lucas",
  "Rafael",
  "Bruno",
  "Felipe",
  "Gustavo",
  "Matheus",
  "Pedro",
  "Thiago",
  "André",
  "Diego",
  "Eduardo",
  "Fernando",
  "Gabriel",
  "Henrique",
  "Igor",
  "João",
  "Leonardo",
  "Marcos",
  "Nicolas",
  "Otávio",
  "Paulo",
  "Renato",
  "Samuel",
  "Vinícius",
  "Wesley",
  "Yuri",
];

const LAST_NAMES = [
  "Almeida",
  "Barbosa",
  "Cardoso",
  "Dias",
  "Ferreira",
  "Gomes",
  "Henrique",
  "Lima",
  "Martins",
  "Nascimento",
  "Oliveira",
  "Pereira",
  "Ribeiro",
  "Santos",
  "Silva",
  "Souza",
  "Teixeira",
  "Vieira",
  "Carvalho",
  "Moura",
  "Araújo",
  "Campos",
  "Duarte",
  "Freitas",
  "Rocha",
];

function randomName(index: number): string {
  const f = FIRST_NAMES[index % FIRST_NAMES.length];
  const l = LAST_NAMES[(index * 7) % LAST_NAMES.length];
  return `${f} ${l}`;
}

const ROSTER_LAYOUT: PlayerPosition[] = [
  "GOALKEEPER",
  "GOALKEEPER",
  ...Array(5).fill("DEFENDER" as const),
  ...Array(6).fill("MIDFIELDER" as const),
  ...Array(5).fill("FORWARD" as const),
];

const TEAMS: { name: string; shortName: string; tier: Tier }[] = [
  { name: "Flamengo", shortName: "FLA", tier: 1 },
  { name: "Palmeiras", shortName: "PAL", tier: 1 },
  { name: "Corinthians", shortName: "COR", tier: 2 },
  { name: "São Paulo", shortName: "SAO", tier: 2 },
  { name: "Goiás", shortName: "GOI", tier: 3 },
  { name: "Atlético-GO", shortName: "ACG", tier: 3 },
];

async function main() {
  await prisma.match.deleteMany();
  await prisma.player.deleteMany();
  await prisma.team.deleteMany();

  let nameIndex = 0;

  for (const t of TEAMS) {
    const team = await prisma.team.create({
      data: { name: t.name, shortName: t.shortName },
    });

    const players = ROSTER_LAYOUT.map((position, i) => ({
      teamId: team.id,
      name: randomName(nameIndex++),
      position,
      ...statsForTier(t.tier),
    }));

    await prisma.player.createMany({ data: players });
  }

  console.log(`Seed: ${TEAMS.length} clubes e ${ROSTER_LAYOUT.length} jogadores por clube.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
