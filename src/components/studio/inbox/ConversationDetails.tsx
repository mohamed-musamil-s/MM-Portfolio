"use client";

import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  Clock,
  Copy,
  Globe,
  Mail,
  MailOpen,
  MessagesSquare,
  Tag,
} from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/studio/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/studio/ui/tooltip";
import type { Conversation } from "@/lib/shared/contact/contact-schema";
import { formatDateUtc } from "@/lib/shared/format";
import { Avatar, type InboxCopy } from "./inbox-kit";

/** Who the visitor is and where the conversation came from: the xl rail and the details sheet. */

type ConversationDetailsProps = {
  conversation: Conversation;
  copy: InboxCopy;
  busy: boolean;
  onToggleUnread: () => void;
  onToggleArchive: () => void;
};

const Fact = ({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) => (
  <div className="flex items-start gap-3">
    <span
      aria-hidden
      className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-3.5"
    >
      {icon}
    </span>
    <div className="flex min-w-0 flex-col">
      <dt className="text-[0.6875rem] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
  </div>
);

export const ConversationDetails = ({
  conversation,
  copy,
  busy,
  onToggleUnread,
  onToggleArchive,
}: ConversationDetailsProps) => {
  const archived = conversation.status === "archived";
  const copyEmail = () => {
    navigator.clipboard
      .writeText(conversation.email)
      .then(() => toast.success(copy.emailCopied))
      .catch(() => toast.error(copy.failed));
  };
  return (
    <div className="flex flex-col gap-6 p-5">
      <div className="flex flex-col items-center gap-3 text-center">
        <Avatar name={conversation.name} size="lg" />
        <div className="flex min-w-0 flex-col items-center gap-1">
          <p className="text-base font-semibold">{conversation.name}</p>
          {/* A chat bot conversation has no email. */}
          {conversation.email ? (
            <div className="flex max-w-full items-center gap-1">
              <a
                href={`mailto:${conversation.email}`}
                className="truncate font-code text-xs text-primary hover:underline"
              >
                {conversation.email}
              </a>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon-xs" onClick={copyEmail} aria-label={copy.copyEmail}>
                    <Copy aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{copy.copyEmail}</TooltipContent>
              </Tooltip>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{copy.bot.tag}</p>
          )}
        </div>
      </div>

      <dl className="flex flex-col gap-4">
        <Fact icon={<Tag />} label={copy.topic}>
          {conversation.topic || copy.noTopic}
        </Fact>
        <Fact icon={<CalendarClock />} label={copy.received}>
          <span className="font-code text-xs">{formatDateUtc(new Date(conversation.createdAt))}</span>
        </Fact>
        <Fact icon={<Clock />} label={copy.details.lastMessage}>
          <span className="font-code text-xs">{formatDateUtc(new Date(conversation.lastMessageAt))}</span>
        </Fact>
        <Fact icon={<MessagesSquare />} label={copy.details.messages}>
          <span className="tabular-nums">{conversation.messages.length}</span>
        </Fact>
        {conversation.page ? (
          <Fact icon={<Globe />} label={copy.page}>
            <span className="font-code text-xs">{conversation.page}</span>
          </Fact>
        ) : null}
      </dl>

      <div className="flex flex-col gap-2">
        <Button variant="outline" onClick={onToggleUnread} disabled={busy}>
          {conversation.unread ? <MailOpen aria-hidden /> : <Mail aria-hidden />}
          {conversation.unread ? copy.markRead : copy.markUnread}
        </Button>
        <Button variant="outline" onClick={onToggleArchive} disabled={busy}>
          {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
          {archived ? copy.restore : copy.archive}
        </Button>
      </div>
    </div>
  );
};
