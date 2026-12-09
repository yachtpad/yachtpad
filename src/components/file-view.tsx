import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { DOCK, DOCS, OUTSIDE, SAFETY, TRIAL } from "@/lib/catalog";
import { boatFilename, toCsv, toJson } from "@/lib/export";
import { loadPhoto } from "@/lib/photos";
import { boatTitle, driveLabel, formatAddress, helmLabel, type Boat, type DocItem, type Gear, type MarkItem } from "@/lib/types";
import { BrandKicker } from "@/components/home-link";
import { Button, Stack, TextButton } from "@/components/ui";

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function ExportActions({ boat }: { boat: Boat }) {
  const [message, setMessage] = useState("");

  async function saveOrShare() {
    const name = boatFilename(boat, "json");
    const file = new File([toJson(boat)], name, { type: "application/json" });
    try {
      if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: boatTitle(boat) });
        setMessage("Share sheet opened.");
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    download(name, toJson(boat), "application/json");
    setMessage("Boat file saved on this device.");
  }

  return (
    <Stack>
      <Button onClick={() => void saveOrShare()}>Save or share this boat</Button>
      <Button
        tone="quiet"
        onClick={() => {
          download(boatFilename(boat, "csv"), toCsv(boat), "text/csv");
          setMessage("Spreadsheet saved.");
        }}
      >
        Download spreadsheet
      </Button>
      <Button tone="quiet" onClick={() => window.print()}>
        Print or save PDF
      </Button>
      <p className="text-base text-pretty text-muted">
        Each boat is its own file. Use the spreadsheet in Excel, or the boat file to upload into other brokerage software.
      </p>
      {message ? <p className="text-base font-semibold text-tide">{message}</p> : null}
    </Stack>
  );
}

function docWord(item: DocItem | undefined) {
  if (!item || item.status === "open") return "Not filled in";
  if (item.status === "have") return "Have it";
  if (item.status === "missing") return "Don't have it";
  return "Not on this boat";
}

function markWord(item: MarkItem | undefined) {
  if (!item || item.status === "open") return "Not filled in";
  if (item.status === "good") return "OK";
  if (item.status === "problem") return "Not OK";
  return "Skipped";
}

function tone(word: string) {
  if (word === "Not OK" || word === "Don't have it") return "text-brass";
  if (word === "OK" || word === "Have it") return "text-tide";
  return "text-muted";
}

function PhotoThumb({ id }: { id?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!id) return;
    let live = true;
    loadPhoto(id)
      .then((value) => {
        if (live && value) setSrc(value);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);
  if (!src) return null;
  return <img src={src} alt="" className="mt-3 h-28 w-full rounded-xl object-cover" />;
}

function GearBlock({ gear }: { gear: Gear }) {
  const line = [driveLabel(gear.drive), gear.make, gear.model, gear.serial && `Serial ${gear.serial}`, gear.spec].filter(Boolean).join(" · ");
  return (
    <div className="rounded-2xl border border-line bg-card px-4 py-3">
      <p className="font-semibold">{gear.name || "Gear"}</p>
      {line ? <p className="text-base text-muted">{line}</p> : null}
      {gear.note ? <p className="text-base text-ink">{gear.note}</p> : null}
      <PhotoThumb id={gear.photoId} />
    </div>
  );
}

function Rows({
  rows,
}: {
  rows: { id: string; title: string; word: string; note: string }[];
}) {
  return (
    <ul className="grid gap-2">
      {rows.map((row) => (
        <li key={row.id} className="rounded-2xl border border-line bg-card px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-semibold">{row.title}</p>
            <p className={`shrink-0 text-sm font-semibold ${tone(row.word)}`}>{row.word}</p>
          </div>
          {row.note ? <p className="mt-1 text-base text-muted">{row.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}

export function FileView({
  boat,
  onSteps,
  onJump,
  onDelete,
}: {
  boat: Boat;
  onSteps: () => void;
  onJump: (stepId: string) => void;
  onDelete: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const captain =
    boat.captainMode === "owner"
      ? "The owner is the captain."
      : boat.captainMode === "unknown"
        ? "Captain not known yet."
        : boat.captainMode === "other"
          ? ""
          : "Captain not filled in.";

  return (
    <article>
      <header className="mb-8">
        <BrandKicker />
        <h1 className="mt-2 font-display text-4xl text-ink">{boatTitle(boat)}</h1>
        <p className="mt-2 text-lg text-muted">{boat.location || "Location not filled in"}</p>
        {boat.practice ? <p className="mt-2 text-sm font-semibold text-brass">Practice boat. You can delete it.</p> : null}
      </header>

      <div className="no-print mb-8">
        <ExportActions boat={boat} />
        <div className="mt-4">
          <TextButton onClick={onSteps}>Back to the steps</TextButton>
        </div>
      </div>

      <Section title="The boat" onChange={() => onJump("boat-year")}>
        <p>{[boat.length && `${boat.length} ft`, boat.hin && `HIN ${boat.hin}`].filter(Boolean).join(" · ") || "Details still open."}</p>
        <PhotoThumb id={boat.hinPhotoId} />
      </Section>

      <Section title="Owner" onChange={() => onJump("owner-name")}>
        <p className="font-semibold">{boat.owner.name || "Name not filled in"}</p>
        <p>{boat.owner.phone}</p>
        <p>{boat.owner.email}</p>
        <p>{formatAddress(boat.owner)}</p>
      </Section>

      <Section title="Captain" onChange={() => onJump("captain-who")}>
        {captain ? <p>{captain}</p> : null}
        {boat.captainMode === "other" ? (
          <>
            <p className="font-semibold">{boat.captain.name || "Name not filled in"}</p>
            <p>{boat.captain.phone}</p>
            <p>{boat.captain.email}</p>
            <p>{formatAddress(boat.captain)}</p>
          </>
        ) : null}
      </Section>

      <Section title="Papers" onChange={() => onJump("papers-intro")}>
        <Rows
          rows={DOCS.map((doc) => ({
            id: doc.id,
            title: doc.title,
            word: doc.id === "hin" && boat.hin ? `${docWord(boat.docs[doc.id])} · ${boat.hin}` : docWord(boat.docs[doc.id]),
            note: boat.docs[doc.id]?.note ?? "",
          }))}
        />
      </Section>

      <Section title="Walk around" onChange={() => onJump("outside-intro")}>
        <Rows
          rows={OUTSIDE.map((item) => ({
            id: item.id,
            title: item.title,
            word: markWord(boat.outside[item.id]),
            note: boat.outside[item.id]?.note ?? "",
          }))}
        />
      </Section>

      <Section title="Motors" onChange={() => onJump("motors-intro")}>
        {boat.engines.length === 0 ? <p className="text-muted">No motors saved yet.</p> : null}
        <div className="grid gap-2">
          {boat.engines.map((engine) => (
            <GearBlock key={engine.id} gear={engine} />
          ))}
        </div>
      </Section>

      <Section title="Helm stations" onChange={() => onJump("helm-count")}>
        {(boat.helms ?? []).length === 0 ? <p className="text-muted">No helm stations saved yet.</p> : null}
        <Rows
          rows={(boat.helms ?? []).map((helm, index) => ({
            id: helm.id,
            title: helmLabel(helm.spot) || `Helm ${index + 1}`,
            word: helm.spot ? "Saved" : "Not filled in",
            note: helm.note,
          }))}
        />
      </Section>

      <Section title="Generator" onChange={() => onJump("gen-ask")}>
        {boat.generator === "none" ? <p>No generator on this boat.</p> : null}
        {boat.generator === "unknown" ? <p className="text-muted">Not filled in.</p> : null}
        {boat.generatorGear ? <GearBlock gear={boat.generatorGear} /> : null}
      </Section>

      <Section title="Electronics and other gear" onChange={() => onJump("stickers")}>
        {boat.gear.length === 0 ? <p className="text-muted">No stickers saved yet.</p> : null}
        <div className="grid gap-2">
          {boat.gear.map((item) => (
            <GearBlock key={item.id} gear={item} />
          ))}
        </div>
      </Section>

      <Section title="Safety" onChange={() => onJump("safety-intro")}>
        <Rows
          rows={SAFETY.map((item) => ({
            id: item.id,
            title: item.title,
            word: markWord(boat.safety[item.id]),
            note: boat.safety[item.id]?.note ?? "",
          }))}
        />
      </Section>

      <Section title="Pre-sea trial" onChange={() => onJump("dock-intro")}>
        <Rows
          rows={DOCK.map((item) => ({
            id: item.id,
            title: item.title,
            word: markWord(boat.dock[item.id]),
            note: boat.dock[item.id]?.note ?? "",
          }))}
        />
      </Section>

      <Section title="Sea trial" onChange={() => onJump("trial-intro")}>
        <Rows
          rows={TRIAL.map((item) => ({
            id: item.id,
            title: item.title,
            word: markWord(boat.trial[item.id]),
            note: boat.trial[item.id]?.note ?? "",
          }))}
        />
        {boat.trialNote ? <p className="mt-3">{boat.trialNote}</p> : null}
      </Section>

      <div className="no-print mt-10 border-t border-line pt-6">
        {confirm ? (
          <Stack>
            <p className="text-lg">Delete this boat from your account? A file you already downloaded stays where you saved it.</p>
            <Button tone="brass" onClick={onDelete}>
              Delete this boat
            </Button>
            <Button tone="quiet" onClick={() => setConfirm(false)}>
              Keep it
            </Button>
          </Stack>
        ) : (
          <TextButton onClick={() => setConfirm(true)}>Delete this boat</TextButton>
        )}
      </div>
    </article>
  );
}

function Section({
  title,
  onChange,
  children,
}: {
  title: string;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl text-ink">{title}</h2>
        <TextButton className="no-print" onClick={onChange}>
          Change
        </TextButton>
      </div>
      <div className="grid gap-2 text-lg">{children}</div>
    </section>
  );
}
