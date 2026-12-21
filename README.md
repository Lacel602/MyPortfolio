# Lacel · Game Engineering Lab

Use Node 24 and pnpm. Run these commands at the repository root.

```sh
pnpm install
pnpm dev
pnpm typecheck
pnpm build
pnpm preview
```

The home profile loads a Three.js lake cover on demand. The panorama in `public/home/lake.webp` doubles as a static fallback. Keep the shoreline two thirds of the way down when replacing it. The lighting follows Hanoi time (UTC+7), with dawn from 05:00 to 07:30 and dusk from 16:30 to 19:00. Animation pauses offscreen and with reduced motion. The separate /world route loads React Three Fiber and Drei on demand. Reduced motion skips the interactive scene unless explicitly enabled. The village directory also works without WebGL.

## Git and Vercel

Use the repository root as the Vercel project root and Node 24. The tracked pnpm-lock.yaml pins dependencies. vercel.json selects Vite, builds with pnpm build, serves dist/ and rewrites /world, /projects, /case-studies and both detail routes to the React entry point. No production environment variables are required. Keep the draft flag local.

For a clean local verification run pnpm install --frozen-lockfile and pnpm build. To publish from main, push the approved commit to origin and import Lacel602/MyPortfolio in Vercel. Confirm direct navigation and refresh on the list and detail routes in the preview deployment.

## Slime Village

Tap the ground to walk there (A* pathfinding around cliffs, water and buildings) or use WASD / arrow keys; Shift runs and Space jumps. Tap a building or press E or Enter at its door: the camera lines up square on the door, the door swings open and the view pushes through into a medieval wooden interior. Leave through the glowing doorway, Back to village, or Esc. The island opens in overview; Follow slime tracks the character and Village map returns to the overview. The island has three levels (meadow, west terrace, north plateau) linked by stairs, a waterfall feeding a pond and stream, a bridge, street lamps, a dock with a moored sailboat, circling gulls, and swaying foliage. Layout, terrain height, walkability and pathfinding are in src/village.ts; shared geometry helpers in src/geo.ts; buildings in src/buildings.ts; scene rendering in src/Scenery.tsx; interiors in src/Interior.tsx; controls and the walk-in sequence in src/Campus.tsx; camera poses in src/villageCamera.ts; the slime in src/Slime.tsx; water in src/Ocean.tsx; halos, smoke and particles in src/fx.tsx. Sound is synthesized with Web Audio in src/audio.ts (hops, door creak and thud, bush rustle, ocean and waterfall beds, interior fire) and starts after the first tap or key press; the speaker button mutes it and the choice is remembered.

## Publish content

Edit content/profile.json and content/links.json. Links are arrays of objects with label and url (absolute HTTPS or HTTP). The profile supports email, cv and socialImage. Use a PDF for the CV. The initial copy and domain list in src/content.ts are based on the brief. Review them before launch. Only put public information in profile, links, public/ and world models. Keep secrets and private media outside this repository.

Create a JSON file for each project in content/projects/ and each study in content/case-studies/. Use unique lowercase hyphenated slugs within each folder. Restart development after adding a new folder. Set VITE_SHOW_DRAFTS=true in .env.local and restart pnpm dev for a marked preview. Production builds include only records with status published. Approve every field, link, code sample, credit and media item before publishing. Use null or omit optional fields. The build rejects duplicate slugs and missing titles.

```json
{
  "status": "draft",
  "slug": "working-title",
  "title": "Working title",
  "summary": null,
  "domain": "gameplay",
  "role": null,
  "platform": null,
  "cover": { "path": "assets/projects/working-title/cover.webp", "alt": "Describe the approved cover" },
  "overview": null,
  "ownership": null,
  "systems": null,
  "architecture": null,
  "challenges": null,
  "outcomes": null,
  "media": [],
  "links": []
}
```

Home shows up to three featured projects and three featured studies in ascending order. Set `featured` to true and adjust `order` to choose the items. When no entries are featured, Home uses the first three. The three initial projects have illustrated home thumbnails under `public/home/`. Adding a cover to `assets/projects/<slug>/` takes precedence. The /projects page sorts by the end of the work period, newest first. Set `period` to a pair of months like `["2025-12", "2026-04"]` to include the project in both year filters. If only `year` is known, the project sorts at the end of that year. Set `studio`, `platform` and `gameGenre` for the studio credit and filters. The separate genre field is the longer description on the project page.

The /case-studies page lists all studies with topic filters. Set project to a project slug or an array of slugs for shared work. Use domain gameplay, optimization, rendering, physics or liveops for the corresponding village building. Add problem, constraints, diagnosis, tradeoffs, solution, implementation, code, validation and lessons as plain text. Only include public illustrative or approved code. Detail URLs are /projects/working-title and /case-studies/study-slug.

Drop one or two images into `assets/case-studies/<slug>/`, for example `screenshot-1.webp` and `screenshot-2.webp`. Set galleryAlt in the matching JSON for descriptive alt text. The first image also appears on the card. An optional cover.* takes priority on the card and appears first in the gallery. Development shows filenames in unused slots. The production gallery reserves space until the first image arrives and then displays just the available images.

Each metrics array item needs label, numeric baseline and final, unit, context and ownerValidated. Keep ownerValidated false until the owner has confirmed the numbers and recorded the device, scene, build settings and test method in context. Only validated complete rows ship. Review narrative claims separately.

## Project showcase pages

Each project in content/projects/ gets its own page at /projects/slug, with tabs to switch between projects, a store button (store: platform ios or android, url, and status live, removed or review; removed shows Not available next to the link and review shows In review without one), a full tech stack (tech), short skill tags for the cards (tags), skill cards (skills) and a gameplay gallery. storeName appears as Store title when the listing name differs. order sets the tab and card order. Drop media into assets/projects/slug/ and no JSON edit is needed: cover.* becomes the cover, icon.* becomes the square 1:1 app icon on the page, the tabs and the card, every other image becomes a screenshot (sorted by name, alt text from galleryAlt), and each .mp4 or .webm becomes a gameplay video (alt text from videoAlt, captions from a .vtt with the same name). In development, empty slots show the expected file name until at least three screenshots and one video are present; production hides missing media.

## Assets and deployment

Use paths relative to the repository root beginning with assets/. Use web-optimized WebP, AVIF, JPEG, PNG or GIF. Each media entry has path and alt. For video add kind "video", an MP4 or WebM path and a captions path to an English VTT file. Use an image cover for cards. Missing covers get a geometric fallback. Referenced files are copied by vite.config.mjs during build.

To replace a building, add a self-contained GLB or embedded glTF to assets/world/ named studio, optimization, rendering, physics, liveops or contact with the corresponding extension. Use Y up, centered ground pivot, entrance toward +Z, footprint about 4 × 3.4 units and height below 4.5. The procedural buildings are the default; a custom model replaces the procedural house but keeps its walk-in camera move. Reserve assets/world/textures/ for future environment work.

Deploy dist/ to the root of a static host. public/_redirects supplies the SPA rewrite for Netlify. On other hosts configure a fallback to /index.html for unknown paths while serving existing files directly. Test a project and study URL by opening each in a fresh tab. Rebuild after editing records or assets.
