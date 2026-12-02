# Google Discovery to OpenAPI Conversion Issue Analysis

## Executive Summary

The LucyBot api-spec-converter tool collapses **46 unique Google PubSub API endpoints** into approximately **20 OpenAPI paths**, losing critical endpoint distinctions. This happens because the converter uses the generic `path` field (e.g., `v1/{+name}`) instead of the resource-specific `flatPath` field from the Discovery document.

---

## The Problem

### Discovery Document Structure

Google Discovery documents use a **two-tier path system**:

1. **`path`**: Generic template with reusable parameter names
   - Example: `v1/{+name}`
   - Uses `{+param}` syntax (the `+` indicates the parameter can contain `/` characters)
2. **`flatPath`**: Actual expanded resource-specific path
   - Example: `v1/projects/{projectsId}/snapshots/{snapshotsId}`
   - Shows the true REST resource hierarchy

### What the Converter Does Wrong

The converter uses only the `path` field, causing multiple distinct endpoints to collapse into the same OpenAPI path:

```
Discovery Document:
├── snapshots.patch:    path="v1/{+name}", flatPath="v1/projects/{projectsId}/snapshots/{snapshotsId}"
├── snapshots.create:   path="v1/{+name}", flatPath="v1/projects/{projectsId}/snapshots/{snapshotsId}"
├── topics.create:      path="v1/{+name}", flatPath="v1/projects/{projectsId}/topics/{topicsId}"
├── topics.patch:       path="v1/{+name}", flatPath="v1/projects/{projectsId}/topics/{topicsId}"
├── subscriptions.patch: path="v1/{+name}", flatPath="v1/projects/{projectsId}/subscriptions/{subscriptionsId}"
├── subscriptions.create: path="v1/{+name}", flatPath="v1/projects/{projectsId}/subscriptions/{subscriptionsId}"
└── schemas.get:        path="v1/{+name}", flatPath="v1/projects/{projectsId}/schemas/{schemasId}"

Converted to OpenAPI (WRONG):
└── /v1/{+name}:
    ├── DELETE (schemas.delete)
    ├── GET (schemas.get)
    ├── PATCH (subscriptions.patch OR snapshots.patch OR topics.patch - ambiguous!)
    └── PUT (subscriptions.create)
```

---

## Detailed Path Collision Analysis

### Pattern 1: `v1/{+name}` - Most Problematic (8 operations collapsed)

**Discovery Operations Using This Path:**

| Operation ID                           | HTTP Method | Resource Type | Correct flatPath                                           |
| -------------------------------------- | ----------- | ------------- | ---------------------------------------------------------- |
| `pubsub.projects.snapshots.patch`      | PATCH       | Snapshot      | `v1/projects/{projectsId}/snapshots/{snapshotsId}`         |
| `pubsub.projects.snapshots.create`     | PUT         | Snapshot      | `v1/projects/{projectsId}/snapshots/{snapshotsId}`         |
| `pubsub.projects.topics.create`        | PUT         | Topic         | `v1/projects/{projectsId}/topics/{topicsId}`               |
| `pubsub.projects.topics.patch`         | PATCH       | Topic         | `v1/projects/{projectsId}/topics/{topicsId}`               |
| `pubsub.projects.subscriptions.patch`  | PATCH       | Subscription  | `v1/projects/{projectsId}/subscriptions/{subscriptionsId}` |
| `pubsub.projects.subscriptions.create` | PUT         | Subscription  | `v1/projects/{projectsId}/subscriptions/{subscriptionsId}` |
| `pubsub.projects.schemas.get`          | GET         | Schema        | `v1/projects/{projectsId}/schemas/{schemasId}`             |
| `pubsub.projects.schemas.delete`       | DELETE      | Schema        | `v1/projects/{projectsId}/schemas/{schemasId}`             |

**Impact**: 8 distinct endpoints → 1 OpenAPI path with 4 HTTP methods (DELETE, GET, PATCH, PUT)

### Pattern 2: `v1/{+resource}:setIamPolicy` (4 operations collapsed)

| Operation ID                                 | Resource Type | Correct flatPath                                                        |
| -------------------------------------------- | ------------- | ----------------------------------------------------------------------- |
| `pubsub.projects.snapshots.setIamPolicy`     | Snapshot      | `v1/projects/{projectsId}/snapshots/{snapshotsId}:setIamPolicy`         |
| `pubsub.projects.topics.setIamPolicy`        | Topic         | `v1/projects/{projectsId}/topics/{topicsId}:setIamPolicy`               |
| `pubsub.projects.subscriptions.setIamPolicy` | Subscription  | `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:setIamPolicy` |
| `pubsub.projects.schemas.setIamPolicy`       | Schema        | `v1/projects/{projectsId}/schemas/{schemasId}:setIamPolicy`             |

### Pattern 3: `v1/{+resource}:getIamPolicy` (4 operations collapsed)

| Operation ID                                 | Resource Type | Correct flatPath                                                        |
| -------------------------------------------- | ------------- | ----------------------------------------------------------------------- |
| `pubsub.projects.snapshots.getIamPolicy`     | Snapshot      | `v1/projects/{projectsId}/snapshots/{snapshotsId}:getIamPolicy`         |
| `pubsub.projects.topics.getIamPolicy`        | Topic         | `v1/projects/{projectsId}/topics/{topicsId}:getIamPolicy`               |
| `pubsub.projects.subscriptions.getIamPolicy` | Subscription  | `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:getIamPolicy` |
| `pubsub.projects.schemas.getIamPolicy`       | Schema        | `v1/projects/{projectsId}/schemas/{schemasId}:getIamPolicy`             |

### Pattern 4: `v1/{+resource}:testIamPermissions` (4 operations collapsed)

| Operation ID                                       | Resource Type | Correct flatPath                                                              |
| -------------------------------------------------- | ------------- | ----------------------------------------------------------------------------- |
| `pubsub.projects.snapshots.testIamPermissions`     | Snapshot      | `v1/projects/{projectsId}/snapshots/{snapshotsId}:testIamPermissions`         |
| `pubsub.projects.topics.testIamPermissions`        | Topic         | `v1/projects/{projectsId}/topics/{topicsId}:testIamPermissions`               |
| `pubsub.projects.subscriptions.testIamPermissions` | Subscription  | `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:testIamPermissions` |
| `pubsub.projects.schemas.testIamPermissions`       | Schema        | `v1/projects/{projectsId}/schemas/{schemasId}:testIamPermissions`             |

### Pattern 5: `v1/{+snapshot}` (2 operations collapsed)

| Operation ID                       | HTTP Method | Correct flatPath                                   |
| ---------------------------------- | ----------- | -------------------------------------------------- |
| `pubsub.projects.snapshots.get`    | GET         | `v1/projects/{projectsId}/snapshots/{snapshotsId}` |
| `pubsub.projects.snapshots.delete` | DELETE      | `v1/projects/{projectsId}/snapshots/{snapshotsId}` |

### Pattern 6: `v1/{+topic}` (2 operations collapsed)

| Operation ID                    | HTTP Method | Correct flatPath                             |
| ------------------------------- | ----------- | -------------------------------------------- |
| `pubsub.projects.topics.get`    | GET         | `v1/projects/{projectsId}/topics/{topicsId}` |
| `pubsub.projects.topics.delete` | DELETE      | `v1/projects/{projectsId}/topics/{topicsId}` |

### Pattern 7: `v1/{+subscription}` (2 operations collapsed)

| Operation ID                           | HTTP Method | Correct flatPath                                           |
| -------------------------------------- | ----------- | ---------------------------------------------------------- |
| `pubsub.projects.subscriptions.get`    | GET         | `v1/projects/{projectsId}/subscriptions/{subscriptionsId}` |
| `pubsub.projects.subscriptions.delete` | DELETE      | `v1/projects/{projectsId}/subscriptions/{subscriptionsId}` |

---

## Complete Endpoint Inventory

### All 46 PubSub API Operations

#### Snapshots (8 operations)

1. `pubsub.projects.snapshots.patch` - PATCH `v1/projects/{projectsId}/snapshots/{snapshotsId}`
2. `pubsub.projects.snapshots.list` - GET `v1/projects/{projectsId}/snapshots`
3. `pubsub.projects.snapshots.create` - PUT `v1/projects/{projectsId}/snapshots/{snapshotsId}`
4. `pubsub.projects.snapshots.get` - GET `v1/projects/{projectsId}/snapshots/{snapshotsId}`
5. `pubsub.projects.snapshots.delete` - DELETE `v1/projects/{projectsId}/snapshots/{snapshotsId}`
6. `pubsub.projects.snapshots.setIamPolicy` - POST `v1/projects/{projectsId}/snapshots/{snapshotsId}:setIamPolicy`
7. `pubsub.projects.snapshots.getIamPolicy` - GET `v1/projects/{projectsId}/snapshots/{snapshotsId}:getIamPolicy`
8. `pubsub.projects.snapshots.testIamPermissions` - POST `v1/projects/{projectsId}/snapshots/{snapshotsId}:testIamPermissions`

#### Topics (11 operations)

9. `pubsub.projects.topics.publish` - POST `v1/projects/{projectsId}/topics/{topicsId}:publish`
10. `pubsub.projects.topics.get` - GET `v1/projects/{projectsId}/topics/{topicsId}`
11. `pubsub.projects.topics.delete` - DELETE `v1/projects/{projectsId}/topics/{topicsId}`
12. `pubsub.projects.topics.create` - PUT `v1/projects/{projectsId}/topics/{topicsId}`
13. `pubsub.projects.topics.list` - GET `v1/projects/{projectsId}/topics`
14. `pubsub.projects.topics.patch` - PATCH `v1/projects/{projectsId}/topics/{topicsId}`
15. `pubsub.projects.topics.setIamPolicy` - POST `v1/projects/{projectsId}/topics/{topicsId}:setIamPolicy`
16. `pubsub.projects.topics.getIamPolicy` - GET `v1/projects/{projectsId}/topics/{topicsId}:getIamPolicy`
17. `pubsub.projects.topics.testIamPermissions` - POST `v1/projects/{projectsId}/topics/{topicsId}:testIamPermissions`
18. `pubsub.projects.topics.snapshots.list` - GET `v1/projects/{projectsId}/topics/{topicsId}/snapshots`
19. `pubsub.projects.topics.subscriptions.list` - GET `v1/projects/{projectsId}/topics/{topicsId}/subscriptions`

#### Subscriptions (14 operations)

20. `pubsub.projects.subscriptions.seek` - POST `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:seek`
21. `pubsub.projects.subscriptions.list` - GET `v1/projects/{projectsId}/subscriptions`
22. `pubsub.projects.subscriptions.acknowledge` - POST `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:acknowledge`
23. `pubsub.projects.subscriptions.get` - GET `v1/projects/{projectsId}/subscriptions/{subscriptionsId}`
24. `pubsub.projects.subscriptions.patch` - PATCH `v1/projects/{projectsId}/subscriptions/{subscriptionsId}`
25. `pubsub.projects.subscriptions.pull` - POST `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:pull`
26. `pubsub.projects.subscriptions.setIamPolicy` - POST `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:setIamPolicy`
27. `pubsub.projects.subscriptions.getIamPolicy` - GET `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:getIamPolicy`
28. `pubsub.projects.subscriptions.testIamPermissions` - POST `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:testIamPermissions`
29. `pubsub.projects.subscriptions.modifyPushConfig` - POST `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:modifyPushConfig`
30. `pubsub.projects.subscriptions.create` - PUT `v1/projects/{projectsId}/subscriptions/{subscriptionsId}`
31. `pubsub.projects.subscriptions.detach` - POST `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:detach`
32. `pubsub.projects.subscriptions.delete` - DELETE `v1/projects/{projectsId}/subscriptions/{subscriptionsId}`
33. `pubsub.projects.subscriptions.modifyAckDeadline` - POST `v1/projects/{projectsId}/subscriptions/{subscriptionsId}:modifyAckDeadline`

#### Schemas (13 operations)

34. `pubsub.projects.schemas.validateMessage` - POST `v1/projects/{projectsId}/schemas:validateMessage`
35. `pubsub.projects.schemas.commit` - POST `v1/projects/{projectsId}/schemas/{schemasId}:commit`
36. `pubsub.projects.schemas.listRevisions` - GET `v1/projects/{projectsId}/schemas/{schemasId}:listRevisions`
37. `pubsub.projects.schemas.list` - GET `v1/projects/{projectsId}/schemas`
38. `pubsub.projects.schemas.get` - GET `v1/projects/{projectsId}/schemas/{schemasId}`
39. `pubsub.projects.schemas.setIamPolicy` - POST `v1/projects/{projectsId}/schemas/{schemasId}:setIamPolicy`
40. `pubsub.projects.schemas.getIamPolicy` - GET `v1/projects/{projectsId}/schemas/{schemasId}:getIamPolicy`
41. `pubsub.projects.schemas.testIamPermissions` - POST `v1/projects/{projectsId}/schemas/{schemasId}:testIamPermissions`
42. `pubsub.projects.schemas.validate` - POST `v1/projects/{projectsId}/schemas:validate`
43. `pubsub.projects.schemas.rollback` - POST `v1/projects/{projectsId}/schemas/{schemasId}:rollback`
44. `pubsub.projects.schemas.create` - POST `v1/projects/{projectsId}/schemas`
45. `pubsub.projects.schemas.deleteRevision` - DELETE `v1/projects/{projectsId}/schemas/{schemasId}:deleteRevision`
46. `pubsub.projects.schemas.delete` - DELETE `v1/projects/{projectsId}/schemas/{schemasId}`

---

## Understanding the `{+param}` Syntax

The `+` prefix in parameter names like `{+name}` has special meaning in Google Discovery documents:

- **`{param}`**: Standard parameter, value cannot contain `/`
- **`{+param}`**: Path parameter that CAN contain `/` characters
  - Example: `{+name}` can be `projects/my-project/topics/my-topic`
  - This is why it's used for hierarchical resource paths

The converter should recognize this and use `flatPath` to determine the actual REST structure.

---

## Key Discovery Document Fields

Each operation in a Discovery document contains:

```json
{
	"id": "pubsub.projects.snapshots.patch",
	"path": "v1/{+name}", // Generic template
	"flatPath": "v1/projects/{projectsId}/snapshots/{snapshotsId}", // Actual path
	"httpMethod": "PATCH",
	"parameters": {
		"name": {
			"pattern": "^projects/[^/]+/snapshots/[^/]+$", // Validation regex
			"location": "path",
			"required": true,
			"type": "string"
		}
	}
}
```

**The `flatPath` field is the source of truth for OpenAPI conversion.**

---

## Solution Approaches

### Option 1: Fix the LucyBot Converter

Modify the converter to use `flatPath` instead of `path` when generating OpenAPI paths.

**Pros:**

- Fixes the root cause
- Benefits all future conversions
- Proper solution

**Cons:**

- Requires understanding the converter codebase
- Need to maintain a fork or contribute upstream

### Option 2: Post-Process the OpenAPI Output

Create a script that:

1. Reads the Discovery document
2. Reads the generated OpenAPI/Swagger
3. Expands collapsed paths using `flatPath` + `operationId` mapping
4. Generates corrected OpenAPI document

**Pros:**

- Don't need to modify converter
- Can be a standalone tool
- Easier to maintain

**Cons:**

- Extra step in workflow
- Doesn't fix the converter itself

### Option 3: Custom Converter

Build a purpose-built Google Discovery → OpenAPI converter.

**Pros:**

- Full control
- Can handle Google-specific quirks
- Clean implementation

**Cons:**

- Most work upfront
- Need to handle all Discovery features

---

## Recommended Next Steps

1. **Examine LucyBot converter source code** to understand where it processes paths
2. **Create a mapping script** that extracts all operations with their `flatPath` values
3. **Prototype a fix** (either converter patch or post-processor)
4. **Test with PubSub API** to validate the approach
5. **Apply to other Google APIs** if successful

---

## Technical Details for Implementation

### Data Structure Needed for Fix

```javascript
{
  "operationId": "pubsub.projects.snapshots.patch",
  "httpMethod": "PATCH",
  "path": "v1/{+name}",
  "flatPath": "v1/projects/{projectsId}/snapshots/{snapshotsId}",
  "parameters": {
    "name": {
      "pattern": "^projects/[^/]+/snapshots/[^/]+$",
      "location": "path",
      "required": true
    }
  }
}
```

### Conversion Logic

```
For each operation in Discovery:
  1. Use flatPath as the OpenAPI path
  2. Extract parameter names from flatPath (e.g., {projectsId}, {snapshotsId})
  3. Map to parameter definitions from Discovery parameters
  4. Generate OpenAPI path item with correct HTTP method
  5. Ensure operationId is preserved for traceability
```

---

## Impact Summary

- **46 operations** in Google PubSub Discovery document
- **~20 paths** in converted OpenAPI (incorrect)
- **Should be ~30-35 unique paths** (correct)
- **Critical operations affected**: All CRUD operations on snapshots, topics, subscriptions, and schemas
- **IAM operations**: All setIamPolicy, getIamPolicy, testIamPermissions collapsed

This makes the generated OpenAPI specification **unusable for accurate API client generation**.
