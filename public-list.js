const STATUS_LABELS = {
  needed: "Needed",
  watching: "Watching",
  "offer-sent": "Offer Sent",
  bought: "Bought",
  own: "Own"
};

const EXCLUDED_FROM_NEEDED = new Set(["own", "bought", "offer-sent"]);

async function loadJson(path, fallback) {
  try {
    const response = await fetch(path);
    if (!response.ok) return fallback;
    return await response.json();
  } catch {
    return fallback;
  }
}

function getCardStatus(card, statuses) {
  return statuses.cards?.[card.id] || card.status || "needed";
}

function getSerialStatus(card, serial, statuses) {
  return statuses.serials?.[card.id]?.[serial] || card.serials?.[serial] || "needed";
}

function groupBy(items, keyFn) {
  const map = new Map();

  for (const item of items) {
    const key = keyFn(item) || "Unknown";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }

  return [...map.entries()].sort(([a], [b]) =>
    String(a).localeCompare(String(b), undefined, { numeric: true })
  );
}

function cardLine(card, extra = "") {
  const flags = [
    card.printRun ? "SN" + card.printRun : "",
    card.productionRun ? "PR" + card.productionRun : "",
    ...(card.tags || [])
  ].filter(Boolean);

  return card.title + (extra ? " — " + extra : "") + (flags.length ? " (" + flags.join(", ") + ")" : "");
}

function buildList(cards, statuses, mode) {
  const rows = [];

  for (const card of cards) {
    const serials = Object.keys(card.serials || {});

    if (serials.length) {
      if (mode === "need") {
        const needed = serials.filter(serial => !EXCLUDED_FROM_NEEDED.has(getSerialStatus(card, serial, statuses)));
        if (needed.length) rows.push({ ...card, publicLine: cardLine(card, "need " + needed.map(s => s + "/" + card.printRun).join(", ")) });
      } else {
        const owned = serials.filter(serial => getSerialStatus(card, serial, statuses) === "own");
        if (owned.length) rows.push({ ...card, publicLine: cardLine(card, "own " + owned.map(s => s + "/" + card.printRun).join(", ")) });
      }
    } else {
      const status = getCardStatus(card, statuses);

      if (mode === "need" && !EXCLUDED_FROM_NEEDED.has(status)) {
        rows.push({ ...card, publicLine: cardLine(card) });
      }

      if (mode === "have" && status === "own") {
        rows.push({ ...card, publicLine: cardLine(card) });
      }
    }
  }

  return rows;
}

function renderAccordion(cards) {
  const root = document.getElementById("list");
  root.innerHTML = "";

  for (const [year, yearCards] of groupBy(cards, card => card.year)) {
    const yearEl = document.createElement("details");
    yearEl.open = true;

    const yearSummary = document.createElement("summary");
    yearSummary.textContent = year + " (" + yearCards.length + ")";
    yearEl.appendChild(yearSummary);

    for (const [setName, setCards] of groupBy(yearCards, card => card.setName)) {
      const setEl = document.createElement("details");

      const setSummary = document.createElement("summary");
      setSummary.textContent = setName + " (" + setCards.length + ")";
      setEl.appendChild(setSummary);

      const ul = document.createElement("ul");

      for (const card of setCards) {
        const li = document.createElement("li");
        li.textContent = card.publicLine;
        ul.appendChild(li);
      }

      setEl.appendChild(ul);
      yearEl.appendChild(setEl);
    }

    root.appendChild(yearEl);
  }
}

async function init() {
  const mode = document.body.dataset.mode;
  const cardsData = await loadJson("data/cards.json", { player: "Player", cards: [] });
  const statuses = await loadJson("data/statuses.json", { cards: {}, serials: {} });

  document.getElementById("player").textContent = cardsData.player;
  document.getElementById("updated").textContent = statuses.updated ? "Updated " + statuses.updated : "";

  const list = buildList(cardsData.cards || [], statuses, mode);
  document.getElementById("count").textContent = list.length + " items";
  renderAccordion(list);
}

init();