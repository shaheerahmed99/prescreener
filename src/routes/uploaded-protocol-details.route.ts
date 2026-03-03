import { Router } from "express";
import { UploadedProtocolDetailsController } from "../controllers/uploaded-protocol-details.controller";
import { authenticateToken } from "../middleware/auth.middleware";

const router = Router();

router.get("/",authenticateToken, UploadedProtocolDetailsController.list);
router.get("/protocol", UploadedProtocolDetailsController.getProtocolIds);
router.get("/indication", UploadedProtocolDetailsController.getIndication);
router.get(
  "/site/:siteId",
  UploadedProtocolDetailsController.getProtocolBysiteId,
);

router.get('/status/:protocol_id', authenticateToken, UploadedProtocolDetailsController.getStatus);
router.post('/update-status', authenticateToken, UploadedProtocolDetailsController.updateStatus);

export default router;
