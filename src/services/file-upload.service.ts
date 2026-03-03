import fs from "fs";
import pdfParse from "pdf-parse";
import ProtocolDocument from "../models/protocol-document.schema";
import UploadedProtocolDetails from "../models/uploaded-protocol-details.schema";
import UploadedFile from "../models/uploaded-file.schema";
import openai from "../config/openai";
const { v4: uuidv4 } = require("uuid");
import { pgPool } from "../config/pg";

export class FileUploadService {
  static async processAndStorePDF(
    file: Express.Multer.File,
    details: {
      indication: string;
      enrollment_startDate?: Date;
      is_updated: boolean;
      protocol_no: string;
      site_id: string[];
    },
  ) {
    let processingSucceeded = false;
    try {
      console.log(`Starting processing for file: ${file.originalname}`);

      const existFileName= await UploadedFile.findOne({ originalname: file.originalname });
      if(existFileName){
        throw new Error(`File with name ${file.originalname} already exists.`);
      }
      const exists = await this.doesTableExist("protocols_sites");

      if (!exists) {
        throw new Error(
          "Required table protocols_sites does not exist in the database.",
        );
      }

    

      const newProtocolId = uuidv4();
      await Promise.all([
        this.validateSites(details.site_id),
        this.checkExistingFile(newProtocolId),
      ]);
      const uploadedFile = await UploadedFile.create({
        filename: file.filename,
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        protocol_id: newProtocolId,
        uploadedAt: new Date(),
      });

      const fileId = String(uploadedFile.protocol_id);

      // Build a single query with multiple value setsnp
      const values = details.site_id
        .map((site, index) => `($1, $${index + 2})`)
        .join(", ");

      const siteInsertQuery = `
  INSERT INTO protocols_sites (protocol_id, site_id)
  VALUES ${values}
  ON CONFLICT (protocol_id, site_id) DO NOTHING
  RETURNING site_id
`;

      const params = [fileId, ...details.site_id];
      const result = await pgPool.query(siteInsertQuery, params);

      console.log(
        `Inserted ${result.rowCount} new site mappings (${details.site_id.length} total sites)`,
      );

      const dataBuffer = fs.readFileSync(file.path);
      const pdfData = await pdfParse(dataBuffer);

      if (!pdfData.text || pdfData.text.trim() === "") {
        console.error(
          "Failed to extract text from the PDF. The document might be empty, scanned, or image-based.",
        );
        throw new Error("Failed to extract text from the PDF.");
      }

      const pages = pdfData.text.split(/\f/);
      console.log(`Extracted ${pages.length} pages from the PDF.`);

      const chunkPromises = [];
      for (const [idx, pageText] of pages.entries()) {
        const textChunks = this.splitTextIntoChunks(pageText.trim(), 2000);
        for (const [subIdx, chunk] of textChunks.entries()) {
          if (!chunk) continue;
          const promise = this.getEmbedding(chunk).then((embedding) => ({
            text: chunk,
            embedding,
            page: idx + 1,
            chunk: subIdx + 1,
            protocol_id: uploadedFile.protocol_id,
            site_id: details.site_id,
            file_id: uploadedFile._id,
          }));
          chunkPromises.push(promise);
        }
      }

      const chunksToInsert = await Promise.all(chunkPromises);
      console.log(
        `Generated ${chunksToInsert.length} text chunks to be inserted.`,
      );

      if (chunksToInsert.length > 0) {
        console.log(
          `Embedding for first chunk has length: ${chunksToInsert[0].embedding.length}`,
        );
        console.log(
          `First 5 values of embedding: [${chunksToInsert[0].embedding
            .slice(0, 5)
            .join(", ")}]`,
        );

        const insertResult =
          await ProtocolDocument.collection.insertMany(chunksToInsert);

        console.log("MongoDB Driver insertMany result:", {
          acknowledged: insertResult.acknowledged,
          insertedCount: insertResult.insertedCount,
        });

        if (insertResult.acknowledged && insertResult.insertedCount > 0) {
          const firstId = insertResult.insertedIds[0];
          console.log(
            `DATABASE CONFIRMED WRITE. Search for document with _id: ${firstId}`,
          );
        } else {
          console.error("Database did not acknowledge the insert operation.");
        }
      } else {
        console.error(
          "No text chunks were generated from the PDF, so no documents were inserted.",
        );
        throw new Error("No text chunks were generated from the PDF.");
      }
      const indication_protocol = `${details.indication}.${uploadedFile.protocol_id}`;

      const uploadedDetails = await UploadedProtocolDetails.create({
        ...details,
        protocol_id: uploadedFile.protocol_id,
        indication_protocol,
        file: uploadedFile._id,
      });

      processingSucceeded = true;
      return { uploadedFile, uploadedDetails };
    } catch (error) {
      console.error("An error occurred during PDF processing:", error);
      // Re-throw the error to be caught by the controller
      throw error;
    } finally {
      if (processingSucceeded) {
        // Only delete the file if everything was successful
        fs.unlinkSync(file.path);
        console.log(
          `Successfully processed and deleted temporary file: ${file.path}`,
        );
      } else {
        console.log(
          `Processing failed. The temporary file was not deleted: ${file.path}`,
        );
      }
    }
  }

  static async getEmbedding(text: string): Promise<number[]> {
    const resp = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
    });
    return resp.data[0].embedding;
  }

  static splitTextIntoChunks(text: string, maxLength = 2000): string[] {
    const chunks = [];
    let start = 0;
    while (start < text.length) {
      chunks.push(text.slice(start, start + maxLength));
      start += maxLength;
    }
    return chunks;
  }
  static async validateSites(siteIds: string[]): Promise<void> {
    if (!siteIds?.length) {
      throw new Error("At least one site_id is required");
    }

    const placeholders = siteIds.map((_, i) => `$${i + 1}`).join(", ");
    const query = `SELECT id FROM sites WHERE id IN (${placeholders})`;

    const result = await pgPool.query(query, siteIds);

    if (result.rowCount !== siteIds.length) {
      const validSites = new Set(result.rows.map((row) => row.site_id));
      const invalidSites = siteIds.filter((id) => !validSites.has(id));
      throw new Error(`Invalid site_id(s): ${invalidSites.join(", ")}`);
    }
  }

  static async doesTableExist(
    tableName: string,
    schema: string = "public",
  ): Promise<boolean> {
    try {
      const result = await pgPool.query(
        `
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = $1
          AND table_name = $2
      ) AS exists
      `,
        [schema, tableName],
      );

      return result.rows[0].exists;
    } catch (error) {
      console.error(
        `Error checking if table "${schema}.${tableName}" exists:`,
        error,
      );
      return false;
    }
  }
  static async checkExistingFile(protocolId: string): Promise<void> {
    const exists = await UploadedFile.exists({ protocol_id: protocolId });
    if (exists) {
      throw new Error(`File already uploaded for protocol_id: ${protocolId}`);
    }
  }
}
