import React, { useMemo } from 'react';
import { SafeUser } from '../types/auth';

interface UserSelectProps {
  users: SafeUser[];
  value: string;
  onChange: (value: string) => void;
  unassignedLabel?: string;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export const UserSelect: React.FC<UserSelectProps> = ({
  users,
  value,
  onChange,
  unassignedLabel = 'Unassigned',
  className = 'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700',
  ariaLabel,
  disabled = false,
}) => {
  const activeUsers = useMemo(
    () =>
      users
        .filter((u) => u.active)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users]
  );

  const normalizedValue = value.trim() || 'Unassigned';

  const legacyOption = useMemo(() => {
    if (!normalizedValue || normalizedValue === 'Unassigned') return null;
    const matchesActive = activeUsers.some((u) => u.name === normalizedValue);
    if (matchesActive) return null;

    const inactiveMatch = users.find((u) => !u.active && u.name === normalizedValue);
    return {
      value: normalizedValue,
      label: inactiveMatch
        ? `${inactiveMatch.name} (Inactive)`
        : `${normalizedValue} (Unlisted)`,
    };
  }, [activeUsers, users, normalizedValue]);

  return (
    <select
      value={normalizedValue}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel}
      disabled={disabled}
      className={className}
    >
      <option value="Unassigned">{unassignedLabel}</option>
      {legacyOption && (
        <option value={legacyOption.value}>{legacyOption.label}</option>
      )}
      {activeUsers.map((user) => (
        <option key={user.id} value={user.name}>
          {user.name} ({user.email})
        </option>
      ))}
    </select>
  );
};
