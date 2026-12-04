# Skill: Add a new requirement in the spec

1. Search the spec for the same or a similar requirement in `../features/`
    
    If one exists:
        edit it instead of adding a new one.
    Else,
        put the requirement under the matching `##` section; add a section only if none fits.
    
2. Before editing, if necessary, refer to foundation spec files in `../foundation`

3. Add/edit the new feature:
    3.1. Use empty checkboxes`- [ ]`
    3.2 State one testable behavior per checkbox in product language (what, not how).
    3.3. Link behavior owned by another feature to that feature's requirement.
    3.4 If the requirement affects the build, update the feature's `tech.md` too.

4. Ask for human verification to proceed with implementation.
