# Last.fm Wrapped — Antigravity Skill Pack

A workspace-ready set of eight specialist Agent Skills and project-level instructions for building an animated Last.fm Wrapped experience.

## Included
- `AGENTS.md` — project-wide operating rules.
- `.agents/skills/lastfm-data-engineer/`
- `.agents/skills/music-analytics/`
- `.agents/skills/listening-twin/`
- `.agents/skills/creative-art-direction/`
- `.agents/skills/motion-design/`
- `.agents/skills/frontend-architecture/`
- `.agents/skills/music-storytelling/`
- `.agents/skills/qa-data-integrity/`
- `docs/LASTFM_API_NOTES.md` — implementation notes and official references.
- `docs/METRIC_CONTRACT.md` — metric and coverage contracts.

## Install
1. Extract this archive into the root of your project.
2. Keep the `.agents/` directory at the project root.
3. Antigravity should discover workspace skills from `.agents/skills/`.
4. Open/reload the workspace. If skills do not appear, inspect Antigravity's Customizations/Skills panel or restart the agent.
5. Ask Antigravity to inspect `AGENTS.md` and summarize the project constraints before implementation.

## Invoke manually
Use slash commands corresponding to skill names, for example:
- `/lastfm-data-engineer`
- `/music-analytics`
- `/listening-twin`
- `/creative-art-direction`
- `/motion-design`
- `/frontend-architecture`
- `/music-storytelling`
- `/qa-data-integrity`

Autonomous skill activation is also supported when the task description matches a skill.

## Important
This pack provides instructions, not a working application or trained model. It does not include an API key. Configure secrets securely on the server side. Confirm current Last.fm API requirements before implementation.

## Official references
- Antigravity Agent Skills: https://antigravity.google/docs/skills
- Last.fm API: https://www.last.fm/api
