# Manjha Sky artwork

The files listed here are original, generated for this project with OpenAI image generation and processed locally with sharp. No source art was downloaded or traced.

- `skyline-dawn.webp`: generated transparent dawn skyline, resized and alpha-edge cleaned with sharp.
- `skyline-day.webp`, `skyline-noon.webp`, `skyline-dusk.webp`, `skyline-night.webp`: color and lighting variants derived from the generated dawn skyline with sharp and pixel color transforms.
- `clouds.webp`: generated transparent cumulus cloud; resized and encoded with sharp.
- `menu.webp`: generated golden-hour rooftop hero; resized and encoded with sharp.
- `materials/`: seamless colour, normal and roughness maps baked with video-go from its procedural materials and `scripts/materials.vg`.

The 3D models in `public/models/` are video-go components, exported and compressed. Rebuild both with `node scripts/bake-environment.mjs`.
