(function renderPB(containerId = "pbContainer") {
  const container_pb = document.getElementById(containerId);
  container_pb.innerHTML = `
    <h2>Peripheral Blood Smear Counter</h2>
    <div class="keypad" id="pbKeypad"></div>
    <div class="remap" id="pbRemap"></div>
    <div id="pbUnassignedWarning" style="color: red; font-weight: bold; margin-top: 6px;"></div>
    <div class="counter-display" id="pbDisplay"></div>
    <div><strong>Total (excluding NRBCs):</strong> <span id="pbTotal">0 / 200</span></div>
    <div><strong>NRBCs counted separately:</strong> <span id="pbNRBC">0</span></div>
    <button onclick="pbUndoAll_pb()">Undo All</button>
    <!-- Export/download button intentionally disabled. -->
    <textarea id="pbLog"></textarea>
    <div id="pbChartContainer" class="pb-bar-chart">
      <div id="pbChart"></div>
    </div>
  `;

  const beep_pb = new Audio("media/100.wav");
  const chime_pb = new Audio("media/complete.wav");
  const clickSound_pb = new Audio("media/click.wav");
  clickSound_pb.volume = 0.75;

  const cellTypes_pb = [
    "Blasts",
    "NRBCs",
    "Eos",
    "Basos",
    "Lymphs",
    "Monos",
    "Neuts",
    "Metas",
    "Myelo",
    "Promyelo",
  ];
  let keyBindings_pb = [0, 1, 2, 3, 6, 4, 5, 7, 8, 9];
  const cellCounts_pb = {};
  let totalCount_PB = 0;
  let nrbcCount_pb = 0;
  let history_pb = [];
  const MAX_COUNT_PB = 200;
  let lastBeepedHundred_pb = 0;

  cellTypes_pb.forEach((type) => (cellCounts_pb[type] = 0));

  const keypad_pb = document.getElementById("pbKeypad");
  const counterDisplay_pb = document.getElementById("pbDisplay");
  const totalDisplay_pb = document.getElementById("pbTotal");
  const nrbcDisplay_pb = document.getElementById("pbNRBC");
  const log_pb = document.getElementById("pbLog");
  const remapArea_pb = document.getElementById("pbRemap");
  const warning_pb = document.getElementById("pbUnassignedWarning");

  function loadState_pb() {
    const saved = localStorage.getItem("pbState");
    if (!saved) return;

    try {
      const state = JSON.parse(saved);

      // Keep only keyBindings
      if (state.keyBindings) keyBindings_pb = state.keyBindings;

      // Reset everything else
      cellTypes_pb.forEach((type) => (cellCounts_pb[type] = 0));
      totalCount_PB = 0;
      nrbcCount_pb = 0;
      history_pb = [];
    } catch (e) {
      console.error("Failed to load PB state:", e);
    }
  }

  function saveState_pb() {
    const state = {
      cellCounts: cellCounts_pb,
      totalCount_PB,
      history: history_pb,
      nrbcCount: nrbcCount_pb,
      keyBindings: keyBindings_pb,
    };
    localStorage.setItem("pbState", JSON.stringify(state));
  }

  /*
  const snapshots_pb = {};
  function snapshotCounts_pb(count) {
    const displayOrder = [
      "Blasts",
      "Promyelo",
      "Myelo",
      "Metas",
      "Neuts",
      "Lymphs",
      "Monos",
      "Eos",
      "Basos",
      "NRBCs",
    ];
    snapshots_pb[`Count_${count}`] = displayOrder.map((type) => {
      const countVal = type === "NRBCs"
        ? nrbcCount_pb
        : cellCounts_pb[type] || 0;
      const percentVal = type === "NRBCs"
        ? ""
        : count > 0
          ? ((countVal / count) * 100).toFixed(1) + "%"
          : "0.0%";
      return { CellType: type, Count: countVal, Percent: percentVal };
    });
  }
  */

  function playSound(sound) {
    try {
      sound.pause();
      sound.currentTime = 0;
      sound.play();
    } catch (e) {
      console.warn("Audio playback failed:", e);
    }
  }

  function createKeypad_pb() {
    keypad_pb.innerHTML = "";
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
          const cellIndex = keyBindings_pb[i];
          key.className = "key";
          key.textContent = `${i}: ${cellTypes_pb[cellIndex]}`;
          key.onclick = () => handleInput_pb(cellIndex);
        }
        keypad_pb.appendChild(key);
      });
    });
  }

  function updateDisplay_pb() {
    counterDisplay_pb.innerHTML = "";

    // Build the table
    const table = document.createElement("table");
    table.style.borderCollapse = "collapse";
    table.style.width = "100%";
    table.style.marginTop = "10px";

    // Header row
    table.innerHTML = `
    <tr>
      <th style="border:1px solid #ccc; padding:6px;">Peripheral Blood (${totalCount_PB} cells)</th>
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

    // Calculate values
    const blasts = (
      (cellCounts_pb["Blasts"] / totalCount_PB) * 100 || 0
    ).toFixed(1);
    const neuts = ((cellCounts_pb["Neuts"] / totalCount_PB) * 100 || 0).toFixed(
      1
    );
    const metas = ((cellCounts_pb["Metas"] / totalCount_PB) * 100 || 0).toFixed(
      1
    );
    const myelos = (
      (cellCounts_pb["Myelo"] / totalCount_PB) * 100 || 0
    ).toFixed(1);
    const promyelo = (
      (cellCounts_pb["Promyelo"] / totalCount_PB) * 100 || 0
    ).toFixed(1);
    const eos = ((cellCounts_pb["Eos"] / totalCount_PB) * 100 || 0).toFixed(1);
    const basos = ((cellCounts_pb["Basos"] / totalCount_PB) * 100 || 0).toFixed(
      1
    );
    const monos = ((cellCounts_pb["Monos"] / totalCount_PB) * 100 || 0).toFixed(
      1
    );
    const lymphs = (
      (cellCounts_pb["Lymphs"] / totalCount_PB) * 100 || 0
    ).toFixed(1);
    const nrbcs = (cellCounts_pb["NRBCs"] / 2).toFixed(1);

    // Add rows
    addRow("Blasts", blasts, "0%");
    addRow("Promyelocytes", promyelo, "0%");
    addRow("Myelocytes", myelos, "0%");
    addRow("Metamyelocytes", metas, "0%");
    addRow("Neutrophils", neuts, "34 – 73%");
    addRow("Lymphocytes", lymphs, "15 – 50%");
    addRow("Monocytes", monos, "1 – 15%");
    addRow("Eosinophils", eos, "1 – 5%");
    addRow("Basophils", basos, "0 – 1%");
    addRow("NRBCs/100", nrbcs, "0.0");

    counterDisplay_pb.appendChild(table);

    // Update total at the top
    totalDisplay_pb.textContent = `${totalCount_PB} / ${MAX_COUNT_PB}`;
    nrbcDisplay_pb.textContent = nrbcCount_pb;

    updateChart_pb();
  }

  function handleInput_pb(index) {
    const type = cellTypes_pb[index];
    cellCounts_pb[type]++;
    history_pb.push(type);

    if (type === "NRBCs") {
      nrbcCount_pb++;
    } else {
      totalCount_PB++;
      // if (totalCount_PB % 50 === 0) snapshotCounts_pb(totalCount_PB);

      if (totalCount_PB === MAX_COUNT_PB) {
        const pbApp = document.getElementById("pbApp");
        if (pbApp && pbApp.classList.contains("active")) {
          playSound(chime_pb);
          // Export/download integration is intentionally disabled.
        }
      }
    }

    updateDisplay_pb();
    saveState_pb();
  }

  function createRemapArea_pb() {
    remapArea_pb.innerHTML = `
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
                    <select id="pb-remap-select-${i}" style="width:120px;"></select>
                </td>
                </tr>
            `
            ).join("")}
            </table>
            <div id="pbUnassignedHighlight" style="margin-top:10px;"></div>
        </div>
        </details>
    `;

    // Fill each select with cell types
    for (let i = 0; i <= 9; i++) {
      const select = document.getElementById(`pb-remap-select-${i}`);
      cellTypes_pb.forEach((type, idx) => {
        const option = document.createElement("option");
        option.value = idx;
        option.textContent = type;
        if (keyBindings_pb[i] === idx) option.selected = true;
        select.appendChild(option);
      });
      select.onchange = function () {
        keyBindings_pb[i] = parseInt(this.value);
        saveState_pb();
        createRemapArea_pb();
        createKeypad_pb();
      };
    }

    // Highlight unassigned cell types
    const assignedIndexes = new Set(keyBindings_pb);
    const unassigned = cellTypes_pb.filter(
      (_, idx) => !assignedIndexes.has(idx)
    );
    const highlightDiv = document.getElementById("pbUnassignedHighlight");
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

  window.pbUndoAll_pb = function () {
    for (let type in cellCounts_pb) cellCounts_pb[type] = 0;
    history_pb = [];
    totalCount_PB = 0;
    nrbcCount_pb = 0;
    log_pb.value = "";
    updateDisplay_pb();
    saveState_pb();
  };

  /*
  Export/download integration was disabled. Restore an exporter implementation
  and its button/call sites here if downloads are needed again.
  */

  log_pb.addEventListener("input", () => {
    // Reset counts and history
    cellTypes_pb.forEach((type) => (cellCounts_pb[type] = 0));
    totalCount_PB = 0;
    nrbcCount_pb = 0;
    history_pb = [];

    for (let char of log_pb.value) {
      const keyNum = parseInt(char);
      if (!isNaN(keyNum) && keyNum >= 0 && keyNum <= 9) {
        const idx = keyBindings_pb[keyNum];
        const type = cellTypes_pb[idx];
        cellCounts_pb[type]++;
        history_pb.push(type);

        if (type === "NRBCs") {
          nrbcCount_pb++;
        } else {
          totalCount_PB++;

          // if (totalCount_PB % 50 === 0) snapshotCounts_pb(totalCount_PB);

          if (
            Math.floor(totalCount_PB / 100) > lastBeepedHundred_pb &&
            totalCount_PB !== 0
          ) {
            playSound(beep_pb);
            lastBeepedHundred_pb = Math.floor(totalCount_PB / 100);
          } else {
            playSound(clickSound_pb);
          }
        }
      }
    }

    updateDisplay_pb();
    saveState_pb();

    if (totalCount_PB === MAX_COUNT_PB) {
      const pbApp = document.getElementById("pbApp");
      if (pbApp && pbApp.classList.contains("active")) {
        playSound(chime_pb);
        // Export/download integration is intentionally disabled.
      }
    }
  });

  const chart_pb = echarts.init(document.getElementById("pbChart"));

  function pbChartRows() {
    const percent = (count) =>
      Number((((count / totalCount_PB) * 100) || 0).toFixed(1));

    return [
      { name: "Blasts", value: percent(cellCounts_pb["Blasts"]), min: 0, max: 0 },
      {
        name: "Promyelocytes",
        value: percent(cellCounts_pb["Promyelo"]),
        min: 0,
        max: 0,
      },
      {
        name: "Myelocytes",
        value: percent(cellCounts_pb["Myelo"]),
        min: 0,
        max: 0,
      },
      {
        name: "Metamyelocytes",
        value: percent(cellCounts_pb["Metas"]),
        min: 0,
        max: 0,
      },
      {
        name: "Neutrophils",
        value: percent(cellCounts_pb["Neuts"]),
        min: 34,
        max: 73,
      },
      {
        name: "Lymphocytes",
        value: percent(cellCounts_pb["Lymphs"]),
        min: 15,
        max: 50,
      },
      {
        name: "Monocytes",
        value: percent(cellCounts_pb["Monos"]),
        min: 1,
        max: 15,
      },
      {
        name: "Eosinophils",
        value: percent(cellCounts_pb["Eos"]),
        min: 1,
        max: 5,
      },
      {
        name: "Basophils",
        value: percent(cellCounts_pb["Basos"]),
        min: 0,
        max: 1,
      },
      {
        name: "NRBCs/100",
        value: Number((cellCounts_pb["NRBCs"] / 2).toFixed(1)),
        min: 0,
        max: 0,
        unit: "",
      },
    ];
  }

  function renderReferenceRange_pb(params, api) {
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

  chart_pb.setOption({
    textStyle: { fontFamily: "Arial", fontSize: 10 },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (items) => {
        const item = items.find((entry) => entry.seriesName === "Result");
        if (!item) return "";
        const row = pbChartRows()[item.dataIndex];
        const value = Number(item.value).toFixed(1);
        const unit = row.unit === "" ? "" : "%";
        const reference = row.unit === ""
          ? `${row.min} – ${row.max}`
          : `${row.min} – ${row.max}%`;
        return `${row.name}: ${value}${unit}<br/>Reference range: ${reference}`;
      },
    },
    legend: {
      data: ["Result", "Reference range"],
      top: 0,
    },
    grid: { top: 40, right: 24, bottom: 40, left: 110 },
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
      data: pbChartRows().map((row) => row.name),
    },
    series: [
      {
        name: "Reference range",
        type: "custom",
        coordinateSystem: "cartesian2d",
        renderItem: renderReferenceRange_pb,
        encode: { x: [0, 1], y: 2 },
        data: pbChartRows().map((row, index) => [row.min, row.max, index]),
        silent: true,
        z: 1,
      },
      {
        name: "Result",
        type: "bar",
        data: pbChartRows().map((row) => row.value),
        barMaxWidth: 16,
        itemStyle: { color: "#5470c6" },
        z: 2,
      },
    ],
  });
  window.addEventListener("resize", () => chart_pb.resize());
  document.addEventListener("counterChanged", () => chart_pb.resize());

  function updateChart_pb() {
    const rows = pbChartRows();
    chart_pb.setOption({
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
  loadState_pb();
  updateDisplay_pb();
  createKeypad_pb();
  createRemapArea_pb();

  document.addEventListener("keydown", (e) => {
    if (document.activeElement === log_pb) return;

    const pbApp = document.getElementById("pbApp");
    if (!pbApp || !pbApp.classList.contains("active")) return;

    if (e.key >= "0" && e.key <= "9") {
      const keyNum = parseInt(e.key);
      const idx = keyBindings_pb[keyNum];
      if (typeof idx === "number") handleInput_pb(idx);
    } else if (e.key === "Escape") {
      e.preventDefault();
      pbUndoAll_pb();
    }
  });
})();
