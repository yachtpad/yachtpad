import { createServerFn } from "@tanstack/react-start";
import { put } from "@vercel/blob";
import { paidAccessMiddleware } from "@/lib/auth/paid-middleware";

export const uploadPhoto = createServerFn({ method: "POST" })
  .middleware([paidAccessMiddleware])
  .validator((input: { id: string; dataUrl: string }) => {
    if (!input?.id || typeof input.dataUrl !== "string" || !input.dataUrl.startsWith("data:image/")) {
      throw new Error("Missing photo");
    }
    if (input.dataUrl.length > 2_000_000) {
      throw new Error("That photo is too big.");
    }
    return { id: input.id, dataUrl: input.dataUrl };
  })
  .handler(async ({ context, data }) => {
    const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
    if (!token) throw new Error("Photo storage is not set up.");

    const base64 = data.dataUrl.split(",")[1] ?? "";
    const bytes = Buffer.from(base64, "base64");
    const name = `boats/${context.userId}/${data.id}.jpg`;

    const blob = await put(name, bytes, {
      access: "public",
      contentType: "image/jpeg",
      token,
      addRandomSuffix: false,
    });

    return { url: blob.url };
  });
