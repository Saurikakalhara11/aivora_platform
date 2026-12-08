const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const VALID_METHODS = ['Bank Transfer', 'Card', 'Escrow', 'Wire'];

router.get('/', authenticate, async (req, res) => {
  try {
    let sql = 'SELECT * FROM vw_assignment_payment_summary WHERE 1=1';
    const params = [];

    if (req.user.role === 'Client') {
      sql += ' AND Client_ID = ?';
      params.push(req.user.id);
    } else if (req.user.role === 'Freelancer') {
      sql += ' AND Freelancer_ID = ?';
      params.push(req.user.id);
    }

    sql += ' ORDER BY Assignment_ID DESC';
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error('Get payments error:', err);
    res.status(500).json({ error: 'Failed to load assignments and payments.' });
  }
});

router.put('/:id/pay', authenticate, authorize('Client'), async (req, res) => {
  try {
    const paymentId = Number(req.params.id);
    const method = req.body.Payment_Method || 'Escrow';

    if (!VALID_METHODS.includes(method)) {
      return res.status(400).json({ error: 'Invalid payment method selected.' });
    }

    const [rows] = await pool.query(`
      SELECT pay.Payment_ID, pay.Status, p.Client_ID
      FROM PAYMENT pay
      INNER JOIN ASSIGNMENT a ON pay.Assignment_ID = a.Assignment_ID
      INNER JOIN PROJECT p ON a.Project_ID = p.Project_ID
      WHERE pay.Payment_ID = ?
      LIMIT 1
    `, [paymentId]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Payment record not found.' });
    }
    if (rows[0].Client_ID !== req.user.id) {
      return res.status(403).json({ error: 'Only the client assigned to this contract can release payment.' });
    }
    if (rows[0].Status === 'Completed') {
      return res.status(400).json({ error: 'This payment has already been completed.' });
    }

    await pool.query(
      'UPDATE PAYMENT SET Payment_Method = ?, Status = "Completed", Payment_Date = CURRENT_TIMESTAMP WHERE Payment_ID = ?',
      [method, paymentId]
    );
    res.json({ message: 'Payment completed and project marked Completed.' });
  } catch (err) {
    console.error('Complete payment error:', err);
    res.status(500).json({ error: 'Could not process payment.' });
  }
});

module.exports = router;
