const { update } = require('./store');
const { nanoid } = require('nanoid');

function randomEmployee(i) {
  const id = `emp_${i}_${nanoid(6)}`;
  const home_department = i % 3 === 0 ? 'Sort' : (i % 2 === 0 ? 'RPND' : 'Outbound');
  return {
    id,
    name: `Employee ${i}`,
    home_department,
    training: ["Wall Build", "Sorter", "RPND General", "Handscanner", "Diverter", "PIT Driver"],
    skill_levels: { "Wall Build": 3, "Sorter": 4, "RPND General": 2, "Handscanner": 3, "Diverter": 3, "PIT Driver": 3 },
    stress_tolerance: Math.ceil(Math.random() * 3),
    current_role: null,
    history: [],
    exposureCounters: { byRole: {}, byDepartment: {}, highStressRecent: 0, criticalRecent: 0 }
  };
}

update(db => {
  db.employees = Array.from({ length: 40 }, (_, i) => randomEmployee(i + 1));
  db.setup = null; // User will define locations/roles/stations via UI
  db.lastAssignmentId = 0;
  return db;
});

console.log('Seeded 40 employees.');