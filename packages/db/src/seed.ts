import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { DEMO_PASSWORD, hashPassword } from "./password";

export { DEMO_PASSWORD } from "./password";

/** Deterministic UUID with RFC 4122 version-4/variant-1 nibbles (valid v4 format). */
function seedUuid(key: string): string {
  const hex = createHash("sha256")
    .update(`courtyard-seed:${key}`)
    .digest("hex")
    .slice(0, 32)
    .split("");
  hex[12] = "4";
  hex[16] = ((Number.parseInt(hex[16] ?? "0", 16) & 0x3) | 0x8).toString(16);
  const value = hex.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20, 32)}`;
}

const lakeviewId = seedUuid("society:lakeview");
const hillparkId = seedUuid("society:hillpark");

const blockLakeviewAId = seedUuid("block:lakeview-a");
const blockLakeviewBId = seedUuid("block:lakeview-b");
const blockHillparkCId = seedUuid("block:hillpark-c");
const blockHillparkDId = seedUuid("block:hillpark-d");

const flatA401Id = seedUuid("flat:lakeview-a-401");
const flatA402Id = seedUuid("flat:lakeview-a-402");
const flatA403Id = seedUuid("flat:lakeview-a-403");
const flatA404Id = seedUuid("flat:lakeview-a-404");
const flatB201Id = seedUuid("flat:lakeview-b-201");
const flatB202Id = seedUuid("flat:lakeview-b-202");
const flatB203Id = seedUuid("flat:lakeview-b-203");
const flatB204Id = seedUuid("flat:lakeview-b-204");
const flatC101Id = seedUuid("flat:hillpark-c-101");
const flatC102Id = seedUuid("flat:hillpark-c-102");
const flatC103Id = seedUuid("flat:hillpark-c-103");
const flatC104Id = seedUuid("flat:hillpark-c-104");
const flatD201Id = seedUuid("flat:hillpark-d-201");
const flatD202Id = seedUuid("flat:hillpark-d-202");
const flatD203Id = seedUuid("flat:hillpark-d-203");
const flatD204Id = seedUuid("flat:hillpark-d-204");

const userId = (key: string) => seedUuid(`user:${key}`);
const staffId = (key: string) => seedUuid(`staff:${key}`);
const visitId = (key: string) => seedUuid(`visit:${key}`);
const complaintId = (key: string) => seedUuid(`complaint:${key}`);
const noticeId = (key: string) => seedUuid(`notice:${key}`);

/** Fixed identifiers, labels and emails shared with integration and e2e tests. */
export const SEED = {
  societies: {
    lakeview: {
      id: lakeviewId,
      name: "Lakeview Residences",
      address: "12 Lakeview Road, Bengaluru 560001",
      timezone: "Asia/Kolkata",
      version: 1,
    },
    hillpark: {
      id: hillparkId,
      name: "Hillpark Society",
      address: "48 Hillpark Avenue, Bengaluru 560002",
      timezone: "Asia/Kolkata",
      version: 1,
    },
  },
  blocks: {
    lakeviewA: { id: blockLakeviewAId, societyId: lakeviewId, name: "Block A" },
    lakeviewB: { id: blockLakeviewBId, societyId: lakeviewId, name: "Block B" },
    hillparkC: { id: blockHillparkCId, societyId: hillparkId, name: "Block C" },
    hillparkD: { id: blockHillparkDId, societyId: hillparkId, name: "Block D" },
  },
  flats: {
    a401: { id: flatA401Id, societyId: lakeviewId, blockId: blockLakeviewAId, label: "A 401" },
    a402: { id: flatA402Id, societyId: lakeviewId, blockId: blockLakeviewAId, label: "A 402" },
    a403: { id: flatA403Id, societyId: lakeviewId, blockId: blockLakeviewAId, label: "A 403" },
    a404: { id: flatA404Id, societyId: lakeviewId, blockId: blockLakeviewAId, label: "A 404" },
    b201: { id: flatB201Id, societyId: lakeviewId, blockId: blockLakeviewBId, label: "B 201" },
    b202: { id: flatB202Id, societyId: lakeviewId, blockId: blockLakeviewBId, label: "B 202" },
    b203: { id: flatB203Id, societyId: lakeviewId, blockId: blockLakeviewBId, label: "B 203" },
    b204: { id: flatB204Id, societyId: lakeviewId, blockId: blockLakeviewBId, label: "B 204" },
    c101: { id: flatC101Id, societyId: hillparkId, blockId: blockHillparkCId, label: "C 101" },
    c102: { id: flatC102Id, societyId: hillparkId, blockId: blockHillparkCId, label: "C 102" },
    c103: { id: flatC103Id, societyId: hillparkId, blockId: blockHillparkCId, label: "C 103" },
    c104: { id: flatC104Id, societyId: hillparkId, blockId: blockHillparkCId, label: "C 104" },
    d201: { id: flatD201Id, societyId: hillparkId, blockId: blockHillparkDId, label: "D 201" },
    d202: { id: flatD202Id, societyId: hillparkId, blockId: blockHillparkDId, label: "D 202" },
    d203: { id: flatD203Id, societyId: hillparkId, blockId: blockHillparkDId, label: "D 203" },
    d204: { id: flatD204Id, societyId: hillparkId, blockId: blockHillparkDId, label: "D 204" },
  },
  users: {
    admin: {
      id: userId("admin"),
      societyId: lakeviewId,
      name: "Anita Rao",
      email: "admin@example.test",
      role: "admin",
      flatId: null,
    },
    gate: {
      id: userId("gate"),
      societyId: lakeviewId,
      name: "Vikram Singh",
      email: "gate@example.test",
      role: "security",
      flatId: null,
    },
    mira: {
      id: userId("mira"),
      societyId: lakeviewId,
      name: "Mira Shah",
      email: "mira@example.test",
      role: "resident",
      flatId: flatA402Id,
    },
    devika: {
      id: userId("devika"),
      societyId: lakeviewId,
      name: "Devika Nair",
      email: "devika@example.test",
      role: "resident",
      flatId: flatA402Id,
    },
    rohan: {
      id: userId("rohan"),
      societyId: lakeviewId,
      name: "Rohan Mehta",
      email: "rohan@example.test",
      role: "resident",
      flatId: flatB201Id,
    },
    arjun: {
      id: userId("arjun"),
      societyId: lakeviewId,
      name: "Arjun Rao",
      email: "arjun@example.test",
      role: "resident",
      flatId: flatA401Id,
    },
    neha: {
      id: userId("neha"),
      societyId: lakeviewId,
      name: "Neha Kulkarni",
      email: "neha@example.test",
      role: "resident",
      flatId: flatA403Id,
    },
    kabir: {
      id: userId("kabir"),
      societyId: lakeviewId,
      name: "Kabir Singh",
      email: "kabir@example.test",
      role: "resident",
      flatId: flatB202Id,
    },
    other: {
      id: userId("other"),
      societyId: hillparkId,
      name: "Farah Khan",
      email: "other@example.test",
      role: "resident",
      flatId: flatC101Id,
    },
    otherAdmin: {
      id: userId("otherAdmin"),
      societyId: hillparkId,
      name: "Gaurav Verma",
      email: "otheradmin@example.test",
      role: "admin",
      flatId: null,
    },
  },
  staff: {
    samRoy: {
      id: staffId("sam-roy"),
      societyId: lakeviewId,
      name: "Sam Roy",
      trade: "plumbing",
      active: true,
    },
    lathaMenon: {
      id: staffId("latha-menon"),
      societyId: lakeviewId,
      name: "Latha Menon",
      trade: "electrical",
      active: true,
    },
    imranAli: {
      id: staffId("imran-ali"),
      societyId: lakeviewId,
      name: "Imran Ali",
      trade: "housekeeping",
      active: true,
    },
    raviKumar: {
      id: staffId("ravi-kumar"),
      societyId: lakeviewId,
      name: "Ravi Kumar",
      trade: "maintenance",
      active: true,
    },
    priyaDas: {
      id: staffId("priya-das"),
      societyId: lakeviewId,
      name: "Priya Das",
      trade: "security",
      active: true,
    },
    formerContractor: {
      id: staffId("former-contractor"),
      societyId: lakeviewId,
      name: "Former Contractor",
      trade: "plumbing",
      active: false,
    },
    hillparkPlumber: {
      id: staffId("hillpark-plumber"),
      societyId: hillparkId,
      name: "Hillpark Plumber",
      trade: "plumbing",
      active: true,
    },
  },
  visits: {
    devPatel: {
      id: visitId("dev-patel"),
      flatId: flatA402Id,
      createdBy: userId("gate"),
      decidedBy: null,
      visitorName: "Dev Patel",
      mobile: "+919876501001",
      purpose: "Groceries delivery",
      source: "walk_in",
      status: "pending",
    },
    nilaShah: {
      id: visitId("nila-shah"),
      flatId: flatA402Id,
      createdBy: userId("mira"),
      decidedBy: userId("mira"),
      visitorName: "Nila Shah",
      mobile: "+919876501002",
      purpose: "Family visit",
      source: "invite",
      status: "approved",
    },
    ariRoy: {
      id: visitId("ari-roy"),
      flatId: flatA402Id,
      createdBy: userId("mira"),
      decidedBy: userId("mira"),
      visitorName: "Ari Roy",
      mobile: "+919876501003",
      purpose: "Dinner guest",
      source: "invite",
      status: "approved",
    },
    kabirGuest: {
      id: visitId("kabir-guest"),
      flatId: flatA402Id,
      createdBy: userId("devika"),
      decidedBy: userId("devika"),
      visitorName: "Kabir Guest",
      mobile: "+919876501004",
      purpose: "Friend visit",
      source: "invite",
      status: "inside",
    },
    meeraIyer: {
      id: visitId("meera-iyer"),
      flatId: flatA402Id,
      createdBy: userId("mira"),
      decidedBy: userId("mira"),
      visitorName: "Meera Iyer",
      mobile: "+919876501005",
      purpose: "Tutor",
      source: "invite",
      status: "exited",
    },
    unknownCaller: {
      id: visitId("unknown-caller"),
      flatId: flatA402Id,
      createdBy: userId("gate"),
      decidedBy: userId("mira"),
      visitorName: "Unknown Caller",
      mobile: "+919876501006",
      purpose: "Unsolicited visit",
      source: "walk_in",
      status: "rejected",
    },
    lateCourier: {
      id: visitId("late-courier"),
      flatId: flatA402Id,
      createdBy: userId("gate"),
      decidedBy: null,
      visitorName: "Late Courier",
      mobile: "+919876501007",
      purpose: "Parcel delivery",
      source: "walk_in",
      status: "expired",
    },
    expiredGuest: {
      id: visitId("expired-guest"),
      flatId: flatA402Id,
      createdBy: userId("mira"),
      decidedBy: userId("mira"),
      visitorName: "Expired Guest",
      mobile: "+919876501008",
      purpose: "Old appointment",
      source: "invite",
      status: "expired",
    },
    sanaKapoor: {
      id: visitId("sana-kapoor"),
      flatId: flatB201Id,
      createdBy: userId("rohan"),
      decidedBy: userId("rohan"),
      visitorName: "Sana Kapoor",
      mobile: "+919876501009",
      purpose: "Cousin visit",
      source: "invite",
      status: "exited",
    },
    amanVerma: {
      id: visitId("aman-verma"),
      flatId: flatB201Id,
      createdBy: userId("rohan"),
      decidedBy: userId("rohan"),
      visitorName: "Aman Verma",
      mobile: "+919876501010",
      purpose: "Cricket match friend",
      source: "invite",
      status: "approved",
    },
  },
  complaints: {
    leakingSink: {
      id: complaintId("leaking-sink"),
      flatId: flatA402Id,
      authorId: userId("mira"),
      category: "plumbing",
      description: "The kitchen sink is leaking under the cabinet and the floor is getting wet.",
      priority: "high",
      status: "closed",
      staffId: staffId("ravi-kumar"),
      resolution: "Replaced the worn mixer valve and sealed the trap under the sink.",
    },
    balconyTap: {
      id: complaintId("balcony-tap"),
      flatId: flatA402Id,
      authorId: userId("devika"),
      category: "plumbing",
      description: "The balcony tap in flat A 402 is dripping continuously and wasting water.",
      priority: "normal",
      status: "open",
      staffId: null,
      resolution: null,
    },
    fanSparks: {
      id: complaintId("fan-sparks"),
      flatId: flatB201Id,
      authorId: userId("rohan"),
      category: "electrical",
      description: "The bedroom ceiling fan sparks when switched on.",
      priority: "urgent",
      status: "open",
      staffId: null,
      resolution: null,
    },
    intercom: {
      id: complaintId("intercom"),
      flatId: flatA401Id,
      authorId: userId("arjun"),
      category: "security",
      description: "The main gate intercom stops working after 10 pm.",
      priority: "high",
      status: "assigned",
      staffId: staffId("priya-das"),
      resolution: null,
    },
    staircase: {
      id: complaintId("staircase"),
      flatId: flatA403Id,
      authorId: userId("neha"),
      category: "housekeeping",
      description: "The staircase landing on the third floor has not been cleaned for three days.",
      priority: "normal",
      status: "open",
      staffId: null,
      resolution: null,
    },
    floorTiles: {
      id: complaintId("floor-tiles"),
      flatId: flatA401Id,
      authorId: userId("arjun"),
      category: "maintenance",
      description: "The corridor floor tiles near the lift are loose and trip residents.",
      priority: "high",
      status: "in_progress",
      staffId: staffId("ravi-kumar"),
      resolution: null,
    },
    noticeBoard: {
      id: complaintId("notice-board"),
      flatId: flatB202Id,
      authorId: userId("kabir"),
      category: "maintenance",
      description: "The lobby notice board has a cracked glass panel.",
      priority: "low",
      status: "open",
      staffId: null,
      resolution: null,
    },
    kitchenSocket: {
      id: complaintId("kitchen-socket"),
      flatId: flatA402Id,
      authorId: userId("mira"),
      category: "electrical",
      description: "The kitchen power socket near the counter is loose.",
      priority: "normal",
      status: "resolved",
      staffId: staffId("latha-menon"),
      resolution: "Tightened the socket mounting and replaced the faulty switch plate.",
    },
    bathroomDrain: {
      id: complaintId("bathroom-drain"),
      flatId: flatA403Id,
      authorId: userId("neha"),
      category: "plumbing",
      description: "The bathroom drain is blocked and water is overflowing.",
      priority: "urgent",
      status: "closed",
      staffId: staffId("sam-roy"),
      resolution: "Cleared the drain trap and flushed the line.",
    },
    sideGate: {
      id: complaintId("side-gate"),
      flatId: flatB202Id,
      authorId: userId("kabir"),
      category: "security",
      description: "The side gate latch does not lock properly.",
      priority: "low",
      status: "open",
      staffId: null,
      resolution: null,
    },
    garbageBins: {
      id: complaintId("garbage-bins"),
      flatId: flatA403Id,
      authorId: userId("neha"),
      category: "housekeeping",
      description: "The garbage bins near Block A are overflowing.",
      priority: "normal",
      status: "in_progress",
      staffId: staffId("imran-ali"),
      resolution: null,
    },
    poolGate: {
      id: complaintId("pool-gate"),
      flatId: flatB201Id,
      authorId: userId("rohan"),
      category: "maintenance",
      description: "The swimming pool gate hinge is rusted and squeaks.",
      priority: "normal",
      status: "resolved",
      staffId: staffId("ravi-kumar"),
      resolution: "Applied rust remover and replaced the hinge pin.",
    },
    parkingSensor: {
      id: complaintId("parking-sensor"),
      flatId: flatA402Id,
      authorId: userId("mira"),
      category: "security",
      description: "The parking gate remote sensor does not respond at night.",
      priority: "high",
      status: "open",
      staffId: null,
      resolution: null,
    },
    hillparkGardenTap: {
      id: complaintId("hillpark-garden-tap"),
      flatId: flatC101Id,
      authorId: userId("other"),
      category: "plumbing",
      description: "The garden tap near Block C leaks at night.",
      priority: "normal",
      status: "open",
      staffId: null,
      resolution: null,
    },
  },
  notices: {
    waterSupply: {
      id: noticeId("water-supply"),
      title: "Water supply maintenance on Sunday",
      body: "Water supply will be interrupted on Sunday from 10 am to 2 pm while the main line is repaired. Please store drinking water in advance.",
      category: "maintenance",
      audience: "all",
      blockIds: [] as string[],
      published: true,
    },
    liftService: {
      id: noticeId("lift-service"),
      title: "Lift service this Friday",
      body: "Use lift 2 between 9 am and noon while the team services lift 1.",
      category: "maintenance",
      audience: "blocks",
      blockIds: [blockLakeviewAId],
      published: true,
    },
    blockBEvening: {
      id: noticeId("block-b-evening"),
      title: "Block B community evening",
      body: "Block B residents are invited to a community evening in the clubhouse on Saturday at 6 pm. Families are welcome.",
      category: "events",
      audience: "blocks",
      blockIds: [blockLakeviewBId],
      published: true,
    },
    emergencyTank: {
      id: noticeId("emergency-tank"),
      title: "Emergency: water tank cleaning",
      body: "The overhead water tank will be cleaned today between 4 pm and 6 pm. Supply will resume immediately afterwards.",
      category: "emergency",
      audience: "all",
      blockIds: [] as string[],
      published: true,
    },
    agm: {
      id: noticeId("agm"),
      title: "Annual general body meeting",
      body: "The annual general body meeting will be held in the community hall on the last Saturday of this month at 5 pm.",
      category: "general",
      audience: "all",
      blockIds: [] as string[],
      published: true,
    },
    draftHoli: {
      id: noticeId("draft-holi"),
      title: "Draft: Holi celebration",
      body: "A Holi celebration is being planned for the clubhouse lawn. Details will be shared after the committee meeting.",
      category: "events",
      audience: "all",
      blockIds: [] as string[],
      published: false,
    },
  },
  files: {
    complaintPhoto: {
      id: seedUuid("file:complaint:kitchen-sink"),
      filename: "kitchen-sink-leak.png",
      mime: "image/png",
    },
    liftPdf: {
      id: seedUuid("file:notice:lift-service"),
      filename: "lift-service-notice.pdf",
      mime: "application/pdf",
    },
    eventJpeg: {
      id: seedUuid("file:notice:block-b-evening"),
      filename: "community-evening.jpg",
      mime: "image/jpeg",
    },
  },
} as const;

export interface SeedOptions {
  now?: Date;
  passwordHash?: string;
}

interface TimelineStep {
  actorId: string;
  kind: string;
  body: string;
  createdAt: Date;
}

interface ComplaintFixture {
  id: string;
  societyId: string;
  authorId: string;
  flatId: string;
  category: string;
  description: string;
  priority: string;
  status: string;
  staffId: string | null;
  resolution: string | null;
  createdAt: Date;
  updatedAt: Date;
  steps: TimelineStep[];
}

/** Deterministic harmless 320x200 PNG gradient for the demo complaint photo. */
async function generatePng(): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  const width = 320;
  const height = 200;
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 3;
      raw[offset] = 150 + Math.floor((x / width) * 80);
      raw[offset + 1] = 170 + Math.floor((y / height) * 60);
      raw[offset + 2] = 190;
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Deterministic harmless 64x64 JPEG for the demo notice attachment. */
async function generateJpeg(): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  const size = 64;
  const raw = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 3;
      raw[offset] = 60 + Math.floor((x / size) * 120);
      raw[offset + 1] = 110 + Math.floor((y / size) * 90);
      raw[offset + 2] = 160;
    }
  }
  return sharp(raw, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 80 })
    .toBuffer();
}

/** Deterministic PDF with no timestamp metadata. */
async function generatePdf(title: string, lines: string[]): Promise<Buffer> {
  const pdfLibModule = await import("pdf-lib");
  const pdfLib =
    (pdfLibModule as unknown as { default?: typeof pdfLibModule }).default ?? pdfLibModule;
  const { PDFDocument, StandardFonts } = pdfLib;
  const document = await PDFDocument.create({ updateMetadata: false });
  document.setTitle(title);
  document.setAuthor("Courtyard");
  document.setSubject(title);
  document.setCreator("Courtyard seed");
  document.setProducer("Courtyard seed");
  const page = document.addPage([595.28, 841.89]);
  const headingFont = await document.embedFont(StandardFonts.HelveticaBold);
  const bodyFont = await document.embedFont(StandardFonts.Helvetica);
  page.drawText(title, { x: 50, y: 780, size: 18, font: headingFont });
  lines.forEach((line, index) => {
    page.drawText(line, { x: 50, y: 744 - index * 20, size: 11, font: bodyFont });
  });
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

/**
 * Insert the deterministic demo catalogue. All writes use `ON CONFLICT DO NOTHING`,
 * every timestamp derives from `opts.now`, and existing rows are preserved.
 */
export async function seedDatabase(
  pool: Pool,
  opts: SeedOptions = {},
): Promise<{ inserted: boolean; now: Date }> {
  const now = opts.now ?? new Date();
  const nowMs = now.getTime();
  const minutes = (offset: number) => new Date(nowMs + offset * 60_000);
  const hours = (offset: number) => new Date(nowMs + offset * 3_600_000);
  const days = (offset: number) => new Date(nowMs + offset * 86_400_000);
  const shiftMs = (date: Date, ms: number) => new Date(date.getTime() + ms);
  const shiftMin = (date: Date, offset: number) => shiftMs(date, offset * 60_000);
  const shiftHour = (date: Date, offset: number) => shiftMs(date, offset * 3_600_000);
  const shiftDay = (date: Date, offset: number) => shiftMs(date, offset * 86_400_000);

  const { admin, mira, devika, rohan, arjun, neha, kabir, other } = SEED.users;
  const { samRoy, lathaMenon, imranAli, raviKumar, priyaDas } = SEED.staff;
  const occupancyStart = days(-60);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const passwordHash = opts.passwordHash ?? (await hashPassword(DEMO_PASSWORD));
    let inserted = false;
    const run = async (sql: string, params: unknown[]): Promise<void> => {
      const result = await client.query(sql, params);
      if ((result.rowCount ?? 0) > 0) inserted = true;
    };

    for (const society of Object.values(SEED.societies)) {
      await run(
        "INSERT INTO societies (id, name, address, timezone, version) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING",
        [society.id, society.name, society.address, society.timezone, society.version],
      );
    }

    for (const block of Object.values(SEED.blocks)) {
      await run(
        "INSERT INTO blocks (id, society_id, name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [block.id, block.societyId, block.name],
      );
    }

    for (const flat of Object.values(SEED.flats)) {
      await run(
        "INSERT INTO flats (id, society_id, block_id, label) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
        [flat.id, flat.societyId, flat.blockId, flat.label],
      );
    }

    for (const user of Object.values(SEED.users)) {
      await run(
        `INSERT INTO users (id, society_id, name, email, password_hash, role, occupancy_start, flat_id, active, version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, 1) ON CONFLICT DO NOTHING`,
        [
          user.id,
          user.societyId,
          user.name,
          user.email,
          passwordHash,
          user.role,
          occupancyStart,
          user.flatId,
        ],
      );
    }

    for (const member of Object.values(SEED.staff)) {
      await run(
        "INSERT INTO staff (id, society_id, name, trade, active) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING",
        [member.id, member.societyId, member.name, member.trade, member.active],
      );
    }

    const expectedMeera = hours(-24);
    const enteredMeera = shiftMin(expectedMeera, 5);
    const expectedSana = hours(-48);
    const enteredSana = shiftMin(expectedSana, 10);
    const expectedAman = days(1);
    const visitRows = [
      {
        ...SEED.visits.devPatel,
        societyId: lakeviewId,
        createdAt: minutes(-4),
        expectedAt: minutes(-2),
        expiresAt: minutes(8),
        decidedAt: null,
        enteredAt: null,
        exitedAt: null,
      },
      {
        ...SEED.visits.nilaShah,
        societyId: lakeviewId,
        createdAt: minutes(-10),
        expectedAt: minutes(15),
        expiresAt: shiftHour(minutes(15), 2),
        decidedAt: minutes(-5),
        enteredAt: null,
        exitedAt: null,
      },
      {
        ...SEED.visits.ariRoy,
        societyId: lakeviewId,
        createdAt: minutes(-75),
        expectedAt: days(3),
        expiresAt: shiftHour(days(3), 2),
        decidedAt: minutes(-60),
        enteredAt: null,
        exitedAt: null,
      },
      {
        ...SEED.visits.kabirGuest,
        societyId: lakeviewId,
        createdAt: minutes(-90),
        expectedAt: minutes(-60),
        expiresAt: minutes(60),
        decidedAt: minutes(-70),
        enteredAt: minutes(-40),
        exitedAt: null,
      },
      {
        ...SEED.visits.meeraIyer,
        societyId: lakeviewId,
        createdAt: shiftMin(expectedMeera, -30),
        expectedAt: expectedMeera,
        expiresAt: shiftHour(expectedMeera, 2),
        decidedAt: shiftMin(expectedMeera, -10),
        enteredAt: enteredMeera,
        exitedAt: shiftMin(enteredMeera, 50),
      },
      {
        ...SEED.visits.unknownCaller,
        societyId: lakeviewId,
        createdAt: minutes(-36),
        expectedAt: minutes(-30),
        expiresAt: minutes(-20),
        decidedAt: minutes(-25),
        enteredAt: null,
        exitedAt: null,
      },
      {
        ...SEED.visits.lateCourier,
        societyId: lakeviewId,
        createdAt: minutes(-126),
        expectedAt: minutes(-120),
        expiresAt: minutes(-110),
        decidedAt: null,
        enteredAt: null,
        exitedAt: null,
      },
      {
        ...SEED.visits.expiredGuest,
        societyId: lakeviewId,
        createdAt: shiftMin(hours(-3), -15),
        expectedAt: hours(-3),
        expiresAt: hours(-1),
        decidedAt: shiftMin(hours(-3), -5),
        enteredAt: null,
        exitedAt: null,
      },
      {
        ...SEED.visits.sanaKapoor,
        societyId: lakeviewId,
        createdAt: shiftHour(expectedSana, -1),
        expectedAt: expectedSana,
        expiresAt: shiftHour(expectedSana, 2),
        decidedAt: shiftMin(expectedSana, -15),
        enteredAt: enteredSana,
        exitedAt: shiftMin(enteredSana, 40),
      },
      {
        ...SEED.visits.amanVerma,
        societyId: lakeviewId,
        createdAt: minutes(-130),
        expectedAt: expectedAman,
        expiresAt: shiftHour(expectedAman, 2),
        decidedAt: minutes(-120),
        enteredAt: null,
        exitedAt: null,
      },
    ];
    for (const visit of visitRows) {
      await run(
        `INSERT INTO visits (id, society_id, flat_id, created_by, visitor_name, mobile, purpose, source, status,
           created_at, expected_at, expires_at, decided_by, decided_at, entered_at, exited_at, version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 1)
         ON CONFLICT DO NOTHING`,
        [
          visit.id,
          visit.societyId,
          visit.flatId,
          visit.createdBy,
          visit.visitorName,
          visit.mobile,
          visit.purpose,
          visit.source,
          visit.status,
          visit.createdAt,
          visit.expectedAt,
          visit.expiresAt,
          visit.decidedBy,
          visit.decidedAt,
          visit.enteredAt,
          visit.exitedAt,
        ],
      );
    }

    const step = (actorId: string, kind: string, body: string, createdAt: Date): TimelineStep => ({
      actorId,
      kind,
      body,
      createdAt,
    });

    const sink = SEED.complaints.leakingSink;
    const sinkStart = days(-10);
    const sinkResolvedAt = shiftDay(sinkStart, 1);
    const drain = SEED.complaints.bathroomDrain;
    const drainStart = days(-9);
    const drainResolvedAt = shiftDay(drainStart, 1);
    const socket = SEED.complaints.kitchenSocket;
    const socketStart = days(-8);
    const poolComplaint = SEED.complaints.poolGate;
    const poolStart = days(-12);
    const poolResolvedAt = shiftDay(poolStart, 2);
    const intercom = SEED.complaints.intercom;
    const intercomStart = days(-4);
    const tiles = SEED.complaints.floorTiles;
    const tilesStart = days(-6);
    const garbage = SEED.complaints.garbageBins;
    const garbageStart = days(-5);
    const fan = SEED.complaints.fanSparks;
    const fanStart = days(-1);
    const noticeBoard = SEED.complaints.noticeBoard;
    const noticeBoardStart = days(-7);
    const gateComplaint = SEED.complaints.sideGate;
    const gateStart = days(-11);
    const sensor = SEED.complaints.parkingSensor;
    const sensorStart = hours(-18);
    const balcony = SEED.complaints.balconyTap;
    const balconyStart = days(-2);
    const staircase = SEED.complaints.staircase;
    const staircaseStart = days(-3);
    const hillparkTap = SEED.complaints.hillparkGardenTap;
    const hillparkStart = days(-2);

    const complaintFixtures: ComplaintFixture[] = [
      {
        id: sink.id,
        societyId: lakeviewId,
        authorId: mira.id,
        flatId: flatA402Id,
        category: "plumbing",
        description: sink.description,
        priority: "high",
        status: "closed",
        staffId: raviKumar.id,
        resolution: sink.resolution,
        createdAt: sinkStart,
        updatedAt: shiftDay(sinkStart, 2),
        steps: [
          step(mira.id, "created", "Complaint created: kitchen sink leak reported.", sinkStart),
          step(admin.id, "assignment", "Assigned to Sam Roy.", shiftMin(sinkStart, 30)),
          step(admin.id, "priority", "Priority changed to high.", shiftMin(sinkStart, 60)),
          step(
            admin.id,
            "assignment",
            "Reassigned from Sam Roy to Ravi Kumar.",
            shiftMin(sinkStart, 120),
          ),
          step(admin.id, "status", "Status changed to in_progress.", shiftMin(sinkStart, 180)),
          step(
            mira.id,
            "comment",
            "Water is still dripping under the cabinet.",
            shiftMin(sinkStart, 240),
          ),
          step(admin.id, "status", `Marked resolved: ${sink.resolution}`, sinkResolvedAt),
          step(
            mira.id,
            "feedback",
            "Thank you, the leak has stopped.",
            shiftHour(sinkResolvedAt, 1),
          ),
          step(admin.id, "status", "Closed after resident feedback.", shiftDay(sinkStart, 2)),
        ],
      },
      {
        id: balcony.id,
        societyId: lakeviewId,
        authorId: devika.id,
        flatId: flatA402Id,
        category: "plumbing",
        description: balcony.description,
        priority: "normal",
        status: "open",
        staffId: null,
        resolution: null,
        createdAt: balconyStart,
        updatedAt: balconyStart,
        steps: [
          step(devika.id, "created", "Complaint created: balcony tap dripping.", balconyStart),
        ],
      },
      {
        id: fan.id,
        societyId: lakeviewId,
        authorId: rohan.id,
        flatId: flatB201Id,
        category: "electrical",
        description: fan.description,
        priority: "urgent",
        status: "open",
        staffId: null,
        resolution: null,
        createdAt: fanStart,
        updatedAt: shiftMin(fanStart, 10),
        steps: [
          step(rohan.id, "created", "Complaint created: bedroom ceiling fan sparks.", fanStart),
          step(admin.id, "priority", "Priority changed to urgent.", shiftMin(fanStart, 10)),
        ],
      },
      {
        id: intercom.id,
        societyId: lakeviewId,
        authorId: arjun.id,
        flatId: flatA401Id,
        category: "security",
        description: intercom.description,
        priority: "high",
        status: "assigned",
        staffId: priyaDas.id,
        resolution: null,
        createdAt: intercomStart,
        updatedAt: shiftMin(intercomStart, 30),
        steps: [
          step(arjun.id, "created", "Complaint created: main gate intercom issue.", intercomStart),
          step(admin.id, "priority", "Priority changed to high.", shiftMin(intercomStart, 15)),
          step(admin.id, "assignment", "Assigned to Priya Das.", shiftMin(intercomStart, 30)),
        ],
      },
      {
        id: staircase.id,
        societyId: lakeviewId,
        authorId: neha.id,
        flatId: flatA403Id,
        category: "housekeeping",
        description: staircase.description,
        priority: "normal",
        status: "open",
        staffId: null,
        resolution: null,
        createdAt: staircaseStart,
        updatedAt: staircaseStart,
        steps: [
          step(
            neha.id,
            "created",
            "Complaint created: third floor staircase not cleaned.",
            staircaseStart,
          ),
        ],
      },
      {
        id: tiles.id,
        societyId: lakeviewId,
        authorId: arjun.id,
        flatId: flatA401Id,
        category: "maintenance",
        description: tiles.description,
        priority: "high",
        status: "in_progress",
        staffId: raviKumar.id,
        resolution: null,
        createdAt: tilesStart,
        updatedAt: shiftMin(tilesStart, 240),
        steps: [
          step(arjun.id, "created", "Complaint created: loose corridor floor tiles.", tilesStart),
          step(admin.id, "priority", "Priority changed to high.", shiftMin(tilesStart, 20)),
          step(admin.id, "assignment", "Assigned to Ravi Kumar.", shiftMin(tilesStart, 60)),
          step(admin.id, "status", "Status changed to in_progress.", shiftMin(tilesStart, 240)),
        ],
      },
      {
        id: noticeBoard.id,
        societyId: lakeviewId,
        authorId: kabir.id,
        flatId: flatB202Id,
        category: "maintenance",
        description: noticeBoard.description,
        priority: "low",
        status: "open",
        staffId: null,
        resolution: null,
        createdAt: noticeBoardStart,
        updatedAt: shiftMin(noticeBoardStart, 10),
        steps: [
          step(
            kabir.id,
            "created",
            "Complaint created: cracked lobby notice board.",
            noticeBoardStart,
          ),
          step(admin.id, "priority", "Priority changed to low.", shiftMin(noticeBoardStart, 10)),
        ],
      },
      {
        id: socket.id,
        societyId: lakeviewId,
        authorId: mira.id,
        flatId: flatA402Id,
        category: "electrical",
        description: socket.description,
        priority: "normal",
        status: "resolved",
        staffId: lathaMenon.id,
        resolution: socket.resolution,
        createdAt: socketStart,
        updatedAt: shiftDay(socketStart, 1),
        steps: [
          step(mira.id, "created", "Complaint created: loose kitchen power socket.", socketStart),
          step(admin.id, "assignment", "Assigned to Latha Menon.", shiftMin(socketStart, 30)),
          step(admin.id, "status", "Status changed to in_progress.", shiftMin(socketStart, 120)),
          step(
            admin.id,
            "status",
            `Marked resolved: ${socket.resolution}`,
            shiftDay(socketStart, 1),
          ),
        ],
      },
      {
        id: drain.id,
        societyId: lakeviewId,
        authorId: neha.id,
        flatId: flatA403Id,
        category: "plumbing",
        description: drain.description,
        priority: "urgent",
        status: "closed",
        staffId: samRoy.id,
        resolution: drain.resolution,
        createdAt: drainStart,
        updatedAt: shiftDay(drainStart, 2),
        steps: [
          step(neha.id, "created", "Complaint created: blocked bathroom drain.", drainStart),
          step(admin.id, "priority", "Priority changed to urgent.", shiftMin(drainStart, 10)),
          step(admin.id, "assignment", "Assigned to Sam Roy.", shiftMin(drainStart, 25)),
          step(admin.id, "status", "Status changed to in_progress.", shiftMin(drainStart, 120)),
          step(
            neha.id,
            "comment",
            "Water is still draining slowly after the first attempt.",
            shiftMin(drainStart, 300),
          ),
          step(admin.id, "status", `Marked resolved: ${drain.resolution}`, drainResolvedAt),
          step(
            neha.id,
            "feedback",
            "Drain is clear now, thank you.",
            shiftHour(drainResolvedAt, 2),
          ),
          step(admin.id, "status", "Closed after resident feedback.", shiftDay(drainStart, 2)),
        ],
      },
      {
        id: gateComplaint.id,
        societyId: lakeviewId,
        authorId: kabir.id,
        flatId: flatB202Id,
        category: "security",
        description: gateComplaint.description,
        priority: "low",
        status: "open",
        staffId: null,
        resolution: null,
        createdAt: gateStart,
        updatedAt: shiftMin(gateStart, 10),
        steps: [
          step(kabir.id, "created", "Complaint created: side gate latch issue.", gateStart),
          step(admin.id, "priority", "Priority changed to low.", shiftMin(gateStart, 10)),
        ],
      },
      {
        id: garbage.id,
        societyId: lakeviewId,
        authorId: neha.id,
        flatId: flatA403Id,
        category: "housekeeping",
        description: garbage.description,
        priority: "normal",
        status: "in_progress",
        staffId: imranAli.id,
        resolution: null,
        createdAt: garbageStart,
        updatedAt: shiftMin(garbageStart, 180),
        steps: [
          step(neha.id, "created", "Complaint created: overflowing garbage bins.", garbageStart),
          step(admin.id, "assignment", "Assigned to Imran Ali.", shiftMin(garbageStart, 20)),
          step(admin.id, "status", "Status changed to in_progress.", shiftMin(garbageStart, 180)),
        ],
      },
      {
        id: poolComplaint.id,
        societyId: lakeviewId,
        authorId: rohan.id,
        flatId: flatB201Id,
        category: "maintenance",
        description: poolComplaint.description,
        priority: "normal",
        status: "resolved",
        staffId: raviKumar.id,
        resolution: poolComplaint.resolution,
        createdAt: poolStart,
        updatedAt: shiftHour(poolResolvedAt, 3),
        steps: [
          step(rohan.id, "created", "Complaint created: rusted pool gate hinge.", poolStart),
          step(admin.id, "assignment", "Assigned to Ravi Kumar.", shiftMin(poolStart, 60)),
          step(admin.id, "status", "Status changed to in_progress.", shiftMin(poolStart, 300)),
          step(admin.id, "status", `Marked resolved: ${poolComplaint.resolution}`, poolResolvedAt),
          step(rohan.id, "feedback", "Gate opens smoothly now.", shiftHour(poolResolvedAt, 3)),
        ],
      },
      {
        id: sensor.id,
        societyId: lakeviewId,
        authorId: mira.id,
        flatId: flatA402Id,
        category: "security",
        description: sensor.description,
        priority: "high",
        status: "open",
        staffId: null,
        resolution: null,
        createdAt: sensorStart,
        updatedAt: shiftMin(sensorStart, 5),
        steps: [
          step(
            mira.id,
            "created",
            "Complaint created: parking gate remote sensor issue.",
            sensorStart,
          ),
          step(admin.id, "priority", "Priority changed to high.", shiftMin(sensorStart, 5)),
        ],
      },
      {
        id: hillparkTap.id,
        societyId: hillparkId,
        authorId: other.id,
        flatId: flatC101Id,
        category: "plumbing",
        description: hillparkTap.description,
        priority: "normal",
        status: "open",
        staffId: null,
        resolution: null,
        createdAt: hillparkStart,
        updatedAt: hillparkStart,
        steps: [
          step(
            other.id,
            "created",
            "Complaint created: garden tap leak near Block C.",
            hillparkStart,
          ),
        ],
      },
    ];

    for (const fixture of complaintFixtures) {
      await run(
        `INSERT INTO complaints (id, society_id, author_id, flat_id, category, description, priority, status,
           staff_id, resolution, version, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12) ON CONFLICT DO NOTHING`,
        [
          fixture.id,
          fixture.societyId,
          fixture.authorId,
          fixture.flatId,
          fixture.category,
          fixture.description,
          fixture.priority,
          fixture.status,
          fixture.staffId,
          fixture.resolution,
          fixture.createdAt,
          fixture.updatedAt,
        ],
      );
      for (const [index, update] of fixture.steps.entries()) {
        await run(
          `INSERT INTO updates (id, society_id, complaint_id, actor_id, kind, body, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
          [
            seedUuid(`update:${fixture.id}:${index}`),
            fixture.societyId,
            fixture.id,
            update.actorId,
            update.kind,
            update.body,
            update.createdAt,
          ],
        );
      }
    }

    const noticeRows = [
      {
        ...SEED.notices.waterSupply,
        societyId: lakeviewId,
        authorId: admin.id,
        createdAt: shiftHour(days(-3), -1),
        publishedAt: days(-3) as Date | null,
      },
      {
        ...SEED.notices.liftService,
        societyId: lakeviewId,
        authorId: admin.id,
        createdAt: shiftHour(days(-1), -2),
        publishedAt: days(-1) as Date | null,
      },
      {
        ...SEED.notices.blockBEvening,
        societyId: lakeviewId,
        authorId: admin.id,
        createdAt: shiftHour(days(-2), -3),
        publishedAt: days(-2) as Date | null,
      },
      {
        ...SEED.notices.emergencyTank,
        societyId: lakeviewId,
        authorId: admin.id,
        createdAt: hours(-5),
        publishedAt: hours(-4) as Date | null,
      },
      {
        ...SEED.notices.agm,
        societyId: lakeviewId,
        authorId: admin.id,
        createdAt: shiftHour(days(-5), -2),
        publishedAt: days(-5) as Date | null,
      },
      {
        ...SEED.notices.draftHoli,
        societyId: lakeviewId,
        authorId: admin.id,
        createdAt: hours(-6),
        publishedAt: null as Date | null,
      },
    ];
    for (const notice of noticeRows) {
      await run(
        `INSERT INTO notices (id, society_id, author_id, title, body, category, audience, version, created_at, published_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8, $9) ON CONFLICT DO NOTHING`,
        [
          notice.id,
          notice.societyId,
          notice.authorId,
          notice.title,
          notice.body,
          notice.category,
          notice.audience,
          notice.createdAt,
          notice.publishedAt,
        ],
      );
      for (const blockId of notice.blockIds) {
        await run(
          "INSERT INTO targets (society_id, notice_id, block_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
          [notice.societyId, notice.id, blockId],
        );
      }
    }

    await run(
      `INSERT INTO receipts (society_id, notice_id, user_id, version, read_at)
       VALUES ($1, $2, $3, 1, $4) ON CONFLICT DO NOTHING`,
      [lakeviewId, SEED.notices.waterSupply.id, mira.id, days(-2)],
    );

    const [complaintPng, liftPdf, eventJpeg] = await Promise.all([
      generatePng(),
      generatePdf("Lift service this Friday", [
        "Use lift 2 between 9 am and noon",
        "while the team services lift 1.",
        "",
        "Lakeview Residences maintenance team",
      ]),
      generateJpeg(),
    ]);
    const fileRows = [
      {
        id: SEED.files.complaintPhoto.id,
        complaintId: SEED.complaints.leakingSink.id,
        noticeId: null as string | null,
        filename: SEED.files.complaintPhoto.filename,
        mime: SEED.files.complaintPhoto.mime,
        content: complaintPng,
      },
      {
        id: SEED.files.liftPdf.id,
        complaintId: null as string | null,
        noticeId: SEED.notices.liftService.id,
        filename: SEED.files.liftPdf.filename,
        mime: SEED.files.liftPdf.mime,
        content: liftPdf,
      },
      {
        id: SEED.files.eventJpeg.id,
        complaintId: null as string | null,
        noticeId: SEED.notices.blockBEvening.id,
        filename: SEED.files.eventJpeg.filename,
        mime: SEED.files.eventJpeg.mime,
        content: eventJpeg,
      },
    ];
    for (const file of fileRows) {
      await run(
        `INSERT INTO files (id, society_id, complaint_id, notice_id, filename, mime, content)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
        [
          file.id,
          lakeviewId,
          file.complaintId,
          file.noticeId,
          file.filename,
          file.mime,
          file.content,
        ],
      );
    }

    await client.query("COMMIT");
    return { inserted, now };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve the original seed error.
    }
    throw error;
  } finally {
    client.release();
  }
}
