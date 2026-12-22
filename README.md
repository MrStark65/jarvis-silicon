# Jarvis Silicon

AI-powered platform to design, validate, optimize, and invent semiconductor chips.

## Architecture

```
apps/web          → Next.js frontend (UI, 3D viewer, block diagrams)
services/api      → FastAPI backend (agents, parsers, simulation)
packages/shared   → Shared TypeScript types & JSON schemas
```

## Quick Start

### Prerequisites

- Node.js 20+
- Python 3.11+
- Docker (for Postgres, Redis, Neo4j)

### Setup

```bash
# Install frontend dependencies
npm install

# Backend virtual environment
cd services/api
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cd ../..

# Start databases
npm run docker:up

# Run dev servers (frontend + backend)
npm run dev
```

- Frontend: http://localhost:3000
- Backend API: http://localhost:8001
- API Docs: http://localhost:8001/docs
- Neo4j Browser: http://localhost:7474

## Phase 1 Features

- [x] Landing page with mode selection
- [x] Beginner interview flow
- [x] Expert constraint input
- [x] Requirement parser (NL → structured spec)
- [x] Rule-based feasibility checker
- [x] Architecture generator
- [x] Interactive block diagram (React Flow)
- [x] 3D die visualization (Three.js)
- [x] Design report generation

## Roadmap

| Phase | Goal |
|-------|------|
| 1 Prototype | Demonstrate the concept |
| 2 Alpha | RTL generation, Open-source EDA integration |
| 3 Beta | Multi-agent orchestration, digital twin |
| 4 Research | AI architecture exploration, RL optimization |

## Code and local workflow

A semiconductor concept-design prototype covering guided requirements, initial feasibility checks, architecture diagrams, and 3D visualization.

## How it works

- [services/api/routers/design.py](services/api/routers/design.py) serves guided interviews, expert design, and floorplan suggestions.
- [services/api/engines/physics.py](services/api/engines/physics.py) applies rules for early physical feasibility estimates.
- [services/api/engines/manufacturing.py](services/api/engines/manufacturing.py) checks manufacturing assumptions.
- [services/api/engines/architecture.py](services/api/engines/architecture.py) generates architecture blocks and connections.
- [apps/web/src/components/DieViewer3D.tsx](apps/web/src/components/DieViewer3D.tsx) renders the interactive die view.

## Local use

Follow the workspace setup above. Start with the beginner interview or enter constraints in expert mode, then inspect the feasibility results and layout.

## Project status

Physics, manufacturing, and performance figures are prototype estimates. RTL generation and EDA integration are roadmap items.

## Inspect a physical layout

Install the API requirements, run the API and web app, and open **Layout** in the navigation. Import a GDSII or OASIS file. For a file with multiple top cells, select the cell you want to inspect. Toggle its physical layers and select a shape to see its source cell, physical bounds, and polygon area. The top view is available immediately.

To enable **3D** and **Section**, load a process stack JSON that matches the layout. Set `process` to the process and library revision, `source` to the provenance of the data, and `layers` to an array of records. Each record contains the integer `layer` and `datatype`, a `name`, bottom elevation `zUm`, positive `thicknessUm`, and optional `color` in `#RRGGBB` format. Use consistent elevations in micrometers referenced to the same datum. Unmapped layers remain available in Top. Vertical views display extruded mask contours using the supplied stack. **Vertical scale 1×** uses equal units on all three axes.

The importer preserves KLayout's transformed geometry and database unit. The current interface displays polygons, boxes, and paths and leaves text annotations out of the geometry. It accepts files up to 16 MiB and displays up to 8,000 shapes and 120,000 vertices per view. For larger cells within the file limit, enter a smaller region in database units. Bounds and area in the inspector refer to the original shape, including when the view clips it to a region.

Files are passed to a short-lived KLayout worker, deleted after each request, and uploaded again when switching cells or regions. This local workflow uses no external AI service. Put the API behind authentication and isolate parser workers at the deployment boundary before accepting customer uploads.

Run the layout regression tests from `services/api` with `python -m unittest discover -s tests -v`.

## Generate and verify a counter

Open **Components**. Enter requirements for a synchronous unsigned counter and choose **Draft with AI** to fill an editable contract using the API's configured Gemini model. Review the width, direction, overflow behavior, and reset value before building. Manual entry also works without Gemini.

**Verify and synthesize** compiles the reviewed contract to Verilog. YoWASP Yosys runs a bounded comparison against a separate reference implementation at depth five, beginning with reset, then synthesizes generic logic cells. The page shows the tool result, downloadable RTL and synthesized Verilog, and the build log. This workflow covers one counter interface and produces a generic netlist. To open the resulting physical geometry in Layout Explorer, run place-and-route with a compatible target library and import its GDSII or OASIS output.

## Generate an editable 3D package first

Open **3D Studio → Chip package editor**, describe a rectangular chip package or BGA assembly, and choose **Generate 3D model**. Gemini proposes typed geometry in millimeters, and the viewport builds the solids and ball grid from those dimensions. Select a layer to change its size, placement, or material. **Add AI layer** and **Edit selected** change one layer at a time.

Save the model as JSON to reopen it later. **GLB** exports the assembled mesh with named layer groups in meter units. **OpenSCAD** exports an editable parametric script in millimeters. Exports use the actual assembled positions even when the viewport is exploded.

This editor models mechanical package geometry. Use **Layout Explorer** for routed silicon layers from GDSII or OASIS.

### Local package tools for Intel macOS

In the chip package editor, choose Qwen 7B for local generation and layer edits.
Gemini remains the default cloud provider. A failed Qwen request stays local.
Use Open model with `services/api/test_chip.json` for a dimensioned example.
STEP exports run through CadQuery locally and retain separate named solids.
Keep the JSON for editing. STEP does not store the editor's parametric history.

The optional worker uses Python 3.12 and a separate environment. From the project root run

```sh
uv venv --python 3.12 services/api/.venv-lab
uv pip install --python services/api/.venv-lab/bin/python cadquery==2.8.0 fastapi pydantic-settings httpx
mkdir -p .local-models
curl -fL https://github.com/ggml-org/llama.cpp/releases/download/b6500/llama-b6500-bin-macos-x64.zip -o .local-models/llama.zip
unzip -qo .local-models/llama.zip -d .local-models/llama
python3 lab/download.py qwen.gguf
cd services/api
.venv/bin/python ../../lab/compare.py
```

Python 3.11+ is needed for the downloader. Run only one download per file.
The benchmark checks a two-layer chip against the specified millimeter dimensions.
The generated JSON goes through the same validators as Gemini. Validate clearances
and manufacturing tolerances separately. CPU inference can take minutes.

TripoSR and Hunyuan3D 2 Mini Fast are experimental command-line mesh tests.
They require separate weights, upstream code and the local mesh environment.
Run `.venv-mesh/bin/python lab/mesh.py tripo` or replace tripo with mini.
Both reconstruct a single projected view at resolution 96. Mesh coordinates
have no guaranteed millimeter scale and there is no inferred layer history.

### Design and research workspace

Open the home page to describe a chip in natural language. Choose local Qwen or cloud Gemini.
The architecture is a proposal. Select a numbered data path step or any component to see its
purpose, inputs, outputs and target specifications. Review the proposed package prompt in
3D Studio before generating geometry. The package describes physical layers and does not
implement the functional diagram as circuitry.

Open /research and select RP2040 or ESP32-S3 for built-in manufacturer references.
Other queries use Gemini Search with an online quota and require citations. Check the
linked documents for your exact part and revision. /ideas retains the speculative research tool.

### Components in 3D Studio

Choose **Open in 3D Studio** on a report or use the **3D Studio** navigation tab.
Studio restores the most recently viewed report in this browser tab, including device
geometry edits, selected component and parent assemblies. With no report, start a
new design directly in Studio. Device reports include X-ray, Parts view, isolation,
geometry editing, AI suggestions and GLB export. Export before closing the tab.

For a chip report, open **Chip package editor** to access the physical layers.
Save package edits separately with **Save model** before leaving Studio.
The component map carries the report's functional blocks onto the first silicon die.
Select a numbered region to read its role, inputs, outputs and specs. Placement
is illustrative. The initial physical assembly is an example, including for research
reports. Generate or open dimensioned geometry to replace it.

For a centered two-layer substrate and die, **Add package parts** creates a
16-entry study model. It assumes a 0.12 mm bump gap, simplified contact traces,
edge strips for underfill and a shared spreader/lid. Check dimensions, thermal
design and connectivity before engineering use. Save JSON to keep the component
list and the physical model together. STEP, GLB and OpenSCAD contain physical
geometry only. Opening older JSON files without blocks leaves the component list empty.

### Whole-device concepts

In Design, Auto detect sends most requests to the whole-device generator. Select
Device or part for a complete product or Chip for an architecture report.
The device endpoint accepts natural language with offline Qwen or cloud Gemini.
Generation on Intel CPUs can take several minutes.

Select a part in the 3D view or the component list. Isolate it, explode the assembly,
edit its shapes, or use Explore parts inside to generate a separate detail study.
Back returns to the parent. Detail studies do not replace the parent's geometry.
Export GLB saves the assembled concept in relative units. Changes live in the current
page session. The model uses up to 24 component groups, 10 shapes per group,
16 radial copies and 512 total shapes. It can omit parts and create overlaps.
Reported automatic fit adjustments are illustrative. No verified dimensions, complete
bill of materials, collision analysis or manufacturing validation are implied.

### Assembly review and local reconstruction

Open **Design**, select **Device or part**, and describe the product. For a reproducible example, try “A tabletop video intercom with a touchscreen, a camera, a doorbell button, a speaker and a battery inside the housing”. The [preview](lab/intercom.png), [GLB](lab/intercom.glb), and [nominal STEP](lab/intercom.step) come from one local Qwen run. The sample uses 1 mm per relative unit for CAD testing. It has no measured scale.

The web workspace fits the structured draft before display. It can align small single-axis gaps, fit panels and controls into rectangular housings, and detail supported component types. TV and quadcopter layouts retain their own rules. **View original draft** shows the input to the web fitting pass. Unsupported shapes or missing components can still require manual edits. The device API alone returns the draft before these web adjustments.

- Expand **Assembly review** to inspect automatic changes and potential missing labels or overlapping envelopes. These heuristic checks can miss errors. Separate accessories and intentionally nested parts can trigger warnings.
- Set **mm per unit** from a known dimension, then choose **Check solids**. CadQuery checks nominal geometry and positive-volume intersections between groups. Intra-group overlaps, wiring, mechanical loads, tolerances, thermal behavior and functional safety remain outside the check. A warning can indicate an intentional fit. A clean result cannot certify a design.
- **Export nominal STEP** is available when every shape is supported and valid. The worker uses sharp boxes, circular cylinders, circular cones, circular tubes and ellipsoids. Meshes, blades, rings and unsupported cross sections prevent partial STEP exports. GLB preserves the visual assembly.
- Select a component and expand **Reference image & mesh library**. Upload one centered object, ideally on transparent PNG, up to 8 MiB and 16 megapixels. Choose **TripoSR** for vertex colors or **Hunyuan3D Mini** for shape. The local worker shares one generation slot with Qwen and CAD. Use the saved result to replace the group at its first shape’s dimensions. Verify orientation and proportions. A single image cannot recover exact hidden geometry. **Restore shapes** restores the saved primitives.
- Enable automatic reuse only for component names that should consistently map to the same mesh. Matching ignores case and repeated spaces. The browser stores names and preferences locally. The API caches generated GLBs and mesh statistics in `.local-models/components`. The uploaded image is temporary. Export GLB before moving to another computer. Keep this development API local.

The optional mesh worker requires `.venv-mesh/bin/python`, local source checkouts at `.local-models/TripoSR` and `.local-models/Hunyuan3D-2`, and the matching offline weights and configurations described in `lab/mesh.py` and `lab/download.py`. The CAD worker uses `services/api/.venv-lab/bin/python` with CadQuery. These environments are separate from the FastAPI environment.

Run the assembly regression tests from the repository root with Node 22.14+ and the local CAD environment.

```sh
node --experimental-strip-types --test tests/*.mjs
services/api/.venv-lab/bin/python -m unittest discover -s tests
```

### Missing components

New offline device builds can run one additional Qwen pass when the brief names a recognized missing component. The first pass remains usable if the extra request fails. This automatic check covers a limited vocabulary and skips prompts with exclusions. It does not run for research, chip architecture, nested studies or cloud generation.

For a saved assembly, open **Assembly review**. Leave **Missing component** blank and click **Find and add one part** for a model review of the brief and inventory. Enter a name to request a specific component instead. This uses the selected provider. With Gemini, the brief, component names and bounding sizes are sent to the cloud. No mesh files are sent for this review.

The review proposes one single-instance group and a mounting face. Jarvis checks for clear space using bounding boxes. If placement succeeds, the new group becomes selected. Existing groups and the workflow stay unchanged. **Undo addition** restores the immediately preceding design before further edits or navigation. Confirm the placement with **Check solids** and inspect the result. A box touching another box cannot establish mechanical attachment or electrical connectivity.

The API regression tests use the FastAPI environment and stub the generation call.

```sh
services/api/.venv/bin/python tests/api_part_review.py
```

## License

Jarvis Silicon is proprietary. All rights reserved. See the
[proprietary notice](LICENSE) for details. Third-party materials
remain subject to their own licenses.
