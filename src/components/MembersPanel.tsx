'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

export interface MemberItem {
  UserID: number;
  FullName: string;
  Email: string;
  MemberRole: 'OWNER' | 'MEMBER' | 'ADVISER';
  JoinedAt: string;
}

interface MembersPanelProps {
  projectId: number;
  currentUserId: number;
  isOwner: boolean;
  initialMembers: MemberItem[];
}

export function MembersPanel({
  projectId,
  currentUserId,
  isOwner,
  initialMembers,
}: MembersPanelProps) {
  const router = useRouter();
  const [members, setMembers] = useState(initialMembers);
  const [email, setEmail] = useState('');
  const [memberRole, setMemberRole] = useState<'OWNER' | 'MEMBER' | 'ADVISER'>('MEMBER');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, memberRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to add member.');
        return;
      }
      setMembers(data.members);
      setEmail('');
      setMemberRole('MEMBER');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(userId: number, nextRole: 'OWNER' | 'MEMBER' | 'ADVISER') {
    setError('');
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/members`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, memberRole: nextRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to update role.');
        return;
      }
      setMembers(data.members);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(userId: number) {
    setError('');
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/members?userId=${userId}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to remove member.');
        return;
      }
      setMembers(data.members);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProject() {
    if (!window.confirm('Delete this project and all its tasks, baselines, and logs?')) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, { method: 'DELETE' });
      if (res.ok) {
        router.push('/projects');
        router.refresh();
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to delete project.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Project Members</h2>
            <p className="text-xs text-zinc-500">
              OWNER manages lock, limits &amp; members; MEMBER edits tasks; ADVISER is read-only.
            </p>
          </div>
          <span className="text-xs text-zinc-500">{members.length} members</span>
        </div>

        {error && (
          <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        <div className="divide-y divide-zinc-200">
          {members.map((m) => (
            <div key={m.UserID} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-zinc-900">
                  {m.FullName}
                  {m.UserID === currentUserId && (
                    <span className="ml-2 text-xs font-normal text-zinc-500">(you)</span>
                  )}
                </p>
                <p className="text-xs text-zinc-500">{m.Email}</p>
              </div>

              <div className="flex items-center gap-2">
                {isOwner ? (
                  <>
                    <select
                      aria-label={`Role for ${m.Email}`}
                      value={m.MemberRole}
                      disabled={busy}
                      onChange={(e) =>
                        handleRoleChange(m.UserID, e.target.value as MemberItem['MemberRole'])
                      }
                      className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800"
                    >
                      <option value="OWNER">OWNER</option>
                      <option value="MEMBER">MEMBER</option>
                      <option value="ADVISER">ADVISER</option>
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemove(m.UserID)}
                      className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </>
                ) : (
                  <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                    {m.MemberRole}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {isOwner && (
          <form onSubmit={handleAdd} className="mt-5 flex flex-wrap gap-3 border-t border-zinc-200 pt-5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Registered user email"
              className="min-w-[220px] flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
            <select
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value as MemberItem['MemberRole'])}
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
            >
              <option value="MEMBER">MEMBER</option>
              <option value="ADVISER">ADVISER</option>
              <option value="OWNER">OWNER</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              Add member
            </button>
          </form>
        )}
      </div>

      {isOwner && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-white p-5">
          <div>
            <h3 className="text-sm font-semibold text-red-700">Danger Zone</h3>
            <p className="text-xs text-zinc-500">
              Permanently delete this project and all related records.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleDeleteProject}
            className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            Delete project
          </button>
        </div>
      )}
    </div>
  );
}
