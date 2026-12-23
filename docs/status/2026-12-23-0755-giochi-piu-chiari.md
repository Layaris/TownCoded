# Island games easier to follow (2026-12-23)

No new game, prize, number of the economy, query or migration.

- **Fishing, a real fault**: after the pull on the bite the server said nothing until the first tug, the page kept shouting "pull!", and pulling
  again was a mistake. The server now says `ok` at once (`angling.ts`). A mistake is told in words (`missed` of the line in `three/shore.ts`).
- `Compass` (`Compass.tsx`) points at the next lantern of the run, at the next ring of a course, and at the nearest player for who has it in tag and bomb.
- The run starts again with R or its button, without asking the server.
- Hill and hide and seek: the last five seconds before the hill moves, or before the glint, are counted by the page from the time left (`soonAgain`).
- When who has it goes home, the player it passes to is told. A hill that nobody ever held says so, instead of "two players are needed".
- A throw that hits someone is marked for who threw it. Shrine games: the reason why a stake cannot be placed is under its field.
