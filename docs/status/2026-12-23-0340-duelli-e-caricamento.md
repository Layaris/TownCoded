# Colpi dei duelli e caricamento (2026-12-23), nel ramo del deploy unico

- **Duelli**: un colpo di mano conta se l'altro era a portata `RULES.fight.lagMs` (140 ms) prima, quando chi colpisce lo vedeva lì. Prima il 9% dei
  colpi visti arrivare andava a vuoto (20% con rete lenta), ora meno del 2%. Forza delle classi invariata. `apps/web/test/colpi.test.ts`.
- **Caricamento**: una lingua sola, niente libreria 3D nelle pagine di testo, novità scaricate solo se ci sono. `first-load.test.ts` lo controlla.
