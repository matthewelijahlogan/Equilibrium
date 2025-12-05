// Splashscreen sequence
window.addEventListener("load", () => {
  const splash = document.getElementById("splash");
  const logo = document.getElementById("splash-logo");
  const header = document.getElementById("app-header");
  const main = document.getElementById("app-main");
  const footer = document.getElementById("app-footer");

  const TOD_DURATION = 3000;          // 3s for TOD
  const EQUILIBRIUM_DURATION = 5000;  // 5s for Equilibrium (longer hold)

  // Show TOD first
  logo.src = "TOD.png";
  logo.style.animation = `fadeInOut ${TOD_DURATION/1000}s ease-in-out forwards`;

  setTimeout(() => {
    // Then show Equilibrium
    logo.src = "Equilibrium.png";
    logo.style.animation = `fadeInOut ${EQUILIBRIUM_DURATION/1000}s ease-in-out forwards`;

    setTimeout(() => {
      // Reveal app after Equilibrium finishes
      splash.style.display = "none";
      header.style.display = "block";
      main.style.display = "block";
      footer.style.display = "block";
    }, EQUILIBRIUM_DURATION);
  }, TOD_DURATION);
});


// API object (unchanged)
const API = {
  setup: {
    get: () => fetch('/api/setup').then(r => r.json()),
    save: (payload) => fetch('/api/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(r => r.json())
  },
  roles: () => fetch('/api/roles').then(r => r.json()),
  employees: {
    list: () => fetch('/api/employees').then(r => r.json()),
    add: (emp) => fetch('/api/employees', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(emp) }).then(r => r.json()),
    update: (id, payload) => fetch(`/api/employees/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json()),
    delete: (id) => fetch(`/api/employees/${id}`, { method: 'DELETE' })
  },
  assign: (ops) => fetch('/api/assign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ops })
  }).then(r => r.json())
};

// --- Setup save handler ---
document.getElementById('save-setup').addEventListener('click', () => {
  // Collect locations
  const locationNodes = document.querySelectorAll('#location-setup-list .location-block');
  const locations = Array.from(locationNodes).map(node => {
    const name = node.querySelector('.location-name')?.value || 'Unnamed';
    const stations = Array.from(node.querySelectorAll('.station-block')).map(st => ({
      label: st.querySelector('.station-label')?.value || 'Station',
      roleName: st.querySelector('.station-role')?.value || '',
      stress_level: parseInt(st.querySelector('.station-stress')?.value || 0, 10)
    }));
    return { name, stations };
  });

  // Collect employees
  const employeeNodes = document.querySelectorAll('#employee-seed-form .employee-row');
  const employees = Array.from(employeeNodes).map(row => ({
    name: row.querySelector('.employee-name')?.value || 'Unnamed',
    roles: (row.querySelector('.employee-roles')?.value || '')
              .split(',')
              .map(r => r.trim())
              .filter(r => r.length > 0)
  }));

  const payload = { locations, employees };

  API.setup.save(payload)
    .then(summary => {
      // summary should include counts + stations with employees/roles
      showSummary(summary); // from ui.js
    })
    .catch(err => console.error('Setup save error:', err));
});

// --- Add location button ---
document.getElementById('add-location').addEventListener('click', () => {
  const list = document.getElementById('location-setup-list');
  const name = document.getElementById('new-location-name').value.trim() || 'Unnamed';

  const block = document.createElement('div');
  block.className = 'location-block';
  block.innerHTML = `
    <input class="location-name" type="text" value="${name}" placeholder="Location name" />
    <div class="station-block">
      <input class="station-label" type="text" placeholder="Station label" />
      <input class="station-role" type="text" placeholder="Role name" />
      <input class="station-stress" type="number" placeholder="Stress level" />
    </div>
  `;
  list.appendChild(block);

  // clear input
  document.getElementById('new-location-name').value = '';
});

// --- Add employee button ---
document.getElementById('add-seed-employee').addEventListener('click', () => {
  const form = document.getElementById('employee-seed-form');

  const row = document.createElement('div');
  row.className = 'employee-row';
  row.innerHTML = `
    <input class="employee-name" type="text" placeholder="Employee name" />
    <input class="employee-roles" type="text" placeholder="Roles (comma separated)" />
  `;
  form.appendChild(row);
});

// Global state
let setup = null;
let employees = [];
let derivedRoles = [];

// UI state
let seedEmployees = [];
let locationsSetup = []; // [{ name, stations:[{label, roles:[{name, stress_level}]}], criticalRoles[], laborShareNeed }]

let opsActiveLocations = {}; // { [locName]: boolean }
let opsLocationOverrides = {}; // { [locName]: { laborShareNeed } }

function initTabs() {
  const tabs = document.querySelectorAll('#tabs .tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.tab;
      document.querySelectorAll('section.panel').forEach(p => p.classList.remove('active'));
      document.getElementById(target).classList.add('active');
    });
  });
}

async function init() {
  setup = await API.setup.get();
  employees = await API.employees.list();
  derivedRoles = await API.roles();

  if (setup) {
    locationsSetup = setup.locations || [];
    opsActiveLocations = Object.fromEntries((locationsSetup || []).map(l => [l.name, false]));
    opsLocationOverrides = Object.fromEntries((locationsSetup || []).map(l => [l.name, { laborShareNeed: l.laborShareNeed || 0 }]));
  }

  initTabs();
  renderSetup();
  renderOps();
  renderEmployeesMgmt();
}

/* Setup Wizard */

function renderSetup() {
  renderLocationSetupList();

  document.getElementById('add-location').onclick = () => {
    const name = document.getElementById('new-location-name').value.trim();
    if (!name) return;
    if (locationsSetup.some(l => l.name.toLowerCase() === name.toLowerCase())) {
      alert('Location already exists.');
      return;
    }
    locationsSetup.push({ name, stations: [], criticalRoles: [], laborShareNeed: 0 });
    document.getElementById('new-location-name').value = '';
    renderLocationSetupList();
  };

  document.getElementById('save-setup').onclick = async () => {
    const payload = { locations: locationsSetup, employees: seedEmployees.length ? seedEmployees : undefined };
    await API.setup.save(payload);
    setup = payload;
    derivedRoles = await API.roles();
    opsActiveLocations = Object.fromEntries((locationsSetup || []).map(l => [l.name, false]));
    opsLocationOverrides = Object.fromEntries((locationsSetup || []).map(l => [l.name, { laborShareNeed: l.laborShareNeed || 0 }]));
    alert('Setup saved.');
  };
}

function renderLocationSetupList() {
  const container = document.getElementById('location-setup-list');
  container.innerHTML = '';
  if (!locationsSetup.length) {
    container.innerHTML = '<div class="help">No locations yet. Add one above.</div>';
    return;
  }

  locationsSetup.forEach((loc, locIdx) => {
    const block = document.createElement('div');
    block.className = 'location-block';

    const title = document.createElement('h3');
    title.textContent = loc.name;
    block.appendChild(title);

    // Stations list
    const stHeader = document.createElement('div');
    stHeader.innerHTML = '<strong>Stations (multi-role):</strong>';
    block.appendChild(stHeader);

    const stList = document.createElement('div');
    stList.className = 'list';

    (loc.stations || []).forEach((st, stIdx) => {
      const stBlock = document.createElement('div');
      stBlock.className = 'station-block';

      const stTitle = document.createElement('div');
      stTitle.className = 'row';
      stTitle.innerHTML = `<strong>${st.label}</strong>`;
      const rmStation = document.createElement('button');
      rmStation.textContent = 'Remove station';
      rmStation.onclick = () => { loc.stations.splice(stIdx, 1); renderLocationSetupList(); };
      stTitle.appendChild(rmStation);
      stBlock.appendChild(stTitle);

      const rolesHeader = document.createElement('div');
      rolesHeader.innerHTML = '<em>Roles in this station:</em>';
      stBlock.appendChild(rolesHeader);

      const rolesList = document.createElement('div');
      rolesList.className = 'list';
      (st.roles || []).forEach((r, rIdx) => {
        const row = document.createElement('div');
        row.className = 'row';
        row.innerHTML = `${r.name} — stress: ${r.stress_level ?? 'n/a'}`;
        const rmRole = document.createElement('button');
        rmRole.textContent = 'Remove role';
        rmRole.onclick = () => { st.roles.splice(rIdx, 1); renderLocationSetupList(); };
        row.appendChild(rmRole);
        rolesList.appendChild(row);
      });
      stBlock.appendChild(rolesList);

      const addRoleBtn = document.createElement('button');
      addRoleBtn.textContent = 'Add role to station';
      addRoleBtn.onclick = () => {
        const roleName = prompt('Role name?');
        if (!roleName) return;
        const stressStr = prompt('Stress level (1-3)? Leave blank for default 2');
        const stress = stressStr ? parseInt(stressStr, 10) : undefined;
        st.roles = st.roles || [];
        st.roles.push({ name: roleName, stress_level: stress });
        renderLocationSetupList();
      };
      stBlock.appendChild(addRoleBtn);

      stList.appendChild(stBlock);
    });

    block.appendChild(stList);

    const addStationBtn = document.createElement('button');
    addStationBtn.textContent = 'Add station';
    addStationBtn.onclick = () => {
      const label = prompt('Station label?');
      if (!label) return;
      loc.stations.push({ label, roles: [] });
      renderLocationSetupList();
    };
    block.appendChild(addStationBtn);

    // Critical roles
    const crHeader = document.createElement('div');
    crHeader.innerHTML = '<strong>Critical roles:</strong>';
    block.appendChild(crHeader);

    const crList = document.createElement('div');
    crList.className = 'list';
    (loc.criticalRoles || []).forEach((c, ci) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `${c.name} — stress: ${c.stress_level ?? 'n/a'} — count: ${c.count ?? 1}`;
      const rm = document.createElement('button');
      rm.textContent = 'Remove critical role';
      rm.onclick = () => { loc.criticalRoles.splice(ci, 1); renderLocationSetupList(); };
      row.appendChild(rm);
      crList.appendChild(row);
    });
    block.appendChild(crList);

    const addCritical = document.createElement('button');
    addCritical.textContent = 'Add critical role';
    addCritical.onclick = () => {
      const name = prompt('Critical role name?');
      if (!name) return;
      const stressStr = prompt('Stress level (1-3)? Leave blank for default 2');
      const countStr = prompt('Count (how many slots)? Leave blank for 1');
      const stress = stressStr ? parseInt(stressStr, 10) : undefined;
      const count = countStr ? parseInt(countStr, 10) : undefined;
      loc.criticalRoles.push({ name, stress_level: stress, isCritical: true, count });
      renderLocationSetupList();
    };
    block.appendChild(addCritical);

    // Labor share need
    const lsRow = document.createElement('div');
    lsRow.className = 'row';
    lsRow.innerHTML = `<label>Labor share need:</label>
      <input type="number" min="0" value="${loc.laborShareNeed || 0}" />`;
    const input = lsRow.querySelector('input');
    input.oninput = e => { loc.laborShareNeed = parseInt(e.target.value || '0', 10); };
    block.appendChild(lsRow);

    // Remove location
    const rmLoc = document.createElement('button');
    rmLoc.textContent = 'Remove location';
    rmLoc.onclick = () => { locationsSetup.splice(locIdx, 1); renderLocationSetupList(); };
    block.appendChild(rmLoc);

    container.appendChild(block);
  });

  // Seed employees list
  renderSeedEmployeeForm();
}

function renderSeedEmployeeForm() {
  const container = document.getElementById('employee-seed-form');
  container.innerHTML = '';
  seedEmployees.forEach((e, idx) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<strong>${e.name}</strong> — home: ${e.home_department} — training: ${e.training.join(', ')}`;
    const rm = document.createElement('button');
    rm.textContent = 'Remove';
    rm.onclick = () => { seedEmployees.splice(idx, 1); renderSeedEmployeeForm(); };
    row.appendChild(rm);
    container.appendChild(row);
  });

  const addBtn = document.getElementById('add-seed-employee');
  addBtn.onclick = () => openEmployeeEditor(null, 'seed');
}

/* Operations */

function renderOps() {
  renderOpsLocations();
  renderOpsLocationOverrides();

  document.getElementById('assign-stations').onclick = async () => {
    const opsPayload = {
      activeLocations: { ...opsActiveLocations },
      locationOverrides: { ...opsLocationOverrides }
    };
    const result = await API.assign(opsPayload);
    renderAssigned(result.assigned);
  };
}

function renderOpsLocations() {
  const container = document.getElementById('ops-location-list');
  container.innerHTML = '';
  if (!locationsSetup.length) {
    container.innerHTML = '<div class="help">No locations in setup yet.</div>';
    return;
  }
  locationsSetup.forEach(loc => {
    const row = document.createElement('div');
    row.className = 'row';
    const label = document.createElement('span');
    label.textContent = loc.name;
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!opsActiveLocations[loc.name];
    cb.onchange = e => { opsActiveLocations[loc.name] = e.target.checked; };
    row.appendChild(cb);
    row.appendChild(label);
    container.appendChild(row);
  });
}

function renderOpsLocationOverrides() {
  const container = document.getElementById('ops-location-overrides');
  container.innerHTML = '';
  if (!locationsSetup.length) {
    container.innerHTML = '<div class="help">No locations in setup yet.</div>';
    return;
  }
  locationsSetup.forEach(loc => {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<span>${loc.name}</span> — Labor share need:`;
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.value = (opsLocationOverrides[loc.name]?.laborShareNeed ?? loc.laborShareNeed) || 0;
    input.oninput = e => {
      opsLocationOverrides[loc.name] = opsLocationOverrides[loc.name] || {};
      opsLocationOverrides[loc.name].laborShareNeed = parseInt(e.target.value || '0', 10);
    };
    row.appendChild(input);
    container.appendChild(row);
  });
}

function renderAssigned(assigned) {
  const deptContainer = document.getElementById('assigned-dept');
  deptContainer.innerHTML = '';
  if (!assigned || !assigned.departments || assigned.departments.length === 0) {
    deptContainer.textContent = 'No department stations assigned.';
  } else {
    const grouped = groupBy(assigned.departments, x => x.department);
    deptContainer.appendChild(renderAssignedCards(grouped, 'Location'));
  }

  const critContainer = document.getElementById('assigned-critical');
  critContainer.innerHTML = '';
  if (!assigned || !assigned.critical || assigned.critical.length === 0) {
    critContainer.textContent = 'No critical stations assigned.';
  } else {
    critContainer.appendChild(renderList(assigned.critical, x => `${x.stationLabel} — ${x.employeeId}`));
  }
}

function groupBy(arr, keyFn) {
  const map = {};
  for (const item of arr) {
    const key = keyFn(item);
    if (!map[key]) map[key] = [];
    map[key].push(item);
  }
  return map;
}

function renderAssignedCards(grouped, prefix) {
  const grid = document.createElement('div');
  grid.className = 'assigned-grid';
  Object.entries(grouped).forEach(([group, items]) => {
    const card = document.createElement('div');
    card.className = 'assigned-card';
    const title = document.createElement('h4');
    title.textContent = `${prefix}: ${group}`;
    card.appendChild(title);

    items.forEach(it => {
      const line = document.createElement('div');
      line.textContent = `${it.stationLabel} — ${it.employeeId}${it.laborShare ? ' (Labor Share)' : ''}`;
      card.appendChild(line);
    });

    grid.appendChild(card);
  });
  return grid;
}

function renderList(items, formatFn) {
  const card = document.createElement('div');
  card.className = 'assigned-card';
  items.forEach(it => {
    const line = document.createElement('div');
    line.textContent = formatFn ? formatFn(it) : `${it.stationLabel} — ${it.employeeId}`;
    card.appendChild(line);
  });
  return card;
}

/* Employees management — free-text training */

function renderEmployeesMgmt() {
  const container = document.getElementById('employees-mgmt-table');
  if (!container) return;
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  thead.innerHTML = `
    <tr>
      <th>Name</th>
      <th>Home dept</th>
      <th>Training</th>
      <th>Actions</th>
    </tr>`;
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  employees.forEach(e => {
    const tr = document.createElement('tr');
    const trainingChips = (e.training || []).map(t => `<span class="role-chip">${t}</span>`).join(' ');
    const actionsCell = document.createElement('td');

    const editBtn = document.createElement('button');
    editBtn.textContent = 'Edit';
    editBtn.onclick = () => openEmployeeEditor(e, 'live');

    const delBtn = document.createElement('button');
    delBtn.textContent = 'Delete';
    delBtn.onclick = async () => {
      await API.employees.delete(e.id);
      employees = await API.employees.list();
      renderEmployeesMgmt();
    };

    actionsCell.appendChild(editBtn);
    actionsCell.appendChild(delBtn);

    tr.innerHTML = `
      <td>${e.name}</td>
      <td>${e.home_department}</td>
      <td>${trainingChips}</td>
      <td></td>
    `;
    tr.children[3].replaceWith(actionsCell);
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  container.innerHTML = '';
  container.appendChild(table);

  const addBtn = document.getElementById('add-employee');
  if (addBtn) addBtn.onclick = () => openEmployeeEditor(null, 'live');
}

function openEmployeeEditor(employee, mode) {
  const container = document.getElementById('employee-editor');
  container.innerHTML = '';

  const form = document.createElement('div');
  form.className = 'setup-block';

  const nameRow = document.createElement('div');
  nameRow.className = 'row';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.placeholder = 'Employee name';
  nameInput.value = employee ? employee.name : '';
  nameRow.appendChild(nameInput);
  form.appendChild(nameRow);

  const deptRow = document.createElement('div');
  deptRow.className = 'row';
  const deptInput = document.createElement('input');
  deptInput.type = 'text';
  deptInput.placeholder = 'Home department';
  deptInput.value = employee ? employee.home_department : '';
  deptRow.appendChild(deptInput);
  form.appendChild(deptRow);

  // Free-text training editor
  const trainingHeader = document.createElement('div');
  trainingHeader.className = 'row';
  trainingHeader.innerHTML = '<strong>Training:</strong>';
  form.appendChild(trainingHeader);

  const trainingList = document.createElement('div');
  trainingList.className = 'list';

  const currentTrainings = (employee?.training || []).slice();

  function renderTrainingItems() {
    trainingList.innerHTML = '';
    currentTrainings.forEach((t, idx) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="role-chip">${t}</span>`;
      const rm = document.createElement('button');
      rm.textContent = 'Remove';
      rm.onclick = () => { currentTrainings.splice(idx, 1); renderTrainingItems(); };
      row.appendChild(rm);
      trainingList.appendChild(row);
    });
  }
  renderTrainingItems();
  form.appendChild(trainingList);

  const addTrainingBtn = document.createElement('button');
  addTrainingBtn.textContent = 'Add training';
  addTrainingBtn.onclick = () => {
    const rn = prompt('Training role name?');
    if (!rn) return;
    currentTrainings.push(rn);
    renderTrainingItems();
  };
  form.appendChild(addTrainingBtn);

  const saveBtn = document.createElement('button');
  saveBtn.textContent = 'Save employee';
  saveBtn.onclick = async () => {
    // Build skill_levels with a default level for any training not present
    const existingSkills = employee?.skill_levels || {};
    const skill_levels = { ...existingSkills };
    currentTrainings.forEach(t => {
      if (typeof skill_levels[t] !== 'number') skill_levels[t] = 3;
    });

    const payload = {
      id: employee?.id || `emp_${Date.now()}`,
      name: nameInput.value || 'Unnamed',
      home_department: deptInput.value || employee?.home_department || 'Outbound',
      training: currentTrainings,
      skill_levels,
      stress_tolerance: employee?.stress_tolerance ?? 2,
      current_role: employee?.current_role || null,
      history: employee?.history || [],
      exposureCounters: employee?.exposureCounters || { byRole: {}, byDepartment: {}, highStressRecent: 0, criticalRecent: 0 }
    };

    if (mode === 'seed') {
      seedEmployees.push(payload);
      renderSeedEmployeeForm();
      container.innerHTML = '';
    } else {
      if (employee) {
        await API.employees.update(employee.id, payload);
      } else {
        await API.employees.add(payload);
      }
      employees = await API.employees.list();
      renderEmployeesMgmt();
      container.innerHTML = '';
    }
  };

  form.appendChild(saveBtn);
  container.appendChild(form);
}

init();