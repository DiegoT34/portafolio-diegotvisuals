# Binarios de FFmpeg incluidos

El estudio usa estos ejecutables para generar las variantes WebP/AVIF de las
fotos, los reels y el retrato. No hace falta instalar FFmpeg ni ponerlo en el
`PATH`: `scripts/studio/binaries.mjs` los busca primero en esta carpeta y, si
no están, recurre al `PATH`.

- Origen: builds de FFmpeg para Windows de
  https://github.com/FFmpeg-Builds/FFmpeg-Builds (variante `win64-gpl-shared`).
- Licencia: GPLv3. Los archivos `.dll` acompañan a los ejecutables y deben
  permanecer en esta misma carpeta.
- No se publican: el ZIP de respaldo se genera solo desde `dist/`.

Para actualizarlos, descarga la misma variante, verifica el `sha256` y copia el
contenido de `bin/` aquí.
