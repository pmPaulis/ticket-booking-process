---
name: pm4-dashboard
description: >-
  Create PM4 dashboards and user/group home-page assignments.
---

# PM4 Dashboard

A dashboard is a `dynamic_ui_dashboards` row that points to one **DISPLAY screen**. The screen owns the layout and content; the dashboard supplies the title, token URL, and user/group home-page integration. Package: `processmaker/package-dynamic-ui`.

References: [asset-map.md](asset-map.md) (API and schemas), [home-page.md](home-page.md) (user/group assignment), [examples/](examples/).

## When to use

- Create, read, update, verify, or delete a Dynamic UI dashboard.
- Build the DISPLAY screen used by a dashboard.
- Assign a dashboard as a user's or group's home page.
- Configure the dashboards shown on a group's default participant home page.

## Not this skill

| User wants | Use instead |
|------------|-------------|
| Design a general FORM, DISPLAY, EMAIL, or CONVERSATIONAL screen | [pm4-screen](../pm4-screen/SKILL.md) |
| Set a Form/Manual Task destination to `homepageDashboard` or `customDashboard` | [pm4-form-manual-task](../pm4-form-manual-task/SKILL.md) |
| Create the Saved Search or chart referenced by `SavedSearchChart` | Saved Search package documentation; no PM4 skill yet |
| Create or edit Dynamic UI menus and links | [pm4-menu](../pm4-menu/SKILL.md) |
| Create a workspace group or manage group members | [pm4-group](../pm4-group/SKILL.md) |
| Configure group UI visibility | Dynamic UI administration; out of scope |

## Before changing anything

Ask only if missing:

1. Dashboard title and optional description.
2. Existing DISPLAY screen id/title, or the content and KPIs for a new screen.
3. Saved Search chart ids, if charts are requested. Never invent them.
4. Whether to assign it as a home page; if yes, the user or group id.

Pre-check the package with `GET /api/1.0/dynamic-ui/dashboards`. If the authenticated request does not return 200, stop and report that Dynamic UI is unavailable or inaccessible.

## Asset schema

| Field | Required | Notes |
|-------|----------|-------|
| `title` | yes | Dashboard name |
| `screen_id` | yes | Existing DISPLAY screen id; the API does not validate existence or type |
| `description` | no | Plain-text purpose and audience |
| `shared` | no | Boolean; defaults to false |
| `token` | server | Generated 64-character token |
| `user_id` | server | Set to the authenticated creator/updater |
| `url` | derived | Dashboard URL generated from `token`; use this for home-page assignment |

Full endpoints and response fields: [asset-map.md](asset-map.md).

## Rules

1. **Use a DISPLAY screen.** Read the screen before creating the dashboard and require `type: "DISPLAY"`. `Dashboard::rules()` checks only that `screen_id` is present.
2. **Publish first.** Save the screen draft and publish it before creating or verifying the dashboard. Dashboard rendering reads the latest screen version and applies screen translations.
3. **Confirm the DISPLAY Vue control first.** The Vue Component Editor is registered for DISPLAY screens only with the core `typeDisplay.js`. If Content Fields does not list it for DISPLAY, the Vue block will not render on the dashboard; stop and tell the user (see [pm4-screen vue-component-editor](../pm4-screen/vue-component-editor.md#check)).
4. **Use the Vue mount for the main layout.** Follow [pm4-screen's Vue component rules](../pm4-screen/vue-component-editor.md). A dashboard DISPLAY screen may place native `SavedSearchChart` controls beside the Vue mount.
5. **Saved Search charts require `package-savedsearch`.** Copy the control from a working screen on the instance and set `config.chartConfig.id` to a real chart id.
6. **Assignment is separate and optional.** Creating a dashboard does not make it anyone's home page. Assign it only when asked; follow [home-page.md](home-page.md).
7. **Do not invent ids or URLs.** Use the `id`, `screen_id`, and derived `url` returned by the APIs.
8. **Warn before delete.** Deleting a dashboard also deletes its `DASHBOARD`/`ANALYTICS` Dynamic UI assignments and removes it from group `selected_dashboards`.

## Links to other assets

| From | Field | Points to |
|------|-------|-----------|
| Dashboard | `screen_id` | DISPLAY screen |
| DISPLAY screen | `SavedSearchChart.config.chartConfig.id` | Saved Search chart |
| Dynamic UI home page | `option` | Dashboard id |
| Dynamic UI home page | `homepage` (`home_page` in request) | Dashboard's derived `url` |
| Group default page | `selected_dashboards[]` | `{id, title}` dashboard summaries |

## Workflow

```text
- [ ] 1. GET /dynamic-ui/dashboards returns 200
- [ ] 2. Look up or create the DISPLAY screen; validate every chart id
- [ ] 3. Publish the screen and GET it back; confirm type DISPLAY
- [ ] 4. POST /dynamic-ui/dashboards with title and screen_id
- [ ] 5. GET the dashboard; confirm response.screen.type is DISPLAY
- [ ] 6. If requested, assign it to a user/group using the returned id and url
- [ ] 7. Open the returned url and verify the screen and charts render
- [ ] 8. If assigned, GET /dynamic-ui/home-page and verify type, option, homepage
```

## Validation

```text
- [ ] Dynamic UI endpoint is available to the authenticated user
- [ ] screen_id exists and its published type is DISPLAY
- [ ] VueRenderPreview is present for the main UI
- [ ] Every SavedSearchChart id exists and package-savedsearch is installed
- [ ] Dashboard GET returns the intended title, screen_id, screen.type, and url
- [ ] Dashboard URL renders the published screen without unknown controls
- [ ] Home-page assignment, if requested, uses the returned dashboard id and url
- [ ] User/group can access the screen's underlying data and Saved Searches
```

## Minimal example

`POST /api/1.0/dynamic-ui/dashboards`

```json
{
  "title": "Operations Overview",
  "description": "Daily operations KPIs",
  "screen_id": 123,
  "shared": false
}
```

The response supplies `id`, `token`, `url`, and `screen`. Use those returned values for verification and optional assignment. See [examples/dashboard-post.json](examples/dashboard-post.json) and [examples/display-screen.json](examples/display-screen.json).
