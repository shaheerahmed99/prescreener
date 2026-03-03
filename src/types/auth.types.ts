import { Request } from "express";
export interface JwtPayload {
  id: number;
  email: string;
  sub: string; // user ID
}

declare global {
  namespace Express {
    interface Request {
      siteIds?: number[];
      isAdmin?: boolean;
    }
  }
}


declare global {
  namespace Express {
    interface Request {
      apiKey?: string;
    }
  }
}
