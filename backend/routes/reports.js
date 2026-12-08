const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/analytics', authenticate, authorize('Manager'), async (req, res) => {
  try {
    const [freelancerSummary] = await pool.query('SELECT * FROM vw_freelancer_summary ORDER BY Total_Contract_Value DESC');
    const [clientSummary] = await pool.query('SELECT * FROM vw_client_summary ORDER BY Total_Budget_Posted DESC');
    const [paymentSummary] = await pool.query('SELECT * FROM vw_assignment_payment_summary ORDER BY Assignment_ID DESC');
    const [revenueSp] = await pool.query('CALL sp_revenue_report()');

    res.json({
      freelancerSummary,
      clientSummary,
      paymentSummary,
      revenueMetrics: revenueSp[0][0] || {
        Total_Assignments: 0,
        Gross_Contract_Value: 0,
        Collected_Revenue: 0,
        Platform_Fee_Revenue: 0,
        Pending_Balance: 0
      }
    });
  } catch (err) {
    console.error('Reports error:', err);
    res.status(500).json({ error: 'Failed to generate analytics report.' });
  }
});

module.exports = router;
