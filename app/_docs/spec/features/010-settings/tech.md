# Settings Implementation

## General

- [x] `userName` is an optional field in `workspace.json`, beside `contactEmail`. `parseWorkspaceMetadata` and `serializeWorkspaceMetadata` in `shared/types.ts` carry it, and `App` writes it through `commitWorkspaceMetadata`. The workspace name and emoji stay on the active entry of `workspaces`.

## Models

- [x] The catalog is `STATIC_MODELS` in `shared/models.ts`. It holds the four Anthropic models and the two DeepSeek models above, and nothing else.
- [x] `DEFAULT_MODEL_ID` is `anthropic/claude-sonnet-5-5` and stays the shipped default. With no `ACTIVE_MODELS` line the whole catalog is active, so the first active model is Sonnet 5.5. The starting model follows [Default Model](./product.md#default-model).
- [x] `ACTIVE_MODELS` and `DEFAULT_MODEL` are keys `writeEnvFile` in `electron/env.ts` writes, and `env.ts` reads them back so the chat can filter the catalog and know the starting model. When the `ACTIVE_MODELS` line is absent, its value is the full catalog, so the first key edit does not clear every model. `DEFAULT_MODEL` holds one model id. The starting model follows [Default Model](./product.md#default-model).
- [x] Settings opens on **General**. **Choose models** in the chat menu opens it on **Models**.
