# Dashboard API and schemas

All paths are under `/api/1.0` and use `auth:api`. The package routes use model binding for `{dashboard}`.

## Dashboard endpoints

| Method + path | Purpose |
|---------------|---------|
| `GET dynamic-ui/dashboards` | List dashboards; supports `filter`, `order_by`, `order_direction`, `simplified_data_for_selector`, and `fields` |
| `POST dynamic-ui/dashboards` | Create a dashboard |
| `GET dynamic-ui/dashboards/{dashboard}` | Read a dashboard and its screen summary |
| `PUT dynamic-ui/dashboards/{dashboard}` | Update title, description, screen, and sharing |
| `DELETE dynamic-ui/dashboards/{dashboard}` | Delete; returns 204 and removes associated assignments |
| `GET dynamic-ui/custom-dashboards` | Dashboard summaries selected for the signed-in user's groups |
| `GET dynamic-ui/custom-dashboards/screen/{id}` | Dashboard plus latest translated screen, renderer manager, user, and form data |

`GET dynamic-ui/dashboards` defaults to `order_by=title` and `order_direction=ASC`. `filter` matches title and description. With `simplified_data_for_selector=true`, `fields` defaults to `id,title,description,token`.

## Create and update body

```json
{
  "title": "Operations Overview",
  "description": "Daily operations KPIs",
  "screen_id": 123,
  "shared": false
}
```

The controller accepts only these four fields. It sets `user_id` from the authenticated user and generates `token` on create. The model validates only:

```text
title: required
screen_id: required
```

Therefore, read the screen first and explicitly require an existing published `DISPLAY` screen.

## Dashboard response

Default fields:

| Field | Notes |
|-------|-------|
| `id`, `title`, `description`, `shared`, `screen_id`, `user_id` | Stored dashboard fields |
| `token` | Generated opaque token |
| `url` | Derived route `home/customize-ui/dashboards/{token}` |
| `screen` | `{id, title, description, type, url}` summary |
| `created_at`, `updated_at`, `deleted_at` | Timestamps |

The UI route is token-based, but it still runs behind the package's authenticated web routes. Do not treat the token as a public Web Entry URL.

## Home-page endpoints

| Method + path | Purpose |
|---------------|---------|
| `GET dynamic-ui/home-page` | Read the first matching home-page record for `assignable_id` and `assignable_type` |
| `POST dynamic-ui/home-page` | Create or update `DEFAULT`, `DASHBOARD`, or `URL` home-page configuration |
| `DELETE dynamic-ui/home-page` | Delete the matching configuration; send `assignable_id`, `assignable_type`, and `type` |
| `POST dynamic-ui/home-page/dashboard` | Save `selected_dashboards` for a group's/default home page; returns 204 |

Details and examples: [home-page.md](home-page.md).

## Source of truth

Package paths:

| Path | What |
|------|------|
| `routes/api.php` | API routes and middleware |
| `src/Http/Controllers/Api/DashboardsController.php` | Dashboard CRUD and dashboard screen payload |
| `src/Http/Controllers/Api/DynamicUIController.php` | Home-page and default-dashboard assignment |
| `src/Models/Dashboard.php` | Rules, fillable fields, URL, token |
| `src/Models/DynamicUI.php` | User/group resolution and home-page precedence |
| `resources/js/components/global/HomePageSelect.vue` | Exact dashboard home-page request body |
| `resources/js/components/global/HomePageDashboardConfig.vue` | Exact `selected_dashboards` request body |
