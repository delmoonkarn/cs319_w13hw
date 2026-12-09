import { queryOptions } from '@tanstack/react-query';
import { ApiError } from './errors';
import { isRecord } from './guards';
import { apiFetch } from './http';
import { teamKey } from './queryKeys';

// The team on the About page, from the database (GET /team).

export interface Member {
  id: number;
  fullName: string;
  nickname: string;
  studentId: string;
  role: string;
  /** File name of a photo in src/images/members/, e.g. "earth.jpg". Initials show if it's null or missing. */
  photo: string | null;
}

export interface Team {
  name: string;
  members: Member[];
}

const isMember = (v: unknown): v is Member =>
  isRecord(v) &&
  typeof v.id === 'number' &&
  typeof v.fullName === 'string' &&
  typeof v.nickname === 'string' &&
  typeof v.studentId === 'string' &&
  typeof v.role === 'string' &&
  (v.photo === null || typeof v.photo === 'string');

function parseTeam(json: unknown): Team {
  if (!isRecord(json) || typeof json.name !== 'string' || !Array.isArray(json.members)) {
    throw new ApiError('parse', 'Unexpected response shape for the team.');
  }
  return { name: json.name, members: json.members.filter(isMember) };
}

export const teamQuery = () =>
  queryOptions({
    queryKey: teamKey,
    queryFn: ({ signal }) => apiFetch('/team', parseTeam, { signal }),
    staleTime: 60 * 60_000,
  });
