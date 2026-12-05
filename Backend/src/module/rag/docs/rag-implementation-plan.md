# RAG Implementation Plan

## 1. Scope

This plan adds a retrieval-augmented generation (RAG) layer that reads the Nepal Disaster Safety and Response Guide PDF and adds concise "What to do now" actions to citizen alert emails.

The feature:

1. Ingests `reference/Nepal_Disaster_Safety_and_Response_Guide.pdf` through an offline indexing script.
2. Embeds the guide with `sentence-transformers/all-MiniLM-L6-v2`.
3. Stores chunks and normalized vectors in an in-memory cosine-similarity index.
4. Retrieves the most relevant `DURING` safety actions for an approved disaster.
5. Uses Groq to convert retrieved context into 3-5 short imperative actions.
6. Falls back to extractive actions when Groq fails or the context is insufficient.
7. Adds the actions to citizen alert emails only.
8. Never blocks disaster approval or mail delivery when RAG fails.

## 2. Locked Decisions

- Citizen alert emails only. Admin alert emails remain unchanged.
- Groq is used for answer synthesis, with an extractive fallback.
- The Nepal guide is used for all supported countries, but Nepal-specific emergency numbers are suppressed outside Nepal.
- Safety advice is not persisted in the database.
- No database migration is required.
- No Chroma, pgvector, or external vector database is used.
- The vector index is generated offline and committed with the source PDF.
- Advice is generated once per approval, before subscriber fan-out.
- No public RAG question-answering endpoint is added.
- No frontend changes are part of this plan.

## 3. Current State

- NestJS 11 with URI versioning (`/api/v1`), Swagger, and a global `ConfigModule`.
- Prisma 7. Schema at `src/module/prisma/schema.prisma`; generated client in `src/module/prisma/generated`.
- `@huggingface/transformers` is already installed and used by `ClassifyUrgencyAgent`.
- `@langchain/groq` is already installed and used by the disaster agents.
- The disaster pipeline persists `Disaster` rows and sends admin alerts.
- `DisasterService.decide(APPROVE)` transitions a disaster to `APPROVED` and fans out citizen alerts.
- Mail templates are plain HTML/text builder functions under `src/module/mail/api/templates`.
- Feature modules follow `src/module/<feature>/api/...` plus `docs/*.md`.

## 4. High-Level Flow

```text
PDF
  |
  v
Offline indexing script
  |
  +--> page extraction
  +--> section/phase chunking
  +--> MiniLM embeddings
  +--> rag index JSON
                    |
                    v
Disaster approved
  |
  v
RagService.getSafetyAdvice(disaster)
  |
  +--> load index
  +--> embed query
  +--> filter DURING chunks
  +--> cosine top-K
  +--> Groq structured answer
  +--> extractive fallback
                    |
                    v
Citizen alert mail
  |
  v
BullMQ mail queue
```

## 5. Target File Structure

```text
Backend/src/module/rag/
  api/
    rag.module.ts
    rag.service.ts
    constants/
      rag.constants.ts
    embeddings/
      embedding.service.ts
    index/
      vector-index.ts
    ingest/
      chunker.ts
      pdf-loader.ts
    schemas/
      safety-advice.schema.ts
    types/
      rag.types.ts
  data/
    source/
      Nepal_Disaster_Safety_and_Response_Guide.pdf
    nepal-disaster-guide.index.json
  docs/
    rag-implementation-plan.md

Backend/scripts/
  build-rag-index.ts
```

The existing `nest-cli.json` must copy `module/rag/data/**/*` into `dist/src/module/rag/data` during build.

## 6. Dependencies

Add development dependencies for offline PDF extraction:

```text
pdf-parse
@types/pdf-parse
```

`pdf-parse` is only needed by the indexing script. Runtime uses the generated index and `@huggingface/transformers`, which is already installed.

Add a package script:

```json
"rag:index": "tsx scripts/build-rag-index.ts"
```

## 7. PDF Ingestion and Chunking

### 7.1 PDF Loader

`ingest/pdf-loader.ts`:

- Reads the source PDF from `src/module/rag/data/source`.
- Extracts text page-by-page.
- Preserves the PDF page number as `page = pageIndex + 1`.
- Removes repeated headers and footers:
  - `NEPAL DISASTER PREPAREDNESS & RESPONSE GUIDE`
  - `Page N`
- Normalizes whitespace without merging distinct bullet points.

If `pdf-parse` does not preserve page boundaries reliably, switch the loader to `pdfjs-dist` page extraction.

### 7.2 Chunker

`ingest/chunker.ts` splits the guide by structure instead of naive fixed-size chunks.

Detected section headings:

```text
1. Earthquake
2. Flood and Flash Flood
3. Landslide, Debris Flow and Slope Failure
4. Urban Waterlogging and Drainage Flooding
5. Fire in a Home, Building or Workplace
6. Forest Fire and Grassland Fire
7. Lightning and Thunderstorm
8. Strong Wind, Hailstorm and Severe Storm
9. Extreme Heat and Heatwave
10. Cold Wave, Hypothermia and Frostbite
11. Heavy Snowfall and Avalanche
12. Drought and Water Scarcity
13. Epidemic, Pandemic and Infectious Disease Outbreak
14. Snakebite
15. Animal Attack and Wildlife Encounter
16. Industrial Accident, Chemical Spill and Gas Leak
17. Road Traffic and Transport Accident
18. Building Collapse and Structural Failure
19. Power Outage and Electrical Emergency
20. Food and Water Contamination
```

Detected phase markers:

```text
Overview
BEFORE: Reduce risk and prepare
DURING: Immediate protective actions
AFTER: Recovery and ongoing safety
Additional notes
```

Chunk rules:

- Chunks never cross a section boundary.
- Chunks never cross a phase boundary.
- Target size is approximately 700 characters.
- Overlap is approximately 80 characters.
- Chunks stay below the MiniLM maximum sequence length of 256 tokens.
- Long phases are split on sentence boundaries where possible.
- Each chunk stores the section, phase, and page range.

Chunk shape:

```ts
interface RagChunk {
  id: string;
  text: string;
  section: string;
  phase: 'OVERVIEW' | 'BEFORE' | 'DURING' | 'AFTER' | 'ADDITIONAL';
  pageStart: number;
  pageEnd: number;
}
```

## 8. Index Generation

`scripts/build-rag-index.ts`:

1. Loads the PDF.
2. Extracts pages.
3. Creates chunks.
4. Embeds every chunk with MiniLM.
5. Writes `nepal-disaster-guide.index.json`.
6. Prints the chunk count, dimensions, source hash, and output path.

Embedding configuration:

```ts
pipeline('feature-extraction', 'sentence-transformers/all-MiniLM-L6-v2', {
  device: 'cpu',
})
```

Embedding options:

```ts
{
  pooling: 'mean',
  normalize: true,
}
```

The exact model repository contains `onnx/model.onnx`, so it is compatible with Transformers.js.

Index shape:

```ts
interface RagIndex {
  version: 1;
  model: string;
  dimensions: number;
  sourceHash: string;
  chunks: Array<
    RagChunk & {
      embedding: number[];
    }
  >;
}
```

The source PDF and generated index are committed. Rerun `npm run rag:index` whenever the PDF changes.

## 9. Retrieval

`api/embeddings/embedding.service.ts`:

- Lazily loads the feature-extraction pipeline.
- Caches the pipeline in a module-level promise.
- Resets the cache on load failure.
- Exposes `embed(text: string): Promise<number[]>`.
- Uses `RAG_DEVICE` (`cpu` by default).

`api/index/vector-index.ts`:

- Loads the JSON index once and caches it.
- Validates model name, dimensions, and chunk shape.
- Computes cosine similarity using normalized dot products.
- Returns top-K chunks sorted by descending score.
- Supports filtering by section and phase before ranking.

`api/rag.service.ts`:

```ts
getSafetyAdvice(input: {
  type: string;
  title: string;
  summary: string;
  location: string;
  country: string;
}): Promise<SafetyAdvice | null>
```

Retrieval flow:

1. If `RAG_ENABLED=false`, return `null`.
2. Load the index.
3. Build a query from the disaster type, title, summary, and location.
4. Embed the query.
5. Filter to `phase === 'DURING'`.
6. Prefer the mapped section for the disaster type.
7. Rank by cosine similarity.
8. Take the top `RAG_TOP_K` chunks, default `4`.
9. Deduplicate repeated text.
10. Send the context to Groq.
11. Fall back to extractive actions if needed.

## 10. Disaster-Type Section Mapping

```text
earthquake              -> Earthquake
flood                   -> Flood and Flash Flood
flood + urban keywords  -> Urban Waterlogging and Drainage Flooding
storm / cyclone         -> Strong Wind, Hailstorm and Severe Storm
landslide               -> Landslide, Debris Flow and Slope Failure
wildfire                -> Forest Fire and Grassland Fire
heatwave                -> Extreme Heat and Heatwave
cold_wave               -> Cold Wave, Hypothermia and Frostbite
drought                 -> Drought and Water Scarcity
avalanche               -> Heavy Snowfall and Avalanche
lightning               -> Lightning and Thunderstorm
glacial_lake_outburst   -> Flood and Flash Flood + Landslide
tsunami                 -> general emergency fallback
volcanic_eruption       -> general emergency fallback
other_natural           -> general emergency fallback
```

The general fallback uses the guide's "During any emergency" content.

The PDF also includes fire, road accident, building collapse, power outage, food/water contamination, evacuation, and first aid. These sections are indexed for future use but are not forced into the current natural-disaster enum.

## 11. Groq Safety Answer

`api/schemas/safety-advice.schema.ts`:

```ts
const safetyAdviceSchema = z.object({
  actions: z.array(z.string()).min(1).max(5),
  found_in_context: z.boolean(),
  pages: z.array(z.number().int()),
});
```

Use the existing `structuredInvoke` helper from the disaster Groq client with `GROQ_RAG_MODEL`.

Default model:

```env
GROQ_RAG_MODEL=openai/gpt-oss-20b
```

Prompt rules:

- Use only the provided context.
- Return 3-5 short imperative actions.
- Put immediate life-safety action first.
- Do not diagnose medical conditions.
- Do not invent shelters, evacuation centres, rescue availability, phone numbers, or safe distances.
- Do not recommend entering floodwater, collapsed buildings, chemical releases, or handling live electrical wires.
- For non-Nepal countries, say "call local emergency services" instead of including Nepal-specific numbers.
- If the context does not contain usable actions, set `found_in_context` to `false`.

Safety advice shape:

```ts
interface SafetyAdvice {
  actions: string[];
  pages: number[];
  source: string;
  foundInContext: boolean;
}
```

Source label:

```text
Nepal Disaster Safety & Response Guide
```

## 12. Fallback Behavior

If Groq fails:

- Log a warning.
- Use extractive actions from the top retrieved chunks.
- Keep actions short and imperative.
- Cap the result at 5 actions.

If the index is missing, corrupt, or disabled:

- Log a warning once.
- Return `null`.
- Do not fail approval or mail delivery.

If no usable actions are found:

- Omit the advice section from the email.
- Send the rest of the citizen alert normally.

## 13. Citizen Mail Integration

Extend `MailDisaster`:

```ts
safetyAdvice?: {
  actions: string[];
  pages: number[];
  source: string;
} | null;
```

`DisasterService.decide(APPROVE)`:

1. Transition the disaster to `APPROVED`.
2. Call `rag.getSafetyAdvice(disaster)` once.
3. Build `MailDisaster` with the safety advice.
4. Fan out citizen alerts using the same advice object.
5. If RAG returns `null`, fan out without the advice section.

The admin alert remains unchanged.

### 13.1 Citizen Template

Add a "What to do now" section after the summary.

HTML requirements:

- Render 3-5 escaped bullet points.
- Include the source line:
  `Source: Nepal Disaster Safety & Response Guide, pp. X-Y.`
- Include the disclaimer:
  `This is general guidance. Follow instructions from local authorities.`
- Do not insert raw Groq output as HTML.

Text requirements:

- Add a numbered "What to do now" list.
- Include the same source line and disclaimer.

Mail queue payload remains unchanged. The advice is rendered into HTML/text before queueing.

## 14. Configuration

Add to `.env.example`:

```env
RAG_ENABLED=true
RAG_EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
RAG_DEVICE=cpu
RAG_TOP_K=4
GROQ_RAG_MODEL=openai/gpt-oss-20b
```

`RAG_ENABLED=false` disables index loading and model loading.

## 15. Module Wiring

`api/rag.module.ts`:

- Provides `RagService`, `EmbeddingService`, and `VectorIndex`.
- Exports `RagService`.

`DisasterModule`:

- Imports `RagModule`.
- Injects `RagService` into `DisasterService`.

`MailModule`:

- Remains unchanged and does not depend on `RagModule`.

## 16. Error Handling and Safety Rules

- RAG failures are logged without secrets or full mail bodies.
- Mail delivery must never depend on RAG success.
- Advice is generated only after a successful approval transition.
- Advice is generated once per disaster, not once per subscriber.
- Model output is escaped before insertion into HTML.
- Nepal-specific emergency numbers are not used for India or China.
- The email clearly distinguishes general guidance from official orders.
- No diagnosis, no invented live information, and no untrained rescue instructions.

## 17. Testing

Unit tests:

- `chunker.spec.ts`
  - Section detection.
  - Phase detection.
  - Header/footer cleanup.
  - Page metadata.
  - No cross-phase chunks.
- `vector-index.spec.ts`
  - Cosine similarity.
  - Top-K ordering.
  - Section and phase filtering.
  - Invalid index handling.
- `rag.service.spec.ts`
  - DURING-only retrieval.
  - Section mapping.
  - Groq success.
  - Groq failure fallback.
  - Missing index returns `null`.
  - `RAG_ENABLED=false` skips work.
- `citizen-alert.template.spec.ts`
  - Advice block rendering.
  - HTML escaping.
  - Text rendering.
  - No-advice case.
- `disaster.service.spec.ts`
  - RAG called once on approval.
  - Same advice object passed to every subscriber.
  - RAG failure does not stop fan-out.
  - Admin alert behavior unchanged.

Jest must mock `@huggingface/transformers` and Groq. Tests must not download models or make network calls.

## 18. Verification

Run:

```text
npm run rag:index
npx tsc --noEmit
npx biome check --write <changed paths>
npm test
npm run lint
npm run build
```

Confirm the built asset exists:

```text
Backend/dist/src/module/rag/data/nepal-disaster-guide.index.json
```

## 19. Implementation Steps

Each step ends with verification, commit, and push before the next step starts.

1. `feat: add rag module skeleton and pdf indexing script`
   - Add dependencies, env vars, source PDF, module skeleton, asset config, and this plan.
2. `feat: build disaster safety vector index`
   - Add PDF loader, chunker, index builder, and generated index.
3. `feat: add rag retrieval and groq safety advice`
   - Add embedding service, vector index, RAG service, and safety schema.
4. `feat: include safety actions in citizen alerts`
   - Extend mail types, citizen template, and disaster approval flow.
5. `test: cover rag retrieval and citizen safety advice`
   - Add unit tests and run the full verification suite.
6. `docs: add rag implementation plan`
   - Add or update documentation if it was not included in step 1.

## 20. Non-Goals

- No admin alert changes.
- No public RAG chat endpoint.
- No database persistence of safety advice.
- No admin dashboard or public feed changes.
- No frontend changes.
- No vector database.
- No multi-language generation.
- No real-time retrieval during the disaster pipeline.
