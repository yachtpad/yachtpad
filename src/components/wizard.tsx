import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ExportActions } from "@/components/file-view";
import { GearForm } from "@/components/gear-form";
import { PhotoButtons, usePhotoRead } from "@/components/photo-tools";
import { Button, Field, NoteBox, Progress, Question, Screen, Stack, TextButton } from "@/components/ui";
import { DOCK, DOCS, OUTSIDE, SAFETY, TRIAL } from "@/lib/catalog";
import { savePhoto } from "@/lib/photos";
import { uploadPhoto } from "@/lib/photos-api";
import { chapterLabel, stepsFor, type Step } from "@/lib/steps";
import { useBroker } from "@/lib/store";
import { emptyPerson, DRIVES, HELM_SPOTS, type Boat, type DocStatus, type DriveType, type Gear, type HelmSpot, type Mark, type Person } from "@/lib/types";

const CHECKS = { outside: OUTSIDE, safety: SAFETY, dock: DOCK, trial: TRIAL };

function applyField(boat: Boat, step: Extract<Step, { kind: "field" }>, value: string): Boat {
  if (step.target === "owner" || step.target === "captain") {
    const field = step.field === "phone" || step.field === "email" ? step.field : "name";
    return { ...boat, [step.target]: { ...boat[step.target], [field]: value } };
  }
  if (
    step.field === "year" ||
    step.field === "make" ||
    step.field === "model" ||
    step.field === "length" ||
    step.field === "location"
  ) {
    return { ...boat, [step.field]: value };
  }
  return boat;
}

function readField(boat: Boat, step: Extract<Step, { kind: "field" }>) {
  if (step.target === "owner" || step.target === "captain") {
    const person = boat[step.target];
    if (step.field === "phone") return person.phone;
    if (step.field === "email") return person.email;
    return person.name;
  }
  if (step.field === "year") return boat.year;
  if (step.field === "make") return boat.make;
  if (step.field === "model") return boat.model;
  if (step.field === "length") return boat.length;
  return boat.location;
}

export function Wizard({ boat, onFile }: { boat: Boat; onFile: () => void }) {
  const update = useBroker((state) => state.update);
  const steps = stepsFor(boat);
  const index = Math.max(0, steps.findIndex((item) => item.id === boat.cursor));
  const step = steps[index] ?? steps[0];
  const inChapter = steps.filter((item) => item.chapter === step.chapter);
  const place = inChapter.findIndex((item) => item.id === step.id) + 1;
  const progress = steps.length <= 1 ? 0 : Math.round((index / (steps.length - 1)) * 100);

  function commit(recipe?: (current: Boat) => Boat, jumpTo?: string) {
    update(boat.id, (current) => {
      const nextBoat = recipe ? recipe(current) : current;
      if (jumpTo) return { ...nextBoat, cursor: jumpTo };
      const list = stepsFor(nextBoat);
      const at = list.findIndex((item) => item.id === current.cursor);
      const next = list[Math.min(list.length - 1, Math.max(0, at) + 1)];
      return { ...nextBoat, cursor: next?.id ?? current.cursor };
    });
  }

  function back() {
    if (index <= 0) return;
    update(boat.id, (current) => ({ ...current, cursor: steps[index - 1].id }));
  }

  function skipChapter() {
    const order = ["boat", "people", "papers", "outside", "motors", "gear", "safety", "dock", "trial", "done"];
    const here = order.indexOf(step.chapter);
    const next = steps.find((item) => order.indexOf(item.chapter) > here);
    if (next) update(boat.id, (current) => ({ ...current, cursor: next.id }));
  }

  return (
    <Screen>
      <div className="no-print mb-6 flex items-center justify-between gap-3">
        {index === 0 ? (
          <Link to="/" className="min-h-11 text-base font-semibold text-tide">
            All boats
          </Link>
        ) : (
          <TextButton onClick={back}>Back</TextButton>
        )}
        <TextButton onClick={onFile}>Profile</TextButton>
      </div>
      <Progress value={progress} label={`${chapterLabel(step.chapter)} · ${place} of ${inChapter.length}`} />
      {step.kind === "field" ? <FieldStep key={step.id} boat={boat} step={step} commit={commit} /> : null}
      {step.kind === "address" ? <AddressStep key={step.id} boat={boat} step={step} commit={commit} /> : null}
      {step.kind === "captain-who" ? <CaptainStep boat={boat} commit={commit} /> : null}
      {step.kind === "intro" ? (
        <>
          <Question title={step.title} say={step.say} />
          <Stack>
            <Button onClick={() => commit()}>{step.start}</Button>
            <Button tone="quiet" onClick={skipChapter}>
              Skip this part for now
            </Button>
          </Stack>
        </>
      ) : null}
      {step.kind === "doc" ? <DocStep key={step.id} boat={boat} docId={step.docId} commit={commit} /> : null}
      {step.kind === "mark" ? <MarkStep key={step.id} boat={boat} step={step} commit={commit} /> : null}
      {step.kind === "engine-count" ? <EngineCount commit={commit} /> : null}
      {step.kind === "engine-drive" ? <EngineDrive key={step.id} boat={boat} index={step.index} commit={commit} /> : null}
      {step.kind === "engine" ? <EngineStep key={step.id} boat={boat} index={step.index} commit={commit} /> : null}
      {step.kind === "helm-count" ? <HelmCount commit={commit} /> : null}
      {step.kind === "helm" ? <HelmStep key={step.id} boat={boat} index={step.index} commit={commit} /> : null}
      {step.kind === "gen-ask" ? <GenAsk commit={commit} /> : null}
      {step.kind === "gen-form" ? <GenForm key="gen-form" boat={boat} commit={commit} /> : null}
      {step.kind === "stickers" ? <StickerStep boat={boat} commit={commit} /> : null}
      {step.kind === "dock-review" ? <DockReview boat={boat} commit={commit} /> : null}
      {step.kind === "note" ? <TrialNote key={step.id} boat={boat} commit={commit} /> : null}
      {step.kind === "done" ? (
        <>
          <Question title={step.title} say={step.say} />
          <Stack>
            <Button onClick={onFile}>Open the profile</Button>
            <ExportActions boat={boat} />
          </Stack>
        </>
      ) : null}
    </Screen>
  );
}

function FieldStep({
  boat,
  step,
  commit,
}: {
  boat: Boat;
  step: Extract<Step, { kind: "field" }>;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const [value, setValue] = useState(() => readField(boat, step));
  return (
    <>
      <Question title={step.title} say={step.say} />
      <Stack>
        <Field
          label="Your answer"
          value={value}
          placeholder={step.placeholder}
          inputMode={step.input === "tel" ? "tel" : step.input === "email" ? "email" : "text"}
          autoComplete={step.field === "email" ? "email" : step.field === "phone" ? "tel" : "off"}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button onClick={() => commit((current) => applyField(current, step, value.trim()))}>
          {value.trim() ? "Next" : "Skip"}
        </Button>
      </Stack>
    </>
  );
}

function AddressStep({
  boat,
  step,
  commit,
}: {
  boat: Boat;
  step: Extract<Step, { kind: "address" }>;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const [person, setPerson] = useState<Person>(() => ({ ...(step.who === "owner" ? boat.owner : boat.captain) }));
  const empty = ![person.street, person.city, person.state, person.zip].some((part) => part.trim());

  function set(field: keyof Person, value: string) {
    setPerson((current) => ({ ...current, [field]: value }));
  }

  return (
    <>
      <Question title={step.title} say={step.say} />
      <Stack>
        <Field label="Street" value={person.street} placeholder="120 Harbor Ave" onChange={(event) => set("street", event.target.value)} />
        <Field label="City" value={person.city} placeholder="Port Aransas" onChange={(event) => set("city", event.target.value)} />
        <Field label="State" value={person.state} placeholder="TX" onChange={(event) => set("state", event.target.value)} />
        <Field label="ZIP" value={person.zip} placeholder="78373" inputMode="numeric" onChange={(event) => set("zip", event.target.value)} />
        <Button
          onClick={() =>
            commit((current) => ({
              ...current,
              [step.who]: {
                ...(step.who === "owner" ? current.owner : current.captain),
                street: person.street.trim(),
                city: person.city.trim(),
                state: person.state.trim(),
                zip: person.zip.trim(),
              },
            }))
          }
        >
          {empty ? "Skip" : "Next"}
        </Button>
      </Stack>
    </>
  );
}

function CaptainStep({
  boat,
  commit,
}: {
  boat: Boat;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const choices: { mode: Boat["captainMode"]; label: string }[] = [
    { mode: "owner", label: "The owner is the captain" },
    { mode: "other", label: "Someone else is the captain" },
    { mode: "unknown", label: "I don't know yet" },
  ];
  return (
    <>
      <Question title="Who is the captain?" say="The person who runs the boat. It may be the owner." />
      <Stack>
        {choices.map((choice) => (
          <Button
            key={choice.mode}
            tone={boat.captainMode === choice.mode ? "primary" : "quiet"}
            onClick={() =>
              commit((current) => ({
                ...current,
                captainMode: choice.mode,
                captain: choice.mode === "other" ? current.captain : emptyPerson(),
              }))
            }
          >
            {choice.label}
          </Button>
        ))}
      </Stack>
    </>
  );
}

function DocStep({
  boat,
  docId,
  commit,
}: {
  boat: Boat;
  docId: string;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const doc = DOCS.find((item) => item.id === docId) ?? DOCS[0];
  const update = useBroker((state) => state.update);
  const [stage, setStage] = useState<"ask" | "extra">("ask");
  const [pending, setPending] = useState<DocStatus>("have");
  const [note, setNote] = useState(boat.docs[doc.id]?.note ?? "");
  const [hin, setHin] = useState(boat.hin);
  const reader = usePhotoRead();
  const upload = useServerFn(uploadPhoto);

  function save(status: DocStatus, extraNote: string, hinValue?: string) {
    commit((current) => ({
      ...current,
      hin: hinValue !== undefined ? hinValue : current.hin,
      docs: { ...current.docs, [doc.id]: { status, note: extraNote } },
    }));
  }

  function choose(status: DocStatus) {
    const needsNote = (status === "have" && Boolean(doc.noteLabel)) || status === "missing";
    const needsHin = status === "have" && Boolean(doc.captureHin);
    if (needsNote || needsHin) {
      setPending(status);
      setStage("extra");
      return;
    }
    save(status, "");
  }

  async function onHinPhoto(file: File) {
    const hit = await reader.fromFile(file, "hin");
    if (!hit) return;
    if (hit.ok && hit.purpose === "hin" && hit.hin) setHin(hit.hin);
    const photoId = boat.hinPhotoId || crypto.randomUUID();
    try {
      const saved = await savePhoto(photoId, hit.image, upload);
      update(boat.id, (current) => ({ ...current, hinPhotoId: saved }));
    } catch {
      // The number can still be typed.
    }
  }

  return (
    <>
      <Question title={doc.title} say={doc.say} />
      {stage === "ask" ? (
        <Stack>
          <Button onClick={() => choose("have")}>I have it</Button>
          <Button tone="brass" onClick={() => choose("missing")}>
            I don't have it
          </Button>
          {doc.canNa ? (
            <Button tone="quiet" onClick={() => choose("na")}>
              Not on this boat
            </Button>
          ) : null}
          <TextButton onClick={() => commit()}>Ask me later</TextButton>
        </Stack>
      ) : (
        <Stack>
          {doc.captureHin && pending === "have" ? (
            <>
              <p className="text-base text-muted">Take a picture of the hull number, or type it.</p>
              <PhotoButtons busy={reader.busy} onFile={(file) => void onHinPhoto(file)} />
              {reader.error ? <p className="text-base text-brass">{reader.error}</p> : null}
              <Field label="Hull ID number" value={hin} placeholder="ABC12345D616" onChange={(event) => setHin(event.target.value)} />
            </>
          ) : null}
          {doc.noteLabel || pending === "missing" ? (
            <NoteBox
              label={pending === "missing" ? "What should we ask the seller?" : (doc.noteLabel ?? "Note")}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          ) : null}
          <Button onClick={() => save(pending, note.trim(), doc.captureHin && pending === "have" ? hin.trim() : undefined)}>
            Next
          </Button>
        </Stack>
      )}
    </>
  );
}

function MarkStep({
  boat,
  step,
  commit,
}: {
  boat: Boat;
  step: Extract<Step, { kind: "mark" }>;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const item = CHECKS[step.bucket].find((entry) => entry.id === step.itemId) ?? CHECKS[step.bucket][0];
  const [note, setNote] = useState(boat[step.bucket][step.itemId]?.note ?? "");
  const [problem, setProblem] = useState(false);

  function save(status: Mark, text: string) {
    commit((current) => ({
      ...current,
      [step.bucket]: { ...current[step.bucket], [step.itemId]: { status, note: text } },
    }));
  }

  return (
    <>
      <Question title={item.title} say={item.say} />
      {problem ? (
        <Stack>
          <NoteBox label="What is wrong?" value={note} onChange={(event) => setNote(event.target.value)} />
          <Button onClick={() => save("problem", note.trim())}>Next</Button>
        </Stack>
      ) : (
        <Stack>
          <Button onClick={() => save("good", "")}>OK</Button>
          <Button tone="brass" onClick={() => setProblem(true)}>
            Not OK
          </Button>
          <Button tone="quiet" onClick={() => save("skip", "")}>
            Skip
          </Button>
        </Stack>
      )}
    </>
  );
}

function EngineCount({ commit }: { commit: (recipe?: (current: Boat) => Boat) => void }) {
  const choices = [
    { count: 1, label: "One motor" },
    { count: 2, label: "Two motors" },
    { count: 3, label: "Three motors" },
    { count: 4, label: "Four motors" },
    { count: 0, label: "No motor yet" },
  ];
  return (
    <>
      <Question title="How many motors?" say="Count the motors on the back of the boat." />
      <Stack>
        {choices.map((choice) => (
          <Button key={choice.label} tone="quiet" onClick={() => commit((current) => ({ ...current, engineCount: choice.count }))}>
            {choice.label}
          </Button>
        ))}
      </Stack>
    </>
  );
}

function engineSlot(boat: Boat, index: number): Gear {
  const id = `engine-${index + 1}`;
  return (
    boat.engines.find((engine) => engine.id === id) ?? {
      id,
      group: "engine",
      name: `Motor ${index + 1}`,
      make: "",
      model: "",
      serial: "",
      spec: "",
      note: "",
      drive: "",
    }
  );
}

function EngineDrive({
  boat,
  index,
  commit,
}: {
  boat: Boat;
  index: number;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const selected = engineSlot(boat, index).drive ?? "";
  function pick(drive: DriveType) {
    commit((current) => {
      const slot = engineSlot(current, index);
      return {
        ...current,
        engines: [...current.engines.filter((engine) => engine.id !== slot.id), { ...slot, drive }],
      };
    });
  }
  return (
    <>
      <Question title={`Motor ${index + 1}`} say="What kind of drive is this?" />
      <Stack>
        {DRIVES.map((drive) => (
          <Button key={drive.id} tone={selected === drive.id ? "primary" : "quiet"} onClick={() => pick(drive.id)}>
            {drive.label}
          </Button>
        ))}
      </Stack>
    </>
  );
}

function EngineStep({
  boat,
  index,
  commit,
}: {
  boat: Boat;
  index: number;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  return (
    <>
      <Question
        title={`Motor ${index + 1}`}
        say="Find the sticker on the motor. Take a picture, or type the brand and serial number."
      />
      <GearForm
        gear={engineSlot(boat, index)}
        saveLabel="Save this motor"
        onSave={(next) =>
          commit((current) => ({
            ...current,
            engines: [
              ...current.engines.filter((engine) => engine.id !== next.id),
              { ...next, group: "engine", name: next.name || `Motor ${index + 1}` },
            ],
          }))
        }
      />
    </>
  );
}

function HelmCount({ commit }: { commit: (recipe?: (current: Boat) => Boat) => void }) {
  const choices = [
    { count: 1, label: "One helm" },
    { count: 2, label: "Two helms" },
    { count: 3, label: "Three helms" },
    { count: 4, label: "Four helms" },
  ];
  return (
    <>
      <Question title="How many helm stations?" say="Each place with a wheel or a joystick counts. A tower and a console are two." />
      <Stack>
        {choices.map((choice) => (
          <Button key={choice.label} tone="quiet" onClick={() => commit((current) => ({ ...current, helmCount: choice.count }))}>
            {choice.label}
          </Button>
        ))}
      </Stack>
    </>
  );
}

function helmSlot(boat: Boat, index: number) {
  const id = `helm-${index + 1}`;
  return (boat.helms ?? []).find((helm) => helm.id === id) ?? { id, spot: "" as HelmSpot, note: "" };
}

function HelmStep({
  boat,
  index,
  commit,
}: {
  boat: Boat;
  index: number;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const saved = helmSlot(boat, index);
  const [spot, setSpot] = useState<HelmSpot>(saved.spot);
  const [note, setNote] = useState(saved.note);
  const [error, setError] = useState("");

  function save() {
    if (!spot) {
      setError("Tap where this helm is.");
      return;
    }
    commit((current) => ({
      ...current,
      helms: [...(current.helms ?? []).filter((helm) => helm.id !== saved.id), { id: saved.id, spot, note: note.trim() }],
    }));
  }

  return (
    <>
      <Question title={`Helm ${index + 1}`} say="Where do you steer from this station?" />
      <Stack>
        {HELM_SPOTS.map((item) => (
          <Button key={item.id} tone={spot === item.id ? "primary" : "quiet"} onClick={() => setSpot(item.id)}>
            {item.label}
          </Button>
        ))}
        <NoteBox label="What is at this helm?" value={note} placeholder="Screens, wheel, joystick" onChange={(event) => setNote(event.target.value)} />
        {error ? <p className="text-base text-brass">{error}</p> : null}
        <Button onClick={save}>Save this helm</Button>
      </Stack>
    </>
  );
}

function GenAsk({ commit }: { commit: (recipe?: (current: Boat) => Boat) => void }) {
  return (
    <>
      <Question title="Is there a generator?" say="A generator is a small motor that makes electricity for the boat." />
      <Stack>
        <Button onClick={() => commit((current) => ({ ...current, generator: "yes" }))}>Yes</Button>
        <Button tone="quiet" onClick={() => commit((current) => ({ ...current, generator: "none", generatorGear: null }))}>
          No generator
        </Button>
      </Stack>
    </>
  );
}

function GenForm({
  boat,
  commit,
}: {
  boat: Boat;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const gear: Gear = boat.generatorGear ?? {
    id: "generator",
    group: "generator",
    name: "Generator",
    make: "",
    model: "",
    serial: "",
    spec: "",
    note: "",
  };
  return (
    <>
      <Question title="Generator" say="Take a picture of its sticker, or type what you see." />
      <GearForm
        gear={gear}
        saveLabel="Save the generator"
        onSave={(next) =>
          commit((current) => ({
            ...current,
            generator: "yes",
            generatorGear: { ...next, id: "generator", group: "generator", name: next.name || "Generator" },
          }))
        }
      />
    </>
  );
}

function StickerStep({
  boat,
  commit,
}: {
  boat: Boat;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const update = useBroker((state) => state.update);
  const [nonce, setNonce] = useState(0);

  return (
    <>
      <Question
        title="Snap the other stickers"
        say="Screens, radio, radar, batteries, air conditioning. Save one, then take the next picture."
      />
      {boat.gear.length > 0 ? (
        <ul className="mb-6 grid gap-2">
          {boat.gear.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3">
              <span>
                <span className="block font-semibold">{item.name || "Gear"}</span>
                <span className="text-sm text-muted">{[item.make, item.model, item.serial].filter(Boolean).join(" · ")}</span>
              </span>
              <TextButton
                onClick={() =>
                  update(boat.id, (current) => ({
                    ...current,
                    gear: current.gear.filter((entry) => entry.id !== item.id),
                  }))
                }
              >
                Remove
              </TextButton>
            </li>
          ))}
        </ul>
      ) : null}
      <GearForm
        key={nonce}
        gear={{
          id: `sticker-${nonce}`,
          group: "other",
          name: "",
          make: "",
          model: "",
          serial: "",
          spec: "",
          note: "",
        }}
        saveLabel="Save this sticker"
        onSave={(next) => {
          update(boat.id, (current) => ({
            ...current,
            gear: [...current.gear, { ...next, id: crypto.randomUUID() }],
          }));
          setNonce((value) => value + 1);
        }}
      />
      <div className="mt-3">
        <Button tone="quiet" onClick={() => commit()}>
          That's everything
        </Button>
      </div>
    </>
  );
}

function DockReview({
  boat,
  commit,
}: {
  boat: Boat;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const problems = DOCK.filter((item) => boat.dock[item.id]?.status === "problem");
  return (
    <>
      <Question
        title={problems.length ? "Fix these before you leave the dock" : "Dock check looks good"}
        say={
          problems.length
            ? "Do not take guests out until these are OK, or you have a plan."
            : "You can go on to the sea trial."
        }
      />
      {problems.length > 0 ? (
        <ul className="mb-6 grid gap-2">
          {problems.map((item) => (
            <li key={item.id} className="rounded-2xl border border-brass bg-card px-4 py-3">
              <span className="block font-semibold">{item.title}</span>
              <span className="text-sm text-muted">{boat.dock[item.id]?.note || "Not OK"}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <Button onClick={() => commit()}>Continue to the sea trial</Button>
    </>
  );
}

function TrialNote({
  boat,
  commit,
}: {
  boat: Boat;
  commit: (recipe?: (current: Boat) => Boat) => void;
}) {
  const [note, setNote] = useState(boat.trialNote);
  return (
    <>
      <Question title="Anything else?" say="A noise, a smell, or a question for the seller." />
      <Stack>
        <NoteBox label="Sea trial notes" value={note} onChange={(event) => setNote(event.target.value)} />
        <Button onClick={() => commit((current) => ({ ...current, trialNote: note.trim() }))}>
          {note.trim() ? "Finish" : "Finish without a note"}
        </Button>
      </Stack>
    </>
  );
}
