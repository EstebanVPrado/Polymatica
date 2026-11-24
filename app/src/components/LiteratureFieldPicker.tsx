import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import type { LiteratureScope } from '@shared/types';
import {
  LITERATURE_FIELDS,
  cleanLiteratureLabel,
  literatureCustomId,
  literatureScopeLabel,
  scopeFromLabels,
} from '@shared/literatureFields';

interface LiteratureFieldPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scopes: LiteratureScope[];
  onChange: (scopes: LiteratureScope[]) => void;
  /** `top-11` when the menu opens downward, `bottom-11` when it opens upward. */
  popoverClassName: string;
}

interface FieldRow {
  id: string;
  label: string;
}

const rowClass = (active: boolean) =>
  `w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
    active ? 'bg-teal-50 text-teal-950' : 'text-zinc-700 hover:bg-zinc-100'
  }`;

export const LiteratureFieldPicker: React.FC<LiteratureFieldPickerProps> = ({
  open,
  onOpenChange,
  scopes,
  onChange,
  popoverClassName,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const fieldInputRef = useRef<HTMLInputElement>(null);
  const subfieldInputRef = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const [activeFieldId, setActiveFieldId] = useState(LITERATURE_FIELDS[0].id);
  const [pendingField, setPendingField] = useState<FieldRow | null>(null);
  const [fieldQuery, setFieldQuery] = useState('');
  const [subfieldQuery, setSubfieldQuery] = useState('');

  useEffect(() => {
    if (open) fieldInputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  const hasSubfield = (fieldId: string, subfieldId: string) =>
    scopes.some((scope) => scope.fieldId === fieldId && scope.subfieldId === subfieldId);

  const toggle = (fieldId: string, subfieldId: string) => {
    if (hasSubfield(fieldId, subfieldId)) {
      onChange(
        scopes.filter((scope) => !(scope.fieldId === fieldId && scope.subfieldId === subfieldId))
      );
      return;
    }
    onChange([...scopes, { fieldId, subfieldId }]);
  };

  const customFields: FieldRow[] = [];
  for (const scope of scopes) {
    if (LITERATURE_FIELDS.some((field) => field.id === scope.fieldId)) continue;
    if (customFields.some((field) => field.id === scope.fieldId)) continue;
    const label = cleanLiteratureLabel(scope.fieldLabel ?? '');
    if (!label) continue;
    customFields.push({ id: scope.fieldId, label });
  }
  if (
    pendingField &&
    !LITERATURE_FIELDS.some((field) => field.id === pendingField.id) &&
    !customFields.some((field) => field.id === pendingField.id)
  ) {
    customFields.push(pendingField);
  }

  const fieldQueryClean = cleanLiteratureLabel(fieldQuery);
  const fieldQueryLower = fieldQueryClean.toLowerCase();
  const fieldRows = [...LITERATURE_FIELDS, ...customFields].filter(
    (field) => !fieldQueryLower || field.label.toLowerCase().includes(fieldQueryLower)
  );
  const exactField = [...LITERATURE_FIELDS, ...customFields].find(
    (field) => field.label.toLowerCase() === fieldQueryLower
  );

  const catalogField = LITERATURE_FIELDS.find((field) => field.id === activeFieldId);
  const activeCustom = customFields.find((field) => field.id === activeFieldId);
  const activeFieldLabel = catalogField?.label ?? activeCustom?.label ?? LITERATURE_FIELDS[0].label;

  const catalogSubfields = catalogField?.subfields ?? [];
  const extraSubfields: FieldRow[] = scopes
    .filter(
      (scope) =>
        scope.fieldId === activeFieldId &&
        !catalogSubfields.some((subfield) => subfield.id === scope.subfieldId)
    )
    .map((scope) => ({
      id: scope.subfieldId,
      label: cleanLiteratureLabel(scope.subfieldLabel ?? '') || scope.subfieldId,
    }));
  const subfieldQueryLower = cleanLiteratureLabel(subfieldQuery).toLowerCase();
  const subfieldRows = [...catalogSubfields, ...extraSubfields].filter(
    (subfield) => !subfieldQueryLower || subfield.label.toLowerCase().includes(subfieldQueryLower)
  );

  const selectField = (field: FieldRow) => {
    setActiveFieldId(field.id);
    const builtin = LITERATURE_FIELDS.some((entry) => entry.id === field.id);
    setPendingField(builtin ? null : field);
    setFieldQuery('');
    subfieldInputRef.current?.focus();
  };

  const commitFieldQuery = () => {
    if (!fieldQueryClean) {
      subfieldInputRef.current?.focus();
      return;
    }
    if (exactField) {
      selectField(exactField);
      return;
    }
    if (fieldQueryClean.length < 2) return;
    selectField({ id: literatureCustomId(fieldQueryClean), label: fieldQueryClean });
  };

  const addTypedSubfield = () => {
    const fieldText = fieldQueryClean || activeFieldLabel;
    const scope = scopeFromLabels(fieldText, subfieldQuery);
    if (!scope) return;
    if (!hasSubfield(scope.fieldId, scope.subfieldId)) {
      onChange([...scopes, scope]);
    }
    if (scope.fieldLabel) setPendingField({ id: scope.fieldId, label: scope.fieldLabel });
    else setPendingField(null);
    setActiveFieldId(scope.fieldId);
    setFieldQuery('');
    setSubfieldQuery('');
    subfieldInputRef.current?.focus();
  };

  const showUseField = fieldQueryClean.length >= 2 && !exactField;
  const typedScope = scopeFromLabels(fieldQueryClean || activeFieldLabel, subfieldQuery);
  const typedLabel = typedScope ? literatureScopeLabel(typedScope) : null;

  const fieldCount = scopes.length;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => onOpenChange(!open)}
        className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition cursor-pointer ${
          open || fieldCount > 0
            ? 'bg-teal-50 text-teal-900 hover:bg-teal-100'
            : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
        }`}
        title="Limit the literature search to selected fields"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
        <span className="whitespace-nowrap">Advanced settings</span>
        {fieldCount > 0 && <span className="tabular-nums text-teal-800">{fieldCount}</span>}
      </button>

      {open && (
        <div
          id={menuId}
          role="dialog"
          aria-label="Advanced settings"
          className={`absolute ${popoverClassName} left-0 z-30 flex w-[36rem] max-w-[80vw] flex-col rounded-2xl border border-zinc-200 bg-white shadow-xl overflow-hidden`}
        >
          <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-900">Advanced settings</div>
              <p className="mt-0.5 text-[11px] leading-4 text-zinc-500">
                Limit the literature search to selected fields.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChange([])}
              disabled={fieldCount === 0}
              className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:pointer-events-none disabled:text-zinc-300 cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="border-b border-zinc-200 px-4 py-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Active filters
            </div>
            {fieldCount === 0 ? (
              <p className="mt-1.5 text-xs text-zinc-500">
                No field limits. The search uses the question alone.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {scopes.map((scope) => {
                  const label = literatureScopeLabel(scope);
                  if (!label) return null;
                  return (
                    <span
                      key={`${scope.fieldId}:${scope.subfieldId}`}
                      className="inline-flex max-w-full items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 pl-2 pr-1 py-0.5 text-[11px] text-zinc-800"
                    >
                      <span className="truncate">{label}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${label}`}
                        onClick={() => toggle(scope.fieldId, scope.subfieldId)}
                        className="inline-flex h-5 w-5 items-center justify-center rounded text-zinc-500 hover:bg-zinc-200/80 hover:text-zinc-800 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2">
          <div className="flex flex-col min-w-0 border-r border-zinc-100" role="group" aria-label="Fields">
            <label className="px-2 pt-2 pb-1">
              <span className="block px-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Field
              </span>
              <input
                ref={fieldInputRef}
                value={fieldQuery}
                onChange={(event) => setFieldQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    event.stopPropagation();
                    commitFieldQuery();
                  }
                  if (event.key === 'Escape' && fieldQuery) {
                    event.preventDefault();
                    event.stopPropagation();
                    setFieldQuery('');
                  }
                }}
                placeholder="Find or add a field"
                maxLength={80}
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-teal-600"
              />
            </label>
            <div className="overflow-y-auto max-h-52 px-1 pb-1">
              {fieldRows.map((field) => {
                const selected = scopes.some((scope) => scope.fieldId === field.id);
                const current = field.id === activeFieldId;
                return (
                  <button
                    key={field.id}
                    type="button"
                    aria-current={current ? 'true' : undefined}
                    onClick={() => selectField(field)}
                    className={rowClass(current)}
                  >
                    <span className="truncate">{field.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
                  </button>
                );
              })}
            </div>
            {showUseField && (
              <button
                type="button"
                onClick={commitFieldQuery}
                className="mx-1 mb-1 px-2.5 py-1.5 rounded-lg text-xs text-left text-teal-900 hover:bg-teal-50 cursor-pointer"
              >
                Use “{fieldQueryClean}”
              </button>
            )}
          </div>
          <div
            className="flex flex-col min-w-0"
            role="group"
            aria-label={`${activeFieldLabel} subfields`}
          >
            <label className="px-2 pt-2 pb-1">
              <span className="block px-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Subfield
              </span>
              <input
                ref={subfieldInputRef}
                value={subfieldQuery}
                onChange={(event) => setSubfieldQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    event.stopPropagation();
                    addTypedSubfield();
                  }
                  if (event.key === 'Escape' && subfieldQuery) {
                    event.preventDefault();
                    event.stopPropagation();
                    setSubfieldQuery('');
                  }
                }}
                placeholder="Find or add a subfield"
                maxLength={80}
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-teal-600"
              />
            </label>
            <div className="overflow-y-auto max-h-52 px-1 pb-1">
              {subfieldRows.map((subfield) => {
                const selected = hasSubfield(activeFieldId, subfield.id);
                return (
                  <button
                    key={subfield.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggle(activeFieldId, subfield.id)}
                    className={rowClass(selected)}
                  >
                    <span className="truncate">{subfield.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
                  </button>
                );
              })}
            </div>
            {typedLabel && (
              <button
                type="button"
                onClick={addTypedSubfield}
                className="mx-1 mb-1 px-2.5 py-1.5 rounded-lg text-xs text-left text-teal-900 hover:bg-teal-50 cursor-pointer"
              >
                Add “{typedLabel}”
              </button>
            )}
          </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-zinc-200 px-4 py-2.5">
            <span className="text-[11px] text-zinc-500">
              {fieldCount === 1 ? '1 field selected' : `${fieldCount} fields selected`}
            </span>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-lg bg-teal-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
