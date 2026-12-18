import { Router } from 'express';
import * as incidentController from '../controllers/incidentController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/commonSchemas.js';
import {
  createIncidentSchema,
  listIncidentsQuerySchema,
  updateIncidentSchema
} from '../validators/incidentSchemas.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listIncidentsQuerySchema }), incidentController.list);
router.post('/', validate({ body: createIncidentSchema }), incidentController.create);
router.get('/:id', validate({ params: idParamSchema }), incidentController.getById);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateIncidentSchema }),
  incidentController.update
);

export default router;
