/// <reference path="../pb_data/types.d.ts" />
// Currency symbol shared by every phone (set in Caregiver admin → Setup).
migrate((app) => {
  let col;
  try {
    col = app.findCollectionByNameOrId("app_settings");
  } catch (_) {
    return;
  }
  if (col.fields.getByName("currency_symbol")) return;
  col.fields.add(new TextField({ id: "as_currency_symbol", name: "currency_symbol", max: 4 }));
  app.save(col);
}, (app) => {
  try {
    const col = app.findCollectionByNameOrId("app_settings");
    col.fields.removeByName("currency_symbol");
    app.save(col);
  } catch (_) {}
});
