/// <reference path="../pb_data/types.d.ts" />
// Shared care settings (doctor's targets, patient name, clinic) stored on the
// server in app_settings, so every phone uses the same values.
const FIELDS = [
  {
    "id": "as_bp_systolic",
    "name": "bp_systolic",
    "type": "number",
    "required": false,
    "system": false,
    "hidden": false,
    "presentable": false,
    "onlyInt": false
  },
  {
    "id": "as_bp_diastolic",
    "name": "bp_diastolic",
    "type": "number",
    "required": false,
    "system": false,
    "hidden": false,
    "presentable": false,
    "onlyInt": false
  },
  {
    "id": "as_fasting_max",
    "name": "fasting_max",
    "type": "number",
    "required": false,
    "system": false,
    "hidden": false,
    "presentable": false,
    "onlyInt": false
  },
  {
    "id": "as_post_meal_max",
    "name": "post_meal_max",
    "type": "number",
    "required": false,
    "system": false,
    "hidden": false,
    "presentable": false,
    "onlyInt": false
  },
  {
    "id": "as_weight_goal",
    "name": "weight_goal",
    "type": "number",
    "required": false,
    "system": false,
    "hidden": false,
    "presentable": false,
    "onlyInt": false
  },
  {
    "id": "as_patient_name",
    "name": "patient_name",
    "type": "text",
    "required": false,
    "system": false,
    "hidden": false,
    "presentable": false,
    "max": 200
  },
  {
    "id": "as_clinic_info",
    "name": "clinic_info",
    "type": "text",
    "required": false,
    "system": false,
    "hidden": false,
    "presentable": false,
    "max": 200
  }
];

migrate((app) => {
  let col;
  try {
    col = app.findCollectionByNameOrId("app_settings");
  } catch (_) {
    return; // created by the viewer-access migration; run that first
  }
  let changed = false;
  for (const f of FIELDS) {
    if (col.fields.getByName(f.name)) continue;
    col.fields.add(f.type === "number" ? new NumberField(f) : new TextField(f));
    changed = true;
  }
  if (changed) app.save(col);
}, (app) => {
  try {
    const col = app.findCollectionByNameOrId("app_settings");
    for (const f of FIELDS) col.fields.removeByName(f.name);
    app.save(col);
  } catch (_) {}
});
