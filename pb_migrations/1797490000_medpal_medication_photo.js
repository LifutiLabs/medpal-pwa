/// <reference path="../pb_data/types.d.ts" />
// Adds a `photo` text field to medications: a small JPEG data URL (resized on the
// device, usually 15–40 KB) used to recognise the pack in "Bought meds".
// The explicit max is needed because PocketBase caps text fields at 5000 chars by default.
migrate((app) => {
  const meds = app.findCollectionByNameOrId("medications");
  if (!meds.fields.getByName("photo")) {
    meds.fields.add(new TextField({ id: "med_photo", name: "photo", max: 400000 }));
    app.save(meds);
  }
}, (app) => {
  const meds = app.findCollectionByNameOrId("medications");
  meds.fields.removeByName("photo");
  app.save(meds);
});
