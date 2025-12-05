class Role {
  constructor({ name, department, stress_level, isCritical = false }) {
    this.name = name;
    this.department = department;
    this.stress_level = stress_level;
    this.isCritical = isCritical;
  }
}
module.exports = Role;