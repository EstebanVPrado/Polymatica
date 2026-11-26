export function isRichField(target) {
    return target instanceof HTMLDivElement && target.dataset.richText === 'true';
}
export function isEditableField(target) {
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
        return true;
    return isRichField(target);
}
export function fieldValueFromRich(el, rich) {
    if (rich)
        return rich.value();
    return el.innerText;
}
export function fieldValue(target, rich) {
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
        return target.value;
    return fieldValueFromRich(target, rich);
}
export function fieldSelection(target, rich) {
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        return {
            start: target.selectionStart ?? 0,
            end: target.selectionEnd ?? 0,
        };
    }
    if (rich)
        return { start: rich.selectionStart(), end: rich.selectionEnd() };
    return { start: 0, end: fieldValueFromRich(target).length };
}
export function setFieldSelection(target, start, end, rich) {
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        try {
            target.setSelectionRange(start, end);
        }
        catch {
            // ignore
        }
        return;
    }
    rich?.setSelection(start, end);
}
export function focusField(target, preventScroll) {
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        target.focus(preventScroll ? { preventScroll: true } : undefined);
        return;
    }
    target.focus();
}
export function selectedFieldText(target) {
    const { start, end } = fieldSelection(target);
    const from = Math.min(start, end);
    const to = Math.max(start, end);
    if (from === to)
        return '';
    return fieldValue(target).slice(from, to);
}
