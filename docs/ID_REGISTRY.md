# ID Registry

Single source of truth for the next available ID in every artefact sequence.
**Update this file immediately whenever a new artefact is created.**

| **Sequence** | **Next Available ID** | **Last Assigned** |
| ------------ | --------------------- | ----------------- |
| EPIC         | EPIC-0053             | EPIC-0052         |
| US           | US-0297               | US-0296           |
| TASK         | TASK-0115             | TASK-0114         |
| AC           | AC-1143               | AC-1142           |
| TC           | TC-0555               | TC-0554           |
| BUG          | BUG-0270              | BUG-0269          |
| Lesson       | L-0103                | L-0102            |
| ENH          | ENH-0017              | ENH-0016          |

**Rules:**

- Consult this file before creating any artefact to get the next available ID.
- Update immediately after assigning — before writing the artefact content.
- IDs are permanent. Retired artefacts are marked `Status: Retired`, never deleted.
- All cross-references must use the full ID (e.g., `US-0003`, not "the login story").
- Zero-padding to 4 digits is cosmetic. IDs beyond 9999 use 5+ digits naturally (e.g. AC-10000). All parser regexes accept variable-length digit sequences.
