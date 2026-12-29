"use client";

import { useId } from "react";
import { FileCheck2, Upload } from "lucide-react";
import { MAX_UPLOAD_MB } from "@/lib/constants";
import { cn, formatFileSize } from "@/lib/format";

/** Styled file picker showing the chosen file name and size. */
export function FileInput({
  label,
  accept = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp",
  file,
  onChange,
  error,
  hint,
  required,
  className,
}: {
  label: string;
  accept?: string;
  file: File | null;
  onChange: (file: File | null) => void;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
}) {
  const id = useId();
  const tooBig = file ? file.size > MAX_UPLOAD_MB * 1024 * 1024 : false;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-[13px] font-semibold text-brand-950">
        {label}
        {required ? <span className="ml-0.5 text-coral-600" aria-hidden> *</span> : null}
      </label>
      <label
        htmlFor={id}
        className={cn(
          "flex cursor-pointer items-center gap-3 rounded-xl border border-dashed bg-white px-3.5 py-3 text-sm shadow-soft transition-colors hover:border-brand-400 hover:bg-brand-50/40",
          file && !tooBig ? "border-brand-300 bg-brand-50/40" : "border-sand-300",
          (error || tooBig) && "border-coral-400 bg-coral-50/40",
        )}
      >
        <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", file && !tooBig ? "bg-brand-700 text-white" : "bg-sand-100 text-slate-500")}>
          {file && !tooBig ? <FileCheck2 className="h-4 w-4" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          {file ? (
            <>
              <span className="block truncate text-[13px] font-semibold text-brand-950">{file.name}</span>
              <span className={cn("block text-[11px]", tooBig ? "font-semibold text-coral-700" : "text-slate-500")}>
                {formatFileSize(file.size)}
                {tooBig ? ` · exceeds the ${MAX_UPLOAD_MB} MB limit` : " · click to replace"}
              </span>
            </>
          ) : (
            <>
              <span className="block text-[13px] font-semibold text-brand-950">Choose a file</span>
              <span className="block text-[11px] text-slate-500">PDF, JPG, PNG or WEBP · up to {MAX_UPLOAD_MB} MB</span>
            </>
          )}
        </span>
        <input
          id={id}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
      </label>
      {hint && !error ? <p className="text-xs leading-relaxed text-slate-500">{hint}</p> : null}
      {error || tooBig ? (
        <p role="alert" className="text-xs font-medium text-coral-700">
          {tooBig ? `This file is larger than the ${MAX_UPLOAD_MB} MB limit.` : error}
        </p>
      ) : null}
    </div>
  );
}
