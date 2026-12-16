# ID Registry

Single source of truth for the next available ID in every artefact sequence.
**Update this file immediately whenever a new artefact is created.**

| **Sequence** | **Next Available ID** | **Last Assigned** |
| ------------ | --------------------- | ----------------- |
| EPIC         | EPIC-0055             | EPIC-0054         |
| US           | US-0300               | US-0299           |
| TASK         | TASK-0124             | TASK-0123         |
| AC           | AC-1155               | AC-1154           |
| TC           | TC-0562               | TC-0561           |
| BUG          | BUG-0270              | BUG-0269          |
| Lesson       | L-0110                | L-0109            |
| ENH          | ENH-0017              | ENH-0016          |

**Rules:**

- Consult this file before creating any artefact to get the next available ID.
- Update immediately after assigning — before writing the artefact content.
- IDs are permanent. Retired artefacts are marked `Status: Retired`, never deleted.
- All cross-references must use the full ID (e.g., `US-0003`, not "the login story").
- Zero-padding to 4 digits is cosmetic. IDs beyond 9999 use 5+ digits naturally (e.g. AC-10000). All parser regexes accept variable-length digit sequences.
