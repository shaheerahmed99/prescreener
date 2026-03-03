import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { KeyManager } from "../config/keys";
import { JwtPayload } from "../types/auth.types";
import { pgPool } from "../config/pg";

const ERROR_RESPONSES: Record<string, { status: number; message: string }> = {
  TokenExpiredError: { status: 401, message: "Token expired." },
  JsonWebTokenError: { status: 403, message: "Invalid token." },
  UserNotFound: { status: 404, message: "User not found." },
  NoSitesAssigned: {
    status: 403,
    message: "User has no assigned sites. Please contact administrator",
  },
  default: { status: 500, message: "Authentication failed." },
};

export async function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader?.split(" ")[1] || req.params.api_key;

    if (!token) {
      res.status(401).json({ success: false, message: "No token provided." });
      return;
    }

    const publicKey = KeyManager.getPublicKey();
    const decoded = jwt.verify(token, publicKey, {
      algorithms: ["RS256"],
      ignoreExpiration: true,
    }) as JwtPayload;

    req.user = decoded;

    const client = await pgPool.connect();
    try {
      const userResult = await client.query(
        `SELECT "isAdmin" FROM "user" WHERE id = $1`,
        [decoded.sub],
      );

      if (userResult.rows.length === 0) {
        throw new Error("UserNotFound");
      }

      const isAdmin = userResult.rows[0]?.isAdmin || false;
      req.isAdmin = isAdmin;

      if (!isAdmin) {
        const sitesResult = await client.query(
          `SELECT site_id FROM users_sites WHERE user_id = $1`,
          [decoded.sub],
        );
        req.siteIds = sitesResult.rows.map((r) => r.site_id);

        if (req.siteIds.length === 0) {
          throw new Error("NoSitesAssigned");
        }
      } else {
        req.siteIds = [];
      }

      next();
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error("Auth error:", error);

    const errorType = error.message || error.name || "default";
    const response = ERROR_RESPONSES[errorType] || ERROR_RESPONSES.default;

    res.status(response.status).json({
      success: false,
      message: response.message,
    });
  }
}
