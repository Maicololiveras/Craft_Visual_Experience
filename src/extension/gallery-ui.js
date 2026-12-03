const byId = (id) => document.getElementById(id);
let initialized = false;
let rows = [],
  selected,
  expanded = false;
const node = (tag, cls, text) => {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
};
function notice(message) {
  byId("notice").textContent = message;
}
function preview(row) {
  const box = node("span", "mini" + (row.private ? " human" : ""), "");
  box.append(
    node("span", "bar", "●  ·  ·"),
    node(
      "span",
      "body",
      row.private
        ? "Vista privada · sin previsualización"
        : row.verifying
          ? "Verificando contexto"
          : row.site || "Sin sitio",
    ),
  );
  return box;
}
function command(e, action, row) {
  if (e.isTrusted)
    craftGalleryCommand(
      JSON.stringify({
        action,
        id: row?.id,
        epoch: row?.epoch,
        pageId: row?.pageId,
      }),
    );
}
function render(next) {
  const oldFocus = document.activeElement?.id;
  rows = next;
  if (!initialized && rows.length) {
    selected = rows[0].id;
    initialized = true;
  }
  const row = rows.find((r) => r.id === selected);
  if (selected && !row) {
    expanded = false;
    selected = undefined;
    notice("El espacio seleccionado se cerró.");
  }
  const grid = byId("grid");
  grid.replaceChildren();
  grid.hidden = expanded;
  for (const r of rows) {
    const button = node("button", "tile", "");
    button.id = "space-" + r.id;
    button.append(
      preview(r),
      node("strong", "", r.name),
      node("small", "", r.agent + " · " + r.state),
    );
    button.onclick = () => {
      selected = r.id;
      expanded = true;
      notice("");
      render(rows);
      byId("back").focus();
    };
    grid.append(button);
  }
  const add = node("button", "", "");
  add.id = "add";
  add.append(node("b", "", "+"), node("span", "", "Crear espacio"));
  add.onclick = (e) => command(e, "add");
  grid.append(add);
  byId("detail").hidden = byId("back").hidden = !expanded;
  const dock = document.querySelector("aside");
  dock.hidden = !row;
  if (row) {
    byId("detail").replaceChildren(
      preview(row),
      node("strong", "", row.name),
      node("small", "", row.reason || row.state),
    );
    byId("who").textContent = row.name + " · " + row.state;
    byId("focus").disabled = !row.pageId;
    byId("focus").onclick = (e) => command(e, "focus", row);
    byId("owner").textContent = row.private
      ? "Devolver al agente"
      : "Tomar control";
    byId("owner").disabled = row.draining || !row.pageId;
    byId("owner").onclick = (e) =>
      command(e, row.private ? "return" : "take", row);
  } else {
    byId("detail").replaceChildren();
  }
  if (oldFocus && document.activeElement === document.body)
    byId(oldFocus)?.focus();
}
function back() {
  expanded = false;
  render(rows);
  byId("space-" + selected)?.focus();
}
byId("back").onclick = back;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && expanded) back();
});
const themeFields = Object.freeze([
  "background",
  "stage",
  "panel",
  "border",
  "text",
  "muted",
  "accent",
  "focus",
  "hover",
  "field",
  "controlBorder",
  "selection",
  "selectionText",
  "dock",
  "dockText",
  "dockMuted",
  "dockButton",
  "dockButtonHover",
  "dockBorder",
  "inverseFocus",
  "shadow",
]);
const themePalettes = Object.freeze({
  light: {
    background: "#edf2f9",
    stage: "#f7faff",
    panel: "#ffffff",
    border: "#dce1e9",
    text: "#30343c",
    muted: "#636a76",
    accent: "#2864ca",
    focus: "#b03a7e",
    hover: "#eef2f8",
    field: "#edf1f7",
    controlBorder: "#a9b1be",
    selection: "#d8e7ff",
    selectionText: "#1e344f",
    dock: "#282b32",
    dockText: "#f5f7fb",
    dockMuted: "#c6d0de",
    dockButton: "#363b45",
    dockButtonHover: "#454d5c",
    dockBorder: "#717d91",
    inverseFocus: "#a7c9ff",
    shadow: "#172032",
  },
  neutral: {
    background: "#111214",
    stage: "#1a1b1e",
    panel: "#222327",
    border: "#3a3b40",
    text: "#ececee",
    muted: "#a9abb2",
    accent: "#8ab4ff",
    focus: "#ffd479",
    hover: "#2c2e34",
    field: "#191b20",
    controlBorder: "#6d7480",
    selection: "#8ab4ff",
    selectionText: "#111214",
    dock: "#282b32",
    dockText: "#f5f7fb",
    dockMuted: "#c6d0de",
    dockButton: "#363b45",
    dockButtonHover: "#454d5c",
    dockBorder: "#717d91",
    inverseFocus: "#a7c9ff",
    shadow: "#172032",
  },
  gentleman: {
    background: "#1a1218",
    stage: "#20161e",
    panel: "#241822",
    border: "#342230",
    text: "#f6eff3",
    muted: "#a78e9b",
    accent: "#f095c8",
    focus: "#e0c27a",
    hover: "#342430",
    field: "#1d141b",
    controlBorder: "#806475",
    selection: "#f095c8",
    selectionText: "#1a1218",
    dock: "#282b32",
    dockText: "#f5f7fb",
    dockMuted: "#c6d0de",
    dockButton: "#363b45",
    dockButtonHover: "#454d5c",
    dockBorder: "#717d91",
    inverseFocus: "#a7c9ff",
    shadow: "#172032",
  },
});
const deviceScheme = window.matchMedia("(prefers-color-scheme: dark)");
let themeMode = "system",
  lastHostPalette = null;
function colorLuminance(hex) {
  const channels = hex
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function colorContrast(a, b) {
  const x = colorLuminance(a),
    y = colorLuminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function validateThemePalette(input) {
  try {
    if (!input || typeof input !== "object" || Array.isArray(input))
      return null;
    const names = Reflect.ownKeys(input);
    if (
      names.length !== themeFields.length ||
      names.some((name) => !themeFields.includes(name))
    )
      return null;
    const palette = {};
    for (const key of themeFields) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if (
        !descriptor ||
        !Object.hasOwn(descriptor, "value") ||
        typeof descriptor.value !== "string" ||
        !/^#[0-9a-fA-F]{6}$/.test(descriptor.value)
      )
        return null;
      palette[key] = descriptor.value;
    }
    if (colorLuminance(palette.dock) > 0.12) return null;
    for (const [fg, bg] of [
      ["text", "stage"],
      ["muted", "stage"],
      ["text", "panel"],
      ["muted", "panel"],
      ["muted", "background"],
      ["muted", "field"],
      ["text", "hover"],
      ["dockText", "dock"],
      ["dockMuted", "dock"],
      ["dockText", "dockButton"],
      ["dockText", "dockButtonHover"],
      ["selectionText", "selection"],
    ])
      if (colorContrast(palette[fg], palette[bg]) < 4.5) return null;
    return Object.freeze(palette);
  } catch {
    return null;
  }
}
function paintTheme(palette, name) {
  for (const key of themeFields)
    document.documentElement.style.setProperty(
      "--ui-" + key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()),
      palette[key],
    );
  document.documentElement.style.colorScheme =
    colorLuminance(palette.stage) < 0.18 ? "dark" : "light";
  document.documentElement.dataset.theme = name;
}
function updateThemeMode(mode) {
  if (
    !["system", "light", "neutral", "gentleman", "host"].includes(mode) ||
    (mode === "host" && !lastHostPalette)
  )
    return false;
  themeMode = mode;
  byId("theme").value = mode;
  const palette =
    mode === "host"
      ? lastHostPalette
      : themePalettes[
          mode === "system"
            ? deviceScheme.matches
              ? "neutral"
              : "light"
            : mode
        ];
  paintTheme(palette, mode);
  byId("themeStatus").textContent =
    mode === "host"
      ? "Paleta completa del adaptador local."
      : "No conectado al tema de Shell · " +
        (mode === "system" ? "Sistema del dispositivo." : "Selección local.");
  return true;
}
function applyHostTheme(input) {
  const palette = validateThemePalette(input);
  if (!palette) return false;
  lastHostPalette = palette;
  byId("hostThemeOption").disabled = false;
  if (themeMode === "system" || themeMode === "host") updateThemeMode("host");
  else
    byId("themeStatus").textContent =
      "No conectado al tema de Shell · paleta del contrato propuesto disponible; se conserva tu selección local.";
  return true;
}

byId("theme").onchange = (e) => updateThemeMode(e.target.value);
deviceScheme.addEventListener("change", () => {
  if (themeMode === "system") updateThemeMode("system");
});
updateThemeMode("system");
