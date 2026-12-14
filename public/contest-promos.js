// Links to Button Poetry's other submissions, managed in Contest Builder ("Links to our
// other submissions"). Fills every element with data-contest-promos="<place>".
(function () {
  let request = null;
  function load() {
    request = request || fetch("/api/contestPromos").then((r) => (r.ok ? r.json() : { places: {} })).catch(() => ({ places: {} }));
    return request;
  }
  async function fill(root) {
    const nodes = Array.from((root || document).querySelectorAll("[data-contest-promos]"));
    if (!nodes.length) return;
    const data = await load();
    for (const node of nodes) {
      const lines = (data.places && data.places[node.dataset.contestPromos]) || [];
      node.textContent = "";
      for (const row of lines) {
        const p = document.createElement("p");
        const a = document.createElement("a");
        a.href = row.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        // No link words: the whole sentence is the link.
        if (row.linkText) {
          p.append(row.text + " ");
          a.textContent = row.linkText;
        } else {
          a.textContent = row.text;
        }
        p.append(a);
        node.append(p);
      }
      node.hidden = !lines.length;
    }
  }
  window.ppContestPromos = fill;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => fill());
  else fill();
})();
