---
name: pm4-group
description: >-
  Core PM groups CRUD and group_members (users, nested groups). Not task
  assignment, process permissions, or user profile APIs.
---

# PM4 Group

A **group** is a core ProcessMaker resource that bundles users (and optionally other groups) for permissions, process assignment, dashboards, menus, and similar uses. Group metadata lives on `/api/1.0/groups`; membership is **`group_members`**, not the group `POST`/`PUT` body. Auth: Bearer token (`auth:api`).

References: [examples/](examples/) (`group-post.json`, `group-put.json`, `group-member-user.json`, `group-member-nested.json`).

## When to use

- Create, read, update, or delete a group (`name`, `description`, `status`, `manager_id`).
- Add users or nested groups via `POST /api/1.0/group_members`.
- List group users, subgroups, available users, or groups for a user.

## Not this skill

| User wants | Use instead |
|------------|-------------|
| Assign a Form/Manual Task to a group | [pm4-form-manual-task](../pm4-form-manual-task/SKILL.md) |
| Start-event or process permissions for a group | [pm4-process](../pm4-process/SKILL.md) |
| Set a dashboard or menu for a group | [pm4-dashboard](../pm4-dashboard/SKILL.md), [pm4-menu](../pm4-menu/SKILL.md) |
| Create or edit users | Platform user admin; no PM4 skill yet |

## Before changing anything

Ask only if missing:

1. Group `name` (required, unique) and optional `description`, `status`, `manager_id`.
2. User ids (or subgroup ids) to add as members.
3. Existing group id when updating, listing members, or deleting.

Pre-check with `GET /api/1.0/groups`. If the authenticated request does not return 200, stop and report missing permission (`view-groups`) or API access. **Never invent group, user, or manager ids.**

## Group schema (response)

| Field | Type | Notes |
|-------|------|-------|
| `id` | integer | Internal id |
| `uuid` | string | Stable id for import/export and integrations |
| `name` | string | Unique; alphanumeric characters and spaces only |
| `description` | string | Typically max ~255 characters |
| `status` | string | `ACTIVE` or `INACTIVE` |
| `enabled_2fa` | boolean | Set from `password-policies.2fa_enabled` on create; client value on POST does not override |
| `manager_id` | integer \| null | Group Manager user id |
| `created_at`, `updated_at` | string | ISO 8601 |

New groups have **no members** (`members_count: 0`) until `group_members` rows exist.

## Editable fields (create / update)

| Field | Required | Notes |
|-------|----------|-------|
| `name` | yes on create | Unique on the instance |
| `description` | no | Plain text |
| `status` | no | Defaults to `ACTIVE` |
| `manager_id` | no | Must be an existing user id |

Permissions: `create-groups` (POST), `edit-groups` (PUT), `view-groups` (GET list/detail), `delete-groups` (DELETE). Process designers may also list groups.

## Group endpoints

| Action | Request | Permission |
|--------|---------|------------|
| List | `GET /api/1.0/groups` | `view-groups` |
| Create | `POST /api/1.0/groups` | `create-groups` |
| Read | `GET /api/1.0/groups/{id}` | `view-groups` |
| Update | `PUT /api/1.0/groups/{id}` | `edit-groups` |
| Delete | `DELETE /api/1.0/groups/{id}` | `delete-groups` |

List query params (typical): `status`, `filter`, `order_by`, `order_direction`, `per_page`, `include`.

## Membership (`group_members`)

One group has many users; one user can belong to many groups. PM resolves membership recursively (user → direct groups → parent groups).

**Add a user**

`POST /api/1.0/group_members`

| Field | Notes |
|-------|-------|
| `group_id` | Target group id |
| `member_id` | User id |
| `member_type` | `ProcessMaker\\Models\\User` (JSON with escaped backslashes) |
| `description` | Optional membership note |

**Add a nested group**

Same endpoint with `member_type`: `ProcessMaker\\Models\\Group` and `member_id` set to the child group id.

| Action | Request |
|--------|---------|
| Users in group | `GET /api/1.0/groups/{group_id}/users` |
| Subgroups in group | `GET /api/1.0/groups/{group_id}/groups` |
| Users not yet in group | `GET /api/1.0/user_members_available?group_id={id}` |
| Groups for a user | `GET /api/1.0/group_members?member_id={userId}` |

## Rules

1. **Two layers.** `POST /groups` creates the group only. Add each user or subgroup with `POST /group_members`.
2. **Do not put users in the group body.** `PUT /groups/{id}` updates metadata (`name`, `description`, `status`, `manager_id`), not membership.
3. **`name` uniqueness and charset.** Only letters, numbers, and spaces; duplicate names fail validation.
4. **`enabled_2fa` on create.** The server applies password policy; sending it on POST does not change that behavior.
5. **On PUT**, editable fields are enough; `id`/`uuid` in the body should match the resource but do not manage members.
6. **Warn before delete.** Removing a group affects assignments and references that pointed at that group.
7. **Nested groups.** Adding group B under group A grants A’s indirect membership to users in B (recursive resolution).

## Workflow

```text
- [ ] 1. GET /groups returns 200 for the caller
- [ ] 2. POST { name, description?, status?, manager_id? }; store id and uuid
- [ ] 3. POST /group_members for each user or nested group
- [ ] 4. GET /groups/{id}/users (and /groups if nested) to verify
- [ ] 5. PUT only when metadata changes
```

## Validation

```text
- [ ] Caller has create-groups / edit-groups / view-groups as needed
- [ ] name is unique and alphanumeric + spaces only
- [ ] manager_id and member_id values exist (looked up, not guessed)
- [ ] member_type is User or Group with the correct model string
- [ ] Membership changes used group_members, not group PUT
```

## Minimal example

Create:

```bash
curl -X POST "$BASE/api/1.0/groups" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"NewGroup","description":"This is a description of group","status":"ACTIVE"}'
```

Add a user:

```bash
curl -X POST "$BASE/api/1.0/group_members" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "group_id": 12,
    "member_id": 5,
    "member_type": "ProcessMaker\\Models\\User",
    "description": "test QA automation"
  }'
```

Files: [examples/group-post.json](examples/group-post.json), [examples/group-put.json](examples/group-put.json), [examples/group-member-user.json](examples/group-member-user.json), [examples/group-member-nested.json](examples/group-member-nested.json).