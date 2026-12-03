---
name: listening-twin
description: >-
  Designs explainable Last.fm taste matching between public users using artist, track, and album overlap. Use for Listening Twin, compatibility scores, and side-by-side taste comparisons.
---

# Listening Twin Algorithm

## Mission
Find meaningful musical similarity between two consenting public Last.fm profiles. The result must be explainable, reproducible, and honest about the data window.

## Data and privacy
- Accept public usernames; do not request passwords.
- Only compare data that is publicly available or explicitly authorized.
- Respect private profiles and API restrictions.
- Do not infer sensitive personal attributes, age, location, identity, or personality from music taste.
- Avoid exposing a user's full listening history unnecessarily. Show aggregate comparisons and a small number of examples.

## Comparison pipeline
1. Fetch comparable top-artist and top-track datasets for both users using the same period and comparable limits.
2. Normalize names conservatively; preserve original display names.
3. Prefer stable Last.fm artist/track identifiers when available. Name-only matching must account for punctuation, featured artists, remasters, and ambiguous titles.
4. Compute overlap and ranking similarity separately.
5. Return component scores, matched entities, unique favourites, coverage, and method version.

## Recommended explainable metrics
Implement and document:
- `artistJaccard = |A ∩ B| / |A ∪ B|`.
- `trackJaccard = |T1 ∩ T2| / |T1 ∪ T2|`.
- Weighted overlap using normalized play-count weights.
- Rank similarity using Spearman correlation over shared entities only, with a minimum shared-item threshold.
- Optional Last.fm Tasteometer result, if current API availability, parameters, and response behavior are verified from official docs. Treat it as a separate signal, not ground truth.

A combined score may be used only after documenting weights and validating behavior on test fixtures. Example starting point: 50% artist overlap, 35% track overlap, 15% rank similarity. If a component cannot be computed, renormalize remaining weights and disclose the missing component. Do not imply scientific validity.

## UX output
Show:
- overall similarity percentage with a “how this is calculated” explanation
- shared top artists and tracks
- each user's distinctive artists
- strongest shared artist
- data period and number of items compared
- confidence/coverage label

Avoid false precision. Prefer rounded whole percentages and language such as “strong overlap in this sample” over claims of destiny or perfect compatibility.

## Edge cases
- identical usernames
- empty or tiny profiles
- private/inaccessible profile
- different data coverage
- one user has far more scrobbles than the other
- artist aliases and collaborations
- same track title by different artists
- API failures during one side of comparison

## Tests
Use deterministic fixtures for identical, disjoint, partially overlapping, skewed-size, and sparse profiles. Verify symmetry: comparing A to B must produce the same overall score as B to A.

## Definition of done
Every score has a versioned formula, reproducible inputs, and an explanation visible to users.
