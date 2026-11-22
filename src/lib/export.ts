import { DOCK, DOCS, OUTSIDE, SAFETY, TRIAL, titleFor } from "@/lib/catalog";
import {
  blankBoat,
  boatTitle,
  driveLabel,
  emptyPerson,
  formatAddress,
  helmLabel,
  type Boat,
  type CaptainMode,
  type DocItem,
  type DocStatus,
  type DriveType,
  type Gear,
  type GearGroup,
  type Helm,
  type HelmSpot,
  type Mark,
  type MarkItem,
  type Person,
} from "@/lib/types";

const FORMAT = "yacht-pad.boat";
const LEGACY_FORMATS = ["yacht-pro.boat", "yacht-broker-assistant.boat"];

function cell(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}

function row(section: string, field: string, value: string) {
  return [cell(section), cell(field), cell(value)].join(",");
}

function gearLine(gear: Gear) {
  return [driveLabel(gear.drive), gear.make, gear.model, gear.serial && `Serial ${gear.serial}`, gear.spec, gear.note]
    .filter(Boolean)
    .join(" · ");
}

function docLabel(status: DocStatus | undefined) {
  if (status === "have") return "Have it";
  if (status === "missing") return "Don't have it";
  if (status === "na") return "Not on this boat";
  return "Not filled in";
}

function markLabel(status: Mark | undefined) {
  if (status === "good") return "OK";
  if (status === "problem") return "Not OK";
  if (status === "skip") return "Skipped";
  return "Not filled in";
}

export function boatFilename(boat: Boat, ext: string) {
  const base = [boat.year, boat.make, boat.model].filter(Boolean).join("-") || "boat";
  const safe = base
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${safe || "boat"}-yacht-pad.${ext}`;
}

export function toCsv(boat: Boat) {
  const lines = ["Section,Field,Value"];
  const add = (section: string, field: string, value: string) => {
    if (value.trim()) lines.push(row(section, field, value.trim()));
  };

  add("Identity", "Year", boat.year);
  add("Identity", "Make", boat.make);
  add("Identity", "Model", boat.model);
  add("Identity", "Length", boat.length);
  add("Identity", "Location", boat.location);
  add("Identity", "HIN", boat.hin);

  add("Owner", "Name", boat.owner.name);
  add("Owner", "Phone", boat.owner.phone);
  add("Owner", "Email", boat.owner.email);
  add("Owner", "Mailing address", formatAddress(boat.owner));

  add("Captain", "Who", boat.captainMode === "owner" ? "Owner" : boat.captainMode === "other" ? "Someone else" : boat.captainMode === "unknown" ? "Unknown" : "");
  add("Captain", "Name", boat.captain.name);
  add("Captain", "Phone", boat.captain.phone);
  add("Captain", "Email", boat.captain.email);
  add("Captain", "Mailing address", formatAddress(boat.captain));

  for (const doc of DOCS) {
    const item = boat.docs[doc.id];
    add("Papers", doc.title, item ? docLabel(item.status) : "");
    add("Papers", `${doc.title} note`, item?.note ?? "");
  }

  const marks = (section: string, list: { id: string; title: string }[], bag: Record<string, MarkItem>) => {
    for (const item of list) {
      const saved = bag[item.id];
      add(section, item.title, saved ? markLabel(saved.status) : "");
      add(section, `${item.title} note`, saved?.note ?? "");
    }
  };

  marks("Walk around", OUTSIDE, boat.outside);
  for (const engine of boat.engines) add("Engines", engine.name, gearLine(engine));
  (boat.helms ?? []).forEach((helm, index) => {
    add("Helm stations", helmLabel(helm.spot) || `Helm ${index + 1}`, helm.note || "Saved");
  });
  add("Generator", "On this boat", boat.generator === "yes" ? "Yes" : boat.generator === "none" ? "No" : "");
  if (boat.generatorGear) add("Generator", boat.generatorGear.name || "Generator", gearLine(boat.generatorGear));
  for (const item of boat.gear) add("Equipment", item.name || item.group, gearLine(item));
  marks("Safety", SAFETY, boat.safety);
  marks("Pre-sea trial", DOCK, boat.dock);
  marks("Sea trial", TRIAL, boat.trial);
  add("Sea trial", "Notes", boat.trialNote);

  return lines.join("\n");
}

function publicGear(gear: Gear) {
  return {
    name: gear.name,
    group: gear.group,
    make: gear.make,
    model: gear.model,
    serial: gear.serial,
    spec: gear.spec,
    note: gear.note,
    drive: gear.drive || "",
  };
}

export function toJson(boat: Boat) {
  const profile: Boat = { ...boat, practice: false };
  return JSON.stringify(
    {
      format: FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      boat: {
        identity: {
          year: boat.year,
          make: boat.make,
          model: boat.model,
          length: boat.length,
          location: boat.location,
          hin: boat.hin,
        },
        owner: boat.owner,
        captain: {
          mode: boat.captainMode,
          ...boat.captain,
        },
        documents: DOCS.map((doc) => ({
          id: doc.id,
          title: doc.title,
          status: boat.docs[doc.id]?.status ?? "open",
          note: boat.docs[doc.id]?.note ?? "",
        })),
        walkAround: OUTSIDE.map((item) => ({
          id: item.id,
          title: item.title,
          status: boat.outside[item.id]?.status ?? "open",
          note: boat.outside[item.id]?.note ?? "",
        })),
        engines: boat.engines.map(publicGear),
        helms: (boat.helms ?? []).map((helm) => ({
          spot: helm.spot,
          name: helmLabel(helm.spot),
          note: helm.note,
        })),
        generator:
          boat.generator === "yes"
            ? { present: true, ...(boat.generatorGear ? publicGear(boat.generatorGear) : {}) }
            : { present: boat.generator === "none" ? false : null },
        equipment: boat.gear.map(publicGear),
        safety: SAFETY.map((item) => ({
          id: item.id,
          title: item.title,
          status: boat.safety[item.id]?.status ?? "open",
          note: boat.safety[item.id]?.note ?? "",
        })),
        preSeaTrial: DOCK.map((item) => ({
          id: item.id,
          title: item.title,
          status: boat.dock[item.id]?.status ?? "open",
          note: boat.dock[item.id]?.note ?? "",
        })),
        seaTrial: {
          checks: TRIAL.map((item) => ({
            id: item.id,
            title: item.title,
            status: boat.trial[item.id]?.status ?? "open",
            note: boat.trial[item.id]?.note ?? "",
          })),
          notes: boat.trialNote,
        },
      },
      profile,
    },
    null,
    2,
  );
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asPerson(value: unknown): Person {
  const person = emptyPerson();
  if (!value || typeof value !== "object") return person;
  const record = value as Record<string, unknown>;
  person.name = asString(record.name);
  person.phone = asString(record.phone);
  person.email = asString(record.email);
  person.street = asString(record.street);
  person.city = asString(record.city);
  person.state = asString(record.state);
  person.zip = asString(record.zip);
  return person;
}

function asGear(value: unknown, fallbackGroup: GearGroup): Gear | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const group = asString(record.group);
  return {
    id: asString(record.id) || crypto.randomUUID(),
    group:
      group === "engine" || group === "generator" || group === "electronics" || group === "electrical"
        ? group
        : fallbackGroup,
    name: asString(record.name),
    make: asString(record.make),
    model: asString(record.model),
    serial: asString(record.serial),
    spec: asString(record.spec),
    note: asString(record.note),
    photoId: asString(record.photoId) || undefined,
    drive: asDrive(record.drive),
  };
}

function asDrive(value: unknown): DriveType {
  if (value === "outboard" || value === "inboard" || value === "io" || value === "airboat" || value === "jet" || value === "") {
    return value;
  }
  return "";
}

function asSpot(value: unknown): HelmSpot {
  if (value === "main" || value === "flybridge" || value === "tower" || value === "cockpit" || value === "lower" || value === "other" || value === "") {
    return value;
  }
  return "";
}

function asHelm(value: unknown): Helm | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  return {
    id: asString(record.id) || crypto.randomUUID(),
    spot: asSpot(record.spot),
    note: asString(record.note),
  };
}

function asDocBag(value: unknown): Record<string, DocItem> {
  if (!value || typeof value !== "object") return {};
  const bag: Record<string, DocItem> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const status = record.status;
    if (status !== "open" && status !== "have" && status !== "missing" && status !== "na") continue;
    bag[key] = { status, note: asString(record.note) };
  }
  return bag;
}

function asMarkBag(value: unknown): Record<string, MarkItem> {
  if (!value || typeof value !== "object") return {};
  const bag: Record<string, MarkItem> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const status = record.status;
    if (status !== "open" && status !== "good" && status !== "problem" && status !== "skip") continue;
    bag[key] = { status, note: asString(record.note) };
  }
  return bag;
}

function asMode(value: unknown): CaptainMode {
  if (value === "owner" || value === "other" || value === "unknown" || value === "") return value;
  return "";
}

export function parseBoatFile(text: string): Boat | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const root = parsed as Record<string, unknown>;
  const profile = root.profile;
  if (profile && typeof profile === "object") {
    const record = profile as Record<string, unknown>;
    if (typeof record.year !== "string" && typeof record.make !== "string") return null;
    const boat = blankBoat();
    boat.practice = false;
    boat.year = asString(record.year);
    boat.make = asString(record.make);
    boat.model = asString(record.model);
    boat.length = asString(record.length);
    boat.location = asString(record.location);
    boat.hin = asString(record.hin);
    boat.owner = asPerson(record.owner);
    boat.captainMode = asMode(record.captainMode);
    boat.captain = asPerson(record.captain);
    boat.engineCount = typeof record.engineCount === "number" ? record.engineCount : null;
    boat.helmCount = typeof record.helmCount === "number" ? record.helmCount : null;
    boat.helms = Array.isArray(record.helms)
      ? record.helms.map((item) => asHelm(item)).filter((item): item is Helm => item !== null)
      : [];
    boat.generator = record.generator === "yes" || record.generator === "none" ? record.generator : "unknown";
    boat.generatorGear = asGear(record.generatorGear, "generator");
    boat.engines = Array.isArray(record.engines)
      ? record.engines.map((item) => asGear(item, "engine")).filter((item): item is Gear => item !== null)
      : [];
    boat.gear = Array.isArray(record.gear)
      ? record.gear.map((item) => asGear(item, "other")).filter((item): item is Gear => item !== null)
      : [];
    boat.docs = asDocBag(record.docs);
    boat.outside = asMarkBag(record.outside);
    boat.safety = asMarkBag(record.safety);
    boat.dock = asMarkBag(record.dock);
    boat.trial = asMarkBag(record.trial);
    boat.trialNote = asString(record.trialNote);
    boat.cursor = "done";
    return boat;
  }

  if ((root.format !== FORMAT && !LEGACY_FORMATS.includes(String(root.format))) || !root.boat || typeof root.boat !== "object") return null;
  const source = root.boat as Record<string, unknown>;
  const identity = (source.identity ?? {}) as Record<string, unknown>;
  const boat = blankBoat();
  boat.year = asString(identity.year);
  boat.make = asString(identity.make);
  boat.model = asString(identity.model);
  boat.length = asString(identity.length);
  boat.location = asString(identity.location);
  boat.hin = asString(identity.hin);
  boat.owner = asPerson(source.owner);
  const captain = (source.captain ?? {}) as Record<string, unknown>;
  boat.captainMode = asMode(captain.mode);
  boat.captain = asPerson(captain);
  boat.cursor = "done";
  return boat;
}

export function summaryLines(boat: Boat) {
  return [
    boatTitle(boat),
    boat.location,
    boat.owner.name && `Owner: ${boat.owner.name}`,
    boat.owner.phone,
    boat.owner.email,
  ].filter(Boolean);
}

export function sectionTitle(bucket: "outside" | "safety" | "dock" | "trial", id: string) {
  const list = bucket === "outside" ? OUTSIDE : bucket === "safety" ? SAFETY : bucket === "dock" ? DOCK : TRIAL;
  return titleFor(list, id);
}
