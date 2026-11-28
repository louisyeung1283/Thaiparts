# How we used Codex to build Thaiparts

28 November 2026 · TSIN × Codex hackathon, Imperial College London

This project log pairs excerpts from the build conversation with the changes a judge can inspect or reproduce.

| Builder's request | What Codex did | Evidence |
| --- | --- | --- |
| “Name + match label on the right: Great match / Good match / Possible match instead of the %.” | Changed the shortlist card to present a plain-language fit label. The detailed fit report still explains the underlying evidence and uncertainties. | [Scoring rules](public/shortlist-summary.js) · [original change](https://github.com/louisyeung1283/Thaiparts/commit/9560297ccf756d076eade64cb162ec4d3a004899) |
| “keep the original animation ... and make it actually check the loading boxes as its loading” | Restored the moving gold bar and paced the five checklist states. File and part counts come from the project. The first two checks finish before buyer review. Factory checks, ranking and shortlist writing finish after approval. | [Progress component](public/report-progress.js) · [request handling](public/app.js) |
| “Remove the distance to bangkok port, if you can find images of the company to replace these.” | Removed port estimates and kept the province on each card. Added sources for five company images with an initials fallback for offline use. Manufacturer-uploaded photos take priority. | [Shortlist cards](public/comparison.js) · [company image sources](public/supplier-photos.js) |
| “reupdate the video so that it reflects the ui/ux changes” | Re-recorded the live interface in Chromium. Replaced the loading and shortlist sequences in the existing cut and mixed the original English female narration over the music. | [Demo](demo/thaipartsdemo.mp4) · [earlier music and captions work](https://github.com/louisyeung1283/Thaiparts/commit/e98e14b3de82ba8f8ed4aaaab985d1e25041b238) |

## Verification

- Ran `node --test tests/*.test.mjs` against the public source. All 33 tests passed, including low-score labels, streamed progress split across chunks, and an interrupted request.
- Built the single-file edition with `node scripts/build-offline.mjs`. Opened it in Chromium, ran the kiosk sample, approved the report, and observed all six completed-box counts from zero through five. The resulting shortlist had five match labels and zero port-distance rows.
- The loading text describes the app's processing stages. The Codex credit on that screen refers to the development work documented here.

- Verified speech against the isolated narration in every chapter of the exported MP4. The lowest three-second waveform correlation was 0.987. The export retains the original 80.7-second runtime, chapter starts and English captions.

## Workshop image credits

[Somporn Mould](https://www.sompornmould.com/en/about) · [Alusite Precision](https://www.alusite.net/) · [3D Precision Technology](https://3dprecisiontechnology.com/) · [N T Design Engineering](https://ntdesignengineeringth.com/en/machinery) · [Mechill Engineering](https://mechill.com/equipment.html)
