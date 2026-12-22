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
   Tutto ciò da cui dipendono `layer` e `tint` va scritto in `key`.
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

## Riempire un'isola in locale

```bash
npm run build && cp apps/api/.dev.vars.example apps/api/.dev.vars
cd apps/api && npx wrangler dev --port 8787 --persist-to /tmp/tcstate      # in un altro terminale
A='authorization: Bearer dev-admin-token'; J='content-type: application/json'; O='origin: http://localhost:8787'; U=http://localhost:8787/api/v1
curl -X POST $U/admin/showcase -H "$A" -H "$J" -H "$O" -d '{}'
curl -X POST $U/admin/seed -H "$A" -H "$J" -H "$O" -d '{"arg":14}'
```
