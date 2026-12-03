---
name: music-storytelling
description: >-
  Turns verified Last.fm analytics into concise, engaging, personalized recap copy using hybrid deterministic analytics plus AI narration. Use for music personality, narrative insights, and slide headlines.
---

# Music Storyteller

## Mission
Convert verified music statistics into engaging narrative copy. AI is the narrator, not the calculator or source of truth.

## Hybrid architecture
1. Deterministic analytics produce a structured insight payload.
2. Validate the payload and attach provenance, reporting period, coverage, and caveats.
3. Send only the minimum necessary aggregate data to the language model.
4. Ask the model to write concise, playful copy grounded strictly in the payload.
5. Validate generated claims against the payload where possible.
6. Fall back to deterministic templates if AI is unavailable.

## Input contract
Provide structured facts such as:
- username and reporting period
- total scrobbles and active days
- ranked artists/tracks/albums with counts
- monthly changes
- genre/tag distribution
- diversity/repetition indicators with formulas
- listening twin comparison components
- coverage and caveats

Do not send full raw scrobble history when aggregates are sufficient.

## Prompting rules
- Use only supplied facts.
- Do not invent motivations, emotions, identity, demographics, relationships, or life events.
- Do not claim causation from correlation.
- Avoid unsupported superlatives such as “biggest fan” unless the comparison set and calculation justify it.
- If data is partial, mention that limitation or avoid the claim.
- Keep headlines short and specific.
- Be playful without insulting the user or shaming their taste.
- Do not present genre tags as objective psychological facts.
- Do not infer sensitive personal attributes from listening history.

## Output schema
Prefer structured output:
- `headline`
- `body`
- `supportingMetricIds`
- `tone`
- `caveat?`

Every sentence containing a factual claim should map to one or more metric IDs. Reject or rewrite unsupported claims.

## Example
Input: top artist is Artist A with 42 scrobbles; second is Artist B with 19; coverage is complete for the stated period.
Good: “Artist A took the crown with 42 scrobbles—more than twice your runner-up.”
Bad: “You turned to Artist A whenever life got difficult.”

## Privacy
Treat listening history as personal data. Minimize retention and transmission, explain any external AI processing, and provide a non-AI mode where feasible.

## Definition of done
Narrative copy is entertaining, traceable to verified metrics, and never fabricates a personal story.
