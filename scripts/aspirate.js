// aspirate.js
(function renderAspirate(containerId = "aspirateContainer") {
  const container = document.getElementById(containerId);
  container.innerHTML = `
    <h2>Aspirate Smear Counter</h2>
    <div style="display:flex; gap:12px; align-items:flex-start;">
      <div style="flex:1;">
        <div class="keypad" id="aspirateKeypad"></div>
        <div class="remap" id="aspirateRemap"></div>
      </div>
      <div style="width:360px;">
        <div id="aspirateNews" class="news-scroll" style="display:none"></div>
      </div>
    </div>
    <div id="aspirateUnassignedWarning" style="color: red; font-weight: bold; margin-top: 6px;"></div>
    <div class="counter-display" id="aspirateDisplay"></div>
    <div><strong>Total:</strong> <span id="aspirateTotal">0 / 500</span></div>
    <div><strong>M:E Ratio:</strong> <span id="aspirateRatio">–</span></div>
    <button onclick="aspirateUndoAll()">Undo All</button>
    <textarea id="aspirateLog"></textarea>
    <div id="aspirateChartContainer" class="pb-bar-chart">
      <div id="aspirateChart"></div>
    </div>
    <div id="aspirateFlags" class="flags-panel" style="display:none"></div>
  `;

  const beep = new Audio("media/100.wav");
  const chime = new Audio("media/complete.wav");
  const clickSound = new Audio("media/click.wav");
  clickSound.volume = 0.75;

  const cellTypes = [
    "Blasts",
    "NRBCs",
    "Eos",
    "Basos",
    "Lymphs",
    "Monos",
    "Neuts",
    "Metas",
    "Myelo",
    "Plasma",
    "Atypical",
    "Other",
    "Promyelo",
  ];
  let keyBindings = [0, 1, 2, 3, 6, 4, 5, 7, 8, 9];
  const cellCounts = {};
  let totalCount = 0;
  let history = [];
  const MAX_COUNT = 500;

  let lastBeepedHundred = 0;

  cellTypes.forEach((type) => (cellCounts[type] = 0));

  const keypad = document.getElementById("aspirateKeypad");
  const counterDisplay = document.getElementById("aspirateDisplay");
  const totalDisplay = document.getElementById("aspirateTotal");
  const ratioDisplay = document.getElementById("aspirateRatio");
  const log = document.getElementById("aspirateLog");
  const remapArea = document.getElementById("aspirateRemap");
  const warning = document.getElementById("aspirateUnassignedWarning");

  function loadState() {
    const saved = localStorage.getItem("aspirateState");
    if (!saved) return;

    try {
      const state = JSON.parse(saved);

      // Keep only keyBindings
      if (state.keyBindings) keyBindings = state.keyBindings;

      // Reset everything else
      cellTypes.forEach((type) => (cellCounts[type] = 0));
      totalCount = 0;
      history = [];
    } catch (e) {
      console.error("Failed to load Aspirate state:", e);
    }
  }

  function saveState() {
    const state = { cellCounts, totalCount, history, keyBindings };
    localStorage.setItem("aspirateState", JSON.stringify(state));
  }

  function playSound(sound) {
    try {
      sound.pause();
      sound.currentTime = 0;
      sound.play();
    } catch (e) {
      console.warn("Audio playback failed:", e);
    }
  }

  function handleInput(index) {
    const type = cellTypes[index];
    cellCounts[type]++;
    totalCount++;
    history.push(type);

    if (totalCount % 50 === 0) {
      updateMilestoneRules(totalCount);
      // snapshotCounts(totalCount);
    }

    updateDisplay();
    saveState();

    const aspirateApp = document.getElementById("aspirateApp");
    if (
      totalCount === MAX_COUNT &&
      aspirateApp &&
      aspirateApp.classList.contains("active")
    ) {
      playSound(chime);
      // Export/download integration is intentionally disabled.
      try {
        const overrideEl = document.getElementById("aspirateOverrideContainer");
        if (overrideEl) overrideEl.style.display = "block";
      } catch (e) {
        // ignore if element not present
      }
    } else if (totalCount > MAX_COUNT && !allowOverLimit) {
      return; // prevent over-limit count
    }
  }

  function updateMilestoneRules(count) {
    try {
      const meNumerator =
        cellCounts["Eos"] +
        cellCounts["Basos"] +
        cellCounts["Neuts"] +
        cellCounts["Metas"] +
        cellCounts["Myelo"];
      const meRatio =
        cellCounts["NRBCs"] > 0
          ? (meNumerator / cellCounts["NRBCs"]).toFixed(2)
          : "–";
      const snapshotObj = {
        cellCounts: Object.assign({}, cellCounts),
        total: count,
        meRatio,
        context: "aspirate",
      };
      if (window.ruleEngine && typeof window.ruleEngine.evaluate === 'function') {
        const flags = window.ruleEngine.evaluate(snapshotObj);
        if (typeof window.ruleEngine.updateFlags === 'function') {
          window.ruleEngine.updateFlags('aspirateFlags', snapshotObj);
        }
        if (flags && flags.length && typeof window.ruleEngine.appendNews === 'function') {
          window.ruleEngine.appendNews('aspirateNews', `Aspirate Count ${count}`, flags);
        }
      }
    } catch (e) {
      console.warn('Rule engine snapshot append failed (aspirate)', e);
    }
  }

  /*
  const snapshots = {};
  function snapshotCounts(count) {
    const displayOrder = [
      "Blasts",
      "Neuts and Precursors",
      "Eos",
      "Basos",
      "Monos",
      "Lymphs",
      "Plasma",
      "NRBCs",
      "Atypical",
      "Other",
    ];
    const neutsPrecursors =
      cellCounts["Neuts"] + cellCounts["Metas"] + cellCounts["Myelo"];
    const snap = displayOrder.map((type) => {
      const countVal =
        type === "Neuts and Precursors"
          ? neutsPrecursors
          : cellCounts[type] || 0;
      const percentVal =
        count > 0 ? ((countVal / count) * 100).toFixed(1) + "%" : "0.0%";
      return { CellType: type, Count: countVal, Percent: percentVal };
    });
    const meNumerator =
      cellCounts["Eos"] +
      cellCounts["Basos"] +
      cellCounts["Neuts"] +
      cellCounts["Metas"] +
      cellCounts["Myelo"];
    const meRatio =
      cellCounts["NRBCs"] > 0
        ? (meNumerator / cellCounts["NRBCs"]).toFixed(2)
        : "–";
    snap.push({ CellType: "M:E Ratio", Count: meRatio, Percent: "" });
    snapshots[`Count_${count}`] = snap;
  }
  */

  function createKeypad() {
    keypad.innerHTML = "";
    const layout = [
      [7, 8, 9],
      [4, 5, 6],
      [1, 2, 3],
      [null, 0, null],
    ];

    layout.forEach((row) => {
      row.forEach((i) => {
        const key = document.createElement("div");
        if (i === null) {
          key.style.visibility = "hidden";
        } else {
          const cellIndex = keyBindings[i];
          key.className = "key";
          key.textContent = `${i}: ${cellTypes[cellIndex]}`;
          key.onclick = () => handleInput(cellIndex);
        }
        keypad.appendChild(key);
      });
    });
  }

  function updateDisplay() {
    const counterDisplay = document.getElementById("aspirateDisplay");
    counterDisplay.innerHTML = "";

    // Build the table
    const table = document.createElement("table");
    table.style.borderCollapse = "collapse";
    table.style.width = "100%";
    table.style.marginTop = "10px";

    // Header row
    table.innerHTML = `
    <tr>
      <th style="border:1px solid #ccc; padding:6px;">Aspirate Smear (${totalCount} cells)</th>
      <th style="border:1px solid #ccc; padding:6px;">Result</th>
      <th style="border:1px solid #ccc; padding:6px;">Reference Range</th>
    </tr>
  `;

    // Helper to add a normal row
    function addRow(label, percent, range) {
      const row = document.createElement("tr");
      row.innerHTML = `
      <td style="border:1px solid #ccc; padding:6px;">${label}</td>
      <td style="border:1px solid #ccc; padding:6px;">${percent}%</td>
      <td style="border:1px solid #ccc; padding:6px;">${range}</td>
    `;
      table.appendChild(row);
    }

    // Helper for expandable neutrophil row
    function addExpandableNeutRow(totalPercent) {
      const neutRow = document.createElement("tr");
      neutRow.innerHTML = `
      <td style="border:1px solid #ccc; padding:6px;">
        <details>
          <summary>Neutrophils & Precursors</summary>
          <div style="font-size:0.9em; margin-top:4px; margin-left:12px;">
            <div style="color:#4363d8;">Neuts: ${cellCounts["Neuts"]}</div>
            <div style="color:#911eb4;">Promyelo: ${cellCounts["Promyelo"]}</div>
            <div style="color:#f58231;">Metas: ${cellCounts["Metas"]}</div>
            <div style="color:#46f0f0;">Myelo: ${cellCounts["Myelo"]}</div>
          </div>
        </details>
      </td>
      <td style="border:1px solid #ccc; padding:6px;">${totalPercent}%</td>
      <td style="border:1px solid #ccc; padding:6px;">33 – 63%</td>
    `;
      table.appendChild(neutRow);
    }

    // Calculate values
    const blasts = ((cellCounts["Blasts"] / totalCount) * 100 || 0).toFixed(1);
    const neutsPrecursorsCount =
      cellCounts["Neuts"] +
      cellCounts["Promyelo"] +
      cellCounts["Myelo"] +
      cellCounts["Metas"];
    const neutsPrecursors = (
      (neutsPrecursorsCount / totalCount) * 100 || 0
    ).toFixed(1);
    const eos = ((cellCounts["Eos"] / totalCount) * 100 || 0).toFixed(1);
    const basos = ((cellCounts["Basos"] / totalCount) * 100 || 0).toFixed(1);
    const monos = ((cellCounts["Monos"] / totalCount) * 100 || 0).toFixed(1);
    const lymphs = ((cellCounts["Lymphs"] / totalCount) * 100 || 0).toFixed(1);
    const plasma = ((cellCounts["Plasma"] / totalCount) * 100 || 0).toFixed(1);
    const others = ((cellCounts["Other"] / totalCount) * 100 || 0).toFixed(1);
    const atyp = ((cellCounts["Atypical"] / totalCount) * 100 || 0).toFixed(1);
    const nrbcs = ((cellCounts["NRBCs"] / totalCount) * 100 || 0).toFixed(1);

    // M:E ratio
    const meNumerator =
      cellCounts["Eos"] +
      cellCounts["Basos"] +
      cellCounts["Neuts"] +
      cellCounts["Promyelo"] +
      cellCounts["Metas"] +
      cellCounts["Myelo"];
    const meRatio =
      cellCounts["NRBCs"] > 0
        ? (meNumerator / cellCounts["NRBCs"]).toFixed(2)
        : "–";

    // Add rows
    addRow("Blasts", blasts, "0 – 3%");
    addExpandableNeutRow(neutsPrecursors);
    addRow("Eosinophils & Precursors", eos, "1 – 5%");
    addRow("Basophils & Precursors", basos, "0 – 1%");
    addRow("Monocytes", monos, "0 – 2%");
    addRow("Lymphocytes", lymphs, "10 – 15%");
    addRow("Plasma Cells", plasma, "0 – 1%");
    addRow("Other", others, "0%");
    addRow("Atypical", atyp, "0%");
    addRow("Erythroid Precursors", nrbcs, "15 – 27%");
    addRow("M:E Ratio", meRatio, "1.5 – 3.3");

    counterDisplay.appendChild(table);

    // Update total and ratio at the top
    document.getElementById(
      "aspirateTotal"
    ).textContent = `${totalCount} / ${MAX_COUNT}`;
    document.getElementById("aspirateRatio").textContent = meRatio;

    updateChart();

    // Evaluate rules and update flags panel (if rule engine loaded)
    try {
      const snapshot = { cellCounts: Object.assign({}, cellCounts), total: totalCount, meRatio: meRatio, context: 'aspirate' };
      if (window.ruleEngine && typeof window.ruleEngine.updateFlags === 'function') {
        window.ruleEngine.updateFlags('aspirateFlags', snapshot);
      }
    } catch (e) {
      console.warn('ruleEngine update failed', e);
    }
  }

  function createRemapArea() {
    // Add new types if not present
    ["Atypical", "Other"].forEach((type) => {
      if (!cellTypes.includes(type)) cellTypes.push(type);
    });

    remapArea.innerHTML = `
        <details>
        <summary><strong>Customize Key Mappings</strong></summary>
        <div style="margin-top: 10px;">
            <h4>Assign cell types to number keys:</h4>
            <table style="margin-bottom:10px;">
            <tr><th>Key</th><th>Cell Type</th></tr>
            ${Array.from(
              { length: 10 },
              (_, i) => `
                <tr>
                <td style="text-align:center;">${i}</td>
                <td>
                    <select id="remap-select-${i}" style="width:120px;"></select>
                </td>
                </tr>
            `
            ).join("")}
            </table>
            <div id="unassignedHighlight" style="margin-top:10px;"></div>
        </div>
        </details>
    `;

    // Fill each select with cell types
    for (let i = 0; i <= 9; i++) {
      const select = document.getElementById(`remap-select-${i}`);
      cellTypes.forEach((type, idx) => {
        const option = document.createElement("option");
        option.value = idx;
        option.textContent = type;
        if (keyBindings[i] === idx) option.selected = true;
        select.appendChild(option);
      });
      select.onchange = function () {
        keyBindings[i] = parseInt(this.value);
        saveState();
        createRemapArea();
        createKeypad();
      };
    }
    // Highlight unassigned cell types
    const assignedIndexes = new Set(keyBindings);
    const unassigned = cellTypes.filter((_, idx) => !assignedIndexes.has(idx));
    const highlightDiv = document.getElementById("unassignedHighlight");
    if (unassigned.length > 0) {
      highlightDiv.innerHTML =
        `<strong style="color:red;">Unassigned cell types:</strong> ` +
        unassigned
          .map(
            (type) =>
              `<span style="background: #ffe0e0; color: #b30000; padding: 2px 8px; border-radius: 4px; margin-right: 4px;">${type}</span>`
          )
          .join("");
    } else {
      highlightDiv.innerHTML = `<span style="color:green;">All cell types assigned.</span>`;
    }
  }

  window.aspirateUndoAll = function () {
    cellTypes.forEach((type) => (cellCounts[type] = 0));
    totalCount = 0;
    history = [];
    log.value = "";
    updateDisplay();
    saveState();
  };

  /*
  Export/download integration was disabled. Restore an exporter implementation
  and its button/call sites here if downloads are needed again.
  */

  log.addEventListener("input", () => {
    // Reset counts and history
    cellTypes.forEach((type) => (cellCounts[type] = 0));
    totalCount = 0;
    history = [];

    for (let char of log.value) {
      const keyNum = parseInt(char);
      if (!isNaN(keyNum) && keyNum >= 0 && keyNum <= 9) {
        const idx = keyBindings[keyNum];
        const type = cellTypes[idx];
        cellCounts[type]++;
        history.push(type);
        totalCount++;

        if (totalCount % 50 === 0) {
          updateMilestoneRules(totalCount);
          // snapshotCounts(totalCount);
        }

        if (
          Math.floor(totalCount / 100) > lastBeepedHundred &&
          totalCount !== 0
        ) {
          playSound(beep);
          lastBeepedHundred = Math.floor(totalCount / 100);
        } else {
          playSound(clickSound);
        }
      }
    }

    updateDisplay();
    saveState();

    if (totalCount === MAX_COUNT) {
      const aspirateApp = document.getElementById("aspirateApp");
      if (aspirateApp && aspirateApp.classList.contains("active")) {
        playSound(chime);
        // Export/download integration is intentionally disabled.
      }
    }
  });

  const chart = echarts.init(document.getElementById("aspirateChart"));

  function aspirateChartRows() {
    const percent = (count) =>
      Number((((count / totalCount) * 100) || 0).toFixed(1));
    const granulocytes =
      cellCounts["Neuts"] +
      cellCounts["Promyelo"] +
      cellCounts["Myelo"] +
      cellCounts["Metas"];

    return [
      {
        name: "Blasts",
        value: percent(cellCounts["Blasts"]),
        min: 0,
        max: 3,
      },
      {
        name: "Neutrophils & Precursors",
        value: percent(granulocytes),
        min: 33,
        max: 63,
      },
      {
        name: "Eosinophils & Precursors",
        value: percent(cellCounts["Eos"]),
        min: 1,
        max: 5,
      },
      {
        name: "Basophils & Precursors",
        value: percent(cellCounts["Basos"]),
        min: 0,
        max: 1,
      },
      {
        name: "Monocytes",
        value: percent(cellCounts["Monos"]),
        min: 0,
        max: 2,
      },
      {
        name: "Lymphocytes",
        value: percent(cellCounts["Lymphs"]),
        min: 10,
        max: 15,
      },
      {
        name: "Plasma Cells",
        value: percent(cellCounts["Plasma"]),
        min: 0,
        max: 1,
      },
      {
        name: "Other",
        value: percent(cellCounts["Other"]),
        min: 0,
        max: 0,
      },
      {
        name: "Atypical",
        value: percent(cellCounts["Atypical"]),
        min: 0,
        max: 0,
      },
      {
        name: "Erythroid Precursors",
        value: percent(cellCounts["NRBCs"]),
        min: 15,
        max: 27,
      },
    ];
  }

  function renderReferenceRange(params, api) {
    const min = api.value(0);
    const max = api.value(1);
    if (min === max) return null;

    const start = api.coord([min, api.value(2)]);
    const end = api.coord([max, api.value(2)]);
    const height = api.size([0, 1])[1] * 0.65;

    return {
      type: "rect",
      shape: {
        x: start[0],
        y: start[1] - height / 2,
        width: end[0] - start[0],
        height,
      },
      style: {
        fill: "rgba(84, 170, 100, 0.25)",
        stroke: "rgba(55, 130, 70, 0.65)",
      },
    };
  }

  chart.setOption({
    textStyle: { fontFamily: "Arial", fontSize: 10 },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (items) => {
        const item = items.find((entry) => entry.seriesName === "Result");
        if (!item) return "";
        const row = aspirateChartRows()[item.dataIndex];
        return `${row.name}: ${Number(item.value).toFixed(1)}%<br/>Reference range: ${row.min} – ${row.max}%`;
      },
    },
    legend: {
      data: ["Result", "Reference range"],
      top: 0,
    },
    grid: { top: 40, right: 24, bottom: 40, left: 165 },
    xAxis: {
      type: "value",
      min: 0,
      max: 100,
      name: "Value",
      nameLocation: "middle",
      nameGap: 28,
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: aspirateChartRows().map((row) => row.name),
    },
    series: [
      {
        name: "Reference range",
        type: "custom",
        coordinateSystem: "cartesian2d",
        renderItem: renderReferenceRange,
        encode: { x: [0, 1], y: 2 },
        data: aspirateChartRows().map((row, index) => [
          row.min,
          row.max,
          index,
        ]),
        silent: true,
        z: 1,
      },
      {
        name: "Result",
        type: "bar",
        data: aspirateChartRows().map((row) => row.value),
        barMaxWidth: 16,
        itemStyle: { color: "#5470c6" },
        z: 2,
      },
    ],
  });
  window.addEventListener("resize", () => chart.resize());
  document.addEventListener("counterChanged", () => chart.resize());

  function updateChart() {
    const rows = aspirateChartRows();
    chart.setOption({
      yAxis: { data: rows.map((row) => row.name) },
      series: [
        {
          data: rows.map((row, index) => [row.min, row.max, index]),
        },
        {
          data: rows.map((row) => row.value),
        },
      ],
    });
  }

  // Init
  loadState();
  updateDisplay();
  createKeypad();
  createRemapArea();

  document.addEventListener("keydown", (e) => {
    if (document.activeElement === log) return;

    const aspirateApp = document.getElementById("aspirateApp");
    if (!aspirateApp || !aspirateApp.classList.contains("active")) return;

    if (e.key >= "0" && e.key <= "9") {
      const keyNum = parseInt(e.key);
      const idx = keyBindings[keyNum];
      if (typeof idx === "number") handleInput(idx);
    } else if (e.key === "Escape") {
      e.preventDefault();
      aspirateUndoAll();
    }
  });
})();
