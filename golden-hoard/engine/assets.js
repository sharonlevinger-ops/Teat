// Loads a table's image assets ({ name: url }) before the first render.
export function loadAssets(map = {}) {
  const out = {};
  return Promise.all(Object.entries(map).map(([k, url]) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { out[k] = im; res(); };
    im.onerror = () => { console.warn('asset failed', url); res(); };
    im.src = url;
  }))).then(() => out);
}
