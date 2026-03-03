import { Router } from "express";
import { PatientQuestionController } from "../controllers/patient-questions.controller";

const router = Router();

router.post("/", PatientQuestionController.createPatient);

router.post(
  "/bulk-excel",
  PatientQuestionController.createPatientFromBulkExcel,
);

export default router;
