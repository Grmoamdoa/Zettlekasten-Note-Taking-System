import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "tests", "fixtures", "template-analysis", "future-random");

const templates = [
  {
    name: "portrait-journal",
    width: 840,
    height: 1188,
    description: "Portrait journal with metadata rules, two ruled columns, and a notes panel.",
    background: "#fffdf8",
    svg: `
      <g fill="#25313b" stroke="none" font-family="Arial, sans-serif">
        <text x="70" y="84" font-size="34" font-weight="700">FIELD JOURNAL</text>
        <text x="70" y="118" font-size="15">A quiet page for observations and next steps</text>
        <text x="70" y="172" font-size="14">DATE</text><text x="425" y="172" font-size="14">LOCATION</text>
        <text x="70" y="342" font-size="16" font-weight="700">OBSERVATIONS</text>
        <text x="450" y="342" font-size="16" font-weight="700">QUESTIONS</text>
        <text x="70" y="938" font-size="16" font-weight="700">REFLECTION</text>
      </g>
      <g fill="none" stroke="#557187" stroke-width="2" stroke-linecap="round">
        <path d="M 128 168 H 350 M 505 168 H 770"/>
        ${Array.from({ length: 10 }, (_, index) => `<path d="M 70 ${372 + index * 46} H 390"/>`).join("\n")}
        ${Array.from({ length: 10 }, (_, index) => `<path d="M 450 ${372 + index * 46} H 770"/>`).join("\n")}
        <rect x="70" y="958" width="700" height="170" rx="10"/>
        <path d="M 70 1006 H 770 M 70 1052 H 770 M 70 1098 H 770"/>
      </g>
    `,
  },
  {
    name: "landscape-week-board",
    width: 1400,
    height: 900,
    description: "Landscape weekly board with seven narrow day columns and a wider task lane.",
    background: "#f8fafb",
    svg: `
      <g fill="#202d39" stroke="none" font-family="Arial, sans-serif">
        <text x="70" y="76" font-size="34" font-weight="700">WEEKLY BOARD</text>
        <text x="72" y="108" font-size="14">Plan the small steps before the week gets loud.</text>
        <text x="525" y="166" font-size="16" font-weight="700" text-anchor="middle">DAYS</text>
        <text x="1220" y="166" font-size="16" font-weight="700" text-anchor="middle">TASKS / NOTES</text>
        ${["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((day, index) => `<text x="${20 + (index + .5) * (1010 / 7)}" y="200" font-size="14" text-anchor="middle">${day}</text>`).join("\n")}
      </g>
      <g fill="none" stroke="#637c8f" stroke-width="2">
        <rect x="20" y="140" width="1010" height="690" rx="12"/>
        ${Array.from({ length: 8 }, (_, index) => `<path d="M 20 ${240 + index * 73} H 1030"/>`).join("\n")}
        ${Array.from({ length: 6 }, (_, index) => `<path d="M ${20 + (index + 1) * (1010 / 7)} 140 V 830"/>`).join("\n")}
        <rect x="1080" y="140" width="280" height="300" rx="12"/>
        <rect x="1080" y="475" width="280" height="355" rx="12"/>
        ${Array.from({ length: 4 }, (_, index) => `<path d="M 1100 ${190 + index * 55} H 1340"/>`).join("\n")}
        ${Array.from({ length: 5 }, (_, index) => `<path d="M 1100 ${525 + index * 55} H 1340"/>`).join("\n")}
      </g>
    `,
  },
  {
    name: "square-habit-tracker",
    width: 1000,
    height: 1000,
    description: "Square habit tracker with a seven-column month grid and freeform review area.",
    background: "#fffefa",
    svg: `
      <g fill="#283640" stroke="none" font-family="Arial, sans-serif">
        <text x="70" y="82" font-size="34" font-weight="700">HABIT TRACKER</text>
        <text x="70" y="116" font-size="14">One mark per day. Notice the pattern, then adjust.</text>
        <text x="70" y="172" font-size="16" font-weight="700">HABITS</text>
        <text x="740" y="172" font-size="16" font-weight="700">REVIEW</text>
        ${["M", "T", "W", "T", "F", "S", "S"].map((day, index) => `<text x="${210 + (index + .5) * (440 / 7)}" y="215" font-size="14" font-weight="600" text-anchor="middle">${day}</text>`).join("\n")}
      </g>
      <g fill="none" stroke="#6e8592" stroke-width="2">
        <rect x="70" y="185" width="580" height="475" rx="8"/>
        ${Array.from({ length: 7 }, (_, index) => `<path d="M 70 ${260 + index * 57} H 650"/>`).join("\n")}
        ${Array.from({ length: 7 }, (_, index) => `<path d="M ${210 + index * (440 / 7)} 185 V 660"/>`).join("\n")}
        <rect x="700" y="185" width="230" height="220" rx="8"/>
        <rect x="700" y="445" width="230" height="215" rx="8"/>
        ${Array.from({ length: 3 }, (_, index) => `<path d="M 720 ${245 + index * 48} H 910"/>`).join("\n")}
        ${Array.from({ length: 3 }, (_, index) => `<path d="M 720 ${505 + index * 48} H 910"/>`).join("\n")}
        <rect x="70" y="710" width="860" height="190" rx="8"/>
        ${Array.from({ length: 3 }, (_, index) => `<path d="M 90 ${760 + index * 42} H 910"/>`).join("\n")}
      </g>
    `,
  },
  {
    name: "legal-project-intake",
    width: 816,
    height: 1056,
    description: "Legal-size intake form with mixed single-line fields, stacked check rows, and a signature area.",
    background: "#fcfcfb",
    svg: `
      <g fill="#202830" stroke="none" font-family="Arial, sans-serif">
        <text x="58" y="74" font-size="29" font-weight="700">PROJECT INTAKE</text>
        <text x="58" y="104" font-size="13">A structured brief for turning an idea into a next action.</text>
        <text x="58" y="158" font-size="13">PROJECT</text><text x="432" y="158" font-size="13">OWNER</text>
        <text x="58" y="248" font-size="13">OUTCOME</text>
        <text x="58" y="392" font-size="13" font-weight="700">CHECKPOINTS</text>
        <text x="58" y="700" font-size="13">RISKS / OPEN QUESTIONS</text>
        <text x="58" y="932" font-size="13">SIGN-OFF</text>
      </g>
      <g fill="none" stroke="#516776" stroke-width="2">
        <rect x="58" y="174" width="330" height="44" rx="5"/>
        <rect x="432" y="174" width="326" height="44" rx="5"/>
        <rect x="58" y="264" width="700" height="100" rx="5"/>
        <path d="M 58 426 H 758 M 58 482 H 758 M 58 538 H 758 M 58 594 H 758"/>
        <path d="M 82 426 V 594 M 82 482 V 594 M 82 538 V 594"/>
        <rect x="58" y="718" width="700" height="170" rx="5"/>
        <path d="M 58 764 H 758 M 58 810 H 758 M 58 856 H 758"/>
        <path d="M 58 958 H 350 M 448 958 H 758"/>
      </g>
    `,
  },
  {
    name: "dark-meeting-grid",
    width: 1600,
    height: 900,
    description: "Dark landscape meeting canvas with light rules, a two-column agenda, and a full-width decision log.",
    background: "#1d2730",
    svg: `
      <g fill="#eff4f5" stroke="none" font-family="Arial, sans-serif">
        <text x="82" y="82" font-size="36" font-weight="700">MEETING GRID</text>
        <text x="84" y="116" font-size="15" fill="#b8c9cc">Capture decisions while the context is still warm.</text>
        <text x="90" y="180" font-size="15" font-weight="700">AGENDA</text>
        <text x="850" y="180" font-size="15" font-weight="700">PARKING LOT</text>
        <text x="90" y="600" font-size="15" font-weight="700">DECISIONS / OWNERS</text>
      </g>
      <g fill="none" stroke="#9ab5b7" stroke-width="2">
        <rect x="70" y="145" width="700" height="370" rx="14"/>
        <rect x="830" y="145" width="700" height="370" rx="14"/>
        ${Array.from({ length: 5 }, (_, index) => `<path d="M 96 ${220 + index * 54} H 744"/>`).join("\n")}
        ${Array.from({ length: 5 }, (_, index) => `<path d="M 856 ${220 + index * 54} H 1504"/>`).join("\n")}
        <rect x="70" y="625" width="1460" height="205" rx="14"/>
        ${Array.from({ length: 3 }, (_, index) => `<path d="M 96 ${680 + index * 48} H 1504"/>`).join("\n")}
        <path d="M 720 625 V 830 M 1170 625 V 830"/>
      </g>
    `,
  },
];

const render = (template) => Buffer.from(`
  <svg xmlns="http://www.w3.org/2000/svg" width="${template.width}" height="${template.height}" viewBox="0 0 ${template.width} ${template.height}">
    <rect width="${template.width}" height="${template.height}" fill="${template.background}"/>
    ${template.svg}
  </svg>
`);

await mkdir(output, { recursive: true });
for (const template of templates) {
  await sharp(render(template)).png({ compressionLevel: 9 }).toFile(join(output, `${template.name}.png`));
}
await writeFile(join(output, "manifest.json"), `${JSON.stringify(templates.map(({ name, width, height, description }) => ({ name, width, height, aspectRatio: Number((width / height).toFixed(4)), description })), null, 2)}\n`);
await writeFile(join(output, "README.md"), `# Future random template fixtures\n\nThese five deterministic, varied page backgrounds are reserved for future template-analysis and live Suggest fields testing. They intentionally cover portrait, landscape, square, light, and dark layouts with mixed ruled rows, boxes, columns, and metadata lines.\n\nRegenerate them with:\n\n\`\`\`bash\nnpm run generate:future-template-fixtures\n\`\`\`\n\nThe manifest records each source size and aspect ratio.\n`);
console.log(`Wrote ${templates.length} future template fixtures to ${output}`);
