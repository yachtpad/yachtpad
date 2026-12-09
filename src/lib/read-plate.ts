import { createServerFn } from "@tanstack/react-start";
import { paidAccessMiddleware } from "@/lib/auth/paid-middleware";

export type PlateRead = {
  group: "engine" | "generator" | "electronics" | "electrical" | "other";
  name: string;
  make: string;
  model: string;
  serial: string;
  spec: string;
  note: string;
};

type ReadResult =
  | { ok: true; purpose: "plate"; plate: PlateRead }
  | { ok: true; purpose: "hin"; hin: string; note: string }
  | { ok: false; error: string };

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function parseObject(text: string) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1)) as unknown;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

function asGroup(value: unknown): PlateRead["group"] {
  if (
    value === "engine" ||
    value === "generator" ||
    value === "electronics" ||
    value === "electrical" ||
    value === "other"
  ) {
    return value;
  }
  return "other";
}

export const readPlate = createServerFn({ method: "POST" })
  .validator((input: { image: string; purpose: "plate" | "hin" }) => {
    if (!input || typeof input.image !== "string" || !input.image.startsWith("data:image/")) {
      throw new Error("Missing photo");
    }
    if (input.image.length > 1_800_000) {
      throw new Error("That photo is too big. Move closer and try again.");
    }
    if (input.purpose !== "plate" && input.purpose !== "hin") {
      throw new Error("Bad request");
    }
    return input;
  })
  .middleware([paidAccessMiddleware])
  .handler(async ({ data }): Promise<ReadResult> => {
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      return { ok: false, error: "Photo reading is not available. Type what you see." };
    }

    const prompt =
      data.purpose === "hin"
        ? 'Read the boat HIN (hull identification number) in this photo. Return only JSON: {"hin":"","note":""}. hin is the letters and digits you can see, with no spaces. If you cannot see a HIN, leave hin empty and say what you do see in note. No markdown.'
        : 'Read the equipment sticker or serial plate in this photo. Return only JSON: {"group":"engine|generator|electronics|electrical|other","name":"","make":"","model":"","serial":"","spec":"","note":""}. name is a short plain name like Motor, Generator, Chartplotter, VHF radio, or Battery. spec is hours, kW, or size if it is visible. Leave unknown fields as empty strings. No markdown.';

    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "grok-4.5",
        temperature: 0,
        max_tokens: 350,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: data.image } },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      return { ok: false, error: "Could not read the photo. Type what you see." };
    }

    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const parsed = parseObject(body.choices?.[0]?.message?.content ?? "");
    if (!parsed) {
      return { ok: false, error: "Could not read the photo. Type what you see." };
    }

    if (data.purpose === "hin") {
      return { ok: true, purpose: "hin", hin: asText(parsed.hin), note: asText(parsed.note) };
    }

    return {
      ok: true,
      purpose: "plate",
      plate: {
        group: asGroup(parsed.group),
        name: asText(parsed.name),
        make: asText(parsed.make),
        model: asText(parsed.model),
        serial: asText(parsed.serial),
        spec: asText(parsed.spec),
        note: asText(parsed.note),
      },
    };
  });
