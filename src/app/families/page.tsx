'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import Avatar from '@/components/Avatar';
import Badge from '@/components/Badge';
import { ListSkeleton } from '@/components/Skeleton';
import { Home, Users, Search } from 'lucide-react';

interface Member {
  id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  photo_url?: string;
  group_name?: string;
  group_color?: string;
}
interface Family {
  id: number;
  name: string;
  member_count: number;
  members: Member[];
}

export default function FamiliesPage() {
  const [families, setFamilies] = useState<Family[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetch('/api/families?withMembers=1')
      .then(r => r.json())
      .then(d => setFamilies(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  const q = search.trim().toLowerCase();
  const filtered = q
    ? families.filter(f =>
        f.name.toLowerCase().includes(q) ||
        f.members.some(m => `${m.first_name} ${m.last_name}`.toLowerCase().includes(q)))
    : families;

  const totalKids = families.reduce((a, f) => a + f.member_count, 0);
  const siblings = families.filter(f => f.member_count > 1).length;

  return (
    <AppShell>
      <div className="space-y-5 max-w-4xl">
        <PageHeader
          icon={<Home size={22} className="text-gold-400" />}
          title="Families"
          subtitle={`Students grouped by household — ${families.length} families, ${siblings} with siblings`}
        />

        {/* Search */}
        <div className="relative max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search family or student name…"
            className="field-outlined !pl-9"
          />
        </div>

        {loading ? (
          <ListSkeleton rows={6} />
        ) : filtered.length === 0 ? (
          <div className="card py-16 text-center">
            <Home size={36} className="mx-auto mb-3 text-gray-300" />
            <p className="text-sm font-medium text-gray-600">
              {families.length === 0 ? 'No families yet' : 'No families match your search'}
            </p>
            {families.length === 0 && (
              <p className="text-xs text-gray-400 mt-1">
                Families are grouped automatically when students are synced from Flocknote
              </p>
            )}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {filtered.map(f => (
              <div key={f.id} className="card p-5">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                    <Users size={15} className="text-primary-600" />
                  </div>
                  <h2 className="font-semibold text-gray-900">{f.name}</h2>
                  <span className="ml-auto text-xs text-gray-400">
                    {f.member_count} {f.member_count === 1 ? 'child' : 'children'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {f.members.map(m => (
                    <Link key={m.id} href={`/students/${m.id}`}
                      className="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-gray-50 transition-colors">
                      <Avatar name={`${m.first_name} ${m.last_name}`} photoUrl={m.photo_url} size="sm" color={m.group_color} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium text-gray-900 truncate">
                          {m.first_name} {m.last_name}
                        </span>
                        {m.grade && (
                          <span className="text-xs text-gray-400">
                            {m.grade === 'K' ? 'Kindergarten' : `Grade ${m.grade}`}
                          </span>
                        )}
                      </span>
                      {m.group_name && <Badge label={m.group_name} color={m.group_color} />}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
