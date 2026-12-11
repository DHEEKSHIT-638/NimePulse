'use client';

/**
 * SplashScreen previously blocked first paint and interactions for ~2 seconds per session.
 * Returning null ensures instant First Contentful Paint and zero navigation delay.
 */
export function SplashScreen() {
  return null;
}
