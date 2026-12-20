import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { PlayerProfile } from '@/types/domain';
import { overviewUrl } from '@/features/overview/routing';
import { ArrowUpRight, CalendarDays, Clock3, MapPin } from 'lucide-react';
import { DateTime } from 'luxon';
import Image from 'next/image';
import defaultImage from '../../../../public/defaultImage.jpg';
import CopyLinkButton from '@/components/CopyLinkButton';

export default function ProfileHeader({
  profile,
  shareUrl
}: {
  profile: PlayerProfile;
  shareUrl?: string;
}) {
  const { avatar, name, username, title, location, lastOnline, joined, url } =
    profile;
  const lastSeen = lastOnline ? DateTime.fromSeconds(lastOnline) : null;
  const memberSince = joined ? DateTime.fromSeconds(joined) : null;

  return (
    <header className='bg-panel from-secondary/10 flex flex-wrap items-center gap-3 rounded-2xl border bg-linear-to-r to-transparent p-3 shadow-sm sm:gap-6 sm:p-6'>
      <div className='flex min-w-0 flex-1 basis-72 items-center gap-4 sm:gap-5'>
        <Image
          unoptimized
          src={avatar || defaultImage}
          width={88}
          height={88}
          alt=''
          className='ring-secondary/50 ring-offset-panel size-16 shrink-0 rounded-full object-cover ring-2 ring-offset-3 sm:size-22'
          priority
        />
        <div className='min-w-0 space-y-1 wrap-anywhere'>
          <div className='flex flex-wrap items-center gap-2'>
            <h2 className='text-xl font-bold tracking-tight sm:text-2xl'>
              {name || username}
            </h2>
            {title && (
              <Badge className='bg-secondary/20 text-secondary rounded-md'>
                {title}
              </Badge>
            )}
          </div>
          {name && <p className='text-primary text-sm'>@{username}</p>}
          <div className='text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm'>
            {location && (
              <span className='flex min-w-0 items-center gap-1.5'>
                <MapPin className='size-3.5 shrink-0' />
                {location}
              </span>
            )}
            {lastSeen?.isValid && (
              <time
                dateTime={lastSeen.toISO() ?? undefined}
                title={lastSeen.toLocaleString(DateTime.DATETIME_FULL)}
                className='flex items-center gap-1.5 capitalize'
              >
                <Clock3 className='size-3.5 shrink-0' />
                Last Online {lastSeen.toRelative()}
              </time>
            )}
            {memberSince?.isValid && (
              <time
                dateTime={memberSince.toISODate() ?? undefined}
                title={memberSince.toLocaleString(DateTime.DATE_FULL)}
                className='flex items-center gap-1.5'
              >
                <CalendarDays className='size-3.5 shrink-0' />
                Member Since {memberSince.toFormat('LLL yyyy')}
              </time>
            )}
          </div>
        </div>
      </div>
      <div className='flex w-full flex-wrap items-center gap-2 sm:w-auto sm:max-w-xs max-sm:[&>[data-slot=button]]:flex-1'>
        <CopyLinkButton href={shareUrl ?? overviewUrl(username)} />
        <Button
          asChild
          className='h-10 rounded-xl'
        >
          <a
            href={url}
            target='_blank'
            rel='noopener noreferrer'
          >
            Chess.com <ArrowUpRight />
          </a>
        </Button>
      </div>
    </header>
  );
}
