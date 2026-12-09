/* Marketplace product photos, by item id.
   local: true  → served from this folder (assets/img/marketplace/<file>).
   local: false → loaded from Pexels (free licence, no attribution required) until it is downloaded:
                  run `npm run photos` to save every remote photo here and flip it to local.
   Anything missing or failing to load falls back to its category icon. */
window.CAT_PHOTOS = {
  'IT-001': { file: 'it-001.jpg', local: true, credit: 'Generated in Figma' },
  'IT-002': { file: 'it-002.jpg', local: false, url: 'https://images.pexels.com/photos/32966915/pexels-photo-32966915.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/sleek-silver-laptop-on-modern-desk-32966915/', credit: 'Janine Speidel / Pexels' },
  'IT-003': { file: 'it-003.jpg', local: false, url: 'https://images.pexels.com/photos/7793104/pexels-photo-7793104.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/black-laptop-computer-on-white-table-7793104/', credit: 'Yan Krukau / Pexels' },
  'IT-004': { file: 'it-004.jpg', local: true, credit: 'Generated in Figma' },
  'SW-001': { file: 'sw-001.jpg', local: false, url: 'https://images.pexels.com/photos/21325133/pexels-photo-21325133.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/computer-monitor-on-a-desk-21325133/', credit: 'Alpha En / Pexels' },
  'SW-002': { file: 'sw-002.jpg', local: false, url: 'https://images.pexels.com/photos/16313504/pexels-photo-16313504.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/graphic-designer-drawing-on-tablet-16313504/', credit: 'Kawê Rodrigues / Pexels' },
  'OS-001': { file: 'os-001.jpg', local: false, url: 'https://images.pexels.com/photos/9869070/pexels-photo-9869070.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/close-up-photo-of-stacked-bond-paper-9869070/', credit: 'Brando.ltd / Pexels' },
  'OS-002': { file: 'os-002.jpg', local: false, url: 'https://images.pexels.com/photos/1957477/pexels-photo-1957477.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/office-chair-and-desk-1957477/', credit: 'Lisa Fotios / Pexels' },
  'MRO-001': { file: 'mro-001.jpg', local: false, url: 'https://images.pexels.com/photos/8487733/pexels-photo-8487733.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/close-up-of-ppe-8487733/', credit: 'Kindel Media / Pexels' },
  'PS-001': { file: 'ps-001.jpg', local: false, url: 'https://images.pexels.com/photos/442150/pexels-photo-442150.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/electronics-engineer-fixing-cables-on-server-442150/', credit: 'Field Engineer / Pexels' },
  'FAC-001': { file: 'fac-001.jpg', local: false, url: 'https://images.pexels.com/photos/17651101/pexels-photo-17651101.jpeg?auto=compress&cs=tinysrgb&w=800', page: 'https://www.pexels.com/photo/cleaning-equipment-in-front-of-a-building-entrance-17651101/', credit: 'Pexels' },
};
