// Klont jede <template data-screen="..."> in einen Telefonrahmen, einmal
// fuer Hell und einmal fuer Dunkel. So steht jeder Screen nur einmal im
// Quelltext, und beide Modi zeigen garantiert denselben Inhalt.
document.addEventListener("DOMContentLoaded", () => {
  const screens = [...document.querySelectorAll("template[data-screen]")];
  for (const row of document.querySelectorAll("[data-row]")) {
    const mode = row.dataset.row;
    for (const t of screens) {
      const fig = document.createElement("figure");
      fig.className = "shot";
      const phone = document.createElement("div");
      phone.className = `phone theme-${mode}`;
      phone.appendChild(t.content.cloneNode(true));
      fig.appendChild(phone);
      const cap = document.createElement("figcaption");
      cap.textContent = `${t.dataset.screen} · ${mode === "light" ? "Hell" : "Dunkel"}`;
      fig.appendChild(cap);
      row.appendChild(fig);
    }
  }
  document.querySelectorAll("[data-tally]").forEach((el) => {
    el.innerHTML = tally(Number(el.dataset.tally), Number(el.dataset.h || 22));
  });
});

// Strichliste wie auf dem Bierdeckel: je vier Striche, der fuenfte quer.
// Leichtes, festes Zittern (kein Zufall), damit es handgemacht aussieht,
// aber bei jedem Rendern gleich.
function tally(n, h) {
  const gap = h * 0.28;
  const groupW = gap * 3 + h * 0.55;
  const jitter = (i) => ((i * 7919) % 11) / 11 - 0.5;
  let x = 2;
  let out = "";
  let i = 0;
  for (let left = n; left > 0; left -= 5) {
    const k = Math.min(4, left);
    for (let s = 0; s < k; s++, i++) {
      const sx = x + s * gap;
      out += `<line x1="${sx + jitter(i)}" y1="${1 + jitter(i + 3)}" x2="${sx + jitter(i + 1)}" y2="${h - 1}"/>`;
    }
    if (left >= 5) {
      i++;
      out += `<line x1="${x - gap * 0.6}" y1="${h * 0.78 + jitter(i)}" x2="${x + gap * 3 + gap * 0.6}" y2="${h * 0.22 + jitter(i + 2)}"/>`;
    }
    x += groupW;
  }
  const w = Math.max(x, 4);
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor" stroke-width="${Math.max(1.6, h / 11)}" stroke-linecap="round">${out}</svg>`;
}
