// ui.js
// UI rendering and navigation helpers. This file ties into app.js events.

// Panels utility
function showPanel(id) {
  const panels = document.querySelectorAll('section.panel');
  panels.forEach(p => p.classList.remove('active'));
  const panel = document.getElementById(id);
  if (panel) panel.classList.add('active');
}

// Tabs utility (keeps tab UI in sync with panel)
function activateTab(tabName) {
  const tabs = document.querySelectorAll('#tabs .tab');
  tabs.forEach(t => {
    if (t.dataset.tab === tabName) {
      t.classList.add('active');
    } else {
      t.classList.remove('active');
    }
  });
  showPanel(tabName);
}

// Summary rendering — now shows counts AND cubes
function showSummary(data) {
  const summaryPanel = document.getElementById('summary');
  summaryPanel.innerHTML = `
    <h2>System Setup Complete</h2>
    <pre>
Employees:   ${data.employeesCount}
Roles:       ${data.rolesCount}
Assignments: ${data.assignmentsCount}
    </pre>
  `;

  // Station cubes
  const container = document.createElement('div');
  container.className = 'assigned-grid';

  (data.stations || []).forEach(station => {
    const card = document.createElement('div');
    card.className = 'assigned-card';
    card.innerHTML = `
      <h4>${station.name}</h4>
      <div>
        ${(station.employees || []).map(emp =>
          `<div>${emp.name} <span class="role-chip">${emp.roles.join('</span> <span class="role-chip">')}</span></div>`
        ).join('')}
      </div>
    `;
    container.appendChild(card);
  });

  summaryPanel.appendChild(container);

  activateTab('summary');
}

// Navigation buttons on summary
function wireSummaryNav() {
  const goOps = document.getElementById('go-to-ops');
  const goEmp = document.getElementById('go-to-employees');
  if (goOps) {
    goOps.addEventListener('click', () => {
      activateTab('ops');
      if (typeof loadOperations === 'function') loadOperations();
    });
  }
  if (goEmp) {
    goEmp.addEventListener('click', () => {
      activateTab('employees');
      if (typeof loadEmployees === 'function') loadEmployees();
    });
  }
}

// Tab click handlers
function wireTabs() {
  document.querySelectorAll('#tabs .tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      activateTab(target);
    });
  });
}

// Splash handling (optional fade, then reveal app)
function startSplash() {
  const splash = document.getElementById('splash');
  const logo = document.getElementById('splash-logo');
  if (!splash || !logo) return;

  logo.style.animation = 'fadeInOut 1400ms ease-in-out forwards';

  setTimeout(() => {
    splash.style.display = 'none';
    document.getElementById('app-header').style.display = 'flex';
    document.getElementById('app-main').style.display = 'flex';
    document.getElementById('app-footer').style.display = 'flex';
  }, 1400);
}

// Public ops/employees loaders — these call backend APIs
function loadOperations() {
  if (typeof API_BASE_URL === 'undefined') return;
  fetch(`${API_BASE_URL}/api/assign`)
    .then(r => r.json())
    .then(data => {
      const containerDept = document.getElementById('assigned-dept');
      const containerCrit = document.getElementById('assigned-critical');
      if (!containerDept || !containerCrit) return;

      containerDept.innerHTML = '';
      containerCrit.innerHTML = '';

      // Render department assignments
      if (Array.isArray(data.departmentAssignments)) {
        data.departmentAssignments.forEach(item => {
          const card = document.createElement('div');
          card.className = 'assigned-card';
          card.innerHTML = `
            <h4>${item.station || 'Station'}</h4>
            <div>${(item.employees || []).join(', ')}</div>
          `;
          containerDept.appendChild(card);
        });
      }

      // Render critical assignments
      if (Array.isArray(data.criticalAssignments)) {
        data.criticalAssignments.forEach(item => {
          const card = document.createElement('div');
          card.className = 'assigned-card';
          card.innerHTML = `
            <h4>${item.station || 'Critical station'}</h4>
            <div>${(item.employees || []).join(', ')}</div>
          `;
          containerCrit.appendChild(card);
        });
      }
    })
    .catch(err => console.error('Operations load error:', err));
}

function loadEmployees() {
  if (typeof API_BASE_URL === 'undefined') return;
  fetch(`${API_BASE_URL}/api/employees`)
    .then(r => r.json())
    .then(data => {
      const table = document.getElementById('employees-mgmt-table');
      if (!table) return;
      table.innerHTML = '';

      const list = document.createElement('div');
      list.className = 'list';

      (Array.isArray(data) ? data : []).forEach(emp => {
        const row = document.createElement('div');
        row.className = 'station-block';
        row.innerHTML = `
          <strong>${emp.name || 'Employee'}</strong><br />
          <span class="role-chip">${(emp.roles || []).join('</span> <span class="role-chip">')}</span>
        `;
        list.appendChild(row);
      });

      table.appendChild(list);
    })
    .catch(err => console.error('Employees load error:', err));
}

// Initialize UI wiring on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  startSplash();
  wireTabs();
  wireSummaryNav();
});