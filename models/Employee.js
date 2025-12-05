class Employee {
  constructor({ id, name, home_department, training, skill_levels, stress_tolerance, current_role, history = [], exposureCounters }) {
    this.id = id;
    this.name = name;
    this.home_department = home_department || 'Outbound';
    this.training = training || [];
    this.skill_levels = skill_levels || {};
    this.stress_tolerance = stress_tolerance || 2;
    this.current_role = current_role || null;
    this.history = history;
    this.exposureCounters = exposureCounters || { byRole: {}, byDepartment: {}, highStressRecent: 0, criticalRecent: 0 };
  }
}
module.exports = Employee;