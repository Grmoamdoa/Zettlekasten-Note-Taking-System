import { mkdir, copyFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "tests", "fixtures", "template-analysis");
const suppliedPlanner = process.argv[2];
const paper = "#fffdf8";
const rule = "#3d5e7d";
const ink = "#1d2b36";

await mkdir(output, { recursive: true });

const svg = (width, height, body) => Buffer.from(`
  <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="${paper}"/>
    <g fill="none" stroke="${rule}" stroke-width="3" stroke-linecap="square">${body}</g>
  </svg>
`);

const render = async (name, width, height, body) => {
  await sharp(svg(width, height, body)).png({ compressionLevel: 9 }).toFile(join(output, name));
};

await render("simple-ruled.png", 800, 1_000, `
  <g fill="${ink}" stroke="none" font-family="Arial, sans-serif">
    <text x="82" y="80" font-size="31" font-weight="700">Daily reflection</text>
    <text x="82" y="124" font-size="17">Write one clear thought on each line.</text>
  </g>
  ${[180, 260, 340, 420, 500, 580, 660, 740].map((y) => `<path d="M 160 ${y} H 720"/>`).join("\n")}
`);

await render("boxed-merged-form.png", 1_000, 1_000, `
  <g fill="${ink}" stroke="none" font-family="Arial, sans-serif">
    <text x="100" y="90" font-size="34" font-weight="700">Project brief</text>
    <text x="130" y="190" font-size="18">Goal</text>
    <text x="530" y="190" font-size="18">Owner</text>
    <text x="130" y="340" font-size="18">Evidence</text>
    <text x="530" y="340" font-size="18">Due date</text>
    <text x="130" y="500" font-size="18">Notes</text>
  </g>
  <path d="M 100 150 H 900 M 100 300 H 900 M 100 450 H 900 M 100 650 H 900"/>
  <path d="M 100 150 V 650 M 900 150 V 650 M 500 150 V 450"/>
`);

await render("dense-sixteen-column-grid.png", 1_000, 700, `
  <g fill="${ink}" stroke="none" font-family="Arial, sans-serif">
    <text x="100" y="82" font-size="30" font-weight="700">Sixteen-column tracker</text>
    <text x="100" y="120" font-size="16">Every narrow cell is intentionally writable.</text>
  </g>
  <path d="M 100 180 H 900 M 100 330 H 900 M 100 480 H 900"/>
  ${Array.from({ length: 17 }, (_, index) => `<path d="M ${100 + index * 50} 180 V 480"/>`).join("\n")}
`);

await render("colored-antialiased-form.png", 1_200, 900, `
  <g fill="${ink}" stroke="none" font-family="Arial, sans-serif">
    <text x="110" y="90" font-size="33" font-weight="700">Field notes</text>
    <text x="140" y="205" font-size="18">Observation</text>
    <text x="660" y="205" font-size="18">Follow-up</text>
  </g>
  <rect x="110" y="150" width="470" height="220" rx="1"/>
  <rect x="620" y="150" width="470" height="220" rx="1"/>
  <rect x="110" y="410" width="980" height="300" rx="1"/>
  <g stroke="${paper}" stroke-width="4">
    <path d="M 337 149 V 153 M 820 367 V 373 M 1060 408 V 413"/>
  </g>
`);

if (suppliedPlanner) {
  await copyFile(resolve(suppliedPlanner), join(output, "complex-monthly-planner.png"));
}

await writeFile(join(output, "README.md"), `# Real template-analysis fixtures\n\nThese PNG/PDF files are committed visual fixtures, not screenshots synthesized inside a test. Regenerate the authored PNG set with:\n\n\`\`\`bash\nnode scripts/generate-template-analysis-fixtures.mjs /absolute/path/to/complex-planner.png\n\`\`\`\n\nThe complex planner is the exact user-supplied 1920 x 2160 PNG. Expected source-pixel geometry is asserted in the raster visual-contract suite. The fillable PDF is generated separately by \`scripts/generate-template-analysis-pdf-fixture.py\` and rendered with Poppler for visual verification.\n`);

console.log(`Wrote template-analysis fixtures to ${output}`);
