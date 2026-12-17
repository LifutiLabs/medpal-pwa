/// <reference path="../pb_data/types.d.ts" />
// Medicine change log: one row per edit (dose, strength, taking/not taking, counts...).
// Rows can be created by admins/editors but never edited or deleted from the app
// (update/delete rules are superuser-only), so the history stays trustworthy.
const DEF = {
  "id": "pbc_medication_changes",
  "name": "medication_changes",
  "type": "base",
  "system": false,
  "listRule": "@request.auth.verified = true && @request.auth.role != \"\"",
  "viewRule": "@request.auth.verified = true && @request.auth.role != \"\"",
  "createRule": "@request.auth.verified = true && (@request.auth.role = \"admin\" || @request.auth.role = \"editor\")",
  "updateRule": null,
  "deleteRule": null,
  "fields": [
    {
      "id": "mc_change_key",
      "name": "change_key",
      "type": "text",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false
    },
    {
      "id": "mc_item_key",
      "name": "item_key",
      "type": "text",
      "required": true,
      "system": false,
      "hidden": false,
      "presentable": false
    },
    {
      "id": "mc_item_name",
      "name": "item_name",
      "type": "text",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false
    },
    {
      "id": "mc_changed_at",
      "name": "changed_at",
      "type": "text",
      "required": true,
      "system": false,
      "hidden": false,
      "presentable": false
    },
    {
      "id": "mc_changed_by",
      "name": "changed_by",
      "type": "text",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false
    },
    {
      "id": "mc_details",
      "name": "details",
      "type": "text",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false,
      "max": 20000
    },
    {
      "id": "mc_user",
      "name": "user",
      "type": "relation",
      "required": false,
      "system": false,
      "hidden": false,
      "presentable": false,
      "collectionId": "_pb_users_auth_",
      "cascadeDelete": false,
      "minSelect": 0,
      "maxSelect": 1
    },
    {
      "id": "mc_created",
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
      "id": "mc_updated",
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

migrate((app) => {
  try {
    app.findCollectionByNameOrId(DEF.name);
    return;
  } catch (_) {}
  const users = app.findCollectionByNameOrId("users");
  const fields = DEF.fields.map((f) => (f.type === "relation" ? Object.assign({}, f, { collectionId: users.id }) : f));
  app.save(new Collection(Object.assign({}, DEF, { fields })));
}, (app) => {
  try {
    app.delete(app.findCollectionByNameOrId(DEF.name));
  } catch (_) {}
});
