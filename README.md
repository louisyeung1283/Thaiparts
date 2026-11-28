# Thaiparts

Thaiparts helps buyers find Thai manufacturers for custom parts. Upload a drawing, see which workshops could make the part, and ask them for a quote in Thai and English.

Built for the TSIN × Codex hackathon at Imperial College London.

## How it works

1. **Read the drawings together.** The buyer uploads drawings, a bill of materials or a written brief. Thaiparts drafts a report for each part. Click a requirement to check the drawing page or BOM row it came from. Suggested processes and questions for the buyer sit alongside the requirements.
2. **Choose who to approach.** Once the buyer approves the report, the server checks the part against manufacturers’ published capabilities. The shortlist shows up to five workshops. Click a name to see what the workshop can do, the source for that claim and what still needs confirming.
3. **Ask for a quote.** The buyer can read the enquiry in Thai and English and choose which files the workshop gets. In the server edition, the workshop can reply with a price, lead time or available capacity. The buyer can compare replies side by side.

## Try it in a minute

[Download the demo](https://github.com/louisyeung1283/Thaiparts/archive/refs/heads/main.zip), unzip it and open `outputs/thaiparts-demo.html` in Chrome or Edge. The example runs offline without an API key.

| Time | In the demo |
| --- | --- |
| 0–15 s | Open **Upload workspace**, then **Example projects**. Choose **Kiosk parts** to load the drawings, parts list and original enquiry. |
| 15–30 s | Open the label cover in the report. The order calls for two covers per kiosk. Follow the quantity back to the BOM to see why the order is for 100 covers. |
| 30–45 s | Select **Approve & compare factories**, then the label cover. Open a workshop and check which published capability earned it a place on the shortlist. |
| 45–60 s | Select **Preview enquiry**. Read the question the workshop will receive in Thai and English, then tick the files you would attach. |

The language selector in the header switches the buyer and manufacturer interfaces between English and Thai. It remembers the selection in this browser. Drawings, source evidence and messages retain their original wording.

## Confidentiality

Uploading a drawing does not share it with a manufacturer. In live mode, our drawing agent reads the buyer's brief and files through the OpenAI API. The buyer chooses which requirements and original files to send to each workshop. Anyone with the supplier link can read that conversation and open its attachments in full.

Thaiparts holds project uploads in server memory. They expire after four hours of inactivity or when the server restarts. The offline demo runs in the browser and sends no files to OpenAI or suppliers.

## How our two agents work

Thaiparts uses two agents powered by OpenAI. The buyer approves the first agent’s report before the second agent runs.

| Agent | What it receives | What it produces |
| --- | --- | --- |
| **1. Drawing reader** | The buyer’s drawings, bill of materials and written brief, read together. | An editable report for each part. Stated requirements link to a drawing page, BOM row or brief line. Suggested processes and questions for the buyer appear separately. |
| **2. Supplier reviewer** | The approved report, supplier capability records and the server’s comparison results. | A fit report for each shortlisted workshop, with evidence for its strengths and questions about missing information. It drafts the enquiry in Thai and English. |

Between the two calls, the server checks measurable limits for the relevant process and ranks up to five workshops per part. For example, a published CNC turning diameter can support a shaft’s size, while an unpublished surface finish remains a question for the workshop. The buyer previews the enquiry and selects its attachments before sharing.

The prototype marks simple nominal dimensions up to 50 mm and ordinary small chamfers or deburring as **Likely process fit** when the workshop lists a relevant machining process. These screening assumptions do not establish machine capacity. Published constraints, fits, surface finish and inspection remain separate checks.

Each shortlist card shows the share of approved technical requirements the workshop can meet on the available evidence. Published support earns one point, a likely process fit earns half, and an unknown or exceeded limit earns zero. Open the fit report for the breakdown. Quantities, prices and delivery dates are handled in the quotation.

### Architecture

```mermaid
flowchart TD
    files["Buyer uploads · PDF / CSV / TXT"] --> reader["1 · Drawing reader agent"]
    reader --> report["Editable report with page and row citations"]
    report --> approval{"Buyer approves?"}
    approval -->|Edit| report
    approval -->|Approve| match["Node.js · check limits and rank workshops"]
    directory[("50 supplier profiles and claims")] --> match
    match --> review["2 · Supplier review agent"]
    review --> five["Five clickable manufacturer profiles"]
    five --> details["Fit report · evidence · bilingual enquiry"]
    classDef model fill:#e1ebff,stroke:#425788,color:#142749
    classDef buyer fill:#f7ead2,stroke:#98713a,color:#3c2e18
    class reader,review model
    class files,report,approval,five,details buyer
```

### What the workshop receives

The buyer controls the message and attachments. A private link lets the workshop reply, quote or update its availability. Each workshop can also add its own logo or photo.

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

## Thai factory registration

Choose **Register your Thai factory** to enter company identity, registration number, factory address, business contact and production capabilities. The server saves the application privately and checks the submitted registration number, Thai legal name and operating status against the [Thai DBD register](https://opendata.dbd.go.th/). If the registry is unavailable or the details differ, the application requires manual review. A registry match alone never publishes a listing or confirms that the applicant represents the business. Operator review of representative authority and production capabilities is manual. Application records are stored under `var/manufacturers/applications/`. The offline demo previews the form locally.

Manufacturers can attach up to five PDF, PNG or JPEG certificates to a registration (5 MiB per file, 15 MiB total). The server stores the originals privately with the application for manual review. From the server, an operator can export a submission’s files with `node scripts/export-certificates.mjs TP-XXXXXXXX PRIVATE_OUTPUT_FOLDER`. The offline demo previews filenames in the browser.

To give a workshop editing access on the server, run `node scripts/profile-link.mjs TH-14 http://127.0.0.1:4173` with its directory ID and the address buyers use. Share the resulting private link with that workshop. Published edits are stored on disk and shown as **Workshop-reported capabilities** in the process directory and in newly compared reports. Shortlist checks use the separately sourced catalogue.

## Run the app locally

With Node.js 22 or later, run this from the project folder.

```sh
node server.mjs
```

Open [Thaiparts](http://127.0.0.1:4173) and keep the terminal open. On Windows, `Start-thaiparts.cmd` starts the server and opens the app.

To analyse your own files, create a file named `.env` next to `server.mjs`. Add the line below with your own key after the equals sign. Save the file and restart the server. Git ignores this file. The server also accepts `OPENAI_API_KEY` from its environment.

```dotenv
OPENAI_API_KEY=
```

On Windows, double-click `Start-thaiparts.cmd` to use the saved key. For a one-time key, `Start-thaiparts-live.cmd` provides a masked prompt. The local server accepts PDF, CSV and TXT files, up to 12 files and 25 MiB in total. The default model is `gpt-4.1`. Set `OPENAI_MODEL` to change it.

Projects and messages expire after four hours of inactivity or when the server restarts. Manufacturer pictures persist on disk. To try both sides of a conversation on one computer, open the supplier link in a second browser tab. A supplier on another device needs a link to a hosted instance.

## Development

Run `npm test` for the regression suite. Rebuild the offline demo with `node scripts/build-offline.mjs`.
