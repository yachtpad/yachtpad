import { useServerFn } from "@tanstack/react-start";
import { Camera } from "lucide-react";
import { useRef, useState } from "react";
import { Button, Stack } from "@/components/ui";
import { shrinkImage } from "@/lib/photos";
import { readPlate, type PlateRead } from "@/lib/read-plate";

export type PhotoHit =
  | { image: string; ok: true; purpose: "plate"; plate: PlateRead }
  | { image: string; ok: true; purpose: "hin"; hin: string; note: string }
  | { image: string; ok: false; error: string };

export function usePhotoRead() {
  const read = useServerFn(readPlate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function fromFile(file: File, purpose: "plate" | "hin"): Promise<PhotoHit | null> {
    setBusy(true);
    setError("");
    try {
      const image = await shrinkImage(file);
      if (image.length > 1_800_000) {
        setError("That photo is too big. Move closer and try again.");
        return null;
      }
      const result = await read({ data: { image, purpose } });
      if (!result.ok) {
        setError(result.error);
        return { image, ok: false, error: result.error };
      }
      if (result.purpose === "hin") {
        return { image, ok: true, purpose: "hin", hin: result.hin, note: result.note };
      }
      return { image, ok: true, purpose: "plate", plate: result.plate };
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not read that photo.";
      setError(message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, setError, fromFile };
}

export function PhotoButtons({
  busy,
  onFile,
}: {
  busy: boolean;
  onFile: (file: File) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  return (
    <Stack>
      <input
        ref={camera}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = "";
        }}
      />
      <input
        ref={library}
        className="sr-only"
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = "";
        }}
      />
      <Button disabled={busy} onClick={() => camera.current?.click()}>
        <Camera className="size-5" aria-hidden="true" />
        {busy ? "Reading the photo…" : "Take a picture"}
      </Button>
      <Button tone="quiet" disabled={busy} onClick={() => library.current?.click()}>
        {busy ? "Please wait" : "Choose a photo"}
      </Button>
    </Stack>
  );
}
