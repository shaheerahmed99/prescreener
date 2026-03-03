import { Request, Response } from "express";
import { FileUploadService } from "../services/file-upload.service";
import axios from "axios";
import { webhookUrl } from "../config/webhook";

export class FileUploadController {
  static async uploadPDF(req: Request, res: Response) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }
      const { uploadedFile, uploadedDetails } =
        await FileUploadService.processAndStorePDF(req.file, {
          indication: req.body.indication,
          enrollment_startDate: req.body.enrollment_startDate,
          is_updated:
            req.body.is_updated === "true" || req.body.is_updated === true,
          site_id: req.body.site_id,
          protocol_no: req.body.protocol_no,
        });


      res.status(201).json({
        message: "PDF processed and stored",
        uploadedFileId: uploadedFile._id,
        uploadedDetailsId: uploadedDetails._id,
      });
    } catch (error) {
      console.error(error);
      const errorMessage =
        error instanceof Error ? error.message : "Failed to process PDF";
      res.status(500).json({ error: errorMessage });
    }
  }
}
