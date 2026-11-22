'use client';

import { useEffect, useRef } from 'react';
import { ScheduleEvent } from '@/lib/types/schedule';

export function useAiringAlerts(onNewNotification?: () => void) {
  const checkedRef = useRef(false);

  useEffect(() => {
    if (checkedRef.current) return;
    checkedRef.current = true;

    const checkAiringToday = async () => {
      try {
        // Fetch tracked anime broadcasting in the user's schedule
        const res = await fetch('/api/schedule?trackedOnly=true');
        if (!res.ok) return;
        const data = await res.json();
        const days = data.days || [];

        // Find today's events
        const todayGroup = days.find((d: any) => d.isToday);
        if (!todayGroup || !todayGroup.events || todayGroup.events.length === 0) return;

        // Fetch existing notifications to avoid duplicates
        const notifRes = await fetch('/api/notifications');
        const notifData = await notifRes.json();
        const existingNotifications = notifData.notifications || [];

        for (const event of todayGroup.events as ScheduleEvent[]) {
          // Check if already notified about this episode
          const alreadyNotified = existingNotifications.some(
            (n: any) =>
              n.animeId === event.animeId &&
              n.type === 'EPISODE_AIRING' &&
              n.episodeNumber === event.episodeNumber
          );

          if (!alreadyNotified) {
            // Post new notification to user's database
            await fetch('/api/notifications', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                animeId: event.animeId,
                animeTitle: event.animeTitle,
                episodeNumber: event.episodeNumber,
                type: 'EPISODE_AIRING',
                title: `Episode ${event.episodeNumber} Airing Today!`,
                message: `${event.animeTitle} Episode ${event.episodeNumber} broadcasts today at ${event.localTimeString} in your local timezone (${data.timezone || 'Local'}).`
              })
            });

            // If browser notification permission is granted, trigger desktop notification
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              try {
                new Notification(`ChronoAnime: ${event.animeTitle}`, {
                  body: `Episode ${event.episodeNumber} is broadcasting today at ${event.localTimeString}!`,
                  icon: event.animeCover || '/favicon.ico'
                });
              } catch (err) {
                // Ignore browser notification failure
              }
            }

            onNewNotification?.();
          }
        }
      } catch (err) {
        // Background check failed gracefully
      }
    };

    // Run check after initial page hydration
    const timer = setTimeout(checkAiringToday, 1500);
    return () => clearTimeout(timer);
  }, [onNewNotification]);
}
