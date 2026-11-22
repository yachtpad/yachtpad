import { DOCK, DOCS, OUTSIDE, SAFETY, TRIAL } from "@/lib/catalog";
import type { Boat } from "@/lib/types";

export type ChapterId =
  | "boat"
  | "people"
  | "papers"
  | "outside"
  | "motors"
  | "gear"
  | "safety"
  | "dock"
  | "trial"
  | "done";

export const CHAPTERS: { id: ChapterId; label: string }[] = [
  { id: "boat", label: "The boat" },
  { id: "people", label: "People" },
  { id: "papers", label: "Papers" },
  { id: "outside", label: "Walk around" },
  { id: "motors", label: "Motors" },
  { id: "gear", label: "Gear" },
  { id: "safety", label: "Safety" },
  { id: "dock", label: "Dock check" },
  { id: "trial", label: "Sea trial" },
  { id: "done", label: "Profile" },
];

type Base = { id: string; chapter: ChapterId };

export type Step =
  | (Base & {
      kind: "field";
      title: string;
      say: string;
      target: "boat" | "owner" | "captain";
      field: "year" | "make" | "model" | "length" | "location" | "name" | "phone" | "email";
      placeholder: string;
      input: "text" | "tel" | "email";
    })
  | (Base & { kind: "address"; title: string; say: string; who: "owner" | "captain" })
  | (Base & { kind: "captain-who"; title: string; say: string })
  | (Base & { kind: "intro"; title: string; say: string; start: string })
  | (Base & { kind: "doc"; docId: string })
  | (Base & { kind: "mark"; bucket: "outside" | "safety" | "dock" | "trial"; itemId: string })
  | (Base & { kind: "engine-count"; title: string; say: string })
  | (Base & { kind: "engine-drive"; index: number })
  | (Base & { kind: "engine"; index: number })
  | (Base & { kind: "helm-count" })
  | (Base & { kind: "helm"; index: number })
  | (Base & { kind: "gen-ask"; title: string; say: string })
  | (Base & { kind: "gen-form" })
  | (Base & { kind: "stickers"; title: string; say: string })
  | (Base & { kind: "dock-review"; title: string; say: string })
  | (Base & { kind: "note"; title: string; say: string })
  | (Base & { kind: "done"; title: string; say: string });

export function stepsFor(boat: Boat): Step[] {
  const steps: Step[] = [];

  steps.push(
    {
      kind: "field",
      id: "boat-year",
      chapter: "boat",
      title: "What year is this boat?",
      say: "Use the year on the title, or the year on the hull.",
      target: "boat",
      field: "year",
      placeholder: "2016",
      input: "text",
    },
    {
      kind: "field",
      id: "boat-make",
      chapter: "boat",
      title: "Who made it?",
      say: "The brand. Scout, Grady-White, Sea Ray, and so on.",
      target: "boat",
      field: "make",
      placeholder: "Scout",
      input: "text",
    },
    {
      kind: "field",
      id: "boat-model",
      chapter: "boat",
      title: "What model is it?",
      say: "The name or number after the brand.",
      target: "boat",
      field: "model",
      placeholder: "215 XSF",
      input: "text",
    },
    {
      kind: "field",
      id: "boat-length",
      chapter: "boat",
      title: "About how long is it?",
      say: "Feet is enough. You can fix it later.",
      target: "boat",
      field: "length",
      placeholder: "21",
      input: "text",
    },
    {
      kind: "field",
      id: "boat-where",
      chapter: "boat",
      title: "Where is the boat right now?",
      say: "Marina, yard, driveway, or slip.",
      target: "boat",
      field: "location",
      placeholder: "Port Aransas",
      input: "text",
    },
    {
      kind: "field",
      id: "owner-name",
      chapter: "people",
      title: "Who owns the boat?",
      say: "The owner's full name.",
      target: "owner",
      field: "name",
      placeholder: "Alex Rivera",
      input: "text",
    },
    {
      kind: "field",
      id: "owner-phone",
      chapter: "people",
      title: "Owner's phone",
      say: "The best number to reach them.",
      target: "owner",
      field: "phone",
      placeholder: "(361) 555-0148",
      input: "tel",
    },
    {
      kind: "field",
      id: "owner-email",
      chapter: "people",
      title: "Owner's email",
      say: "Where you send papers and questions.",
      target: "owner",
      field: "email",
      placeholder: "name@email.com",
      input: "email",
    },
    {
      kind: "address",
      id: "owner-address",
      chapter: "people",
      title: "Owner's mailing address",
      say: "Where mail for the owner should go.",
      who: "owner",
    },
    {
      kind: "captain-who",
      id: "captain-who",
      chapter: "people",
      title: "Who is the captain?",
      say: "The person who runs the boat. It may be the owner.",
    },
  );

  if (boat.captainMode === "other") {
    steps.push(
      {
        kind: "field",
        id: "captain-name",
        chapter: "people",
        title: "Captain's name",
        say: "The person who runs the boat, if it is not the owner.",
        target: "captain",
        field: "name",
        placeholder: "Sam Ortiz",
        input: "text",
      },
      {
        kind: "field",
        id: "captain-phone",
        chapter: "people",
        title: "Captain's phone",
        say: "A number that reaches the captain.",
        target: "captain",
        field: "phone",
        placeholder: "(361) 555-0192",
        input: "tel",
      },
      {
        kind: "field",
        id: "captain-email",
        chapter: "people",
        title: "Captain's email",
        say: "Leave it blank if you do not have one yet.",
        target: "captain",
        field: "email",
        placeholder: "name@email.com",
        input: "email",
      },
      {
        kind: "address",
        id: "captain-address",
        chapter: "people",
        title: "Captain's mailing address",
        say: "Skip the lines you do not know.",
        who: "captain",
      },
    );
  }

  steps.push({
    kind: "intro",
    id: "papers-intro",
    chapter: "papers",
    title: "Papers",
    say: "Titles, the hull number, warranty, and service records. One paper at a time.",
    start: "Papers",
  });
  for (const doc of DOCS) {
    steps.push({ kind: "doc", id: `doc-${doc.id}`, chapter: "papers", docId: doc.id });
  }

  steps.push({
    kind: "intro",
    id: "outside-intro",
    chapter: "outside",
    title: "Walk around the boat",
    say: "Look at one thing. Tap what you see. If something is wrong, write one line.",
    start: "Start the walk",
  });
  for (const item of OUTSIDE) {
    steps.push({ kind: "mark", id: `out-${item.id}`, chapter: "outside", bucket: "outside", itemId: item.id });
  }

  steps.push({
    kind: "intro",
    id: "motors-intro",
    chapter: "motors",
    title: "Motors, helms, and generator",
    say: "Say how the motors are driven, then the sticker. After that, each place you steer from.",
    start: "Start motors",
  });
  steps.push({
    kind: "engine-count",
    id: "motor-count",
    chapter: "motors",
    title: "How many motors?",
    say: "Count the motors on the boat. Four is fine.",
  });
  const count = boat.engineCount ?? 0;
  if (boat.engineCount !== null) {
    for (let index = 0; index < count; index += 1) {
      steps.push({ kind: "engine-drive", id: `motor-drive-${index}`, chapter: "motors", index });
      steps.push({ kind: "engine", id: `motor-${index}`, chapter: "motors", index });
    }
  }
  steps.push({ kind: "helm-count", id: "helm-count", chapter: "motors" });
  const helms = boat.helmCount ?? 0;
  if (boat.helmCount !== null) {
    for (let index = 0; index < helms; index += 1) {
      steps.push({ kind: "helm", id: `helm-${index}`, chapter: "motors", index });
    }
  }
  steps.push({
    kind: "gen-ask",
    id: "gen-ask",
    chapter: "motors",
    title: "Is there a generator?",
    say: "A generator is a small motor that makes electricity for the boat.",
  });
  if (boat.generator === "yes") {
    steps.push({ kind: "gen-form", id: "gen-form", chapter: "motors" });
  }

  steps.push({
    kind: "stickers",
    id: "stickers",
    chapter: "gear",
    title: "Snap the other stickers",
    say: "Screens, radio, radar, batteries, air conditioning. One photo at a time. We file each one.",
  });

  steps.push({
    kind: "intro",
    id: "safety-intro",
    chapter: "safety",
    title: "Safety gear",
    say: "Tap OK only if you can see it. Not OK means it is missing or bad.",
    start: "Start safety",
  });
  for (const item of SAFETY) {
    steps.push({ kind: "mark", id: `safe-${item.id}`, chapter: "safety", bucket: "safety", itemId: item.id });
  }

  steps.push({
    kind: "intro",
    id: "dock-intro",
    chapter: "dock",
    title: "Before you leave the dock",
    say: "Do this check before a sea trial. If something is not OK, fix it before guests go out.",
    start: "Start the dock check",
  });
  for (const item of DOCK) {
    steps.push({ kind: "mark", id: `dock-${item.id}`, chapter: "dock", bucket: "dock", itemId: item.id });
  }
  steps.push({
    kind: "dock-review",
    id: "dock-review",
    chapter: "dock",
    title: "Dock check",
    say: "Read this before the sea trial.",
  });

  steps.push({
    kind: "intro",
    id: "trial-intro",
    chapter: "trial",
    title: "Sea trial",
    say: "On the water, one question at a time. Skip a line if you did not do it yet.",
    start: "Start the sea trial",
  });
  for (const item of TRIAL) {
    steps.push({ kind: "mark", id: `trial-${item.id}`, chapter: "trial", bucket: "trial", itemId: item.id });
  }
  steps.push({
    kind: "note",
    id: "trial-note",
    chapter: "trial",
    title: "Anything else?",
    say: "A noise, a smell, a thing to ask the seller. One or two lines is enough.",
  });

  steps.push({
    kind: "done",
    id: "done",
    chapter: "done",
    title: "This boat has a profile",
    say: "Save a copy for yourself, or hand the file to other brokerage software.",
  });

  return steps;
}

export function chapterLabel(id: ChapterId) {
  return CHAPTERS.find((chapter) => chapter.id === id)?.label ?? "Boat";
}
