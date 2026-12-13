// =====================================================================
// components/TagInput.tsx
// Editor tag sederhana: chip + input, dengan saran tag yang sudah ada.
// =====================================================================
import { useId, type KeyboardEvent } from "react";
import { MAX_TAG_LENGTH } from "../data/tags";

export interface TagInputProps {
  tags: string[];
  draft: string;
  onDraftChange: (value: string) => void;
  onAdd: (raw: string) => void;
  onRemove: (tag: string) => void;
  suggestions?: string[];
  error?: string | null;
  disabled?: boolean;
  helperText?: string;
}

export function TagInput({
  tags,
  draft,
  onDraftChange,
  onAdd,
  onRemove,
  suggestions = [],
  error,
  disabled = false,
  helperText = "Tekan Enter atau koma untuk menambah. Maksimal 20 tag, 60 karakter per tag.",
}: TagInputProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  const commit = () => {
    if (draft.trim()) onAdd(draft);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit();
    } else if (event.key === "Backspace" && !draft && tags.length > 0) {
      onRemove(tags[tags.length - 1]);
    }
  };

  const unusedSuggestions = suggestions
    .filter((tag) => !tags.includes(tag))
    .slice(0, 8);

  return (
    <div className="ui-field tag-field">
      <label htmlFor={inputId} className="ui-field-label">
        Tag (Opsional)
      </label>

      {tags.length > 0 && (
        <ul className="tag-chip-list" aria-label="Tag terpilih">
          {tags.map((tag) => (
            <li key={tag} className="tag-chip">
              <span>{tag}</span>
              <button
                type="button"
                className="tag-chip-remove"
                onClick={() => onRemove(tag)}
                aria-label={`Hapus tag ${tag}`}
                disabled={disabled}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="tag-input-row">
        <input
          id={inputId}
          type="text"
          className={`input-field input-full ${error ? "input-error" : ""}`.trim()}
          value={draft}
          maxLength={MAX_TAG_LENGTH}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={commit}
          placeholder="Contoh: tumbler, hitam"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : helperId}
          disabled={disabled}
        />
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={commit}
          disabled={disabled || !draft.trim()}
        >
          Tambah
        </button>
      </div>

      {error ? (
        <span id={errorId} className="ui-field-error" role="alert">
          {error}
        </span>
      ) : (
        <span id={helperId} className="ui-field-helper">
          {helperText}
        </span>
      )}

      {unusedSuggestions.length > 0 && (
        <div className="tag-suggestions">
          <span className="tag-suggestions-label">Tag yang sudah dipakai:</span>
          {unusedSuggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              className="tag-suggestion"
              onClick={() => onAdd(tag)}
              disabled={disabled}
            >
              + {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default TagInput;
