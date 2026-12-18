import { Router } from 'express';
import * as projectController from '../controllers/projectController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/commonSchemas.js';
import { createProjectSchema, updateProjectSchema } from '../validators/projectSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', projectController.list);
router.post('/', validate({ body: createProjectSchema }), projectController.create);
router.get('/:id', validate({ params: idParamSchema }), projectController.getById);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateProjectSchema }),
  projectController.update
);
router.delete('/:id', validate({ params: idParamSchema }), projectController.remove);

export default router;
