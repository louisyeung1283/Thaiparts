THAIPARTS | EXAMPLE INPUTS AND SUPPLIER EVIDENCE

Use the buyer files to try the engineering review and sourcing workflow. In the application, open Upload workspace → Example projects, or submit the original file set from disk. The parent project README contains the start command and the one-minute walkthrough.

Buyer files

dmf2-upload/ contains four original, single-page project drawings: Housing1.pdf, SHAFT.pdf, CONNECTOR.pdf and HANDLE.pdf. The pages describe individual aluminium parts. An exact alloy, temper, order quantity and requested delivery date are buyer questions. The housing title block leaves its revision blank.

buyer-upload/ contains the fictional kiosk order: drawings-rev-a.pdf, bill-of-materials.csv and enquiry.txt. The BOM covers 50 sets with one rail and two covers per set. Change the rail's requested bend length on the approved comparison to see how a workshop's published limit affects the shortlist. The original drawing remains available alongside the edited request.

Catalogue

suppliers.json contains 50 real manufacturer profiles and 89 claim records, reviewed 27–28 November 2026. The initial 16 supplied profiles are supplemented by 34 researched profiles. Each evidence note belongs to a specific profile, process and material scope and points to its published source. A catalogue entry is a lead for a sourcing enquiry. A quotation, production slot or confirmation of fit comes from a supplier reply.

supplier_id is an internal identifier. A null province means the location was unverified. An absent material, process or numeric limit records an information gap. Most dimension fields use millimetres. Read the key and the claim together. For example, max_sheet_length_mm can describe the cutting table, max_bend_length_mm the bending operation and max_bar_diameter_mm the feed on an individual turning machine. A machine envelope alone does not establish the tolerance achievable on the finished part.

Other reference files

resources.json indexes sources, coverage, access conditions, field definitions and a short English–Thai glossary. The manufacturer's public profile may predate the review date. Entity registration, factory location and documented machining capability are separate facts.

demo-checks.json contains kiosk extraction checks, a bilingual enquiry and two fictional quotations for the rail. The worked unit-price and tooling subtotals are THB 37,500 and THB 37,000. Both leave freight and tax open. These figures are test inputs, independent of the real supplier catalogue. Leave this file, resources.json and suppliers.json outside the buyer upload.

In the commercial workspace, record a supplier date and source for actual quotations and capacity updates. Current price, valid dates, quantity and available weekly or monthly output remain unknown until supplied. The seed catalogue contains no live production commitments.
