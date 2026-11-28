// Transcribed from the two drawing sheets, two BOM lines and the fictional buyer enquiry.
// The server identifies these exact three files before using this offline report.
const drawing = { file: "drawings-rev-a.pdf" };
const bom = { file: "bill-of-materials.csv" };
const enquiry = { file: "enquiry.txt" };

function part(id, name, page, unitsPerSet, drawingRequirements, techniques, questions) {
  const sheet = { ...drawing, location: `Page ${page}` };
  const row = { ...bom, location: `Row ${page + 1}` };
  const scope = { ...enquiry, location: "Line 3" };
  const terms = { ...enquiry, location: "Line 5" };
  const fields = [
    ...drawingRequirements.map(([kind, label, value, unit]) => [kind, label, value, unit, sheet]),
    ["sets", "Sets requested", 50, "sets", row],
    ["units_per_set", "Units per set", unitsPerSet, "pcs", row],
    ["quantity", "Total quantity", 50 * unitsPerSet, "pcs", row],
    ["assembly", "Final assembly", "Buyer will assemble. Either line may be quoted individually.", "", scope],
    ["delivery_city", "Delivery destination", "Bangkok", "", terms],
    ["delivery_date", "Requested delivery", "2027-02-01", "", terms],
    ["substitution", "Material substitutions", "Identify any proposed substitution before quoting.", "", terms],
    ["commercial", "Quote details", "Earliest delivery, unit price, setup fees, currency, freight, tax basis and quote validity.", "", terms],
  ];
  return {
    id, name, revision: "A",
    requirements: fields.map(([kind, label, value, unit, source]) => ({
      id: `${id}-${kind}`, label, value: String(value), unit: unit || "", kind, source: { ...source },
    })),
    techniques, questions,
  };
}

export function sampleReport() {
  return {
    title: "Kiosk fascia parts",
    parts: [
      part("K-101", "Fascia rail", 1, 1, [
        ["bend_length", "Bend length", 2800, "mm"],
        ["material", "Material", "SUS304 stainless steel"],
        ["thickness", "Sheet thickness", 2, "mm"],
        ["process", "Forming operation", "Bending"],
        ["bend_count", "Parallel bends", 2, "bends"],
        ["bend_angle", "Bend angle", 90, "deg"],
        ["section_width", "Outer channel width", 100, "mm"],
        ["section_height", "Outer channel height", 30, "mm"],
        ["radius", "Internal bend radius", "Supplier to propose"],
        ["tolerance", "Dimensional tolerance", "±1", "mm"],
        ["finish", "Edge finish", "Deburr all edges"],
      ], [
        "Cut a flat blank to size before forming. The buyer leaves the cutting method open.",
        "A press brake could form the U-section. The workshop should propose its tooling and internal bend radius.",
      ], [
        "Do you require a material certificate or a dimensional inspection record with the rails?",
      ]),
      part("K-102", "Label cover", 2, 2, [
        ["material", "Material", "Clear acrylic"],
        ["thickness", "Sheet thickness", 4, "mm"],
        ["process", "Profile cutting", "Laser cutting"],
        ["length", "Finished length", 200, "mm"],
        ["width", "Finished width", 80, "mm"],
        ["tolerance", "Dimensional tolerance", "±0.5", "mm"],
        ["finish", "Edge finish", "Deburr all edges"],
      ], [
        "Nest the rectangular profiles on a sheet before laser cutting the batch.",
      ], [
        "Is a polished optical edge required in addition to the specified deburring?",
      ]),
    ],
  };
}
