/// <reference path="../pb_data/types.d.ts" />
// Temporary edit access for viewers.
// - app_settings holds one row; an admin sets viewer_edit_until from the app.
// - While that time is in the future, users with role "viewer" may log entries
//   exactly like an editor. Enforced here in the API rules, not just in the UI.
const APP_SETTINGS = {
  "id": "pbc_app_settings",
  "name": "app_settings",
  "type": "base",
  "system": false,
  "listRule": "@request.auth.verified = true && @request.auth.role != \"\"",
  "viewRule": "@request.auth.verified = true && @request.auth.role != \"\"",
  "createRule": "@request.auth.verified = true && @request.auth.role = \"admin\"",
  "updateRule": "@request.auth.verified = true && @request.auth.role = \"admin\"",
  "deleteRule": "@request.auth.verified = true && @request.auth.role = \"admin\"",
  "fields": [
    {
      "id": "as_viewer_edit_until",
      "name": "viewer_edit_until",
      "type": "date",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false
    },
    {
      "id": "as_updated_by",
      "name": "updated_by",
      "type": "text",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false
    },
    {
      "id": "as_created",
      "name": "created",
      "type": "autodate",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false,
      "onCreate": true,
      "onUpdate": false
    },
    {
      "id": "as_updated",
      "name": "updated",
      "type": "autodate",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false,
      "onCreate": true,
      "onUpdate": true
    }
  ],
  "indexes": []
};

const VIEWER_CLAUSE = ' || (@request.auth.role = "viewer" && @collection.app_settings.viewer_edit_until ?> @now)';
const RULES = [
  ["health_records", "createRule"],
  ["medication_purchases", "createRule"],
  ["medications", "createRule"],
  ["medications", "updateRule"],
  ["medication_changes", "createRule"],
];

migrate((app) => {
  try {
    app.findCollectionByNameOrId(APP_SETTINGS.name);
  } catch (_) {
    app.save(new Collection(APP_SETTINGS));
  }
  for (const [name, key] of RULES) {
    let col;
    try {
      col = app.findCollectionByNameOrId(name);
    } catch (_) {
      continue;
    }
    const rule = col[key];
    if (!rule || rule.indexOf("app_settings") !== -1 || rule.charAt(rule.length - 1) !== ")") continue;
    col[key] = rule.slice(0, -1) + VIEWER_CLAUSE + ")";
    app.save(col);
  }
}, (app) => {
  for (const [name, key] of RULES) {
    try {
      const col = app.findCollectionByNameOrId(name);
      if (col[key]) {
        col[key] = col[key].replace(VIEWER_CLAUSE, "");
        app.save(col);
      }
    } catch (_) {}
  }
  try {
    app.delete(app.findCollectionByNameOrId(APP_SETTINGS.name));
  } catch (_) {}
});
