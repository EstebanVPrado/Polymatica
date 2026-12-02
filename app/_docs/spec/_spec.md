# Polymatica — Specification

Polymatica is an app for research in theoretical physics and philosophy of physics, as well as for business and coding.

**For whom:** people like the author who do research — academics, scientists, engineers, investigative journalists, business people.

**Current version:** v0.1 — MVP. The MVP is a product with a small set of functional features, not a product with a lot of half baked features.

## What this folder is

This folder holds the specification documentation for the Polymatica app.

- Each feature has a folder under [`features/`](features/).
- `requirements.md` states what the feature does. Each requirement has a check box: `[ ]` (to do) or `[x]` (done).
- `implementation.md` states how the feature is built: tech choices, architecture, components, and data flow.

## Index

### Foundations

- [Architecture](architecture.md) — tech stack.
- [Design System](design-system.md) — app style: surfaces, depth, borders; color architecture, typographic hierarchy, layout and information density.
- [Conventions](conventions.md) — app-specific naming conventions.
- [App Identity](app-identity.md) — app name, bundle id, npm package, and packaging identifiers.

### Features

- [App Shell](features/001-app-shell/requirements.md)
- [Side Bar](features/002-sidebar/requirements.md)
- [Tabs](features/003-canvas/requirements.md)
- [Search](features/004-search/requirements.md)
- [Projects](features/005-projects/requirements.md)
- [Notes](features/006-notes/requirements.md)
- [AI Chat](features/007-ai-chat/requirements.md)
- [Files](features/008-files/requirements.md)
- [PDF Viewer](features/009-pdf-viewer/requirements.md)
- [Settings](features/010-settings/requirements.md)
- [Feedback](features/011-feedback/requirements.md)
- [Welcome Screen](features/012-welcome-screen/requirements.md)

### Archive

- [Original specification](_archive/spec.md)
