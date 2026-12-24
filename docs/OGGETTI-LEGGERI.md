# Aggiungere oggetti all'isola senza appesantirla

Per ogni AI che aggiunge modelli, animali, cavalcature, effetti o costruzioni in `apps/web/src/three/`.

## Il limite

Isola piena, un fotogramma: **1.200 draw call al computer (qualità alta), 600 sul telefono (qualità leggera)**, e triangoli
uguali o minori di prima. Ogni materiale di ogni oggetto è una draw call, due con le ombre.
Si misura con `node scripts/island-weight.mjs` (server locale acceso e isola riempita, vedi sotto).

## Come si fa

1. **Un modello GLB a tinte piatte** (quasi tutti): passa da `Vox` + `graphics.ts`, oppure da `painted(scene, { key })` di
   `three/painted.ts`. Colore, ruvidità, metallo e luce di ogni materiale finiscono nei vertici e il modello diventa **una mesh sola**
   con il materiale condiviso `paintMaterial()`. L'immagine è identica. Il risultato va clonato con `.clone(true)` e montato con `dispose={null}`.
2. **Parti che cambiano da sole** (fiamme, acqua, finestre, neve sui tetti): dai loro un `layer`.
   `null` = tieni il materiale originale. `'roof'`, `'window'`, `'blossom'`, `'accent'` = una mesh in più, a cui dai `makePaint({...})`.
   Tutto ciò da cui dipendono `layer` e `tint` va scritto in `key`. Se la geometria ha `grain` (case e stanze) passalo: `makePaint({ grain: geometry.hasAttribute('grain'), ... })`.
3. **Modello animato con nodi** (animali): `joints: jointsOf(clip)`. I pezzi si uniscono dentro ogni nodo che si muove.
   Per `SkinnedMesh` (cavalcature con ossa) `painted` non va bene: tieni al massimo 4 materiali e usa `SkeletonUtils.clone`.
4. **Forme scritte in codice**: `paintParts([{ geometry, color, roughness, glow }])` e una `<mesh>` con `paintMaterial()`.
   Niente liste di `<mesh>` ognuna con il suo `<meshStandardMaterial>`: sono una draw call l'una.
5. **Tante copie della stessa cosa** (erba, sassi, lanterne, impronte): un `instancedMesh`, come `RingGardens.tsx`.
6. **Ombre** solo da ciò che si nota. Piccoli oggetti, effetti e facce: `castShadow={false}`.
7. **Animazioni**: `useFrame` con `onStage(...)` per saltare ciò che è fuori vista, e il tempo dal `delta`, mai contando i fotogrammi:
   sul telefono l'isola non disegna sempre 60 volte al secondo.
8. **`uniforms` in JSX**: React Three Fiber li copia. Per animarli usa un `ref` e scrivi in `material.uniforms.x.value`
   (è il motivo per cui la pioggia era ferma).
9. Non chiamare mai `dispose()` su `paintMaterial()` o sulle geometrie di `painted()`: sono condivise.

10. **Lanterne e finestre che fanno luce**: niente `pointLight`. Aggiungi il posto in `lampsOf()` (`TownLights.tsx`): la luce finisce nel disegno
    visto dall'alto che `townLight.ts` legge in tutti i materiali. Un materiale scritto a mano chiama `townLight(shader)` in `onBeforeCompile`.
11. **Erba**: un oggetto nuovo sul prato va segnato in `grassMask.ts`, se no i fili gli passano in mezzo.

## Cosa succede da solo

- **Modelli lontani** (`FarDetail.tsx`): ogni mesh pesante riceve una copia con meno triangoli, usata solo quando i dettagli tolti
  sarebbero più piccoli di circa un pixel. Più ci si allontana, più le copie sono leggere: ognuna nasce la prima volta che serve. Non serve fare niente, basta una `Mesh` normale con `position` e `normal` (niente `InstancedMesh`).
  I modelli di `scripts/places/` portano già la loro copia leggera nel nodo `from-afar`: la separa `painted()`.
- **Ritmo dei fotogrammi** (`FramePace.tsx`): il Canvas dell'isola usa `frameloop="never"` ed è `FramePace` a disegnare. Piena fluidità mentre
  si tocca, si cammina o si guarda qualcuno; a riposo 60 al secondo, 30 sul telefono. Una cosa nuova che muove la telecamera da sola va
  aggiunta a `busy` o a `stir` in `WorldScene.tsx`. Le ombre si aggiornano 30 volte al secondo (20 sul telefono), non a ogni fotogramma.
- **Caricamento** (`GraphicAppear.tsx`): dentro la scena usa `SoftGraphic` e non `GraphicAsset`. Il posto resta vuoto, poi il modello cresce dal
  terreno; i cubi compaiono solo se il modello è rotto o ci mette più di 5 secondi.
- **Ombre degli angoli** (`deep.ts`, solo computer): disegna l'isola su un'immagine e poi la ripassa. Il peso che misura `island-weight.mjs` conta tutti i
  passaggi. Misurato il 2026-12-23: computer 559 disegni a fotogramma, telefono 294.
- **Sul telefono** chi si muove (spiriti, animali) usa `ContactShadow` al posto dell'ombra vera.

## Riempire un'isola in locale

```bash
npm run build && cp apps/api/.dev.vars.example apps/api/.dev.vars
cd apps/api && npx wrangler dev --port 8787 --persist-to /tmp/tcstate      # in un altro terminale
A='authorization: Bearer dev-admin-token'; J='content-type: application/json'; O='origin: http://localhost:8787'; U=http://localhost:8787/api/v1
curl -X POST $U/admin/showcase -H "$A" -H "$J" -H "$O" -d '{}'
curl -X POST $U/admin/seed -H "$A" -H "$J" -H "$O" -d '{"arg":14}'
```
