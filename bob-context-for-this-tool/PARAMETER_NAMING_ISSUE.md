# Parameter Naming Issue with flatPath Approach

> **Status: resolved (Solution 3 implemented).** `expandFlatPath()` in `src/index.js` replaces the Discovery path
> parameter with one parameter per `flatPath` placeholder and adds `x-google-original-param` /
> `x-google-param-pattern`. See `OSCONFIG_CONVERSION_RUNBOOK.md` for the workflow and results.
>
> **Correction to earlier guidance:** this document originally called the mismatch "cosmetic". That holds for
> Swagger 2 tooling only. For **OpenAPI 3** it is a hard error: `oas-validator` rejects the document with
> `path parameters must appear in the path` (seen on 28/28 OS Config v1 operations when only `flatPath || path`
> was applied). The sections below are kept as the original analysis.

## The Problem

When using `flatPath` to fix path collisions, we encounter a parameter naming mismatch:

### Discovery Document Structure

```json
{
	"path": "v1/{+name}",
	"flatPath": "v1/projects/{projectsId}/snapshots/{snapshotsId}",
	"parameters": {
		"name": {
			"pattern": "^projects/[^/]+/snapshots/[^/]+$",
			"location": "path",
			"required": true,
			"type": "string"
		}
	}
}
```

### The Issue

- **`path`** uses `{+name}` - ONE parameter representing the full resource path
- **`flatPath`** uses `{projectsId}` and `{snapshotsId}` - TWO separate path segments
- **`parameters`** only defines `name` - not `projectsId` or `snapshotsId`

### Current Result

```
Path: /v1/projects/{projectsId}/snapshots/{snapshotsId}
Parameter: name: "projectsId"  ❌ Mismatch!
```

### What Swagger/OpenAPI Expects

```
Path: /v1/projects/{projectsId}/snapshots/{snapshotsId}
Parameters:
  - projectsId
  - snapshotsId
```

## Root Cause

Google's Discovery format uses a **hierarchical parameter model** where a single parameter like `{+name}` can contain the entire resource path (e.g., `projects/my-project/snapshots/my-snapshot`). The `+` prefix indicates the parameter can contain `/` characters.

Swagger/OpenAPI uses a **flat parameter model** where each path segment must be a separate parameter.

## Solutions

### Solution 1: Use flatPath with Parameter Splitting (Complex)

**Status**: Would require significant refactoring

This would involve:

1. Parsing the `flatPath` to extract parameter names
2. Parsing the parameter's `pattern` regex to understand the structure
3. Creating multiple Swagger parameters from the single Discovery parameter
4. Mapping descriptions and constraints appropriately

**Pros**: Produces fully valid Swagger/OpenAPI
**Cons**: Very complex, error-prone, requires deep understanding of regex patterns

### Solution 2: Use path with Resource Prefixing (Simpler)

**Status**: Alternative approach

Keep using the original `path` format but make it unique by prepending resource hierarchy:

- `v1/{+name}` for snapshots → `/v1/snapshots/{+name}`
- `v1/{+name}` for topics → `/v1/topics/{+name}`

**Pros**: Parameters match paths, simpler implementation
**Cons**: Paths don't show full hierarchy, still uses `{+param}` syntax

### Solution 3: Use flatPath with x-google-original-param Extension (Pragmatic)

**Status**: **IMPLEMENTED** (`expandFlatPath()` in `src/index.js`)

Use `flatPath` for paths but add an OpenAPI extension to document the original parameter:

```json
{
	"paths": {
		"/v1/projects/{projectsId}/snapshots/{snapshotsId}": {
			"patch": {
				"parameters": [
					{
						"name": "projectsId",
						"in": "path",
						"required": true,
						"type": "string",
						"description": "The project ID",
						"x-google-original-param": "name",
						"x-google-param-pattern": "^projects/[^/]+/snapshots/[^/]+$"
					}
				]
			}
		}
	}
}
```

**Pros**:

- Paths are unique and show full hierarchy
- Parameter names match path placeholders
- Original Google parameter info preserved in extensions
- Most API clients will work correctly

**Cons**:

- Parameter descriptions may not be perfect
- Requires creating synthetic parameters

## Current Implementation Status

_Historical (Swagger 2 flow, before Solution 3 was implemented):_
The fix used `flatPath`, which solved the **path collision problem** but created a **parameter naming mismatch**.

### What Works ✅

- 26 paths → 35 paths (collisions fixed)
- All operations preserved
- Unique paths for each resource type

### What Needs Work ⚠️

- Parameter names don't match path placeholders
- Single parameter where multiple are needed
- Parameter descriptions may be generic

## Recommendation

_Historical._ The "good enough" verdict applied only to Swagger 2 consumers. Solution 3 is now implemented and is
required for valid OpenAPI 3 output.

## Validation

To check if a Swagger/OpenAPI spec is valid:

```bash
# Using this repo's validator (OpenAPI 3) - see test/flatpath.test.js and the runbook
node test/flatpath.test.js

# Using swagger-cli
npm install -g @apidevtools/swagger-cli
swagger-cli validate pubsub-swagger-FIXED-V2.json

# Using openapi-generator
openapi-generator validate -i pubsub-swagger-FIXED-V2.json
```

## Impact Assessment

### For API Consumers

- **Code generators**: May generate slightly odd parameter names, but will work
- **Documentation tools**: Will display the paths correctly
- **Testing tools**: Will work correctly with the paths

### For API Providers

- The generated spec accurately represents the API structure
- Path collisions are eliminated
- All operations are accessible

## Conclusion

- **Before** (Pub/Sub, stock converter): 26 paths with collisions (unusable).
- **flatPath only**: 35 unique paths, but invalid as OpenAPI 3 (undeclared path parameters).
- **flatPath + Solution 3** (current): unique paths, declared parameters, `oas-validator` valid.
  OS Config v1: 28/28 operations, v2: 27/27 operations.
