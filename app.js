const STATUS_LABELS = {
  needed: "Needed",
  watching: "Watching",
  "offer-sent": "Offer Sent",
  bought: "Bought",
  own: "Own",
};

const EXCLUDED_FROM_NEEDED = new Set(["own", "bought", "offer-sent"]);
const statusClass = (s) => `status-${s || "needed"}`;

let state = { player: "", cards: [], statuses: Object.keys(STATUS_LABELS) };
let savedStatuses = { cards: {}, serials: {} };
let expandedKeys = new Set();

const storageKey = (id) => `card-tracker-status:${state.player}:${id}`;
const serialKey = (id, n) => `card-tracker-serial:${state.player}:${id}:${n}`;

const PARALLEL_TERMS = [
  "Black",
  "Blue",
  "Gold",
  "Green",
  "Orange",
  "Purple",
  "Red",
  "Pink",
  "Silver",
  "Yellow",
  "Aqua",
  "Atomic",
  "Canary",
  "Camo",
  "Clear",
  "Foilboard",
  "FoilFractor",
  "Framed",
  "Holo",
  "Independence Day",
  "Metallic",
  "Mojo",
  "Pandora",
  "Platinum",
  "Press Proof",
  "Printing Plate",
  "Printing Plates",
  "Rainbow",
  "Refractor",
  "Shimmer",
  "Sky Blue",
  "Sparkles",
  "SuperFractor",
  "Velocity",
  "Wave",
  "White",
  "Zebra",
  "Finite",
  "Hyper",
  "Kaleido",
  "Donut",
  "Prizms",
  "Prizm",
  "Sepia",
  "Artist Proof",
  "Stat Line",
  "Anniversary",
  "Tribute",
  "Ribbon",
  "Vintage Stock",
  "Advanced Stat",
  "Father's Day",
  "Mother's Day",
  "Memorial Day",
  "All-Star Game",
];

async function loadData() {
  const response = await fetch("data/cards.json");
  state = await response.json();
  state.statuses = state.statuses || Object.keys(STATUS_LABELS);

  try {
    const statusesResponse = await fetch("data/statuses.json");
    if (statusesResponse.ok) savedStatuses = await statusesResponse.json();
  } catch {
    savedStatuses = { cards: {}, serials: {} };
  }

  document.title = `${state.player} Card Tracker`;
  addExtraExportButtons();
  render();
}

function getCardStatus(card) {
  return (
    localStorage.getItem(storageKey(card.id)) ||
    savedStatuses.cards?.[card.id] ||
    card.status ||
    "needed"
  );
}

function setCardStatus(card, status) {
  localStorage.setItem(storageKey(card.id), status);
  savedStatuses.cards[card.id] = status;
  card.status = status;
}

function getSerialStatus(card, serial) {
  return (
    localStorage.getItem(serialKey(card.id, serial)) ||
    savedStatuses.serials?.[card.id]?.[serial] ||
    card.serials?.[serial] ||
    "needed"
  );
}

function setSerialStatus(card, serial, status) {
  localStorage.setItem(serialKey(card.id, serial), status);
  savedStatuses.serials[card.id] = savedStatuses.serials[card.id] || {};
  savedStatuses.serials[card.id][serial] = status;
  card.serials[serial] = status;
}

function aggregateStatus(cards) {
  const statuses = cards.map((card) => {
    const serialKeys = Object.keys(card.serials || {});
    if (serialKeys.length) {
      const serialStatuses = serialKeys.map((s) => getSerialStatus(card, s));
      if (serialStatuses.every((s) => s === "own")) return "own";
      if (serialStatuses.some((s) => s === "bought")) return "bought";
      if (serialStatuses.some((s) => s === "offer-sent")) return "offer-sent";
      if (serialStatuses.some((s) => s === "watching")) return "watching";
      return "needed";
    }
    return getCardStatus(card);
  });

  if (statuses.every((s) => s === "own")) return "own";
  if (statuses.some((s) => s === "bought")) return "bought";
  if (statuses.some((s) => s === "offer-sent")) return "offer-sent";
  if (statuses.some((s) => s === "watching")) return "watching";
  return "needed";
}

function groupBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item) || "Unknown";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return [...map.entries()].sort(([a], [b]) =>
    String(a).localeCompare(String(b), undefined, { numeric: true }),
  );
}

function baseSetName(card) {
  const name = card.setName || "Unknown";
  const words = name.split(" ");
  let best = name;

  for (let cut = 1; cut < words.length; cut++) {
    const suffix = words.slice(cut).join(" ");
    if (
      PARALLEL_TERMS.some((term) =>
        suffix.toLowerCase().includes(term.toLowerCase()),
      )
    ) {
      best = words.slice(0, cut).join(" ");
      break;
    }
  }

  if (best.length < 4) return name;
  return best;
}

function variantName(card) {
  const base = baseSetName(card);
  if (card.setName && card.setName !== base && card.setName.startsWith(base)) {
    return card.setName.slice(base.length).trim() || "Base";
  }
  return "Base";
}

function matchesFilters(card) {
  const q = document.getElementById("search").value.trim().toLowerCase();
  const statusFilter = document.getElementById("statusFilter").value;

  const haystack = [
    card.year,
    card.setName,
    baseSetName(card),
    variantName(card),
    card.cardNumber,
    card.title,
    ...(card.tags || []),
  ]
    .join(" ")
    .toLowerCase();

  const status = getCardStatus(card);
  const serialStatuses = Object.keys(card.serials || {}).map((s) =>
    getSerialStatus(card, s),
  );
  const hasStatus =
    !statusFilter ||
    status === statusFilter ||
    serialStatuses.includes(statusFilter);

  return (!q || haystack.includes(q)) && hasStatus;
}

function render() {
  const openNodes = [...document.querySelectorAll(".node.open")].map(
    (node) => node.dataset.key,
  );
  openNodes.forEach((key) => expandedKeys.add(key));

  const cards = state.cards.filter(matchesFilters);

  document.getElementById("appTitle").textContent =
    `${state.player} Card Tracker`;
  document.getElementById("summary").textContent =
    `${cards.length.toLocaleString()} visible / ${state.cards.length.toLocaleString()} total cards`;

  renderLegend();

  const tree = document.getElementById("tree");
  tree.innerHTML = "";

  for (const [year, yearCards] of groupBy(cards, (c) => c.year)) {
    const yearKey = `year:${year}`;

    tree.appendChild(
      makeNode(yearKey, year, `${yearCards.length} cards`, yearCards, () => {
        const frag = document.createDocumentFragment();

        for (const [setName, setCards] of groupBy(yearCards, (c) =>
          baseSetName(c),
        )) {
          const setKey = `${yearKey}|set:${setName}`;

          frag.appendChild(
            makeNode(
              setKey,
              setName,
              `${setCards.length} cards`,
              setCards,
              () => {
                const setFrag = document.createDocumentFragment();

                for (const [cardNumber, numCards] of groupBy(
                  setCards,
                  (c) => c.cardNumber,
                )) {
                  if (numCards.length === 1) {
                    setFrag.appendChild(
                      makeCardRow(numCards[0], `#${cardNumber}`),
                    );
                  } else {
                    const cardKey = `${setKey}|card:${cardNumber}`;
                    setFrag.appendChild(
                      makeNode(
                        cardKey,
                        `#${cardNumber}`,
                        `${numCards.length} variants`,
                        numCards,
                        () => {
                          const numFrag = document.createDocumentFragment();
                          for (const card of numCards)
                            numFrag.appendChild(
                              makeCardRow(card, variantName(card)),
                            );
                          return numFrag;
                        },
                      ),
                    );
                  }
                }

                return setFrag;
              },
            ),
          );
        }

        return frag;
      }),
    );
  }
}

function makeNode(key, title, meta, cards, childFactory) {
  const node = document.createElement("section");
  node.dataset.key = key;
  node.className = `node ${statusClass(aggregateStatus(cards))}`;

  const header = document.createElement("button");
  header.className = "nodeHeader";
  header.type = "button";
  header.innerHTML = `
    <span class="twisty">▶</span>
    <span>
      <span class="nodeTitle"></span><br>
      <span class="nodeMeta"></span>
    </span>
    <span class="badge">${STATUS_LABELS[aggregateStatus(cards)]}</span>
  `;

  header.querySelector(".nodeTitle").textContent = title;
  header.querySelector(".nodeMeta").textContent = meta;

  const children = document.createElement("div");
  children.className = "children";

  let built = false;

  function openNode() {
    if (!built) {
      children.appendChild(childFactory());
      built = true;
    }
    node.classList.add("open");
    header.querySelector(".twisty").textContent = "▼";
    expandedKeys.add(key);
  }

  function closeNode() {
    node.classList.remove("open");
    header.querySelector(".twisty").textContent = "▶";
    expandedKeys.delete(key);
  }

  header.addEventListener("click", () => {
    if (node.classList.contains("open")) closeNode();
    else openNode();
  });

  node.append(header, children);

  if (expandedKeys.has(key)) openNode();

  return node;
}

function makeStatusSelect(current, onChange) {
  const select = document.createElement("select");

  for (const status of state.statuses) {
    const option = document.createElement("option");
    option.value = status;
    option.textContent = STATUS_LABELS[status] || status;
    option.selected = status === current;
    select.appendChild(option);
  }

  select.addEventListener("click", (e) => e.stopPropagation());
  select.addEventListener("change", () => onChange(select.value));

  return select;
}

function makeCardRow(card, labelText = "") {
  const wrap = document.createElement("div");

  const row = document.createElement("div");
  row.className = `cardRow ${statusClass(getCardStatus(card))}`;

  const info = document.createElement("div");

  const details = [
    card.printRun ? `SN${card.printRun}` : "",
    card.productionRun ? `PR${card.productionRun}` : "",
    ...(card.tags || []).filter((t) => !/^SN|PR/.test(t)),
  ]
    .filter(Boolean)
    .join(", ");

  info.innerHTML = `<strong></strong><br><small></small>`;
  info.querySelector("strong").textContent = labelText
    ? `${labelText} — ${card.title}`
    : card.title;
  info.querySelector("small").textContent = details || "No flags";

  const select = makeStatusSelect(getCardStatus(card), (status) => {
    setCardStatus(card, status);
    render();
  });

  row.append(info, select);
  wrap.appendChild(row);

  const serials = Object.keys(card.serials || {});

  if (serials.length) {
    const serialWrap = document.createElement("div");
    serialWrap.className = "serials";

    for (const serial of serials) {
      const serialRow = document.createElement("div");
      serialRow.className = `serialRow ${statusClass(getSerialStatus(card, serial))}`;

      const label = document.createElement("span");
      label.textContent = `${serial}/${card.printRun}`;

      const serialSelect = makeStatusSelect(
        getSerialStatus(card, serial),
        (status) => {
          setSerialStatus(card, serial, status);
          render();
        },
      );

      serialRow.append(label, serialSelect);
      serialWrap.appendChild(serialRow);
    }

    wrap.appendChild(serialWrap);
  }

  return wrap;
}

function renderLegend() {
  const legend = document.getElementById("legend");
  legend.innerHTML = "";

  for (const status of state.statuses) {
    const el = document.createElement("span");
    el.className = `badge ${statusClass(status)}`;
    el.textContent = STATUS_LABELS[status] || status;
    legend.appendChild(el);
  }
}

function neededLines() {
  const lines = [];

  for (const card of state.cards) {
    const serials = Object.keys(card.serials || {});

    if (serials.length) {
      const missing = serials.filter(
        (s) => !EXCLUDED_FROM_NEEDED.has(getSerialStatus(card, s)),
      );

      if (missing.length) {
        lines.push(
          `${card.title} — need serials: ${missing.map((s) => `${s}/${card.printRun}`).join(", ")}`,
        );
      }
    } else if (!EXCLUDED_FROM_NEEDED.has(getCardStatus(card))) {
      lines.push(card.title);
    }
  }

  return lines;
}

function showNeededList() {
  document.getElementById("neededOutput").value = neededLines().join("\n");
  document.getElementById("neededDialog").showModal();
}

function normalizeCard(card, index = 0) {
  const copy = structuredClone(card);

  if (!copy.id) {
    copy.id = [
      copy.year || "unknown-year",
      copy.setName || "unknown-set",
      copy.cardNumber || "NNO",
      copy.title || index,
    ]
      .join("|")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  copy.status = copy.status || "needed";
  copy.tags = copy.tags || [];

  return copy;
}

function mergeCards(importedCards) {
  const existingIds = new Set(state.cards.map((card) => card.id));
  let added = 0;
  let skipped = 0;

  for (const [index, rawCard] of importedCards.entries()) {
    const card = normalizeCard(rawCard, index);

    if (existingIds.has(card.id)) {
      skipped++;
      continue;
    }

    state.cards.push(card);
    existingIds.add(card.id);
    added++;
  }

  state.cards.sort((a, b) =>
    [a.year, baseSetName(a), a.cardNumber, a.title]
      .join(" ")
      .localeCompare(
        [b.year, baseSetName(b), b.cardNumber, b.title].join(" "),
        undefined,
        { numeric: true },
      ),
  );

  return { added, skipped };
}

function exportChecklistJson() {
  const copy = structuredClone(state);

  for (const card of copy.cards) {
    delete card.status;

    for (const serial of Object.keys(card.serials || {})) {
      card.serials[serial] = "needed";
    }
  }

  copy.updated = new Date().toISOString().slice(0, 10);

  downloadJson(copy, "cards.json");
}

function exportStatusesJson() {
  const output = {
    player: state.player,
    updated: new Date().toISOString(),
    cards: {},
    serials: {},
  };

  for (const card of state.cards) {
    const status = getCardStatus(card);
    if (status !== "needed") output.cards[card.id] = status;

    for (const serial of Object.keys(card.serials || {})) {
      const serialStatus = getSerialStatus(card, serial);
      if (serialStatus !== "needed") {
        output.serials[card.id] = output.serials[card.id] || {};
        output.serials[card.id][serial] = serialStatus;
      }
    }
  }

  downloadJson(output, "statuses.json");
}

function exportJson() {
  exportChecklistJson();
}

function downloadJson(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });

  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();

  URL.revokeObjectURL(a.href);
}

async function importJson(file) {
  const text = await file.text();
  const imported = JSON.parse(text);

  state.player = imported.player || state.player;
  state.statuses =
    imported.statuses || state.statuses || Object.keys(STATUS_LABELS);

  const result = mergeCards(imported.cards || []);
  render();

  alert(
    `Import complete.\nAdded: ${result.added}\nSkipped duplicates: ${result.skipped}`,
  );
}

function addExtraExportButtons() {
  const existing = document.getElementById("exportJson");
  if (!existing || document.getElementById("exportChecklistJson")) return;

  existing.textContent = "Export Checklist JSON";

  const statusButton = document.createElement("button");
  statusButton.id = "exportStatusesJson";
  statusButton.type = "button";
  statusButton.textContent = "Export Statuses JSON";
  statusButton.addEventListener("click", exportStatusesJson);

  existing.insertAdjacentElement("afterend", statusButton);
}

document.getElementById("search").addEventListener("input", render);
document.getElementById("statusFilter").addEventListener("change", render);

document.getElementById("expandAll").addEventListener("click", () => {
  document.querySelectorAll(".nodeHeader").forEach((btn) => {
    const node = btn.closest(".node");
    if (!node.classList.contains("open")) btn.click();
  });
});

document.getElementById("collapseAll").addEventListener("click", () => {
  document
    .querySelectorAll(".node.open > .nodeHeader")
    .forEach((btn) => btn.click());
});

document.getElementById("neededList").addEventListener("click", showNeededList);

document.getElementById("copyNeeded").addEventListener("click", async () => {
  await navigator.clipboard.writeText(
    document.getElementById("neededOutput").value,
  );
});

document.getElementById("printNeeded").addEventListener("click", () => {
  const safeText = document.getElementById("neededOutput").value.replace(
    /[&<>]/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
      })[c],
  );

  const w = window.open("", "_blank");
  w.document.write(`<pre>${safeText}</pre>`);
  w.document.close();
});

document.getElementById("exportJson").addEventListener("click", exportJson);

document.getElementById("importFile").addEventListener("change", (e) => {
  if (e.target.files[0]) importJson(e.target.files[0]);
});

loadData();
