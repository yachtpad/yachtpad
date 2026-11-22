export type DocStatus = "open" | "have" | "missing" | "na";
export type Mark = "open" | "good" | "problem" | "skip";
export type CaptainMode = "" | "owner" | "other" | "unknown";
export type GearGroup = "engine" | "generator" | "electronics" | "electrical" | "other";
export type DriveType = "" | "outboard" | "inboard" | "io" | "airboat" | "jet";
export type HelmSpot = "" | "main" | "flybridge" | "tower" | "cockpit" | "lower" | "other";

export const DRIVES: { id: Exclude<DriveType, "">; label: string }[] = [
  { id: "outboard", label: "Outboard" },
  { id: "inboard", label: "Inboard" },
  { id: "io", label: "I/O" },
  { id: "airboat", label: "Airboat" },
  { id: "jet", label: "Jet drive" },
];

export const HELM_SPOTS: { id: Exclude<HelmSpot, "">; label: string }[] = [
  { id: "main", label: "Main helm" },
  { id: "flybridge", label: "Flybridge" },
  { id: "tower", label: "Tower" },
  { id: "cockpit", label: "Cockpit" },
  { id: "lower", label: "Lower station" },
  { id: "other", label: "Other" },
];

export function driveLabel(drive: DriveType | undefined) {
  return DRIVES.find((item) => item.id === drive)?.label ?? "";
}

export function helmLabel(spot: HelmSpot | undefined) {
  return HELM_SPOTS.find((item) => item.id === spot)?.label ?? "";
}

export type Person = {
  name: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  state: string;
  zip: string;
};

export type Gear = {
  id: string;
  group: GearGroup;
  name: string;
  make: string;
  model: string;
  serial: string;
  spec: string;
  note: string;
  photoId?: string;
  drive?: DriveType;
};

export type Helm = {
  id: string;
  spot: HelmSpot;
  note: string;
};

export type DocItem = { status: DocStatus; note: string };
export type MarkItem = { status: Mark; note: string };

export type Boat = {
  id: string;
  practice: boolean;
  createdAt: number;
  updatedAt: number;
  cursor: string;
  year: string;
  make: string;
  model: string;
  length: string;
  location: string;
  hin: string;
  hinPhotoId?: string;
  owner: Person;
  captainMode: CaptainMode;
  captain: Person;
  engineCount: number | null;
  generator: "unknown" | "none" | "yes";
  generatorGear: Gear | null;
  engines: Gear[];
  gear: Gear[];
  helmCount: number | null;
  helms: Helm[];
  docs: Record<string, DocItem>;
  outside: Record<string, MarkItem>;
  safety: Record<string, MarkItem>;
  dock: Record<string, MarkItem>;
  trial: Record<string, MarkItem>;
  trialNote: string;
};

export function emptyPerson(): Person {
  return { name: "", phone: "", email: "", street: "", city: "", state: "", zip: "" };
}

export function blankBoat(id?: string): Boat {
  const now = Date.now();
  return {
    id: id ?? crypto.randomUUID(),
    practice: false,
    createdAt: now,
    updatedAt: now,
    cursor: "boat-year",
    year: "",
    make: "",
    model: "",
    length: "",
    location: "",
    hin: "",
    owner: emptyPerson(),
    captainMode: "",
    captain: emptyPerson(),
    engineCount: null,
    generator: "unknown",
    generatorGear: null,
    engines: [],
    gear: [],
    helmCount: null,
    helms: [],
    docs: {},
    outside: {},
    safety: {},
    dock: {},
    trial: {},
    trialNote: "",
  };
}

export function boatTitle(boat: Boat) {
  const named = [boat.year, boat.make, boat.model].filter(Boolean).join(" ");
  return named || "New boat";
}

export function formatAddress(person: Person) {
  const cityLine = [person.city, person.state].filter(Boolean).join(", ");
  const last = [cityLine, person.zip].filter(Boolean).join(" ");
  return [person.street, last].filter(Boolean).join(", ");
}
