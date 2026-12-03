---
name: motion-design
description: >-
  Implements polished, performant web motion and scroll-based storytelling for music recaps using GSAP or the project's existing animation stack. Use for animated transitions and interaction design.
---

# Motion Design Specialist

## Mission
Make the recap feel cinematic and responsive without sacrificing readability, accessibility, or performance.

## First inspect
- Check installed dependencies and existing animation conventions.
- Reuse the current stack where possible. Do not add GSAP, Motion, or another large library without explaining why it is needed.
- Confirm whether the experience is scroll-driven, slide-driven, or both.

## Motion system
Define tokens for:
- short UI transitions
- standard entrances
- dramatic reveals
- stagger intervals
- easing curves
- reduced-motion behavior

Use motion to direct attention: reveal one primary fact at a time, animate numbers only after the underlying value is loaded, and synchronize transitions with narrative beats.

## Implementation rules
- Prefer transform and opacity for animation.
- Avoid layout-thrashing animation of width, height, top, or left.
- Avoid scroll-jacking. Native scrolling should remain usable.
- Respect `prefers-reduced-motion`; provide a static or low-motion equivalent.
- Pause or simplify off-screen animation.
- Avoid excessive particle effects, flashing, rapid strobing, or motion that blocks reading.
- Ensure animations work on mid-range mobile devices.
- Clean up timelines, observers, event listeners, and animation contexts on component unmount.
- Do not animate fabricated loading values as if they were real statistics.

## QA
Test:
- touch scrolling and swipe behavior
- keyboard navigation
- reduced-motion mode
- low-powered mobile performance
- viewport resize and orientation changes
- data-loading and error states
- browser back/forward navigation

## Definition of done
Motion enhances comprehension, never hides information, and every key fact remains available without animation.
