export type UserRole = 'administrator' | 'member' | 'read_only';

export const USER_ROLES: {
  id: UserRole;
  label: string;
  description: string;
}[] = [
  {
    id: 'administrator',
    label: 'Administrator',
    description:
      'Full pipeline access plus user creation, account management, and role assignment.',
  },
  {
    id: 'member',
    label: 'Member',
    description:
      'Create, edit, and track opportunities, government milestones, activities, and exports.',
  },
  {
    id: 'read_only',
    label: 'Read-Only',
    description:
      'View pipeline, waterfall, calendar, milestones, and download PowerPoint or JSON exports.',
  },
];

export const ROLE_LABEL_MAP: Record<UserRole, string> = {
  administrator: 'Administrator',
  member: 'Member',
  read_only: 'Read-Only',
};

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}
