import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';

const router = Router();
router.use(authenticateAdmin);

router.get('/analytics', analyticsController.getDashboardAnalytics);
router.get('/customers', analyticsController.getCustomers);

export default router;
