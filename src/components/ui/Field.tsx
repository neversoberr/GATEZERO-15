import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';

// ============================================================
// Terminal-style form fields: label prefix `--name:`, prompt
// prefix `>`, square borders, blinking cursor on focus.
// ============================================================

type FieldWrapProps = {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
  className?: string;
};

export function Field({ label, hint, error, optional, children, className }: FieldWrapProps) {
  const id = useId();
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="field-label">
        <span className="text-amber">--{label.toLowerCase().replace(/\s+/g, '-')}</span>
        {optional ? <span className="ml-1 text-muted normal-case">(optional)</span> : null}
      </label>
      {children}
      {hint && !error ? <p className="mt-1 text-[11px] text-muted">{hint}</p> : null}
      {error ? (
        <p role="alert" className="mt-1 text-[11px] font-bold text-red">
          [ERR] {error}
        </p>
      ) : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
  error?: string;
  prompt?: string;
  optional?: boolean;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, prompt = '>', optional, className, ...rest },
  ref,
) {
  const inner = (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">{prompt}</span>
      <input ref={ref} className={cn('input', prompt ? 'pl-7' : 'pl-3', error && 'input-error', className)} {...rest} />
    </div>
  );
  if (!label) return inner;
  return (
    <Field label={label} hint={hint} error={error} optional={optional}>
      {inner}
    </Field>
  );
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, optional, className, children, ...rest },
  ref,
) {
  const inner = (
    <select ref={ref} className={cn('input appearance-none pr-8', error && 'input-error', className)} {...rest}>
      {children}
    </select>
  );
  if (!label) return inner;
  return (
    <Field label={label} hint={hint} error={error} optional={optional}>
      {inner}
    </Field>
  );
});

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  hint?: string;
  error?: string;
  optional?: boolean;
};

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, optional, className, ...rest },
  ref,
) {
  const inner = <textarea ref={ref} className={cn('input min-h-24 resize-y', error && 'input-error', className)} {...rest} />;
  if (!label) return inner;
  return (
    <Field label={label} hint={hint} error={error} optional={optional}>
      {inner}
    </Field>
  );
});
