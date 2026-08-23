# Real template-analysis fixtures

These PNG/PDF files are committed visual fixtures, not screenshots synthesized inside a test. Regenerate the authored PNG set with:

```bash
node scripts/generate-template-analysis-fixtures.mjs /absolute/path/to/complex-planner.png
```

The complex planner is the exact user-supplied 1920 x 2160 PNG. Expected source-pixel geometry is asserted in the raster visual-contract suite. The fillable PDF is generated separately by `scripts/generate-template-analysis-pdf-fixture.py` and rendered with Poppler for visual verification.
