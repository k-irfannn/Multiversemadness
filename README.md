# Multiversemadness

[Explore the multiverse tree](https://k-irfannn.github.io/Multiversemadness/)

Explore 4,093 universe markers on an animated 3D tree. Drag to orbit, scroll or pinch to zoom, and select a star to follow its glowing path. Close the details to return to your previous view.

Search by universe, title or actor. Select a cast member to explore linked worlds. Film and cover information varies by entry.

## Local development

Use Node.js 22 and run `npm ci`, then `npm run dev`. Run `npm test` for the checks and `npm run build` to generate the site in `dist/`. GitHub Actions tests and publishes pushes to `main` through GitHub Pages.

## Privacy and credits

Head and hand tracking are optional. The camera starts only when enabled. MediaPipe processes video in the browser. The app does not record or upload camera frames. Some comic covers load from external image hosts when you select a branch.

Built with Three.js, React, Vite and MediaPipe, adapted from [Lily](https://github.com/k-irfannn/lily) and Arpita Tech AI’s Love Words Flower. Tracking uses the MediaPipe [BlazeFace](https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite) and [Hand Landmarker](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) models.

Film credits include Wikidata. Art and production sources are linked in the viewer. Additional credits include [TVmaze](https://www.tvmaze.com/), Wikimedia, MetaHub and Marvel Database. Data provided by Marvel. © 2017 MARVEL. This is an unofficial fan project.
