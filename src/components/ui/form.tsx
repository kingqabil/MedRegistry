import * as React from "react";
import { cn } from "@/lib/format";

export const inputClass =
  "flex h-11 w-full rounded-xl border border-sand-300 bg-white px-3.5 text-sm text-brand-950 shadow-soft transition-colors placeholder:text-slate-400 hover:border-sand-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-sand-50 disabled:text-slate-500 aria-[invalid=true]:border-coral-500 aria-[invalid=true]:ring-coral-500/15";

export const selectClass =
  "h-11 w-full appearance-none rounded-xl border border-sand-300 bg-white bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2214%22 height=%2214%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23125646%22 stroke-width=%222.2%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:14px] bg-[right_0.9rem_center] bg-no-repeat pl-3.5 pr-9 text-sm text-brand-950 shadow-soft transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-sand-50 aria-[invalid=true]:border-coral-500";

export const textareaClass =
  "flex min-h-[96px] w-full rounded-xl border border-sand-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-brand-950 shadow-soft transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-sand-50 aria-[invalid=true]:border-coral-500";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn(inputClass, className)} {...props} />,
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => <textarea ref={ref} className={cn(textareaClass, className)} {...props} />,
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(selectClass, className)} {...props}>
      {children}
    </select>
  ),
);
Select.displayName = "Select";

export function Label({
  className,
  children,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={cn("text-[13px] font-semibold text-brand-950", className)} {...props}>
      {children}
    </label>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required ? <span className="ml-0.5 text-coral-600" aria-hidden> *</span> : null}
      </Label>
      {children}
      {hint && !error ? <p className="text-xs leading-relaxed text-slate-500">{hint}</p> : null}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="text-xs font-medium text-coral-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Checkbox({
  className,
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: React.ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 text-sm text-slate-700", className)}>
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-sand-300 accent-brand-700"
        {...props}
      />
      {label ? <span className="leading-snug">{label}</span> : null}
    </label>
  );
}

export function FormAlert({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "warning" | "info" | "success";
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    error: "border-coral-200 bg-coral-50 text-coral-700",
    warning: "border-amber-200 bg-amber-50 text-amber-700",
    info: "border-brand-200 bg-brand-50 text-brand-800",
    success: "border-brand-200 bg-brand-50 text-brand-800",
  } as const;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed", tones[tone], className)}>
      {children}
    </div>
  );
}
