---
name: pm4-menu
description: >-
  Dynamic UI menus and links (package-dynamic-ui): POST empty menu, PUT links.
  Not dashboards, screens, or BPMN.
---

# PM4 Dynamic UI Menu

A menu is a named, ordered list of links stored by **`package-dynamic-ui`**. The API is `/api/1.0/dynamic-ui/menus` with `auth:api` (Bearer token). Menus are always created **empty**; links are added afterwards with a `PUT`.

References: [examples/](examples/) (`menu-post.json`, `menu-put-links.json`).

## When to use

- Create, read, update, or delete a Dynamic UI menu.
- Add, edit, reorder, or remove menu links (text, icon, color, URL, new window).

## Not this skill

| User wants | Use instead |
|------------|-------------|
| Create a dashboard or set a home page | [pm4-dashboard](../pm4-dashboard/SKILL.md) |
| Design the screen a link opens | [pm4-screen](../pm4-screen/SKILL.md) |
| Add or wire a BPMN node | [pm4-process](../pm4-process/SKILL.md) |

## Before changing anything

Ask only if missing:

1. Menu `name` (required) and optional `description`.
2. For each link: `text` and/or `icon`, target `url`, optional `colorVariant`, and whether it opens in a new window.
3. Existing menu id, when editing or deleting.

Pre-check the package with `GET /api/1.0/dynamic-ui/menus`. If the authenticated request does not return 200, stop and report that Dynamic UI is unavailable or inaccessible. **Never invent menu ids or URLs.**

## Asset schema

Menu:

| Field | Required | Notes |
|-------|----------|-------|
| `name` | yes | Only validated field (`required`) |
| `description` | no | Stored with `strip_tags` (no HTML) |
| `links` | no | Array; see below. Ignored on `POST` |
| `id` | no | Ignored on `POST`; the server assigns it |
| `uuid`, `created_at`, `updated_at` | server | Returned in responses |

Link:

| Field | Type | Notes |
|-------|------|-------|
| `text` | string | Link label. At least one of `text` or `icon` must be set |
| `icon` | string | Font Awesome name **without** prefix (`search`, `home`) |
| `colorVariant` | string | `black`, `danger`, `info`, `primary`, `secondary`, `success`, `warning`, `white` |
| `url` | string | Relative or absolute |
| `openInNewWindow` | boolean | Open in a new window |
| `id` | string | Frontend-only (`link-{timestamp}-{random}`); the server drops it on sanitize. Not needed from API clients |

## Endpoints

| Action | Request |
|--------|---------|
| List | `GET /api/1.0/dynamic-ui/menus` |
| Create (empty) | `POST /api/1.0/dynamic-ui/menus` |
| Read | `GET /api/1.0/dynamic-ui/menus/{id}` |
| Update / set links | `PUT /api/1.0/dynamic-ui/menus/{id}` |
| Delete | `DELETE /api/1.0/dynamic-ui/menus/{id}` |

## Rules

1. **Two steps.** `POST` creates the menu with `links: []` even if you send links. Add links with a `PUT`.
2. **`links` on PUT replaces the whole array.** To add, edit, reorder, or remove one link: `GET` the menu, change the array, send it all back. An empty `links: []` removes every link.
3. **Omitting `links` on PUT leaves the existing links untouched.**
4. **Send the full menu on PUT** (`name`, `description`, and `links` when changing them).
5. **Persisted per link:** only `text`, `icon`, `url`, `colorVariant`, `openInNewWindow`. Link `id` is discarded; order of the array is the display order.
6. **Warn before delete.** Deleting a menu also removes its `TOP-MENU` references.
7. **Do not invent ids.** Use the `id` returned by `POST` for every later call.

## Workflow

```text
- [ ] 1. GET /dynamic-ui/menus returns 200
- [ ] 2. POST {name, description}; keep the returned id
- [ ] 3. PUT the full menu with links: [...]
- [ ] 4. GET /dynamic-ui/menus/{id}; confirm links order and values
- [ ] 5. Open each url (or confirm relative paths exist)
```

## Validation

```text
- [ ] name is non-empty
- [ ] Every link has text or icon
- [ ] icon has no fa-/fas prefix
- [ ] colorVariant is one of the eight allowed values
- [ ] PUT sent the complete links array (not a partial list)
- [ ] GET shows the expected links in the expected order
```

## Minimal example

Create:

```bash
curl -X POST "$BASE/api/1.0/dynamic-ui/menus" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"NewMenu","description":"This is a description of menu"}'
```

Response (`links` is always empty):

```json
{
  "id": 3,
  "uuid": "a361c7e4-730f-4bae-b3d2-2aceca8fcdce",
  "name": "NewMenu",
  "description": "This is a description of menu",
  "links": [],
  "created_at": "2026-12-04 17:00:07",
  "updated_at": "2026-12-04 17:00:07"
}
```

Set links with the returned id:

```bash
curl -X PUT "$BASE/api/1.0/dynamic-ui/menus/3" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "NewMenu",
    "description": "This is a description of menu",
    "links": [{
      "text": "LinkA",
      "icon": "search",
      "colorVariant": "primary",
      "url": "https://develop-qa.processmaker.net/cases",
      "openInNewWindow": true
    }]
  }'
```

Files: [examples/menu-post.json](examples/menu-post.json), [examples/menu-put-links.json](examples/menu-put-links.json).
