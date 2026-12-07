'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { GroupChatPanel } from '@/components/chat/GroupChatPanel.jsx';

export default function DedicatedGroupChatPage() {
  const { groupId } = useParams();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/groups/${groupId}`}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to ride group
        </Link>
        <h1 className="text-[18px] font-medium tracking-[-0.2px] text-foreground">
          Group Coordination Chat
        </h1>
      </div>

      <GroupChatPanel groupId={groupId} />
    </div>
  );
}
