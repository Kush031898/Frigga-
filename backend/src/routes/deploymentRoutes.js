import { Router } from 'express';
import * as deploymentController from '../controllers/deploymentController.js';
import * as logController from '../controllers/logController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/commonSchemas.js';
import {
  createDeploymentSchema,
  listDeploymentsQuerySchema
} from '../validators/deploymentSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listDeploymentsQuerySchema }), deploymentController.list);
router.post('/', validate({ body: createDeploymentSchema }), deploymentController.create);
router.get('/:id', validate({ params: idParamSchema }), deploymentController.getById);
router.get('/:id/logs', validate({ params: idParamSchema }), logController.getByDeployment);
router.delete('/:id', validate({ params: idParamSchema }), deploymentController.remove);

export default router;
