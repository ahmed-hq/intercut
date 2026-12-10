---
name: publish-artifact
description: Republish Intercut's Claude artifact from the current main branch. Use after merging to main, or when asked to update, sync or publish the artifact.
---

# Publish the Intercut artifact

The Cloudflare site and the Claude artifact are built from the same code.
Cloudflare rebuilds itself on every push to main. The artifact does not:
Claude's artifact publishing isn't available from CI, so it is republished
from a Claude Code session with this skill.

The artifact's slug and URL are in `.claude/artifact.json`. Never create a new
artifact; always republish that one.

1. Be on an up-to-date `main` with a clean tree: `git checkout main && git pull`.
2. `npm ci` if dependencies changed, then `npm run build:artifact`
   (outputs `dist-artifact/`, relative asset paths).
3. `node scripts/artifact-files.mjs` prints the file list.
4. Read the live version with `get_artifact` (slug from `.claude/artifact.json`),
   then call `publish_files` with that slug, `base_version` = the live version,
   `mode: "replace"` (asset names are hashed, so old files must go), the file
   list from step 3, and `shared_live` set to the artifact's `read` value if it
   is `users`, `org` or `public` (plus `artifact_title` when public).
5. `read_declaration` and check `downloads` is still declared. If it isn't,
   `declare_capabilities` with `{"downloads": true}` (the MP4 save needs it).
6. Reply with the artifact URL and the commit it was built from.

Do not change app code to make it work in the artifact; anything
artifact-specific belongs behind a runtime check like
`src/features/export/saveFile.ts`.
