import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const tones = cva(
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-5 text-lg font-semibold transition-colors disabled:opacity-50",
  {
    variants: {
      tone: {
        primary: "bg-accent text-ink hover:bg-tide hover:text-paper",
        quiet: "border border-line bg-card text-ink hover:bg-paper-deep",
        brass: "border border-brass bg-card text-ink hover:bg-paper-deep",
      },
    },
    defaultVariants: { tone: "primary" },
  },
);

export function Button({
  className,
  tone,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof tones>) {
  return <button type={type} className={cn(tones({ tone }), className)} {...props} />;
}

export function TextButton({ className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={cn("min-h-11 text-base font-semibold text-tide", className)} {...props} />;
}

export function Question({ kicker, title, say }: { kicker?: string; title: string; say: string }) {
  return (
    <div className="mb-6">
      {kicker ? <p className="mb-2 text-sm font-semibold text-tide">{kicker}</p> : null}
      <h1 className="font-display text-4xl leading-tight text-ink">{title}</h1>
      <p className="mt-3 text-lg text-pretty text-muted">{say}</p>
    </div>
  );
}

export function Field({
  label,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-muted">{label}</span>
      <input
        className={cn(
          "w-full rounded-2xl border border-line bg-card px-4 py-3 text-lg text-ink outline-none focus:border-tide",
          className,
        )}
        {...props}
      />
    </label>
  );
}

export function NoteBox({
  label,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-muted">{label}</span>
      <textarea
        rows={3}
        className="w-full rounded-2xl border border-line bg-card px-4 py-3 text-lg text-ink outline-none focus:border-tide"
        {...props}
      />
    </label>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="no-print mb-6">
      <p className="mb-2 text-sm font-semibold text-tide">{label}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-paper-deep" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full bg-accent" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export function Screen({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return <main className={cn("mx-auto min-h-screen w-full px-5 pt-6 pb-16", wide ? "max-w-2xl" : "max-w-lg")}>{children}</main>;
}

export function Stack({ children }: { children: ReactNode }) {
  return <div className="grid gap-3">{children}</div>;
}
