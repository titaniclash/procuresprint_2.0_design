# Marketplace product photos

Photos for the catalog marketplace prototype. One file per item, named by item id in lower case (`it-001.jpg` for IT-001).

To add a photo:

1. Drop a landscape JPEG (about 800 × 600, 4:3) in this folder.
2. Add its id to `PHOTOS` in `public/assets/js/cat.js`.

Items without a listed photo show their category icon, so the folder can be filled gradually. Catalog cards on the Marketplace borrow the photo of one representative item (`CATALOG_PHOTO` in the same file).

Use generic, unbranded product shots: no real logos or brand marks.

| File | Item | Used on |
| --- | --- | --- |
| it-001.jpg | IT-001 business laptop | Catalog Items, E-Catalog grid, IT Equipment Catalog card |
| it-004.jpg | IT-004 aluminium laptop | Catalog Items, E-Catalog grid |

Still to add: it-002, it-003, sw-001, sw-002, os-001, os-002, mro-001, mro-002, ps-001, fac-001.
