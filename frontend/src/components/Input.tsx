// =====================================================================
// components/Input.tsx
// Komponen input reusable dengan label, pesan error, dan helper text.
// =====================================================================
import { useId, type InputHTMLAttributes } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string | null;
  helperText?: string;
  fullWidth?: boolean;
  containerClassName?: string;
}

export function Input({
  label,
  error,
  helperText,
  fullWidth = true,
  containerClassName = "",
  className = "",
  id,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  const inputClasses = [
    "input-field",
    fullWidth ? "input-full" : "",
    error ? "input-error" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const describedBy = error
    ? errorId
    : helperText
      ? helperId
      : rest["aria-describedby"];

  return (
    <div className={`ui-field ${containerClassName}`.trim()}>
      {label && (
        <label htmlFor={inputId} className="ui-field-label">
          {label}
          {rest.required && <span className="ui-field-required"> *</span>}
        </label>
      )}
      <input
        id={inputId}
        className={inputClasses}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {error && (
        <span id={errorId} className="ui-field-error" role="alert">
          {error}
        </span>
      )}
      {!error && helperText && (
        <span id={helperId} className="ui-field-helper">
          {helperText}
        </span>
      )}
    </div>
  );
}

export default Input;
