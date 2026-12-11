# Skill: Add a new requirement in the spec

In this skill, a human will give you new requirement(s) to add or edit in the spec files.

DON'T IMPLEMENT THE SPEC, ONLY MODIFY THE SPEC!

# Steps

1. Read foundation spec files in `../foundation` and the spec files in `../features/` related to that feature.

2. Is something CRITICAL missing in the human's new requirement? 

If yes, ask human for clarifications or decisions. Make a list of clarifications/questions and include a suggestion.

3. Ask for permission to implement.

4. Add / edit new requirement(s):
    
    If a conflicting requirement exists:
        Edit it instead of adding a new one. The spec file is not a change log, so rewrite the specification. E.g. correct: `the button color is red` -> `the button color is blue`, incorrect: `the button color is red` -> `the button color is blue, not red`.

    If no conflicting requirement exists::
        Add a new requirement. Put it under the matching `##` section or add a section only if none fits.

5. Verify

  Use UI interaction to validate requirement. Fix if necessary.

---

# Guidelines: 
- Minimalism: Consolidate the requirement into as few lines as possible. If multiple lines are necessary, use indentation whenever appropriate.
- If the user gives a screenshot or image
  - Please rename it if necessary.
  - Place it in the appropriate feature folder.
  - Reference screenshot in spec.

# Rules to add/edit the new feature:
- Update the `product.md` files with one testable behavior per checkbox in product language (what, not how).
-  If the requirement affects the build, update the feature's `tech.md` too.
- Link behavior owned by another feature to that feature's requirement.
- Use empty checkboxes `- [ ]`
