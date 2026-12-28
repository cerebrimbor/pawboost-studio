"use client";

import React, { useId, useState } from "react";
import { readPhoto } from "@/lib/canvasVision";

interface PhotoInputProps {
  label: string;
  hint?: string;
  error?: string;
  multiple?: boolean;
  onPhotos: (dataUrls: string[]) => void;
}

/** A normal file field that checks each photo opens before passing it on. */
export default function PhotoInput({ label, hint, error, multiple, onPhotos }: PhotoInputProps) {
  const id = useId();
  const [readError, setReadError] = useState("");
  const [busy, setBusy] = useState(false);
  const message = readError || error;

  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const files = [...(input.files ?? [])];
    if (!files.length) return;
    setBusy(true);
    setReadError("");
    const results = await Promise.allSettled(files.map(readPhoto));
    const failed = results.find((r) => r.status === "rejected");
    if (failed) setReadError((failed.reason as Error).message);
    const good = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    if (good.length) onPhotos(good);
    setBusy(false);
    input.value = "";
  };

  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 mb-2 text-[15px] text-muted">
          {hint}
        </p>
      )}
      <input
        id={id}
        type="file"
        accept="image/*"
        multiple={multiple}
        onChange={onChange}
        aria-invalid={Boolean(message)}
        aria-describedby={[hint && `${id}-hint`, message && `${id}-error`].filter(Boolean).join(" ") || undefined}
        className="input file:mr-3 file:rounded-lg file:border-0 file:bg-leaf file:px-4 file:py-1.5 file:font-medium file:text-white"
      />
      <p role="status" className="mt-1.5 text-[15px] text-muted empty:hidden">
        {busy ? "Opening photo..." : ""}
      </p>
      {message && (
        <p id={`${id}-error`} role="alert" className="error">
          {message}
        </p>
      )}
    </div>
  );
}
