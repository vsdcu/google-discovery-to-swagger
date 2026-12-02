# Runbook: Converting a Google Discovery Document to OpenAPI 3

Worked example: OS Config API (`osconfig.googleapis.com`), v1 and v2.
Use this as the template for any other Google API (Pub/Sub, Compute, etc.).

Related context in this folder:

- `GOOGLE_DISCOVERY_ISSUE_ANALYSIS.md` - why paths collide (Pub/Sub analysis)
- `PARAMETER_NAMING_ISSUE.md` - why `flatPath` needs parameter expansion
- `FIX_IMPLEMENTATION_SUMMARY.md` - earlier Swagger 2 / `api-spec-converter` fix

---

## 1. Find the Discovery documents

The docs page (e.g. `https://docs.cloud.google.com/compute/docs/osconfig/rest`) is generated from Discovery
documents. The page lists them under "Discovery document". The pattern is:

```
https://<service>.googleapis.com/$discovery/rest?version=<version>
```

OS Config versions: `v1`, `v1beta`, `v1alpha`, `v2`, `v2beta`. No authentication is needed.

```bash
mkdir -p output/osconfig/v1
curl -sS 'https://osconfig.googleapis.com/$discovery/rest?version=v1' \
  -o output/osconfig/v1/discovery.json
```

Keep `discovery.json` next to the generated `openapi.json` for traceability.

## 2. Convert

```bash
node src/cli.js output/osconfig/v1/discovery.json output/osconfig/v1/openapi.json
```

The second argument is optional. Without it the output is `./openapi.json` (git-ignored).

## 3. Why the converter needed changes

Google Discovery has two path fields per method:

| Field      | Example                                    | Unique per operation? |
| ---------- | ------------------------------------------ | --------------------- |
| `path`     | `v1/{+name}`                               | No - shared widely    |
| `flatPath` | `v1/projects/{projectsId}/patchJobs/{patchJobsId}` | Yes           |

The stock converter used `path`, so many operations collapsed onto one OpenAPI path and were silently lost.

| OS Config version | Discovery methods | Operations in stock output |
| ----------------- | ----------------- | -------------------------- |
| v1                | 28                | 17                         |
| v1beta            | 18                | 14                         |
| v1alpha           | 16                | 11                         |
| v2                | 27                | 7                          |
| v2beta            | 27                | 7                          |

v2 is the worst case: the same operations exist under `folders`, `organizations` and `projects`, and all share
`v2/{+name}`.

Using `flatPath || path` alone is not enough. `flatPath` has placeholders (`{projectsId}`) that `parameters` does not
declare (it declares `name` or `parent`). Swagger 2 tooling tolerated this. **OpenAPI 3 does not:** `oas-validator`
fails with `path parameters must appear in the path`.

### What the code does now (`src/index.js`)

- `processMethodList` uses `flatPath || path`.
- `expandFlatPath(method)` replaces the Discovery path parameter (`name`/`parent`) with one required string path
  parameter per `flatPath` placeholder.
- Generated parameters carry the original description plus:
  - `x-google-original-param`: the original Discovery parameter name
  - `x-google-param-pattern`: the original resource-name regex
- `processParameter` passes `x-google-*` keys through to the output.
- Methods without `flatPath` behave as before.

Parameter names stay as Google's (`projectsId`, `locationsId`, ...). Friendlier names were deliberately not derived,
to avoid name clashes.

## 4. Validate (do all of these)

1. Offline unit test (no network): `node test/flatpath.test.js`
2. `oas-validator` on every output file:
   ```js
   const validator = require('oas-validator');
   await validator.validate(openapi, {}); // throws on invalid
   ```
3. Operation count equals the Discovery method count (walk `resources` recursively and count `methods`).
4. `operationId`s are unique and equal the Discovery method `id`s.
5. Every `{placeholder}` in each path has a matching `in: path` parameter, and vice versa.
6. Spot-check:
   - `:verb` paths (`:cancel`, `:pause`, `:resume`, `:listRevisions`, `:execute`)
   - the multi-scope variants (v2 `folders` / `organizations` / `projects`)
   - the `Operation`, `Empty` and `Status` schemas

Do not use `test/discovery2swagger` for this. It downloads every Google API.

## 5. Results (OS Config)

| Version | Discovery methods | OpenAPI operations | Unique operationIds | Paths | oas-validator |
| ------- | ----------------- | ------------------ | ------------------- | ----- | ------------- |
| v1      | 28                | 28                 | 28                  | 21    | valid         |
| v2      | 27                | 27                 | 27                  | 15    | valid         |

Server URL: `https://osconfig.googleapis.com/`.

v1beta and v1alpha were not generated (out of scope). Expect the same approach to work.

## 6. Gotchas

- `v2` and `v2beta` are near-duplicates (same 27 operations).
- `v1alpha` has deprecated operations (2); `v1beta`/`v1alpha` are preview APIs.
- The docs page shows patch paths like `{policyOrchestrator.name=...}`, but Discovery names the parameter `name`.
  The converter follows Discovery.
- The first parameter's description is reused on every generated path segment of that operation.
  This is accurate (it describes the whole resource name) but repetitive.
- Only a single removed Discovery path parameter is mapped to `x-google-original-param`. If an operation had
  several, the generated parameters get a generic description and no extension.
- `npm audit --omit=dev` reports existing vulnerabilities (`jsonpath`, `underscore`, `urijs`, `word-wrap`).
  They are not caused by this work and have not been addressed yet.
