'use client';

import { useEffect, useRef } from 'react';
import { DayScheduleGroup, ScheduleEvent, AppNotification } from '@/lib/types/schedule';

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
        const days: DayScheduleGroup[] = data.days || [];

        // Find today's events
        const todayGroup = days.find((d) => d.isToday);
        if (!todayGroup || !todayGroup.events || todayGroup.events.length === 0) return;

        // Fetch existing notifications to avoid duplicates
        const notifRes = await fetch('/api/notifications');
        const notifData = await notifRes.json();
        const existingNotifications: AppNotification[] = notifData.notifications || [];

        for (const event of todayGroup.events as ScheduleEvent[]) {
          // Check if already notified about this episode
          const alreadyNotified = existingNotifications.some(
            (n) =>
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

            // If notification permission is granted, trigger mobile & desktop system notification
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              const notifTitle = `NimePulse: ${event.animeTitle}`;
              const notifOptions = {
                body: `Episode ${event.episodeNumber} broadcasts today at ${event.localTimeString} in your local timezone!`,
                icon: event.animeCover || '/icon-192x192.png',
                badge: '/favicon-32x32.png',
                data: { url: `/anime/${event.animeId}` }
              };

              // Mobile-native Service Worker notification (supported on Android APK/PWA)
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.ready
                  .then((reg) => reg.showNotification(notifTitle, notifOptions))
                  .catch(() => {
                    try {
                      new Notification(notifTitle, notifOptions);
                    } catch (e) {}
                  });
              } else {
                try {
                  new Notification(notifTitle, notifOptions);
                } catch (e) {}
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
