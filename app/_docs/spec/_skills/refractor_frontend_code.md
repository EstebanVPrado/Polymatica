# Skill: Refractor frontend code

Consistency means the [Design System](../design-system.md) and the feature [product specs](../features/). Match those. Leave the visual language as specified there.

Step 1: Audit

Write an audit.md file with:
    1. UI: where is there duplicate UI code, dead UI code, or inconsistent UI (spacing, type, color, or components that should match)?
    2. UX: where is there duplicate interaction code, dead interaction code, or inconsistent UX (the same action with different behavior, labels, or feedback)?

For each finding, say whether the fix preserves behavior or changes it, and list every screen it touches.

Step 2: Suggestions

Write a suggestions.md file with one entry per audit finding. Tag each entry `preserve-behavior` or `behavior-change`, and name the screens it touches.

Step 3: Refractor

Apply one `preserve-behavior` suggestion at a time, without changing behavior, copy, or layout except where that suggestion says to. Apply a `behavior-change` suggestion only after it is explicitly accepted.

After each suggestion, exercise the screens it touches in the running app, then take the next.
