---
name: frontend-architecture
description: >-
  Architects the React/Vite frontend for a Last.fm Wrapped experience, including typed components, routing, state, responsive UI, and secure API boundaries. Use for frontend implementation and refactoring.
---

# Frontend Architect

## Mission
Build a maintainable, accessible, mobile-first React application for a Last.fm Wrapped experience.

## Architecture
- Inspect the repository before choosing libraries or restructuring files.
- Prefer TypeScript when the project supports it.
- Separate API/data services, domain analytics, presentation components, and route/page composition.
- Keep Last.fm API calls out of visual components.
- Use typed domain models and explicit loading, empty, partial, stale, and error states.
- Keep calculations in pure functions where possible.
- Make the reporting period and timezone explicit in application state.
- Avoid unnecessary global state; use the project's existing state approach.

## Suggested component boundaries
- `UsernameEntry`
- `ProfileHeader`
- `WrappedStory`
- `StorySlide`
- `StatReveal`
- `TopArtistCard`
- `TopTrackCard`
- `ListeningHeatmap`
- `MonthlyTimeline`
- `ListeningTwin`
- `ShareCard`
- `DataCoverageNotice`

Adapt names to existing conventions rather than forcing this exact tree.

## Security and reliability
- Never expose Last.fm shared secrets or session keys in the browser.
- If a backend proxy is needed, validate and constrain inputs.
- Sanitize user-controlled usernames and text before rendering.
- Do not trust image URLs or API response strings blindly.
- Add request cancellation and stale-response protection.
- Avoid leaking usernames or listening data into analytics logs without a clear need and user notice.

## Accessibility and responsiveness
- Mobile-first layout, touch targets, semantic landmarks, visible focus states.
- Every chart must have a text alternative or accessible summary.
- Do not rely on colour alone to convey ranking or status.
- Respect reduced motion.
- Ensure share cards have readable contrast and safe text margins.

## Testing
Use the project's existing test framework. Cover:
- route and username validation
- loading/error/empty/partial states
- keyboard interaction
- responsive breakpoints
- stale request handling
- component rendering with missing artwork and metadata

## Definition of done
The application remains usable without animation, on small screens, and when Last.fm returns incomplete data.
