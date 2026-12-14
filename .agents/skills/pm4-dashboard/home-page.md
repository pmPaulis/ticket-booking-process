# Assign dashboards to users and groups

Dashboard creation and home-page assignment are separate. Assign a dashboard only when the user asks.

## Assignable types

Use the exact model class:

| Target | `assignable_type` |
|--------|-------------------|
| User | `ProcessMaker\Models\User` |
| Group | `ProcessMaker\Models\Group` |

Look up the real user/group id (`GET /groups?filter=…`). Never copy an id between instances. Create groups or add members with [pm4-group](../pm4-group/SKILL.md) when the user asks.

## Custom dashboard as the home page

First read `GET /api/1.0/dynamic-ui/dashboards/{id}`. Use the returned `id` and derived `url`:

`POST /api/1.0/dynamic-ui/home-page`

```json
{
  "assignable_id": 42,
  "assignable_type": "ProcessMaker\\Models\\User",
  "type": "DASHBOARD",
  "option": 17,
  "home_page": "https://HOST/home/customize-ui/dashboards/TOKEN"
}
```

The controller stores request `home_page` as model field `homepage`.

Verify:

```text
GET /api/1.0/dynamic-ui/home-page
  ?assignable_id=42
  &assignable_type=ProcessMaker\Models\User
```

The response must have `type: "DASHBOARD"`, `option: "17"` (the column may serialize as a string), and `homepage` equal to the dashboard URL.

To clear this assignment, send all three matching fields:

```text
DELETE /api/1.0/dynamic-ui/home-page
  ?assignable_id=42
  &assignable_type=ProcessMaker\Models\User
  &type=DASHBOARD
```

`type` is required for deletion. Omitting it still returns `204`, but no row matches and the assignment remains.

## Default participant page dashboards

This is not the same as a custom dashboard home page. When a group's home-page type is `DEFAULT`, select dashboards shown in the participant home menu with:

`POST /api/1.0/dynamic-ui/home-page/dashboard`

```json
{
  "assignable_id": 7,
  "assignable_type": "ProcessMaker\\Models\\Group",
  "selected_dashboards": [
    { "id": 17, "title": "Operations Overview" },
    { "id": 18, "title": "Service Overview" }
  ]
}
```

Send only `{id, title}` entries copied from dashboard responses. An empty array clears the selection. The controller stores the array as JSON and sets a newly created row's `type` to `DEFAULT`.

## `DEFAULT` and URL redirect

`POST dynamic-ui/home-page` also accepts:

| `type` | Meaning | Important fields |
|--------|---------|------------------|
| `DEFAULT` | Standard ProcessMaker participant home | `option: null`, `home_page: null`; group dashboards use the endpoint above |
| `DASHBOARD` | One custom dashboard | `option` = dashboard id, `home_page` = returned dashboard URL |
| `URL` | Redirect | `option: null`, `home_page` = requested URL |

Top menus (`TOP-MENU`), Analytics (`ANALYTICS`), and group visibility are separate Dynamic UI features and are outside this skill.

## Resolution and precedence

At login, ProcessMaker reads one matching `DASHBOARD` or `URL` row for the user and one for each group:

- No associated resource: standard home page.
- Exactly one: open its `homepage`.
- More than one across the user and groups: open the view-all-dashboards page.

This means assigning a user dashboard does not necessarily override group dashboards. Before promising a single landing page, read the user's group memberships and existing Dynamic UI assignments.

The default-page `selected_dashboards` list is separate from this count.

## Delete behavior

Deleting a dashboard:

1. removes it from every `selected_dashboards` array;
2. deletes Dynamic UI rows of type `DASHBOARD` or `ANALYTICS` whose `option` is that dashboard id; and
3. soft-deletes the dashboard.

Warn the user and identify affected assignments before `DELETE /dynamic-ui/dashboards/{id}`.
