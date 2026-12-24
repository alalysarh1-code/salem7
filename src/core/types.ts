import type { Request } from 'express';
import type { Locale } from './i18n.js';

export interface User {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  locale: Locale;
  is_platform_admin: number;
  token_version: number;
  created_at: number;
  updated_at: number;
}

export interface Org {
  id: string;
  name: string;
  slug: string;
  plan_id: string | null;
  status: string;
  locale: Locale;
  settings: string;
  created_at: number;
  updated_at: number;
}

export interface OrgMember {
  id: string;
  org_id: string;
  user_id: string;
  role: string;
  created_at: number;
}

/** Express request augmented with authenticated context. */
export interface AppRequest extends Request {
  user?: User;
  org?: Org;
  membership?: OrgMember;
  locale: Locale;
  /** Set when the request authenticated with an organization API token. */
  apiToken?: { id: string; name: string; scopes: string[] };
}
