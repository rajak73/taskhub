"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { useFieldError } from "./form-context";

const control =
  "block w-full rounded-lg border bg-white px-3 py-2 text-sm text-ink-900 shadow-xs placeholder:text-ink-400 " +
  "focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 disabled:bg-ink-50";

function controlClass(error?: string, className?: string) {
  return cn(control, error ? "border-rose-400" : "border-ink-200", className);
}

/** Label + control + hint/error. Every input below uses it. */
export function Field({
  label,
  hint,
  error,
  htmlFor,
  required,
  children,
  className,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  htmlFor?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={htmlFor} className="block text-sm font-medium text-ink-800">
          {label}
          {required && <span className="text-rose-600"> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} className="text-xs text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-500">{hint}</p>
      ) : null}
    </div>
  );
}

type Common = { label?: ReactNode; hint?: ReactNode; wrapperClassName?: string };

export function Input({ label, hint, wrapperClassName, className, id, name, required, ...props }: InputHTMLAttributes<HTMLInputElement> & Common) {
  const auto = useId();
  const fid = id ?? auto;
  const error = useFieldError(name);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid} required={required} className={wrapperClassName}>
      <input
        id={fid}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${fid}-error` : undefined}
        className={controlClass(error, className)}
        {...props}
      />
    </Field>
  );
}

export function Textarea({ label, hint, wrapperClassName, className, id, name, required, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Common) {
  const auto = useId();
  const fid = id ?? auto;
  const error = useFieldError(name);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid} required={required} className={wrapperClassName}>
      <textarea
        id={fid}
        name={name}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${fid}-error` : undefined}
        className={controlClass(error, className)}
        {...props}
      />
    </Field>
  );
}

export function Select({
  label,
  hint,
  wrapperClassName,
  className,
  id,
  name,
  required,
  options,
  placeholder,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & Common & { options: Array<{ value: string; label: string }>; placeholder?: string }) {
  const auto = useId();
  const fid = id ?? auto;
  const error = useFieldError(name);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid} required={required} className={wrapperClassName}>
      <select id={fid} name={name} aria-invalid={Boolean(error)} className={controlClass(error, className)} {...props}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Checkbox({ label, hint, name, id, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode; hint?: ReactNode }) {
  const auto = useId();
  const fid = id ?? auto;
  const error = useFieldError(name);
  return (
    <div>
      <label htmlFor={fid} className="flex items-start gap-2.5 text-sm text-ink-800">
        <input id={fid} name={name} type="checkbox" className="mt-0.5 size-4 rounded border-ink-300 accent-brand-600" {...props} />
        <span>
          {label}
          {hint && <span className="block text-xs text-ink-500">{hint}</span>}
        </span>
      </label>
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

/** Multi-select as a list of checkboxes (all share one name → array on submit). */
export function CheckboxGroup({
  label,
  name,
  options,
  defaultValues = [],
  hint,
}: {
  label: ReactNode;
  name: string;
  options: Array<{ value: string; label: string }>;
  defaultValues?: string[];
  hint?: ReactNode;
}) {
  const error = useFieldError(name);
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink-800">{label}</legend>
      {hint && <p className="text-xs text-ink-500">{hint}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm">
            <input type="checkbox" name={name} value={o.value} defaultChecked={defaultValues.includes(o.value)} className="size-4 accent-brand-600" />
            {o.label}
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </fieldset>
  );
}
