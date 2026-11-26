import type { RichTextFieldHandle } from './RichTextField';

export type EditableField = HTMLInputElement | HTMLTextAreaElement | HTMLDivElement;

export function isRichField(
  target: EventTarget | null
): target is HTMLDivElement & { dataset: { richText?: string } } {
  return target instanceof HTMLDivElement && target.dataset.richText === 'true';
}

export function isEditableField(target: EventTarget | null): target is EditableField {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return true;
  return isRichField(target);
}

export function fieldValueFromRich(el: HTMLDivElement, rich?: RichTextFieldHandle | null): string {
  if (rich) return rich.value();
  return el.innerText;
}

export function fieldValue(
  target: EditableField,
  rich?: RichTextFieldHandle | null
): string {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return target.value;
  return fieldValueFromRich(target, rich);
}

export function fieldSelection(
  target: EditableField,
  rich?: RichTextFieldHandle | null
): { start: number; end: number } {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return {
      start: target.selectionStart ?? 0,
      end: target.selectionEnd ?? 0,
    };
  }
  if (rich) return { start: rich.selectionStart(), end: rich.selectionEnd() };
  return { start: 0, end: fieldValueFromRich(target).length };
}

export function setFieldSelection(
  target: EditableField,
  start: number,
  end: number,
  rich?: RichTextFieldHandle | null
) {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    try {
      target.setSelectionRange(start, end);
    } catch {
      // ignore
    }
    return;
  }
  rich?.setSelection(start, end);
}

export function focusField(target: EditableField, preventScroll?: boolean) {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    target.focus(preventScroll ? { preventScroll: true } : undefined);
    return;
  }
  target.focus();
}

export function selectedFieldText(target: EditableField): string {
  const { start, end } = fieldSelection(target);
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  if (from === to) return '';
  return fieldValue(target).slice(from, to);
}