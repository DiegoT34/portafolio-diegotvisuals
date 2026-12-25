export function stub(label, keys = []) {
  return {
    label,
    keys,
    mount(root) {
      root.innerHTML = `<h2>${label}</h2><p>En construcción.</p>`;
    },
  };
}
