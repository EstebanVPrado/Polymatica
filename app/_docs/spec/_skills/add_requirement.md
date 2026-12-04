# Skill: Add a new requirement in the spec

1. Search the spec for the same or a similar requirement. If one exists, edit it instead of adding a new one.
2. Put the requirement in the feature's [`product.md`](../features/) under the matching `##` section; add a section only if none fits.
3. State one testable behavior per checkbox, in product language (what, not how).
4. Reuse the foundations instead of restating them: link [Design System](../design-system.md) or [Conventions](../conventions.md).
5. Use `- [ ]` for to do and `[x]` for done; nest sub-requirements under their parent.
6. Link behavior owned by another feature to that feature's requirement, e.g. [Search](../features/004-search/product.md#search).
7. If the requirement affects the build, update the feature's `tech.md` too.
