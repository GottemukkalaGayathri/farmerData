import type { UserDocument } from '../models/user.model';

declare global {
  namespace Express {
    interface Locals {
      authUser?: UserDocument;
    }
  }
}

export {};
