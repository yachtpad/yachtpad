import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { PhotoButtons, usePhotoRead } from "@/components/photo-tools";
import { Button, Field, NoteBox, Stack } from "@/components/ui";
import { savePhoto } from "@/lib/photos";
import { uploadPhoto } from "@/lib/photos-api";
import type { Gear } from "@/lib/types";

export function GearForm({
  gear,
  saveLabel,
  onSave,
}: {
  gear: Gear;
  saveLabel: string;
  onSave: (gear: Gear) => void;
}) {
  const reader = usePhotoRead();
  const upload = useServerFn(uploadPhoto);
  const [draft, setDraft] = useState(gear);
  const [photo, setPhoto] = useState("");
  const [readFromPhoto, setReadFromPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  const filled = [draft.name, draft.make, draft.model, draft.serial, draft.spec].some((value) => value.trim());

  async function onFile(file: File) {
    const hit = await reader.fromFile(file, "plate");
    if (!hit) return;
    setPhoto(hit.image);
    if (hit.ok && hit.purpose === "plate") {
      setDraft((current) => ({
        ...current,
        group: hit.plate.group,
        name: hit.plate.name || current.name,
        make: hit.plate.make,
        model: hit.plate.model,
        serial: hit.plate.serial,
        spec: hit.plate.spec,
        note: hit.plate.note || current.note,
      }));
      setReadFromPhoto(true);
    }
  }

  async function save() {
    setSaving(true);
    let photoId = draft.photoId;
    if (photo) {
      photoId = photoId || crypto.randomUUID();
      try {
        photoId = await savePhoto(photoId, photo, upload);
      } catch {
        photoId = draft.photoId;
      }
    }
    setSaving(false);
    onSave({ ...draft, photoId });
  }

  function set(field: keyof Gear, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  return (
    <Stack>
      <PhotoButtons busy={reader.busy} onFile={onFile} />
      {reader.error ? <p className="text-base text-brass">{reader.error}</p> : null}
      {photo ? <img src={photo} alt="The sticker you just took" className="h-36 w-full rounded-2xl object-cover" /> : null}
      {readFromPhoto ? (
        <p className="text-base font-semibold text-tide">Does this look right? Change any word that is wrong.</p>
      ) : (
        <p className="text-base text-muted">Or type what the sticker says.</p>
      )}
      <Field label="What is it?" value={draft.name} placeholder="Chartplotter" onChange={(event) => set("name", event.target.value)} />
      <Field label="Brand" value={draft.make} placeholder="Garmin" onChange={(event) => set("make", event.target.value)} />
      <Field label="Model" value={draft.model} placeholder="GPSMAP" onChange={(event) => set("model", event.target.value)} />
      <Field label="Serial number" value={draft.serial} placeholder="Serial on the sticker" onChange={(event) => set("serial", event.target.value)} />
      <Field label="Hours, size, or kW" value={draft.spec} placeholder="320 hours" onChange={(event) => set("spec", event.target.value)} />
      <NoteBox label="Note" value={draft.note} placeholder="Optional" onChange={(event) => set("note", event.target.value)} />
      <Button disabled={!filled || saving || reader.busy} onClick={() => void save()}>
        {saving ? "Saving…" : saveLabel}
      </Button>
    </Stack>
  );
}
