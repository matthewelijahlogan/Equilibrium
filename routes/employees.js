const express = require('express');
const router = express.Router();
const { read, update } = require('../data/store');

router.get('/', (req, res) => {
  const { employees } = read();
  res.json(employees || []);
});

router.post('/', (req, res) => {
  const newEmp = req.body;
  update(db => {
    db.employees.push(newEmp);
    return db;
  });
  res.status(201).json(newEmp);
});

router.put('/:id', (req, res) => {
  const { id } = req.params;
  const payload = req.body;
  const next = update(db => {
    db.employees = db.employees.map(e => e.id === id ? { ...e, ...payload } : e);
    return db;
  });
  res.json(next.employees.find(e => e.id === id));
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;
  update(db => {
    db.employees = db.employees.filter(e => e.id !== id);
    return db;
  });
  res.status(204).end();
});

module.exports = router;