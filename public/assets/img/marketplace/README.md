# Marketplace product photos

Photos for the catalog marketplace prototype, listed in `photos.js` by item id.

- `local: true`: the file is in this folder.
- `local: false`: the photo loads from Pexels (free licence, no attribution needed; credits kept in `photos.js`).

Run `npm run photos` to download every remote photo into this folder and mark it local, so the prototype no longer depends on Pexels.

Items without a photo, or whose photo fails to load, show their category icon. Catalog cards borrow the photo of one representative item (`CATALOG_PHOTO` in `public/assets/js/cat.js`).

To add a photo, put a landscape JPEG (about 800 × 600) here named by item id in lower case (`mro-002.jpg`), and add an entry with `local: true`. Use generic shots with no visible brand marks.

Still without a photo: MRO-002 (bearing set).
