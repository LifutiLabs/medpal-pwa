/// <reference path="../pb_data/types.d.ts" />
// MedPal Logger collections (PocketBase v0.23+ JS migration).
// Copy this file into the server pb_migrations/ folder and restart PocketBase
// (or run `./pocketbase migrate up`). It only creates what is missing, so it
// is safe on a server where some collections already exist.
// Keep in sync with pb_schema.json.

const MEDPAL_COLLECTIONS = [
  {
    "id": "pbc_medications",
    "name": "medications",
    "type": "base",
    "system": false,
    "listRule": "@request.auth.verified = true && @request.auth.role != \"\"",
    "viewRule": "@request.auth.verified = true && @request.auth.role != \"\"",
    "createRule": "@request.auth.verified = true && (@request.auth.role = \"admin\" || @request.auth.role = \"editor\")",
    "updateRule": "@request.auth.verified = true && (@request.auth.role = \"admin\" || @request.auth.role = \"editor\")",
    "deleteRule": "@request.auth.verified = true && @request.auth.role = \"admin\"",
    "fields": [
      {
        "id": "med_item_key",
        "name": "item_key",
        "type": "text",
        "required": true,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_name",
        "name": "name",
        "type": "text",
        "required": true,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_dose",
        "name": "dose",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_schedule",
        "name": "schedule",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_category",
        "name": "category",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_purpose_label",
        "name": "purpose_label",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_active",
        "name": "active",
        "type": "bool",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_current_stock",
        "name": "current_stock",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_max_stock",
        "name": "max_stock",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_unit",
        "name": "unit",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_daily_usage",
        "name": "daily_usage",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_dose_morning",
        "name": "dose_morning",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_dose_noon",
        "name": "dose_noon",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_dose_evening",
        "name": "dose_evening",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_is_as_needed",
        "name": "is_as_needed",
        "type": "bool",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_baseline_stock",
        "name": "baseline_stock",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_baseline_date",
        "name": "baseline_date",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_last_purchase_date",
        "name": "last_purchase_date",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_last_purchase_qty",
        "name": "last_purchase_qty",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "med_user",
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
        "id": "med_created",
        "name": "created",
        "type": "autodate",
        "system": false,
        "hidden": false,
        "presentable": false,
        "onCreate": true,
        "onUpdate": false
      },
      {
        "id": "med_updated",
        "name": "updated",
        "type": "autodate",
        "system": false,
        "hidden": false,
        "presentable": false,
        "onCreate": true,
        "onUpdate": true
      }
    ],
    "indexes": []
  },
  {
    "id": "pbc_health_records",
    "name": "health_records",
    "type": "base",
    "system": false,
    "listRule": "@request.auth.verified = true && @request.auth.role != \"\"",
    "viewRule": "@request.auth.verified = true && @request.auth.role != \"\"",
    "createRule": "@request.auth.verified = true && (@request.auth.role = \"admin\" || @request.auth.role = \"editor\")",
    "updateRule": "@request.auth.verified = true && @request.auth.role = \"admin\"",
    "deleteRule": "@request.auth.verified = true && @request.auth.role = \"admin\"",
    "fields": [
      {
        "id": "hr_record_key",
        "name": "record_key",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_recorded_at",
        "name": "recorded_at",
        "type": "text",
        "required": true,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_systolic",
        "name": "systolic",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_diastolic",
        "name": "diastolic",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_glucose_mmol",
        "name": "glucose_mmol",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_glucose_context",
        "name": "glucose_context",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_context_label",
        "name": "context_label",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_weight_kg",
        "name": "weight_kg",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_notes",
        "name": "notes",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "hr_user",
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
        "id": "hr_created",
        "name": "created",
        "type": "autodate",
        "system": false,
        "hidden": false,
        "presentable": false,
        "onCreate": true,
        "onUpdate": false
      },
      {
        "id": "hr_updated",
        "name": "updated",
        "type": "autodate",
        "system": false,
        "hidden": false,
        "presentable": false,
        "onCreate": true,
        "onUpdate": true
      }
    ],
    "indexes": []
  },
  {
    "id": "pbc_medication_purchases",
    "name": "medication_purchases",
    "type": "base",
    "system": false,
    "listRule": "@request.auth.verified = true && @request.auth.role != \"\"",
    "viewRule": "@request.auth.verified = true && @request.auth.role != \"\"",
    "createRule": "@request.auth.verified = true && (@request.auth.role = \"admin\" || @request.auth.role = \"editor\")",
    "updateRule": "@request.auth.verified = true && @request.auth.role = \"admin\"",
    "deleteRule": "@request.auth.verified = true && @request.auth.role = \"admin\"",
    "fields": [
      {
        "id": "mp_purchase_key",
        "name": "purchase_key",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "mp_purchase_date",
        "name": "purchase_date",
        "type": "text",
        "required": true,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "mp_item_key",
        "name": "item_key",
        "type": "text",
        "required": true,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "mp_item_name",
        "name": "item_name",
        "type": "text",
        "required": true,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "mp_quantity_added",
        "name": "quantity_added",
        "type": "number",
        "required": true,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "mp_unit",
        "name": "unit",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "mp_cost_zmw",
        "name": "cost_zmw",
        "type": "number",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "mp_source",
        "name": "source",
        "type": "text",
        "required": false,
        "system": false,
        "hidden": false,
        "presentable": false
      },
      {
        "id": "mp_user",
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
        "id": "mp_created",
        "name": "created",
        "type": "autodate",
        "system": false,
        "hidden": false,
        "presentable": false,
        "onCreate": true,
        "onUpdate": false
      },
      {
        "id": "mp_updated",
        "name": "updated",
        "type": "autodate",
        "system": false,
        "hidden": false,
        "presentable": false,
        "onCreate": true,
        "onUpdate": true
      }
    ],
    "indexes": []
  }
];

migrate((app) => {
  const users = app.findCollectionByNameOrId("users");

  // The access rules use @request.auth.role, so the users collection needs it first.
  if (!users.fields.getByName("role")) {
    users.fields.add(new SelectField({
      name: "role",
      values: ["admin", "editor", "viewer"],
      maxSelect: 1,
    }));
    app.save(users);
  }

  for (const def of MEDPAL_COLLECTIONS) {
    let exists = false;
    try {
      app.findCollectionByNameOrId(def.name);
      exists = true;
    } catch (_) {}
    if (exists) continue;

    const fields = def.fields.map((f) =>
      f.type === "relation" ? Object.assign({}, f, { collectionId: users.id }) : f
    );
    app.save(new Collection(Object.assign({}, def, { fields })));
  }
}, (app) => {
  for (const def of MEDPAL_COLLECTIONS.slice().reverse()) {
    try {
      app.delete(app.findCollectionByNameOrId(def.name));
    } catch (_) {}
  }
});
