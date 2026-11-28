# thaiparts

thaiparts helps international buyers source custom parts in Thailand. Start with engineering drawings, a bill of materials or a written brief. Review a source-linked manufacturing report, prepare Thai documentation, compare workshops and request quotations from selected suppliers.

## TSIN × Codex hackathon demo

**Try it in one minute.** Download this repository as a ZIP, extract it, and open `outputs/thaiparts-demo.html` in Chrome or Edge. In **Upload workspace → Example projects**, choose **Kiosk fabrication package**. No installation or API key is required for the bundled example.

The fictional buyer orders a folded stainless-steel rail and an acrylic cover. Inspect the drawing and BOM, approve the requirements, and open one of the five manufacturer cards. Under **Drawing & machine details**, change the rail bend from **2,800 mm to 3,200 mm**. Eak Siam exceeds its published 3,000 mm limit. Jinpao stays within its 4,300 mm limit. Unity Metal's 6,000 mm laser table leaves its bending capacity an open question. Preview the supplier's Thai–English enquiry and choose exactly which files to share.

**Try your own part.** For live document reading, matching and supplier conversations, use the server instructions below. A local API key enables the two model calls.

## Architecture

The buyer approves the extracted requirements before the second model call. The matching engine checks dimensions against the relevant operation and material and keeps each finding attached to its supplier evidence.

```mermaid
flowchart TD
    files["Buyer uploads · PDF / CSV / TXT"] --> reader["1 · Drawing reader"]
    reader --> report["Editable report with page and row citations"]
    report --> approval{"Buyer approves?"}
    approval -->|Edit| report
    approval -->|Approve| match["Node.js · check limits and rank workshops"]
    directory[("50 supplier profiles and claims")] --> match
    match --> review["2 · Supplier reviewer"]
    review --> five["Five clickable manufacturer profiles"]
    five --> details["Fit report · evidence · bilingual enquiry"]
    classDef model fill:#e1ebff,stroke:#425788,color:#142749
    classDef buyer fill:#f7ead2,stroke:#98713a,color:#3c2e18
    class reader,review model
    class files,report,approval,five,details buyer
```

### Manufacturer profiles and supplier communication

```mermaid
flowchart TD
    operator["Operator issues private profile link"] --> editor["Manufacturer profile editor"]
    editor -->|Upload or remove picture| pictures[("Manufacturer pictures on disk")]
    pictures --> shortlist["Buyer shortlist"]
    avatar["Default anonymous avatar"] -->|Picture missing| shortlist
    shortlist --> fit["Manufacturer fit report"]
    fit --> preview["Buyer previews enquiry and selects files"]
    preview -->|Explicit send| thread["Project and supplier conversation"]
    thread --> invite["Revocable supplier link"]
    invite -->|Reply or submit quote| thread
    thread --> workspace["Buyer compares quotes and capacity"]
    classDef store fill:#dcefe7,stroke:#45775d,color:#193526
    class pictures,thread store
```

To issue a manufacturer's private picture editor link, run `node scripts/profile-link.mjs TH-14 http://127.0.0.1:4173` on the server. Use the running app's actual address. Give the link only to the company that owns that profile. Issuing another link replaces the previous one. A supplier can upload a logo or photo, or restore the anonymous avatar. Pictures and edit credentials live in `var/manufacturers/` across restarts. The offline edition uses anonymous avatars.

## Run locally

With Node.js 22 or later, run this command from the folder containing `server.mjs`.

```sh
node server.mjs
```

Open [thaiparts on port 4173](http://127.0.0.1:4173) and keep the terminal open. The app runs with Node's built-in modules. Set `PORT` to choose another port. On Windows, double-click `Start-thaiparts.cmd` to start the server and open the correct address automatically.

**Your own project.** On Windows, double-click `Start-thaiparts-live.cmd` and paste your OpenAI key into the masked prompt. The launcher opens the app with the key set for that run. You can also set `OPENAI_API_KEY` in the server environment before starting. Enter a brief, attach files or do both, then select **Start project**. The buyer can enter up to 8,000 characters and attach up to 12 PDFs, UTF-8 CSVs or UTF-8 TXT files, with a combined limit of 25 MiB. The default model is `gpt-4.1`. Set `OPENAI_MODEL` to use another model supporting PDF input and strict structured output.

**Example project.** Open Upload workspace, select Example projects, then Kiosk fabrication package. Approve the report and open any manufacturer to review the evidence and bilingual enquiry.

## Verification

Run `npm test` for the public regression suite. Run `node scripts/build-offline.mjs` to generate the portable fictional example. Buyer uploads and conversations live in memory and expire after four hours of inactivity. Manufacturer pictures persist on disk.
