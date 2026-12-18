import { Router } from 'express';
import * as analyticsController from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { analyticsQuerySchema } from '../validators/incidentSchemas.js';

const router = Router();

router.use(authenticate);
router.get('/summary', validate({ query: analyticsQuerySchema }), analyticsController.summary);

export default router;
