import { Router } from 'express';
import * as logController from '../controllers/logController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { listLogsQuerySchema } from '../validators/logSchemas.js';

const router = Router();

router.use(authenticate);
router.get('/', validate({ query: listLogsQuerySchema }), logController.list);

export default router;
