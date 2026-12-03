# Last.fm Wrapped — Agent Operating Instructions

## Product mission
Build an original, animated, mobile-first annual music recap powered primarily by public Last.fm data. The product should feel like a story, not a dashboard. It includes an explainable Listening Twin comparison and hybrid AI storytelling.

## Mandatory skills
Use the relevant workspace skills in `.agents/skills/`:
- `lastfm-data-engineer` for API integration and ingestion.
- `music-analytics` for all statistics and rankings.
- `listening-twin` for user-to-user taste comparisons.
- `creative-art-direction` for visual identity and narrative sequence.
- `motion-design` for animation and interaction.
- `frontend-architecture` for React/Vite architecture.
- `music-storytelling` for AI-generated narrative copy.
- `qa-data-integrity` before release and after data-pipeline changes.

Read the complete relevant `SKILL.md` before doing specialist work. Multiple skills may apply to one task.

## Product requirements
1. Username-only public profile lookup is the default entry path.
2. Never ask for a Last.fm password.
3. Do not require OAuth/authentication for features that public data can support.
4. Make data period, timezone, fetch timestamp, and coverage visible.
5. Include an animated story sequence and a shareable recap.
6. Include Listening Twin with explainable similarity components.
7. AI may narrate verified analytics; it must never calculate or invent the underlying statistics.
8. Provide reduced-motion and non-AI fallbacks.

## Source-of-truth hierarchy
1. Official Last.fm API documentation for endpoint behavior and requirements.
2. Existing project code and tests for established conventions.
3. Skill references in this repository.
4. General engineering knowledge.

If documentation and assumptions conflict, verify against official docs and record the decision.

## Non-negotiable integrity rules
- Never fabricate listening history, play counts, track durations, genres, rankings, or user attributes.
- A scrobble is not equivalent to a complete play or exact listening duration.
- Do not claim full-year coverage unless timestamped data coverage demonstrates it.
- Never silently truncate paginated history.
- Distinguish complete, partial, stale, and unknown coverage.
- Keep every statistic reproducible and traceable to inputs and a calculation.
- Do not infer sensitive personal traits from music taste.
- Respect public/private profile boundaries and API terms.

## Security
- Store API keys and any shared secret only in server-side environment variables.
- Never commit `.env`, credentials, session keys, or tokens.
- Do not expose shared secrets in browser code.
- Validate usernames and all user-controlled inputs.
- Avoid logging raw listening histories or unnecessary personal data.

## Engineering workflow
1. Inspect the repository, package manager, framework, tests, and deployment target.
2. Summarize the existing architecture before major changes.
3. Propose a small implementation plan and identify unknowns.
4. Verify current Last.fm API method behavior before coding API integration.
5. Implement typed services and normalized domain models.
6. Implement deterministic analytics before AI narration or visual polish.
7. Build the story UI from reusable components.
8. Add Listening Twin with a documented, versioned formula.
9. Add AI narration only after metric contracts are stable.
10. Test happy paths, empty/private/error/partial states, date boundaries, pagination, reduced motion, and mobile layouts.
11. Run the project's lint, typecheck, unit tests, and build; report actual results.

## Preferred architecture
Use the existing stack if present. If starting fresh, prefer:
- React + TypeScript + Vite for the client.
- A small server-side API layer for Last.fm requests and secret handling.
- Pure TypeScript analytics functions.
- A provider abstraction for Last.fm data.
- A tested, versioned similarity algorithm.
- An optional AI narration adapter with deterministic fallback.

Do not add dependencies without explaining their purpose and maintenance cost.

## Definition of done
A feature is complete only when it is implemented, tested, accessible, responsive, documented, and honest about data limitations. Do not report tests as passing unless they were actually run.
