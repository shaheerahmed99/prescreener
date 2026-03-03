import { Request, Response } from "express";
import UploadedProtocolDetails from "../models/uploaded-protocol-details.schema";
import { pgPool } from "../config/pg";

const ALLOWED_PROTOCOL_STATUSES = [
  "Original",
  "Updated",
  "Cancelled",
  "Removed",
] as const;

export class UploadedProtocolDetailsController {
  static async list(req: Request, res: Response) {
    try {
      const filter: any = {};
      if (req.query.pi) filter.pi = req.query.pi;
      if (req.query.indication) filter.indication = req.query.indication;
      if (req.query.protocol_id) filter.protocol_id = req.query.protocol_id;
      if (req.query.is_updated !== undefined)
        filter.is_updated = req.query.is_updated === "true";
      if (req.query.enrollment_startDate)
        filter.enrollment_startDate = req.query.enrollment_startDate;

      if (!req.isAdmin) {
        filter.site_id = { $in: req.siteIds || ["__no_such_site__"] };
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const skip = (page - 1) * limit;

      const [total, items] = await Promise.all([
        UploadedProtocolDetails.countDocuments(filter),
        UploadedProtocolDetails.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
      ]);

      const siteIds = [
        ...new Set(items.flatMap((item) => item.site_id || []).filter(Boolean)),
      ];

      const sitesResult = await pgPool.query(
        `SELECT id, name FROM sites WHERE id = ANY($1)`,
        [siteIds],
      );

      const sitesMap = new Map(
        sitesResult.rows.map((site) => [site.id.toString(), site.name]),
      );

      const enrichedItems = items.map((item) => ({
        ...item.toObject(),
        site_names: (item.site_id || []).map(
          (id: string) => sitesMap.get(id.toString()) || null,
        ),
      }));

      res.json({
        total,
        page,
        limit,
        items: enrichedItems,
      });
    } catch (err) {
      res
        .status(500)
        .json({ error: "Failed to fetch protocol details", details: err });
    }
  }

  static async getProtocolIds(req: Request, res: Response) {
    const get = await UploadedProtocolDetails.find();
    const protocolIds = get.map((doc) => doc.protocol_id);
    res.status(200).json(protocolIds);
  }

  static async getProtocolBysiteId(req: Request, res: Response) {
    const siteId = req.params.siteId;
    const protocalDetails = await UploadedProtocolDetails.find({
      site_id: siteId,
    });
    res.status(200).json(protocalDetails);
  }

  static async getIndication(req: Request, res: Response) {
    const protocalDetails = await UploadedProtocolDetails.find();
    const getIndication = protocalDetails.map((doc) => doc.indication);
    res.status(200).json(getIndication);
  }

  static async getStatus(req: Request, res: Response) {
    try {
      const protocolId = (req.params.protocol_id || "").trim();
      if (!protocolId) {
        return res.status(400).json({
          status: false,
          message: "protocol_id is required",
        });
      }

      const doc = await UploadedProtocolDetails.findOne(
        { protocol_id: protocolId },
        { protocol_id: 1, status: 1, is_updated: 1 }
      );

      if (!doc) {
        return res.status(404).json({
          status: false,
          message: `Protocol not found for protocol_id: ${protocolId}`,
        });
      }

      return res.status(200).json({
        status: true,
        message: "Protocol status retrieved",
        data: {
          protocol_id: doc.protocol_id,
          status: doc.status,
        },
      });
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: "Failed to retrieve protocol status",
        details: err,
      });
    }
  }

  static async updateStatus(req: Request, res: Response) {
    try {
      const protocolId = String(req.body?.protocol_id || "").trim();
      const nextStatus = String(req.body?.status || "").trim();

      if (!protocolId) {
        return res.status(400).json({
          status: false,
          message: "protocol_id is required",
        });
      }

      if (
        !nextStatus ||
        !ALLOWED_PROTOCOL_STATUSES.includes(nextStatus as any)
      ) {
        return res.status(400).json({
          status: false,
          message: `Invalid status. Allowed: ${ALLOWED_PROTOCOL_STATUSES.join(
            ", "
          )}`,
        });
      }

      const updated = await UploadedProtocolDetails.findOneAndUpdate(
        { protocol_id: protocolId },
        { $set: { status: nextStatus } },
        { new: true }
      );

      if (!updated) {
        return res.status(404).json({
          status: false,
          message: `Protocol not found for protocol_id: ${protocolId}`,
        });
      }

      return res.status(200).json({
        status: true,
        message: "Protocol status updated",
      });
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: "Failed to update protocol status",
        details: err,
      });
    }
  }
}
